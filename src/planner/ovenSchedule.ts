import type { DateTime } from "luxon";
import { buildOvenTimeline, ovenPlan } from "./ovenPlan.ts";
import type { Dish, OvenNote, OvenStep, OvenUnresolved } from "./ovenPlan.ts";
import { overnightSteps, reminderTime } from "./schedule.ts";
import type { Schedule, ScheduledStep } from "./schedule.ts";

const oven = { slots: 2, heatUpMinPer10C: 2, coolDownMinPer10C: 4 } as const;
const holdMinutes = new Map([["roast_turkey", 55], ["baked_mac", 60]]);

function stepEnd(step: ScheduledStep): DateTime {
  return step.startsAt.plus({ minutes: step.durationMin });
}

function cookConflicts(steps: ScheduledStep[]): Set<string> {
  const byId = new Map(steps.map((step) => [step.id, step]));
  const active = steps.filter((step) => step.kind === "active" || (step.kind === "check"
    && !step.dependsOn.some((id) => {
      const previous = byId.get(id);
      return previous?.kind === "passive" && stepEnd(previous) > step.startsAt;
    })));
  return new Set(active.flatMap((step, index) => active.slice(index + 1)
    .filter((other) => step.dishId !== other.dishId && step.startsAt < stepEnd(other) && other.startsAt < stepEnd(step))
    .map((other) => [step.id, other.id].sort().join(":"))));
}

export function withOvenPlan(schedule: Schedule, now: DateTime, optimize = ovenPlan): Schedule {
  const input: OvenStep[] = schedule.steps.flatMap((step) => step.ovenC === undefined ? [] : [{
    id: step.id, dishKey: step.dishId, label: step.text, kind: step.kind,
    start: step.startsAt.diff(schedule.eatAt, "minutes").minutes,
    duration: step.durationMin, oven: { tempC: step.ovenC, slots: ["roast_turkey", "roast_chicken"].includes(step.dishKey) ? 2 : 1 },
  }]);
  const ovenDishes = new Set(input.map(({ dishKey }) => dishKey));
  if (ovenDishes.size < 2) return schedule;

  try {
    const dishes: Dish[] = schedule.dishes.filter(({ id }) => ovenDishes.has(id)).map(({ id, key }) => {
      const maxHoldWarm = holdMinutes.get(key) ?? 0;
      return {
        dishKey: id, finishBeforeEat: Math.max(...input.filter((step) => step.dishKey === id).map((step) => step.start + step.duration)),
        canHoldWarm: maxHoldWarm > 0, maxHoldWarm,
      };
    });
    const labels = new Map(schedule.dishes.map(({ id, label }) => [id, label]));
    const name = (key: string) => labels.get(key) ?? key;
    const timeline = (entries: ReturnType<typeof buildOvenTimeline>) => entries.map((entry) =>
      ({ ...entry, dishKeys: entry.dishKeys.map(name) }));
    const keepOriginal = (clashes: OvenUnresolved[]): Schedule => ({
      ...schedule, oven: {
        ovenTimeline: timeline(buildOvenTimeline(input)), notes: [],
        unresolved: clashes.map((clash) => ({ ...clash, dishKeys: clash.dishKeys.map(name) })),
      },
    });
    const result = optimize(input, dishes, oven);
    if (result.unresolved.length) return keepOriginal(result.unresolved);

    const shifts = new Map<string, number>();
    for (const base of input) {
      const planned = result.steps.find(({ id }) => id === base.id);
      const shift = planned ? planned.start - base.start : NaN;
      if (!Number.isFinite(shift) || planned?.duration !== base.duration
        || (shifts.has(base.dishKey) && shifts.get(base.dishKey) !== shift)) return schedule;
      shifts.set(base.dishKey, shift);
    }
    const moved = schedule.steps.map((step) => {
      const shift = shifts.get(step.dishId);
      if (!shift) return step;
      const startsAt = step.startsAt.plus({ minutes: shift });
      return { ...step, startsAt, remindAt: reminderTime(startsAt, schedule.quietHours) };
    }).sort((a, b) => a.startsAt.toMillis() - b.startsAt.toMillis() || a.seq - b.seq);
    const originalClashes = cookConflicts(schedule.steps);
    if (moved.some((step) => shifts.get(step.dishId) && (step.startsAt < now.plus({ minutes: 5 }) || step.remindAt < now))
      || [...cookConflicts(moved)].some((clash) => !originalClashes.has(clash))) {
      return keepOriginal([{ dishKeys: [...ovenDishes], suggestedFix: "second-oven-or-stovetop" }]);
    }

    const notes: OvenNote[] = result.notes.map((note) => note.kind === "moved"
      ? { ...note, dishKey: name(note.dishKey) }
      : { ...note, dishKeys: note.dishKeys.map(name) });
    return {
      ...schedule, steps: moved, startsAt: moved[0]?.startsAt ?? schedule.eatAt,
      overnightSteps: overnightSteps(moved, schedule.eatAt),
      warnings: schedule.warnings.filter((warning) => warning !== "ovenCollision"),
      oven: { ovenTimeline: timeline(result.ovenTimeline), notes, unresolved: [] },
    };
  } catch {
    return schedule;
  }
}
