import { formatClock, webPracticeCopy } from "../engine/copy.ts";
import { createWebPractice, practiceAcceleration, practiceStart } from "./practiceSession.ts";
import { previewHelperHandoff } from "./helperPractice.ts";

type Session = Awaited<ReturnType<typeof createWebPractice>>;
type Frame = ReturnType<Session["read"]>;

const practice = document.querySelector<HTMLElement>("[data-practice]");
const timeline = document.querySelector<HTMLElement>("[data-timeline]");

if (practice && timeline) {
  start(practice, timeline).catch(() => { practice.querySelector<HTMLElement>("[data-practice-error]")!.hidden = false; });
}

const brain = document.querySelector<HTMLFormElement>("[data-brain-test]");
if (brain) {
  const button = brain.querySelector("button")!;
  const result = brain.querySelector("output")!;
  brain.addEventListener("submit", async (event) => {
    event.preventDefault();
    button.disabled = true;
    result.textContent = "";
    try {
      const message = new FormData(brain).get("message");
      const response = await fetch("/api/brain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) {
        result.textContent = response.status === 422 ? webPracticeCopy.testPlanInvalid : webPracticeCopy.unavailable;
        return;
      }
      const { dishCount, stepCount, ovenBlockCount } = await response.json();
      result.textContent = webPracticeCopy.testPlanResult(dishCount, stepCount, ovenBlockCount);
    } catch {
      result.textContent = webPracticeCopy.unavailable;
    } finally {
      button.disabled = false;
    }
  });
  brain.hidden = false;
}

const helper = document.querySelector<HTMLDetailsElement>("[data-helper-practice]");
if (helper) {
  helper.addEventListener("toggle", async function load() {
    if (!helper.open) return;
    helper.removeEventListener("toggle", load);
    try {
      for (const { chat, side, text } of await previewHelperHandoff()) {
        const row = document.createElement("div");
        const bubble = document.createElement("span");
        bubble.className = `m ${side}`;
        bubble.textContent = text;
        row.append(bubble);
        helper.querySelector(`[data-helper-chat="${chat}"]`)!.append(row);
      }
      helper.querySelector<HTMLElement>("[data-helper-threads]")!.hidden = false;
    } catch {
      helper.querySelector<HTMLElement>("[data-helper-error]")!.hidden = false;
    }
  });
}

async function start(practice: HTMLElement, timeline: HTMLElement) {
  const thread = practice.querySelector<HTMLElement>("[data-practice-chat]")!;
  const error = practice.querySelector<HTMLElement>("[data-practice-error]")!;
  const realClock = practice.querySelector<HTMLElement>("[data-real-clock]")!;
  const planClock = practice.querySelector<HTMLElement>("[data-plan-clock]")!;
  const progress = practice.querySelector<HTMLElement>("[data-progress]")!;
  const chart = timeline.querySelector<HTMLElement>("[data-chart]")!;
  const ticks = chart.querySelector<HTMLElement>(".axis .tk")!;
  const dinner = chart.querySelector<HTMLElement>("[data-eat]")!;
  const playhead = chart.querySelector<HTMLElement>("[data-playhead]")!;
  const timer = timeline.querySelector<HTMLElement>("[data-clock]")!;
  const timerLabel = timeline.querySelector<HTMLElement>("[data-clock-label]")!;
  const dinnerLabel = timerLabel.textContent;
  const caption = timeline.querySelector<HTMLElement>("[data-caption]")!;
  const buttons = [...document.querySelectorAll<HTMLButtonElement>("button[data-practice-action]")];
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const day = practiceStart.startOf("day");
  const minute = (date: Frame["time"]) => date.diff(day, "minutes").minutes;
  const colors = ["#ff7a45", "#f6b93b", "#f59f94", "#f6e7cf"];

  let session = await createWebPractice();
  let busy = false;
  let lastTick = performance.now();
  let previousBubbles: Frame["messages"] = [];
  let schedule: Frame["schedule"] | undefined;
  let axisStart = 0;
  let axisEnd = 0;
  let bars = new Map<string, HTMLElement>();

  function chat(messages: Frame["messages"]) {
    if (!previousBubbles.length || previousBubbles.some((bubble, i) => bubble !== messages[i])) {
      thread.replaceChildren();
      previousBubbles = [];
    }
    for (const message of messages.slice(previousBubbles.length)) {
      const row = document.createElement("div");
      const bubble = document.createElement("span");
      bubble.className = `m ${message.side}`;
      bubble.textContent = message.body;
      row.append(bubble);
      thread.append(row);
    }
    if (messages.length !== previousBubbles.length) thread.scrollTop = thread.scrollHeight;
    previousBubbles = messages;
  }

  function drawSchedule(frame: Frame) {
    if (frame.schedule === schedule) return;
    schedule = frame.schedule;
    axisStart = Math.floor(minute(schedule.startsAt) / 60) * 60;
    axisEnd = Math.ceil(minute(schedule.eatAt) / 60) * 60 + 30;
    const range = axisEnd - axisStart;
    const percent = (minutes: number) => `${(minutes / range * 100).toFixed(3)}%`;

    ticks.replaceChildren();
    const tickEvery = Math.max(60, Math.ceil(range / (60 * 5)) * 60);
    for (let at = axisStart; at <= axisEnd - 15; at += tickEvery) {
      const tick = document.createElement("span");
      tick.textContent = formatClock(day.plus({ minutes: at }), "12h").replace(":00", "");
      tick.style.left = percent(at - axisStart);
      ticks.append(tick);
    }
    chart.querySelectorAll(".lane").forEach((lane) => lane.remove());
    bars = new Map();
    for (const [index, dish] of schedule.dishes.entries()) {
      const lane = document.createElement("div");
      lane.className = "lane";
      const label = document.createElement("b");
      label.textContent = dish.label;
      const track = document.createElement("div");
      track.className = "trk";
      track.dataset.track = "";
      for (const step of schedule.steps.filter(({ dishId }) => dishId === dish.id)) {
        const block = document.createElement("div");
        block.className = step.kind === "passive" ? "st lit p" : "st lit";
        block.dataset.step = step.id;
        block.dataset.start = String(minute(step.startsAt));
        block.dataset.status = step.status;
        block.style.setProperty("--c", colors[index % colors.length]!);
        block.style.left = percent(minute(step.startsAt) - axisStart);
        block.style.width = `calc(${percent(step.durationMin)} - 3px)`;
        block.title = `${formatClock(step.startsAt, "12h")} · ${step.text}`;
        if (step.durationMin >= 25) {
          const text = document.createElement("em");
          text.textContent = step.text;
          block.append(text);
        }
        bars.set(step.id, block);
        track.append(block);
      }
      lane.append(label, track);
      chart.insertBefore(lane, dinner);
    }
  }

  function drawClock(frame: Frame) {
    const track = chart.querySelector<HTMLElement>("[data-track]")!;
    const position = (at: number) => track.offsetLeft + track.offsetWidth * (at - axisStart) / (axisEnd - axisStart);
    const plan = frame.schedule;
    const canScrub = frame.status === "draft" && !motion.matches;
    timeline.toggleAttribute("data-scrubbing", canScrub);
    const bounds = timeline.getBoundingClientRect();
    const scroll = canScrub ? Math.min(1, Math.max(0, -bounds.top / Math.max(1, bounds.height - innerHeight))) : 0;
    const shown = frame.status === "draft"
      ? plan.eatAt.minus(plan.eatAt.diff(plan.startsAt).as("milliseconds") * scroll).startOf("minute")
      : frame.time;
    const time = formatClock(shown, "12h");
    const eat = formatClock(plan.eatAt, "12h");
    timer.textContent = time;
    timerLabel.textContent = frame.status === "draft" && scroll === 0 ? dinnerLabel : webPracticeCopy.planClock;
    dinner.style.left = `${position(minute(plan.eatAt))}px`;
    dinner.firstElementChild!.textContent = webPracticeCopy.dinnerAt(eat);
    playhead.style.left = `${position(minute(shown))}px`;
    playhead.firstElementChild!.textContent = time;
    playhead.hidden = false;

    const current = plan.steps.find((step) => step.status === "sent");
    const upcoming = plan.steps.find((step) => step.status === "pending" && step.startsAt >= shown);
    for (const step of plan.steps) {
      const bar = bars.get(step.id)!;
      bar.dataset.status = step.status;
      bar.classList.toggle("lit", canScrub ? step.startsAt >= shown : true);
      bar.classList.toggle("now", step.id === (current ?? upcoming)?.id);
    }
    const next = current ?? upcoming;
    caption.textContent = next ? `${formatClock(next.startsAt, "12h")} · ${next.dishLabel}: ${next.text}` : webPracticeCopy.follow;
    timeline.dataset.dinnerTime = eat;
  }

  function render() {
    const frame = session.read();
    chat(frame.messages);
    realClock.textContent = `${Math.floor(frame.elapsedSeconds / 60)}:${String(frame.elapsedSeconds % 60).padStart(2, "0")}`;
    planClock.textContent = formatClock(frame.time, "12h");
    const duration = frame.schedule.eatAt.diff(frame.schedule.startsAt).as("milliseconds");
    progress.style.width = `${Math.max(0, Math.min(100, frame.time.diff(frame.schedule.startsAt).as("milliseconds") / duration * 100))}%`;
    for (const button of buttons) {
      const action = button.dataset.practiceAction;
      if (action === "undo" || action === "restart") button.hidden = action === "undo" ? !frame.undo : frame.approve;
      button.disabled = busy || (action === "OK" && !frame.approve) || (action === "DONE" && !frame.done)
        || (action === "LATE 20" && !frame.late);
    }
    drawSchedule(frame);
    drawClock(frame);
  }

  async function run(update: () => Promise<void> | void) {
    if (busy) return;
    busy = true;
    try {
      await update();
      error.hidden = true;
    } catch {
      error.hidden = false;
    } finally {
      busy = false;
      render();
    }
  }

  for (const button of buttons) {
    button.addEventListener("click", () => {
      const action = button.dataset.practiceAction;
      lastTick = performance.now();
      void run(async () => {
        if (action === "undo") session.undo();
        else if (action === "restart") session = await createWebPractice();
        else if (action === "OK" || action === "DONE" || action === "LATE 20") await session.send(action);
      });
    });
  }
  const refreshClock = () => drawClock(session.read());
  addEventListener("scroll", refreshClock, { passive: true });
  addEventListener("resize", refreshClock);
  motion.addEventListener("change", refreshClock);
  setInterval(() => {
    const time = performance.now();
    const elapsed = time - lastTick;
    if (busy) return;
    lastTick = time;
    if (session.read().status === "cooking") void run(() => session.advance(elapsed * practiceAcceleration));
  }, 200);
  render();
}
