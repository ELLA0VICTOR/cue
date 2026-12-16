import { formatTime, motion } from "./time.js";

const practice = document.querySelector("[data-practice]");

if (practice) {
  const start = Number(practice.dataset.start);
  const minutes = Number(practice.dataset.minutes);
  const ratio = Number(practice.dataset.ratio);
  const duration = minutes / ratio * 60;
  const realClock = practice.querySelector("[data-real-clock]");
  const planClock = practice.querySelector("[data-plan-clock]");
  const bar = practice.querySelector("[data-progress]");
  let interval;
  let started;

  function tick() {
    let seconds = (performance.now() - started) / 1000;
    if (seconds > duration) {
      started = performance.now();
      seconds = 0;
    }
    realClock.textContent = `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
    planClock.textContent = formatTime(start + Math.floor(seconds * ratio / 60));
    bar.style.width = (seconds / duration * 100).toFixed(2) + "%";
  }

  function configure() {
    clearInterval(interval);
    if (motion.matches) {
      realClock.textContent = practice.dataset.finalReal;
      planClock.textContent = formatTime(start + minutes);
      bar.style.width = "100%";
    } else {
      started = performance.now();
      tick();
      interval = setInterval(tick, 250);
    }
  }

  configure();
  motion.addEventListener("change", configure);
}
