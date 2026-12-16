import { formatTime, motion } from "./time.js";

const section = document.querySelector("[data-timeline]");

if (section) {
  const labels = section.dataset;
  const axisStart = Number(labels.axisStart);
  const range = Number(labels.axisEnd) - axisStart;
  const dinner = Number(labels.dinner);
  const first = Number(labels.first);
  const lateAt = Number(labels.lateAt);
  const lateMinutes = Number(labels.lateMinutes);
  const chart = section.querySelector("[data-chart]");
  const track = chart.querySelector("[data-track]");
  const eat = chart.querySelector("[data-eat]");
  const playhead = chart.querySelector("[data-playhead]");
  const nowLine = chart.querySelector("[data-now-line]");
  const clock = section.querySelector("[data-clock]");
  const clockLabel = section.querySelector("[data-clock-label]");
  const caption = section.querySelector("[data-caption]");
  const button = section.querySelector("[data-late]");
  const buttonLabel = button.textContent;
  const initialCaption = caption.textContent;
  const steps = [...chart.querySelectorAll("[data-step]")].map((node) => ({
    node, start: Number(node.dataset.start), label: node.dataset.stepLabel,
    dish: node.dataset.dish, minutes: node.dataset.minutes,
  }));
  let delay = 0;
  let frame = 0;

  const shifted = (step) => step.start + (step.start >= lateAt ? delay : 0);
  const ratio = (minutes) => (minutes - axisStart) / range;
  const position = (minutes) => track.offsetLeft + ratio(minutes) * track.offsetWidth;
  const clockOnly = (minutes) => formatTime(minutes).split(" ")[0];
  const show = (time, label, text) => {
    clock.textContent = formatTime(time);
    clockLabel.textContent = label;
    if (text) caption.textContent = text;
  };

  function place() {
    for (const step of steps) step.node.style.left = (ratio(shifted(step)) * 100).toFixed(3) + "%";
    eat.style.left = position(dinner + delay) + "px";
    eat.firstElementChild.textContent = labels.eatLabel + clockOnly(dinner + delay);
    nowLine.style.left = position(lateAt) + "px";
    nowLine.classList.toggle("on", delay > 0);
  }

  function scrub() {
    const bounds = section.getBoundingClientRect();
    const span = bounds.height - innerHeight;
    const progress = motion.matches || span <= 0 ? 1 : Math.min(1, Math.max(0, -bounds.top / span));
    const end = dinner + delay;
    const time = Math.round(end - progress * (end - first));
    playhead.style.left = position(time) + "px";
    playhead.firstElementChild.textContent = formatTime(time);
    let earliest;
    for (const step of steps) {
      const start = shifted(step);
      const on = start >= time;
      step.node.classList.toggle("lit", on);
      step.node.classList.remove("now");
      if (on && (!earliest || start < earliest.start)) earliest = { step, start };
    }
    if (progress >= 0.999) {
      show(first, labels.firstLabel, delay ? labels.shifted.replace("{time}", formatTime(end)) : initialCaption);
    } else if (progress <= 0.01) {
      show(end, labels.dinnerLabel, labels.intro.replace("{time}", formatTime(end)));
    } else {
      const next = earliest?.step;
      next?.node.classList.add("now");
      show(time, labels.planningLabel, next && labels.stepCaption
        .replace("{time}", formatTime(earliest.start)).replace("{dish}", next.dish)
        .replace("{step}", next.label.toLowerCase()).replace("{minutes}", next.minutes));
    }
  }

  function configure() {
    section.toggleAttribute("data-scrubbing", !motion.matches);
    place();
    scrub();
  }

  button.addEventListener("click", () => {
    delay = delay ? 0 : lateMinutes;
    button.classList.toggle("on", delay > 0);
    button.textContent = delay ? labels.undo : buttonLabel;
    place();
    scrub();
    if (delay) caption.textContent = labels.shiftedNext;
  });
  addEventListener("scroll", () => {
    if (frame || motion.matches) return;
    frame = requestAnimationFrame(() => { frame = 0; scrub(); });
  }, { passive: true });
  addEventListener("resize", configure);
  if ("ResizeObserver" in window) new ResizeObserver(configure).observe(chart);
  motion.addEventListener("change", configure);
  playhead.hidden = false;
  button.hidden = false;
  configure();
}
