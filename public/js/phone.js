import { formatTime, motion } from "./time.js";

const phone = document.querySelector("[data-phone]");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

if (phone) {
  const { initialTime, today, placeholder, delivered } = phone.dataset;
  const thread = phone.querySelector("[data-thread]");
  const field = phone.querySelector("[data-field]");
  const fieldText = phone.querySelector("[data-field-text]");
  const statusClock = phone.querySelector("[data-status-clock]");
  const banner = phone.querySelector("[data-banner]");
  const bannerText = phone.querySelector("[data-banner-text]");
  const initialClock = statusClock.textContent;
  const staticTurns = [...thread.children];
  const turns = [...thread.querySelectorAll("[data-turn]")].map((bubble) => {
    return {
      user: bubble.classList.contains("me"),
      text: bubble.textContent,
      at: Number(bubble.dataset.at),
      from: Number(bubble.dataset.from),
      wait: Number(bubble.dataset.wait) || 1200,
    };
  });
  let visible = true;
  let clockNow = Number(initialTime);
  let player;

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }, { threshold: 0.15 }).observe(phone);
  }

  function add(classes, text = "") {
    const node = document.createElement("div");
    node.className = classes;
    node.textContent = text;
    thread.append(node);
    thread.scrollTop = thread.scrollHeight;
    return node;
  }

  function stamp(minutes) {
    const node = add("stamp");
    const day = document.createElement("b");
    day.textContent = today;
    node.append(day, " ", formatTime(minutes));
  }

  function setClock(minutes) {
    clockNow = minutes;
    statusClock.textContent = formatTime(minutes).split(" ")[0];
  }

  function restore() {
    thread.classList.add("free");
    thread.replaceChildren(...staticTurns);
    thread.style.opacity = "";
    thread.style.transition = "";
    thread.scrollTop = 0;
    field.classList.remove("on");
    fieldText.textContent = placeholder;
    banner.classList.remove("show");
    statusClock.textContent = initialClock;
  }

  async function play(signal) {
    async function wait(ms) {
      const end = performance.now() + ms;
      while (performance.now() < end) {
        signal.throwIfAborted();
        await sleep(Math.min(120, end - performance.now()));
        while (!visible) {
          signal.throwIfAborted();
          await sleep(200);
        }
      }
      signal.throwIfAborted();
    }

    async function jump(destination) {
      const from = clockNow;
      for (let i = 1; i <= 24; i++) {
        setClock(Math.round(from + (destination - from) * (1 - (1 - i / 24) ** 3)));
        await wait(45);
      }
    }

    async function type(text) {
      field.classList.add("on");
      const caret = document.createElement("span");
      caret.className = "caret";
      for (let i = 1; i <= text.length; i++) {
        fieldText.replaceChildren(text.slice(0, i), caret);
        await wait(text.length > 12 ? 38 : 90);
      }
      await wait(380);
      field.classList.remove("on");
      fieldText.textContent = placeholder;
    }

    thread.classList.remove("free");
    while (!signal.aborted) {
      thread.replaceChildren();
      setClock(Number(initialTime));
      stamp(clockNow);
      let lastDelivery;
      for (const turn of turns) {
        if (turn.from) await jump(turn.from);
        if (turn.at) {
          await wait(700);
          await jump(turn.at);
          bannerText.textContent = turn.text.split("\n")[0];
          banner.classList.add("show");
          await wait(2300);
          banner.classList.remove("show");
          await wait(300);
          stamp(turn.at);
          add("m cue", turn.text);
          await wait(1500);
        } else if (turn.user) {
          await type(turn.text);
          lastDelivery?.remove();
          add("m me", turn.text);
          lastDelivery = add("dlv", delivered);
          await wait(500);
        } else {
          await wait(400);
          const typing = add("typing");
          for (let i = 0; i < 3; i++) typing.append(document.createElement("i"));
          await wait(turn.wait);
          typing.remove();
          add("m cue", turn.text);
          await wait(turn.text.length > 300 ? 3600 : 1700);
        }
      }
      await wait(5000);
      thread.style.transition = "opacity .6s";
      thread.style.opacity = "0";
      await wait(700);
      thread.style.opacity = "1";
    }
  }

  function configure() {
    player?.abort();
    if (motion.matches) {
      restore();
    } else {
      player = new AbortController();
      const { signal } = player;
      play(signal).catch(() => { if (!signal.aborted) restore(); });
    }
  }

  configure();
  motion.addEventListener("change", configure);
}
