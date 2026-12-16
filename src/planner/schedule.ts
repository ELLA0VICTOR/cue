import type { DateTime } from "luxon";
import { dishes, isDishKey } from "./dishes.ts";
import type { DishStep, DishWeight, StepKind } from "./dishes.ts";
import { readDishWeight } from "./parseMenu.ts";
import type { MenuItem, ParsedMenu } from "./parseMenu.ts";
import type { OvenPlanResult } from "./ovenPlan.ts";

export type StepStatus = "pending" | "sent" | "done" | "skipped";

export interface ScheduledStep {
  id: string;
  dishId: string;
  dishKey: string;
  dishLabel: string;
  seq: number;
  text: string;
  startsAt: DateTime;
  remindAt: DateTime;
  durationMin: number;
  kind: StepKind;
  status: StepStatus;
  passiveStartedAt?: DateTime;
  dependsOn: string[];
  rideAlong: boolean;
  practiceSecondary?: boolean;
  batchCount: number;
  ovenC?: number;
  conflict?: boolean;
}

export interface ScheduledDish {
  assigneeUserId?: string;
  id: string;
  key: string;
  label: string;
  servings: number;
  assumedServings: boolean;
  assumedWeight?: DishWeight;
  estimated: boolean;
  holdNote?: string;
  safety?: string;
}

export type ScheduleWarning = "twoRicePots" | "activeCollision" | "ovenCollision" | "thawTooSoon";

export interface Schedule {
  requestedEatAt: DateTime;
  eatAt: DateTime;
  startsAt: DateTime;
  tooSoon: boolean;
  quietHours: boolean;
  dishes: ScheduledDish[];
  steps: ScheduledStep[];
  overnightSteps: ScheduledStep[];
  warnings: ScheduleWarning[];
  oven?: Pick<OvenPlanResult, "ovenTimeline" | "notes" | "unresolved">;
}

export type ScheduleBuilder = (
  menu: ParsedMenu, eatAt: DateTime, now: DateTime, options: { quietHours: boolean },
) => Schedule | Promise<Schedule>;

interface PreparedStep extends DishStep {
  durationMin: number;
  batchCount: number;
}

interface PreparedDish extends ScheduledDish {
  steps: PreparedStep[];
  finishBeforeEatMin: number;
  thawMinutes: number;
}

interface TimelineStep extends Omit<ScheduledStep, "remindAt"> {
  checkOf?: string;
}

interface DishTimeline {
  dish: PreparedDish;
  steps: TimelineStep[];
}

const kgPerPound = 0.45359237;

function prepareDish(item: MenuItem, index: number, defaultServings: number | null): PreparedDish {
  const library = isDishKey(item.dishKey) ? dishes[item.dishKey] : undefined;
  const key = library?.key ?? `custom:${item.label.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "")}`;
  const servings = item.servings ?? defaultServings ?? 8;
  const notes = item.notes ?? "";
  const weight = readDishWeight(notes) ?? readDishWeight(item.label);
  const assumedWeight = weight ? undefined : library?.defaultWeight;
  const cookWeight = weight ?? assumedWeight;
  const thaw = library?.fridgeThaw;
  const thawMinutes = thaw && cookWeight && /\bfrozen\b/i.test(notes) && !/\b(?:not frozen|already thawed)\b/i.test(notes)
    ? Math.ceil((cookWeight.unit === "kg" ? cookWeight.value : cookWeight.value * kgPerPound) / thaw.kgPerDay * 1440)
    : 0;
  const description = `${item.label} ${notes}`;
  const allSteps: readonly DishStep[] = library?.steps ?? item.custom?.steps ?? [];
  const recipe = allSteps.filter((step) => !step.omitIf?.test(description));
  if (thaw && thawMinutes) {
    recipe.unshift({ text: thaw.text, kind: "passive", minutes: thawMinutes });
  }

  const steps = recipe.map((step): PreparedStep => {
    const scale = step.scale;
    const timing = step.weightTiming;
    let minutes = step.variant?.when.test(description) ? step.variant.minutes : step.minutes;
    if (timing && cookWeight) {
      const perUnit = cookWeight.unit === "lb" ? timing.minutesPerPound : timing.minutesPerKg ?? timing.minutesPerPound / kgPerPound;
      minutes = Math.ceil(cookWeight.value * perUnit + (timing.extraMinutes ?? 0));
    }
    const batchCount = scale && "batchSize" in scale
      ? Math.ceil(servings / (scale.batchSize * (scale.servingsPerUnit ?? 1)))
      : 1;
    const scalingServings = key === "jollof_rice" ? Math.min(servings, 40) : servings;
    const extraMinutes = scale && "extraPerTen" in scale
      ? Math.max(0, Math.ceil((scalingServings - 10) / 10)) * scale.extraPerTen
      : 0;
    return { ...step, batchCount, durationMin: minutes * batchCount + extraMinutes };
  });
  return {
    id: `dish-${index + 1}`, key, label: library?.label ?? item.label, servings,
    assumedServings: item.servings === null && defaultServings === null,
    assumedWeight, estimated: !library, holdNote: library?.holdNote, safety: library?.safety,
    steps, finishBeforeEatMin: library?.finishBeforeEatMin ?? item.custom?.finishBeforeEatMin ?? 0,
    thawMinutes,
  };
}

function checkOffsets(checkAt: DishStep["checkAt"], minutes: number): number[] {
  if (checkAt === "hourly") {
    return Array.from({ length: Math.max(0, Math.ceil(minutes / 60) - 1) }, (_, index) => (index + 1) * 60);
  }
  return [Math.floor(minutes / 2)];
}

function scheduleDish(dish: PreparedDish, eatAt: DateTime): DishTimeline {
  let cursor = eatAt.minus({ minutes: dish.finishBeforeEatMin });
  const baseStep = (step: PreparedStep): TimelineStep => ({
    id: "", dishId: dish.id, dishKey: dish.key, dishLabel: dish.label, seq: 0,
    text: step.text, startsAt: cursor, durationMin: step.durationMin, kind: step.kind,
    status: "pending", dependsOn: [], rideAlong: step.rideAlong ?? false,
    practiceSecondary: step.practiceSecondary,
    batchCount: step.batchCount, ovenC: step.ovenC,
  });

  const attachedChecks = new Map<number, PreparedStep[]>();
  const embedded = new Set<number>();
  for (const [index, step] of dish.steps.entries()) {
    if (step.kind !== "check" || step.checkAt === "end") continue;
    let previous = index - 1;
    while (dish.steps[previous]?.kind === "check") previous--;
    if (dish.steps[previous]?.kind === "passive") {
      attachedChecks.set(previous, [...(attachedChecks.get(previous) ?? []), step]);
      embedded.add(index);
    }
  }

  const groups: TimelineStep[][] = [];
  for (let index = dish.steps.length - 1; index >= 0; index--) {
    const step = dish.steps[index]!;
    if (embedded.has(index)) continue;
    cursor = cursor.minus({ minutes: step.durationMin });
    const main = { ...baseStep(step), id: `${dish.id}:${index + 1}` };
    const checks = (attachedChecks.get(index) ?? []).flatMap((check, checkIndex) =>
      checkOffsets(check.checkAt, main.durationMin).map((offset, occurrence) => ({
        ...baseStep(check), id: `${main.id}:check-${checkIndex + 1}-${occurrence + 1}`,
        startsAt: cursor.plus({ minutes: offset }), checkOf: main.id,
      })),
    ).sort(byStart);
    groups.unshift([main, ...checks]);
  }

  const steps = groups.flat();
  for (const [index, step] of steps.entries()) {
    const previous = steps[index - 1];
    step.seq = index + 1;
    step.dependsOn = step.checkOf ? [step.checkOf] : previous ? [previous.id] : [];
  }
  return { dish, steps };
}

function byStart(a: TimelineStep, b: TimelineStep): number {
  return a.startsAt.toMillis() - b.startsAt.toMillis();
}

function endAt(step: TimelineStep): DateTime {
  return step.startsAt.plus({ minutes: step.durationMin });
}

function overlaps(a: TimelineStep, b: TimelineStep): boolean {
  return a.startsAt < endAt(b) && b.startsAt < endAt(a);
}

function occupiesCook(step: TimelineStep): boolean {
  return step.kind === "active" || (step.kind === "check" && !step.checkOf);
}

function availableShift(active: TimelineStep[], reserved: TimelineStep[]): number {
  let shift = 0;
  // Jump past the current conflicts, then look again at the entire dish chain.
  // Moving a single step can leave the next step waiting on the counter.
  for (;;) {
    let extra = 0;
    for (const step of active) {
      const start = step.startsAt.toMillis() - shift;
      const end = endAt(step).toMillis() - shift;
      for (const other of reserved) {
        if (start < endAt(other).toMillis() && other.startsAt.toMillis() < end) {
          extra = Math.max(extra, end - other.startsAt.toMillis());
        }
      }
    }
    if (extra === 0) return shift;
    shift += extra;
  }
}

function shiftEarlier(steps: TimelineStep[], by: number): void {
  if (by > 0) {
    for (const step of steps) step.startsAt = step.startsAt.minus(by);
  }
}

function resolveActiveCollisions(dishes: PreparedDish[], eatAt: DateTime): TimelineStep[] {
  const hasTurkey = dishes.some((dish) => dish.key === "roast_turkey");
  const priority = (dish: PreparedDish) => dish.key === "dodo" ? 0 : hasTurkey && dish.key === "gravy" ? 2 : 1;
  const orders: ((a: DishTimeline, b: DishTimeline) => number)[] = [
    (a, b) => a.dish.finishBeforeEatMin - b.dish.finishBeforeEatMin,
    (a, b) => (b.steps.findLast(occupiesCook)?.startsAt.toMillis() ?? 0)
      - (a.steps.findLast(occupiesCook)?.startsAt.toMillis() ?? 0),
    (a, b) => a.steps[0]!.startsAt.toMillis() - b.steps[0]!.startsAt.toMillis(),
  ];
  let best: { steps: TimelineStep[]; conflicts: number; longestHold: number; totalHold: number } | undefined;

  for (const order of orders) {
    const timelines = dishes.map((dish) => scheduleDish(dish, eatAt)).filter(({ steps }) => steps.length);
    timelines.sort((a, b) => priority(a.dish) - priority(b.dish) || order(a, b));
    const turkeyRest = timelines.find(({ dish }) => dish.key === "roast_turkey")?.steps.at(-1);
    const reserved: TimelineStep[] = [];
    let totalHold = 0;
    let longestHold = 0;
    for (const { dish, steps } of timelines) {
      const active = steps.filter(occupiesCook);
      const gravyRest = dish.key === "gravy" ? turkeyRest : undefined;
      const restOffset = gravyRest
        ? Math.max(0, endAt(steps.at(-1)!).toMillis() - endAt(gravyRest).toMillis())
        : 0;
      shiftEarlier(steps, restOffset);
      let shift = availableShift(active, reserved);
      if (gravyRest && steps[0]!.startsAt.minus(shift) < gravyRest.startsAt) shift = 0;
      shiftEarlier(steps, shift);
      reserved.push(...active);
      totalHold += restOffset + shift;
      longestHold = Math.max(longestHold, restOffset + shift);
    }
    for (const step of reserved) {
      if (reserved.some((other) => other.dishId !== step.dishId && overlaps(step, other))) {
        step.conflict = true;
      }
    }
    const conflicts = reserved.filter((step) => step.conflict).length;
    if (!best || conflicts < best.conflicts
      || (conflicts === best.conflicts && (longestHold < best.longestHold
        || (longestHold === best.longestHold && totalHold < best.totalHold)))) {
      best = { steps: timelines.flatMap(({ steps }) => steps), conflicts, longestHold, totalHold };
    }
  }
  return best?.steps.sort(byStart) ?? [];
}

export function reminderTime(startsAt: DateTime, quietHours: boolean): DateTime {
  if (!quietHours || (startsAt.hour >= 6 && startsAt.hour < 23)) return startsAt;
  const evening = startsAt.hour < 6 ? startsAt.minus({ days: 1 }) : startsAt;
  return evening.set({ hour: 22, minute: 30, second: 0, millisecond: 0 });
}

function roundUpFive(time: DateTime): DateTime {
  const minute = time.startOf("minute");
  const remainder = minute.minute % 5;
  if (remainder === 0 && time.toMillis() === minute.toMillis()) return minute;
  return minute.plus({ minutes: 5 - remainder });
}

function minutesUntilAvailable(steps: TimelineStep[], now: DateTime, quietHours: boolean): number {
  const cutoff = now.plus({ minutes: 5 });
  const earliest = steps[0];
  if (!earliest) return 0;

  const startDelay = cutoff.diff(earliest.startsAt, "minutes").minutes;
  if (startDelay > 0) return startDelay;
  return Math.max(0, ...steps.filter((step) => reminderTime(step.startsAt, quietHours) < now)
    .map(({ startsAt }) => {
      const morning = startsAt.hour >= 23 ? startsAt.plus({ days: 1 }) : startsAt;
      return morning.set({ hour: 6, minute: 0, second: 0, millisecond: 0 }).diff(startsAt, "minutes").minutes;
    }));
}

export function overnightSteps(steps: ScheduledStep[], eatAt: DateTime): ScheduledStep[] {
  return steps.filter((step) => step.status !== "skipped" && eatAt.diff(step.startsAt, "hours").hours > 10);
}

export function scheduleMenu(
  menu: ParsedMenu, requestedEatAt: DateTime, now: DateTime, { quietHours = true } = {},
): Schedule {
  const prepared = menu.items.map((item, index) => prepareDish(item, index, menu.defaultServings));
  const build = (eatAt: DateTime) => resolveActiveCollisions(prepared, eatAt);
  const warnings = new Set<ScheduleWarning>();
  let eatAt = requestedEatAt;
  let timeline = build(eatAt);
  if (timeline.some((step) => step.seq === 1 && step.startsAt < now
    && prepared.some((dish) => dish.id === step.dishId && dish.thawMinutes > 0))) {
    warnings.add("thawTooSoon");
  }

  let delay = minutesUntilAvailable(timeline, now, quietHours);
  while (delay > 0) {
    eatAt = roundUpFive(eatAt.plus({ minutes: delay }));
    timeline = build(eatAt);
    delay = minutesUntilAvailable(timeline, now, quietHours);
  }
  if (prepared.some((dish) => dish.key === "jollof_rice" && dish.servings > 40)) warnings.add("twoRicePots");
  if (timeline.some((step) => step.conflict)) warnings.add("activeCollision");
  const oven = timeline.filter((step) => step.ovenC !== undefined);
  if (oven.some((step) => oven.some((other) =>
    step.ovenC !== other.ovenC && overlaps(step, other),
  ))) warnings.add("ovenCollision");

  const steps = timeline.map(({ checkOf: _checkOf, ...step }) => ({
    ...step, remindAt: reminderTime(step.startsAt, quietHours),
  }));
  const resultDishes = prepared.map(({ steps: _steps, finishBeforeEatMin: _finish, thawMinutes: _thaw, ...dish }) => dish);
  return {
    requestedEatAt, eatAt, startsAt: steps[0]?.startsAt ?? eatAt,
    tooSoon: eatAt > requestedEatAt, quietHours, dishes: resultDishes, steps,
    overnightSteps: overnightSteps(steps, eatAt), warnings: [...warnings],
  };
}
