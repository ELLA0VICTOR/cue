import { formatTime, motion } from "./time.js";

const practice = document.querySelector("[data-practice]");

if (practice) {
  const start = Number(practice.dataset.start);
  const end = Number(practice.dataset.end);
  const ratio = Number(practice.dataset.ratio);
  const duration = (end - start) / ratio * 60;
  const realClock = practice.querySelector("[data-real-clock]");
  const planClock = practice.querySelector("[data-plan-clock]");
  const bar = practice.querySelector("[data-progress]");
  const messages = [...practice.querySelectorAll("[data-practice-message]")].map((node) => ({
    node, at: Number(node.dataset.practiceMessage),
  }));
  let interval;
  let startedAt;

  function showTime(seconds, minutes) {
    realClock.textContent = `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
    planClock.textContent = formatTime(minutes);
    bar.style.width = (seconds / duration * 100).toFixed(2) + "%";
  }

  function showMessage(minutes) {
    const current = messages.findLast(({ at }) => at <= minutes);
    for (const message of messages) message.node.hidden = message !== current;
  }

  function tick() {
    const seconds = Math.min(duration, (performance.now() - startedAt) / 1000);
    const minutes = seconds === duration ? end : start + Math.floor(seconds * ratio / 60);
    showTime(seconds, minutes);
    showMessage(minutes);
    if (seconds === duration) clearInterval(interval);
  }

  function startPlayback() {
    if (motion.matches || startedAt !== undefined) return;
    startedAt = performance.now();
    tick();
    interval = setInterval(tick, 250);
  }

  function configure() {
    clearInterval(interval);
    startedAt = undefined;
    if (motion.matches) {
      showTime(duration, end);
      for (const { node } of messages) node.hidden = false;
    } else {
      showTime(0, start);
      showMessage(start);
      if (practice.getBoundingClientRect().top < innerHeight) startPlayback();
    }
  }

  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) startPlayback();
    });
    observer.observe(practice);
  } else {
    addEventListener("scroll", () => {
      if (practice.getBoundingClientRect().top < innerHeight) startPlayback();
    }, { passive: true });
  }

  for (const link of document.querySelectorAll('a[href="#practice"]')) {
    link.addEventListener("click", () => {
      clearInterval(interval);
      startedAt = undefined;
      startPlayback();
    });
  }
  configure();
  motion.addEventListener("change", configure);
}
