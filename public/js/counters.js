import { motion } from "./time.js";

const counters = document.querySelector("[data-counters]");
const digits = "0123456789";
const format = (count) => count.toLocaleString("en-US");
const isCount = (value) => Number.isSafeInteger(value) && value >= 0;

if (counters) {
  const stats = counters.querySelector("[data-stats]");
  const official = counters.querySelector("[data-official]");
  const template = counters.querySelector("[data-official-template]");
  const spots = counters.querySelector("[data-spots]");
  const luxor = counters.querySelector("[data-luxor]");
  const meters = [...stats.querySelectorAll("[data-count]")];
  let seen = !("IntersectionObserver" in window);

  function roll(columns) {
    if (motion.matches) return;
    columns.forEach((column, i) => {
      const end = column.style.transform;
      column.style.transition = "none";
      column.style.transform = column.dataset.from ?? "translateY(0)";
      void column.offsetHeight;
      column.style.transition = "";
      column.style.transitionDelay = `${(i % 5) * 90}ms`;
      column.style.transform = end;
    });
  }

  function showCount(meter, value) {
    if (meter.dataset.value === String(value)) return;
    const previous = meter.dataset.value === undefined ? "" : format(Number(meter.dataset.value)).replaceAll(",", "");
    const next = format(value);
    const previousDigits = previous.padStart(next.replaceAll(",", "").length, "0").slice(-next.replaceAll(",", "").length);
    let i = 0;
    meter.replaceChildren(...Array.from(next, (digit) => {
      const span = document.createElement("span");
      if (digits.includes(digit)) {
        span.className = "d";
        const column = document.createElement("i");
        column.dataset.from = `translateY(-${(Number(previousDigits[i++]) || 0) * 10}%)`;
        column.style.transform = `translateY(-${Number(digit) * 10}%)`;
        for (const character of digits) {
          const cell = document.createElement("b");
          cell.textContent = character;
          column.append(cell);
        }
        span.append(column);
      } else {
        span.textContent = digit;
      }
      return span;
    }));
    meter.dataset.value = String(value);
    meter.setAttribute("aria-label", next);
    if (seen) roll([...meter.querySelectorAll(".d i")]);
  }

  async function refresh() {
    try {
      const response = await fetch("/stats.json", { cache: "no-store" });
      if (!response.ok) return;
      const data = await response.json();
      for (const meter of meters) {
        const value = data[meter.dataset.count];
        if (isCount(value)) showCount(meter, value);
      }
      const eventCount = data.official;
      const match = template && eventCount?.slug === counters.dataset.slug && isCount(eventCount?.real_users);
      official.hidden = !match;
      if (match) {
        if (!official.firstChild) official.append(template.content.cloneNode(true));
        official.querySelector("[data-official-count]").textContent = format(eventCount.real_users);
      }
      spots.hidden = data.spotsAlmostGone !== true;
      const run = data.luxorPlanner;
      if (luxor && run && typeof run.sandboxId === "string" && Number.isFinite(Date.parse(run.ranAt))
        && isCount(run.durationMs) && ["live", "verification"].includes(run.source)) {
        luxor.querySelector("[data-luxor-label]").textContent = run.source === "live"
          ? luxor.dataset.liveLabel : luxor.dataset.verificationLabel;
        const time = luxor.querySelector("[data-luxor-time]");
        time.dateTime = run.ranAt;
        time.textContent = run.ranAt.replace("T", " ").replace(/\.\d{3}Z$/, " UTC");
        luxor.querySelector("[data-luxor-duration]").textContent = (run.durationMs / 1000).toFixed(2);
        luxor.querySelector("[data-luxor-id]").textContent = run.sandboxId;
        luxor.hidden = false;
      }
    } catch {
      // Keep the last successful snapshot during a transient outage.
    }
  }

  if (!seen) {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      seen = true;
      roll([...stats.querySelectorAll(".d i")]);
      observer.disconnect();
    }, { threshold: 0.4 });
    observer.observe(stats);
  }
  setInterval(refresh, 30_000);
}
