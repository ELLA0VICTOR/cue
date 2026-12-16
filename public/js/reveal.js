import { motion } from "./time.js";

if ("IntersectionObserver" in window) {
  const targets = [...document.querySelectorAll("[data-reveal]")];
  const root = document.documentElement;
  const show = (target) => {
    target.classList.add("in");
    observer.unobserve(target);
  };
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) show(entry.target);
    }
    for (const target of targets) {
      if (!target.classList.contains("in") && target.getBoundingClientRect().bottom < 0) show(target);
    }
  }, { threshold: 0.1 });

  function configure() {
    observer.disconnect();
    root.classList.toggle("rv-on", !motion.matches);
    if (motion.matches) return;
    for (const target of targets) {
      target.classList.add("rv");
      target.style.setProperty("--rd", target.dataset.reveal);
      if (!target.classList.contains("in")) observer.observe(target);
    }
  }

  configure();
  motion.addEventListener("change", configure);
}
