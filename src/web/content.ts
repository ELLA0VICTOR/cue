import { BRAND } from "../config.ts";
import { copy, webPracticeCopy } from "../engine/copy.ts";

export const content = {
  title: `${BRAND.name} · Christmas dinner, on time`,
  headline: ["Christmas", "dinner,", "cued", "by", "text."],
  description: `Text ${BRAND.name} what you're cooking and when you want to eat. It texts you every step right when it's due.`,
  socialStep: "4:10 PM · Jollof: wash the rice until the water runs clear (10 min)",
  nav: {
    home: `${BRAND.name} home`,
    links: [["#how", "How it works"], ["#plan", "The plan"], ["#live", "Live"], ["#log", "Changelog"]],
  },
  buttons: { start: `Text ${BRAND.name}` },
  number: { missing: "Number coming soon" },
  practicePaths: webPracticeCopy,
  phone: {
    label: `An iMessage conversation with ${BRAND.name}. The cook sends a menu and an eat time, ${BRAND.name} replies with a plan, then texts each step when it's due, and moves everything back 20 minutes when the cook says they're running late.`,
    today: "Today", now: "now", placeholder: "iMessage", delivered: "Delivered",
    initialTime: 792, finalTime: 1160,
  },
  marquee: { label: `Dishes ${BRAND.name} knows` },
  how: {
    heading: "No app. No login. Just a conversation.",
    rows: [
      ["Tell it the menu.", "Write it the way you'd text a friend. Jollof for thirty sits happily next to a roast turkey."],
      ["It works backwards.", `${BRAND.name} starts at the moment you sit down and plans every pot back from there, so everything lands hot at the same time.`],
      ["It texts each step when it's due.", "The text arrives by itself, right on time, with how long the step takes. You just cook."],
    ],
    step: "4:10 PM · Jollof: blend the peppers (15 min)",
    commands: "While you cook, just reply:",
  },
  timeline: {
    heading: "Dinner at 7. Here's the day, backwards.",
    lead: "Scroll to watch Cue plan from the moment you eat back to the first chop. Passive steps, like steaming, are striped.",
    dinner: "Dinner", first: "First step", planning: "Planning back to",
    eat: "Eat ", initialCaption: "Start at 3:05 PM. 17 steps, each one texted when it's due.",
    intro: "Cue starts here, at {time}, and plans backwards.",
    shifted: "Moved everything back 20 min. Dinner is now {time}.",
    shiftedNext: "Moved everything back 20 min. Dinner is now 7:20 PM. Next at 4:45 PM: Jollof, fry the pepper base.",
    stepCaption: "{time} · {dish}: {step} ({minutes} min)",
    late: "Reply LATE 20 at 4:20 PM", undo: "Undo",
    axisStart: 900, axisEnd: 1180, ticks: [900, 960, 1020, 1080, 1140],
    start: 905, dinnerTime: 1140, lateAt: 980, lateMinutes: 20,
  },
  demo: {
    heading: webPracticeCopy.heading,
    lead: webPracticeCopy.description,
    label: "Practice mode runs the plan sped up",
    realClock: "Real time", planClock: "Plan time",
    start: 970, end: 1140, ratio: 23, initialReal: "0:00",
  },
  counters: {
    heading: "Cooking right now.",
    fields: [["realCooks", "cooks"], ["plansCreated", "dinners planned"], ["stepsTexted", "steps texted"], ["countries", "countries"]],
    officialPrefix: "Official Merry Shipmas count: ", officialSuffix: " real cooks",
    refresh: "Updated every 30 seconds.", spots: "Spots are almost gone",
  },
  changelog: { heading: "A new version every day.", title: "Changelog", shipped: "Shipped today", planned: "Planned" },
  iphone: {
    heading: "Works best on iPhone.",
    description: `${BRAND.name} lives in iMessage. From an iPhone anywhere in the world it's a normal iMessage. From other phones it's an SMS to a US number, and your carrier may charge for that. Outside the US and Canada, Android phones may not get the texts at all.`,
  },
  closing: "Christmas dinner, on time. By text.",
  footer: {
    byline: "Built for Merry Shipmas · Linq challenge",
    privacy: "We don't store your phone number. Text DELETE anytime.",
  },
} as const;

interface PhoneMessage {
  side: "me" | "cue";
  text: string;
  at?: number;
  from?: number;
  wait?: number;
}

export const conversation: readonly PhoneMessage[] = [
  {
    "side": "me",
    "text": "jollof for 30, chicken, moi moi, dodo. eat at 7"
  },
  {
    "side": "cue",
    "text": "Here's your plan for 7:00 PM 🍽️\n\nNow: soak the beans for the moi moi.\n\nStart at 3:05 PM.\n3:05 Chicken: season and marinate\n3:20 Moi moi: peel the soaked beans\n4:10 Jollof: blend the peppers\n4:10 Moi moi: blend the beans\n4:25 Jollof: fry the pepper base\n4:25 Moi moi: mix in oil and stock\n4:35 Moi moi: fill the leaves\n4:55 Moi moi: start steaming\n...and 9 more\n7:00 Eat!\n\nI assumed 30 servings and 30 pieces of chicken. Reply to change.\nChicken is safe at 74°C in the thickest part.\n\n17 steps. I'll text each one when it's due.\nReply OK to start, or tell me what to change.",
    "wait": 1600
  },
  {
    "side": "me",
    "text": "ok"
  },
  {
    "side": "cue",
    "text": "You're on. First text at 3:05 PM.\nReply DONE after each step, LATE 15 if you fall behind, or NEXT anytime."
  },
  {
    "side": "cue",
    "text": "3:05 PM · Chicken: season and marinate (15 min)\nReply DONE when finished",
    "at": 905
  },
  {
    "side": "me",
    "text": "done",
    "from": 918
  },
  {
    "side": "cue",
    "text": "✅ Nice. Next at 3:20 PM: Moi moi, peel the soaked beans."
  },
  {
    "side": "cue",
    "text": "4:10 PM\n· Jollof: blend the peppers (15 min)\n· Moi moi: blend the beans with peppers and onion (15 min)\nTwo at once. If someone's helping, hand them the moi moi.",
    "at": 970
  },
  {
    "side": "me",
    "text": "running 20 min late",
    "from": 980
  },
  {
    "side": "cue",
    "text": "Moved everything back 20 min. Dinner is now 7:20 PM.\nNext at 4:45 PM: Jollof, fry the pepper base."
  },
  {
    "side": "cue",
    "text": "7:20 PM. Time to eat 🎉 Merry Christmas!\n17 steps, on time. Reply with a photo of the table if you want, I'd love to see it.",
    "at": 1160
  }
];

interface PlanLane {
  dish: string;
  color: string;
  steps: readonly { start: number; minutes: number; label: string; passive: boolean }[];
}

export const plan: readonly PlanLane[] = [
  { dish: "Chicken", color: "#f6e7cf", steps: [
    { start: 905, minutes: 115, label: "Season and marinate", passive: true },
    { start: 1020, minutes: 35, label: "Boil with onion and seasoning", passive: true },
    { start: 1065, minutes: 60, label: "Fry until golden, 3 batches", passive: false },
  ] },
  { dish: "Moi moi", color: "#f59f94", steps: [
    { start: 920, minutes: 40, label: "Peel the soaked beans", passive: false },
    { start: 970, minutes: 15, label: "Blend the beans", passive: false },
    { start: 985, minutes: 10, label: "Mix in oil and stock", passive: false },
    { start: 995, minutes: 20, label: "Fill the leaves", passive: false },
    { start: 1015, minutes: 55, label: "Steam", passive: true },
    { start: 1070, minutes: 10, label: "Rest", passive: true },
  ] },
  { dish: "Jollof", color: "#ff7a45", steps: [
    { start: 970, minutes: 15, label: "Blend the peppers", passive: false },
    { start: 985, minutes: 55, label: "Fry the pepper base", passive: false },
    { start: 1040, minutes: 5, label: "Add stock", passive: false },
    { start: 1045, minutes: 10, label: "Wash the rice", passive: false },
    { start: 1055, minutes: 55, label: "Cover, cook on low", passive: true },
    { start: 1110, minutes: 10, label: "Rest, covered", passive: true },
  ] },
  { dish: "Dodo", color: "#f6b93b", steps: [
    { start: 1105, minutes: 25, label: "Peel and slice", passive: false },
    { start: 1130, minutes: 10, label: "Fry the plantain", passive: false },
  ] },
];

export const practiceMessages = [
  { at: 970, dish: "Jollof", step: "Blend the peppers", minutes: 15 },
  { at: 985, dish: "Jollof", step: "Fry the pepper base", minutes: 55 },
  { at: 1015, dish: "Moi moi", step: "Steam", minutes: 55 },
  { at: 1105, dish: "Dodo", step: "Peel and slice", minutes: 25 },
  { at: 1130, dish: "Dodo", step: "Fry the plantain", minutes: 10 },
].map(({ at, dish, step, minutes }) => ({
  at,
  text: webPracticeCopy.reminder(content.demo.ratio, clockTime(at), dish, step.toLowerCase(), minutes),
})).concat({ at: content.demo.end, text: copy.practiceDone });

export const dishes = [
  "Jollof rice",
  "Roast turkey",
  "Moi moi",
  "Gravy",
  "Dodo",
  "Roast potatoes",
  "Egusi soup",
  "Pigs in blankets",
  "Puff puff",
  "Glazed ham",
  "Fried rice",
  "Brussels sprouts",
  "Chapman",
  "Christmas pudding"
] as const;

export const commands = [
  ["DONE","ticks the step"],
  ["LATE 20","moves everything later"],
  ["NEXT","what comes next"],
  ["PLAN","the rest of the day"],
  ["STOP","no more texts"],
] as const;

export function clockTime(minutes: number): string {
  const dayMinutes = ((minutes % 1440) + 1440) % 1440;
  const hours = Math.floor(dayMinutes / 60);
  return `${hours % 12 || 12}:${String(dayMinutes % 60).padStart(2, "0")} ${hours >= 12 ? "PM" : "AM"}`;
}

export function formatNumber(number: string): string {
  return number.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, "+1 ($1) $2-$3");
}
