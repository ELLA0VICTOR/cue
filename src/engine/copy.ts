import type { DateTime } from "luxon";
import { BRAND } from "../config.ts";
import { groupConsecutiveSteps } from "../planner/batch.ts";
import type { StepBatch } from "../planner/batch.ts";
import type { Schedule, ScheduledStep } from "../planner/schedule.ts";

export const webPracticeCopy = {
  iphone: "Have an iPhone?",
  activate: "Text activate",
  then: ", then ",
  demo: "DEMO",
  to: " to ",
  browser: "No iPhone?",
  open: "Try the web practice",
  noSignup: "Runs in your browser. No signup.",
  heading: "Web practice",
  description: "This is a sped-up preview of the iMessage texts Cue sends during dinner.",
  menu: "jollof and dodo, eat at 7 PM",
  chat: "Practice chat with Cue",
  undo: "Undo",
  restart: "Start over",
  unavailable: "The practice couldn't start. Reload the page to try again.",
  instructions: "Tap OK to start. Try DONE after a reminder arrives, or LATE 20 if you're running behind.",
  timeline: "See the plan timeline",
  follow: "Follow the chat to see the schedule change.",
  dinnerAt: (time: string) => `Dinner at ${time}`,
  actions: ["OK", "DONE", "LATE 20"],
  script: "Enable JavaScript to try the chat.",
  timelineLead: "Scroll through the sample plan. Once the chat starts, the timeline follows its clock.",
  practiceTitle: "Dinner, step by step.",
  planClock: "Plan time",
  liveActivity: "See live iMessage activity",
  testMenu: "Test a dinner menu",
  testPlan: "Test plan",
  testPlanResult: (dishes: number, steps: number, blocks: number) =>
    `Dishes: ${dishes} · Steps: ${steps} · Oven blocks: ${blocks}`,
  testPlanInvalid: "Enter a menu and dinner time, like jollof and dodo at 7 PM.",
};

export const luxorPlannerCopy = {
  live: "Last plan built in a Luxor sandbox",
  verification: "Verified test plan built in a Luxor sandbox",
};

export const helperCopy = {
  invite: (code: string) => `Ask a helper to text activate, then JOIN ${code} to this number.`,
  noDinner: "Make a dinner plan first, then text HELPER for a join code.",
  wrongCode: "That join code doesn't work or has expired. Ask the host to text HELPER for a fresh code, then try JOIN again.",
  full: "This dinner already has four helpers. Ask the host to let you know if a spot opens up.",
  busy: "You're already hosting or helping with a dinner. Finish that dinner before joining another one.",
  askName: "You're helping with dinner. What should I call you? Reply with your first name.",
  invalidName: "Reply with a first name, like Ada.",
  choose: (choices: string) => `Which dish will you take? ${choices}. Reply with the number, or text ANY for the next available dish.`,
  unavailable: "That dish is already taken or has no steps left. Pick an available dish.",
  noDish: "There are no unclaimed dishes with steps left. Text LEAVE to leave this dinner.",
  joined: (name: string, dishes: string) => `${name} joined and took ${dishes}.`,
  taken: (dishes: string) => `You've got ${dishes}. I'll text you the steps. Reply OK when you're ready.`,
  ready: "You're ready. I'll send your steps once the host starts dinner.",
  readyNow: "You're ready.",
  hostConfirm: (time: string) => `You're on for ${time}. I'll send each helper their own reminders.`,
  noUpcoming: "You have no more reminders coming for your dishes.",
  allDone: "Nice work. That was your last step. I've let the host know.",
  lateDinnerDone: (time: string) => `${time}. Time to eat 🎉 Merry Christmas!`,
  noHelpers: "No helpers yet. Text HELPER to invite someone.",
  roster: (lines: string) => `Helpers\n${lines}`,
  unnamed: "New helper",
  picking: "choosing a dish",
  entry: (name: string, dishes: string) => `${name} — ${dishes}`,
  reassigned: (dish: string, name: string) => `${name} is now on ${dish}.`,
  assigned: (dish: string) => `The host gave you ${dish}. I'll text you its next steps.`,
  reassignmentLost: (dish: string) => `The host reassigned ${dish}. I'll text you about any dishes you still have.`,
  unknownAssignment: "I couldn't match that dish and helper. Text HELPERS to check their names.",
  noMembership: "LEAVE is for helpers. If you're hosting, text STOP to end your dinner.",
  left: "You've left this dinner. The host will get the remaining steps.",
  leftHost: (name: string, dishes: string) => `${name} left. You're back on ${dishes}.`,
  finished: (name: string, work: string) => `${name} finished: ${work}.`,
  onlyYourDishes: "You can text OK, DONE, NEXT, PLAN, LATE 20 or LEAVE. Ask the host to change the dinner plan.",
  noDelay: "There are no remaining steps on your dishes to move.",
  ovenDelay: "That delay would clash with another dish in the oven. Ask the host to adjust the plan.",
  late: (minutes: number) => `I moved your remaining steps back ${minutes} min.`,
  lateHost: (name: string, minutes: number, dishes: string) => `${name} moved ${dishes} back ${minutes} min.`,
  dinnerMoved: (time: string) => `Dinner is now at ${time}.`,
  updates: (on: boolean) => on ? "Helper reminder updates are on." : "Helper reminder updates are off.",
  stepUpdate: (name: string, dish: string) => `${name}'s next task is for ${dish}.`,
  practiceButton: "See a helper take over a dish",
  practiceHost: "Host's iMessage",
  practiceHelper: "Ada's iMessage",
  practiceName: "Ada",
  practiceMenu: "jollof and dodo, eat at 7 PM",
};

export const dishCopy = {
  jollof_rice: {
    label: "Jollof rice",
    steps: [
      "Blend tatashe, tomatoes, scotch bonnet and onion",
      "Fry the pepper base in oil until the oil floats on top",
      "Add stock, seasoning and bay leaves, then taste for salt",
      "Wash the rice until the water runs clear",
      "Add the rice, cover with foil and a lid, then cook on low",
      "Check and stir from the bottom. Add a splash of stock if dry.",
      "Rest off the heat, covered",
    ],
    holdNote: "Holds well covered.",
  },
  fried_rice: {
    label: "Fried rice",
    steps: [
      "Parboil the rice",
      "Cut carrots, green beans, green pepper and onion",
      "Cook the liver or prawns",
      "Stir-fry the rice with the vegetables in batches",
    ],
  },
  moi_moi: {
    label: "Moi moi",
    steps: [
      "Soak the beans",
      "Peel the soaked beans",
      "Blend the beans with peppers and onion",
      "Mix in oil, stock, seasoning, eggs or fish",
      "Fill the leaves or tins",
      "Steam the moi moi",
      "Rest the moi moi",
    ],
    holdNote: "You can soak the beans the night before.",
  },
  chicken_nigerian: {
    label: "Chicken",
    steps: [
      "Season and marinate",
      "Boil with onion and seasoning",
      "Fry or grill until golden",
    ],
    holdNote: "Marinating overnight is better.",
    safety: "Chicken is safe at 74°C in the thickest part.",
  },
  turkey_nigerian: {
    label: "Nigerian turkey",
    steps: [
      "Marinate the turkey overnight",
      "Boil the turkey",
      "Grill or fry the turkey",
    ],
    safety: "Turkey is safe at 74°C in the thickest part.",
  },
  beef_stew: {
    label: "Beef stew",
    steps: [
      "Boil the beef with onion and seasoning",
      "Fry the pepper base until the oil floats",
      "Combine the beef and pepper base, then simmer",
    ],
  },
  dodo: {
    label: "Dodo",
    steps: [
      "Peel and slice the plantains",
      "Fry the plantains",
    ],
    holdNote: "Serve hot.",
  },
  nigerian_salad: {
    label: "Nigerian salad",
    steps: [
      "Chop and shred the vegetables",
      "Chill the salad",
      "Dress just before serving",
    ],
  },
  coleslaw: {
    label: "Coleslaw",
    steps: [
      "Chop and shred the vegetables",
      "Chill the coleslaw",
      "Dress just before serving",
    ],
  },
  egusi_soup: {
    label: "Egusi soup",
    steps: [
      "Boil the meat and stockfish",
      "Fry the ground egusi",
      "Simmer the soup",
      "Add the leaves",
    ],
  },
  pepper_soup_goat: {
    label: "Goat pepper soup",
    steps: [
      "Boil the goat meat with pepper soup spice",
      "Add spice and scent leaves",
    ],
  },
  puff_puff: {
    label: "Puff puff",
    steps: [
      "Mix the batter",
      "Let the batter rise",
      "Fry the puff puff",
    ],
  },
  chapman: {
    label: "Chapman",
    steps: [
      "Mix the Chapman",
      "Chill the Chapman",
    ],
  },
  zobo: {
    label: "Zobo",
    steps: [
      "Boil the zobo",
      "Steep and cool",
      "Strain and chill",
    ],
    holdNote: "You can make the zobo the day before.",
  },
  roast_turkey: {
    label: "Roast turkey",
    steps: [
      "Take the turkey out of the fridge",
      "Preheat the oven to 165°C / 325°F",
      "Roast the unstuffed turkey",
      "Baste or check the turkey",
      "Check that the thickest part of the thigh reads 74°C / 165°F",
      "Rest under foil. Carve just before serving.",
      "Thaw the turkey in the fridge",
    ],
    safety: "Turkey is safe at 74°C in the thickest part.",
  },
  roast_chicken: {
    label: "Roast chicken",
    steps: [
      "Roast the chicken at 190°C / 375°F",
      "Rest the chicken",
    ],
    safety: "Chicken is safe at 74°C in the thickest part.",
  },
  roast_potatoes: {
    label: "Roast potatoes",
    steps: [
      "Peel and cut the potatoes",
      "Parboil the potatoes",
      "Drain and rough up the potatoes",
      "Roast at 220°C / 425°F",
    ],
  },
  baked_mac: {
    label: "Mac and cheese",
    steps: ["Bake the assembled mac and cheese at 180°C"],
  },
  mashed_potatoes: {
    label: "Mashed potatoes",
    steps: [
      "Peel the potatoes",
      "Boil the potatoes",
      "Mash with butter and milk",
    ],
  },
  gravy: {
    label: "Gravy",
    steps: [
      "Make gravy from the drippings",
    ],
  },
  brussels_sprouts: {
    label: "Brussels sprouts",
    steps: [
      "Trim the sprouts",
      "Roast the sprouts",
    ],
  },
} as const;

export const plannerCopy = {
  twoRicePots: "Use two pots for the rice.",
  activeCollision: "(two things at once here, a helper would help)",
  ovenCollision: "Two dishes need the oven at different temperatures at the same time.",
  thawTooSoon: "There isn't enough time to thaw the turkey in the fridge. Check cold-water thawing guidance or choose a different plan.",
  estimate: "(my estimate)",
} as const;

export const ovenCopy = {
  heading: "Oven timeline",
  practiceLabel: "Try a dinner in the oven planner",
  sample: "roast turkey 6kg, roast potatoes, ready-to-bake mac and cheese, eat at 7 PM",
  submit: "Build practice plan",
  sampleClock: "This practice uses 9:00 AM on Christmas Day in Lagos.",
  back: "Back to web practice",
  invalid: "Type a dish Cue knows and a dinner time, like “roast turkey and roast potatoes, eat at 7 PM”.",
  noOven: "This plan has no oven timeline.",
  preview: "Sample text from Cue",
  original: "Original oven times. The oven clash is still open.",
  fix: { "second-oven-or-stovetop": "Use a second oven or swap an oven side for a stovetop dish." },
  clash: (dishes: string) => `Oven clash for ${dishes}. The original times are still shown.`,
  change: (time: string, temp: number, dishes: string) => `At ${time}, set the oven to ${temp}°C for ${dishes.toLowerCase()}.`,
  hold: (dishes: string) => `Keep ${dishes} hot at 60°C / 140°F or above until dinner.`,
  range: (from: string, to: string, temp: number, dishes: string) => `${from}–${to} · ${temp}°C · ${dishes}`,
};

export type ClockStyle = "12h" | "24h";

export function formatClock(time: DateTime, style: ClockStyle, compact = false): string {
  return time.setLocale("en").toFormat(style === "24h" ? "HH:mm" : compact ? "h:mm" : "h:mm a");
}

export const copy = {
  greeting: `Hi, I'm ${BRAND.name} 🎄 I'll get your Christmas dinner on the table on time.

Tell me what you're cooking and when you want to eat. Like:
"jollof for 20, chicken, moi moi, dodo. eat at 7"

Want to see how it works first? Text DEMO for a 5-minute practice run.`,
  askCity: "Quick one so the times are right: which city are you cooking in?",
  unknownCity: "I couldn't get the time zone from that. Reply with your city and country.",
  askTime: "What time do you want to eat? Reply with a time, like 7 PM.",
  askMenu: "Tell me what you're cooking and when you want to eat.",
  unknownMenu: "I couldn't make a plan from that. Try listing your dishes and when you want to eat.",
  confirm: (first: string) => `You're on. First text at ${first}.\nReply DONE after each step, LATE 15 if you fall behind, or NEXT anytime.`,
  doneNext: (time: string, dish: string, step: string) => `✅ Nice. Next at ${time}: ${dish}, ${step}.`,
  doneAhead: (dish: string, step: string) => `✅ You're ahead. You can start the next one now: ${dish}, ${step}.`,
  doneLast: (time: string) => `✅ Nice. Dinner is at ${time}.`,
  passiveStarted: "Got it, you've started that step.",
  beansSoaking: "Got it, the beans are soaking.",
  afterBeanSoak: (time: string) => `Next at ${time}: peel them.`,
  late: (minutes: number, eat: string) => `Moved everything back ${minutes} min. Dinner is now ${eat}.`,
  next: (time: string, dish: string, step: string) => `Next at ${time}: ${dish}, ${step}.`,
  nextEat: (time: string) => `Next at ${time}: Eat!`,
  noPlan: "Send me a menu and when you want to eat to get started.",
  noStep: "There's no step to mark done yet. Reply NEXT to see what’s coming.",
  skipped: (dish: string) => `Skipped ${dish}.`,
  notInPlan: "I couldn't find that dish in this dinner. Reply PLAN to see what's left.",
  stop: "Stopped. No more texts for this dinner. Text me a new menu anytime.",
  deleted: "Done. I've deleted everything about you.",
  help: "Send your menu and eat time, then OK to start. Try DEMO or PRACTICE. During dinner, send DONE, NEXT, PLAN, LATE 15, SKIP followed by a dish, or STOP. Text HELPER to invite someone or HELPERS to see who has each dish. Text DELETE to erase your data.",
  offTopic: "I only do dinner timing, but I'm good at it. Send me a menu.",
  doneInstruction: "Reply DONE when finished",
  passiveDoneInstruction: "Reply DONE when you've started this step",
  mixedDoneInstruction: "Reply DONE after starting a wait or finishing an active step",
  nudge: "Still with me? Reply LATE 15 if you need more time.",
  practiceDone: "Practice done. That's how Christmas Day will feel.\nSend me your real menu when you're ready, or DEMO to run it again.",
  practiceSample: "jollof rice for 10, chicken, dodo, coleslaw, eat in 3 hours",
  practiceHeader: (speed: number) => `[Practice · 1 min = ${speed} min of cooking]`,
  dinnerDone: (time: string, count: number, includePhotoLine: boolean) =>
    `${time}. Time to eat 🎉 Merry Christmas!\n${count} steps, on time.${includePhotoLine ? " Reply with a photo of the table if you want, I'd love to see it." : ""}`,
  afterPhoto: "That looks amazing.",
  catchUp: (body: string) => `Sorry, I was offline for a bit. You should now be on: ${body}`,
} as const;

export function stepPhrase(step: ScheduledStep): string {
  const text = step.text.replace(/[.!?]+$/, "");
  return text[0]?.toLowerCase() + text.slice(1);
}

function describeGroup(steps: ScheduledStep[]): string {
  const first = steps[0]!;
  const instruction = steps.map(stepPhrase).join(", then ");
  const duration = steps.reduce((total, step) => total + step.durationMin, 0);
  const warning = steps.some((step) => step.conflict) ? ` ${plannerCopy.activeCollision}` : "";
  return `${first.dishLabel}: ${instruction} (${duration} min)${warning}`;
}

export function stepMessage(batch: StepBatch, style: ClockStyle, practiceSpeed?: number): string {
  const steps = groupConsecutiveSteps(batch.steps);
  const first = batch.steps[0]!;
  const time = formatClock(first.startsAt, style);
  const prefix = practiceSpeed ? `${copy.practiceHeader(practiceSpeed)}\nPlan time ` : "";
  if (steps.length === 1) return `${prefix}${time} · ${describeGroup(steps[0]!)}`;
  const sameTime = steps.every(([step]) => step!.startsAt.toMillis() === first.startsAt.toMillis());
  const items = steps.map((group) => {
    const clock = sameTime ? "" : `${formatClock(group[0]!.startsAt, style, true)} `;
    return `· ${clock}${describeGroup(group)}`;
  });
  const helper = sameTime && batch.steps.some((step) => step.dishKey === "moi_moi")
    ? ["Two at once. If someone's helping, hand them the moi moi."]
    : [];
  return [`${prefix}${time}`, ...items, ...helper].join("\n");
}

function planRow(step: ScheduledStep, style: ClockStyle): string {
  const warning = step.conflict ? ` ${plannerCopy.activeCollision}` : "";
  return `${formatClock(step.startsAt, style, true)} ${step.dishLabel}: ${stepPhrase(step)}${warning}`;
}

export function planReply(plan: Schedule, style: ClockStyle, city?: string): string {
  const eat = formatClock(plan.eatAt, style);
  const start = formatClock(plan.startsAt, style);
  const night = new Set(plan.overnightSteps.map(({ id }) => id));
  const daytime = plan.steps.filter(({ id }) => !night.has(id));
  const rows = daytime.map((step) => planRow(step, style));
  if (rows.length + 1 > 10) rows.splice(8, rows.length - 8, `...and ${daytime.length - 8} more`);
  const servings = plan.dishes.map((dish) => `${dish.label} (${dish.servings})${dish.estimated ? ` ${plannerCopy.estimate}` : ""}`);
  const assumptions = [
    ...(plan.dishes.some((dish) => dish.assumedServings) ? ["8 servings where you didn’t give a count"] : []),
    ...plan.dishes.flatMap((dish) => dish.assumedWeight
      ? [`a ${dish.assumedWeight.value} ${dish.assumedWeight.unit} ${dish.label.toLowerCase()}`]
      : []),
  ];
  const notes = plan.dishes.flatMap((dish) => {
    if (dish.key === "moi_moi") {
      const soak = plan.steps.find((step) => step.dishId === dish.id && step.seq === 1);
      if (soak?.startsAt.hasSame(plan.eatAt, "day") && dish.holdNote) return [dish.holdNote];
    }
    return [];
  });
  return [
    plan.tooSoon ? `The earliest dinner can be ready is ${eat}.` : `Here's your plan for ${eat} 🍽️`,
    ...(city ? [`Times are for ${city}.`] : []),
    "",
    ...(plan.overnightSteps.length ? ["Tonight:", ...plan.overnightSteps.map((step) => planRow(step, style)), ""] : []),
    `Start at ${start}.`,
    ...rows,
    `${formatClock(plan.eatAt, style, true)} Eat!`,
    "",
    `Servings: ${servings.join(", ")}.`,
    ...(assumptions.length ? [`I assumed ${assumptions.join(" and ")}. Reply to change.`] : []),
    ...new Set(notes),
    ...new Set(plan.dishes.flatMap((dish) => dish.safety ? [dish.safety] : [])),
    ...plan.warnings.filter((warning) => warning !== "activeCollision" && !(warning === "ovenCollision" && plan.oven))
      .map((warning) => plannerCopy[warning]),
    ...ovenNotes(plan, style),
    "",
    `${plan.steps.length} steps. I'll text each one when it's due.`,
    plan.tooSoon ? "Reply OK to move dinner to this time, or name a new time." : "Reply OK to start, or tell me what to change.",
  ].join("\n");
}

function ovenNotes(plan: Schedule, style: ClockStyle): string[] {
  if (!plan.oven) return [];
  if (plan.oven.unresolved.length) {
    const affected = [...new Set(plan.oven.unresolved.flatMap(({ dishKeys }) => dishKeys))];
    return [ovenCopy.clash(affected.join(" and ")), ovenCopy.fix[plan.oven.unresolved[0]!.suggestedFix]];
  }
  const heat = plan.oven.notes.flatMap((note) => note.kind === "temperature"
    ? [ovenCopy.change(formatClock(plan.eatAt.plus({ minutes: note.at }), style), note.tempC, note.dishKeys.join(" and "))]
    : []);
  const moved = plan.oven.notes.flatMap((note) => note.kind === "moved" ? [note.dishKey.toLowerCase()] : []);
  return [...(heat.length ? [heat.join(" ")] : []), ...(moved.length ? [ovenCopy.hold(moved.join(" and "))] : [])];
}

export function remainingPlan(steps: ScheduledStep[], style: ClockStyle): string {
  const rows = steps.slice(0, 12).map((step) => planRow(step, style));
  if (steps.length > 12) rows.splice(11, 1, `...and ${steps.length - 11} more`);
  return rows.join("\n");
}
