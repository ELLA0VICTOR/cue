import { motion } from "./time.js";

if ("IntersectionObserver" in window) {
  const targets = [...document.querySelectorAll("[data-reveal]")];
  const root = document.documentElement;
  const show = (target) => {
    target.setAttribute("data-revealed", "");
    observer.unobserve(target);
  };
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) show(entry.target);
    }
    for (const target of targets) {
      if (!target.hasAttribute("data-revealed") && target.getBoundingClientRect().bottom < 0) show(target);
    }
  }, { threshold: 0.1 });

  function configure() {
    observer.disconnect();
    root.classList.toggle("rv-on", !motion.matches);
    if (motion.matches) return;
    for (const target of targets) {
      target.style.setProperty("--rd", target.dataset.reveal);
      if (!target.hasAttribute("data-revealed")) observer.observe(target);
    }
  }

  configure();
  motion.addEventListener("change", configure);
}
