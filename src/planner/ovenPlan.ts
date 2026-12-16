export type OvenStepKind = "active" | "passive" | "check";

export interface OvenStep {
  id: string;
  dishKey: string;
  label: string;
  start: number;
  duration: number;
  kind: OvenStepKind;
  oven?: { tempC: number; slots: number };
}

export interface Dish {
  dishKey: string;
  finishBeforeEat: number;
  maxHoldWarm: number;
  canHoldWarm: boolean;
}

export interface OvenConfig {
  slots: 2;
  heatUpMinPer10C: 2;
  coolDownMinPer10C: 4;
}

export interface OvenTimelineEntry {
  from: number;
  to: number;
  tempC: number;
  dishKeys: string[];
}

export interface OvenUnresolved {
  dishKeys: string[];
  reason: string;
  suggestedFix: string;
}

export interface OvenPlanResult {
  steps: OvenStep[];
  ovenTimeline: OvenTimelineEntry[];
  notes: string[];
  unresolved: OvenUnresolved[];
}

type PlacedStep = OvenStep & { originalStart: number };

const EPSILON = 1e-9;


function chainFor(steps: OvenStep[], dishKey: string): OvenStep[] {
  return steps
    .filter((step) => step.dishKey === dishKey && step.oven !== undefined)
    .sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
}

function shiftedChain(chain: OvenStep[], shift: number): PlacedStep[] {
  return chain.map((step) => ({ ...step, start: step.start + shift, originalStart: step.start }));
}

function overlaps(a: PlacedStep, b: PlacedStep, slots: number): boolean {
  if (!a.oven || !b.oven) return false;
  if (a.start >= b.start + b.duration - EPSILON || b.start >= a.start + a.duration - EPSILON) return false;
  return a.oven.slots + b.oven.slots > slots;
}

function chainFits(chain: PlacedStep[], placed: PlacedStep[], oven: OvenConfig): boolean {
  for (let i = 1; i < chain.length; i += 1) {
    const previous = chain[i - 1];
    const current = chain[i];
    const originalGap = current.originalStart - (previous.originalStart + previous.duration);
    if (current.start < previous.start + previous.duration + originalGap - EPSILON) return false;
  }
  for (const candidate of chain) {
    for (const existing of placed) if (overlaps(candidate, existing, oven.slots)) return false;
  }
  return true;
}

function byStart(a: PlacedStep, b: PlacedStep): number {
  return a.start - b.start || a.dishKey.localeCompare(b.dishKey) || a.id.localeCompare(b.id);
}

function buildTimeline(placed: PlacedStep[]): OvenTimelineEntry[] {
  const sorted = [...placed].sort(byStart);
  const entries: OvenTimelineEntry[] = [];
  for (const step of sorted) {
    const last = entries[entries.length - 1];
    if (last && last.tempC === step.oven!.tempC && Math.abs(last.to - step.start) < EPSILON) {
      last.to = Math.max(last.to, step.start + step.duration);
      if (!last.dishKeys.includes(step.dishKey)) last.dishKeys.push(step.dishKey);
    } else {
      entries.push({ from: step.start, to: step.start + step.duration, tempC: step.oven!.tempC, dishKeys: [step.dishKey] });
    }
  }
  return entries.map((entry) => ({ ...entry, dishKeys: [...entry.dishKeys].sort() }));
}

/** Plans oven use without mutating the caller's steps, dishes, or oven config. */
export function ovenPlan(inputSteps: OvenStep[], dishes: Dish[], oven: OvenConfig): OvenPlanResult {
  const steps = inputSteps.map((step) => {
    const copy: OvenStep = { ...step };
    if (step.oven) copy.oven = { ...step.oven };
    return copy;
  });
  const ovenDishKeys = [...new Set(steps.filter((step) => step.oven).map((step) => step.dishKey))].sort();
  if (ovenDishKeys.length === 0) return { steps, ovenTimeline: [], notes: [], unresolved: [] };

  const dishByKey = new Map(dishes.map((dish) => [dish.dishKey, dish]));
  const placed: PlacedStep[] = [];
  const unresolved: OvenUnresolved[] = [];
  const notes: string[] = [];

  // Stable ordering makes the planner deterministic and gives earlier source order priority.
  const keys = ovenDishKeys.sort((a, b) => {
    const aStart = chainFor(steps, a)[0]?.start ?? 0;
    const bStart = chainFor(steps, b)[0]?.start ?? 0;
    return aStart - bStart || a.localeCompare(b);
  });

  for (const dishKey of keys) {
    const chain = chainFor(steps, dishKey);
    const dish = dishByKey.get(dishKey) ?? { dishKey, finishBeforeEat: 0, maxHoldWarm: 0, canHoldWarm: false };
    const maxEarlier = dish.canHoldWarm ? Math.max(0, dish.maxHoldWarm) : 0;
    const candidates: number[] = [0];
    // Minute granularity is intentional: Cue sends minute-based messages.
    for (let minute = 1; minute <= Math.floor(maxEarlier); minute += 1) candidates.push(-minute);

    let chosen: PlacedStep[] | undefined;
    for (const shift of candidates) {
      const candidate = shiftedChain(chain, shift);
      const lastEnd = Math.max(...candidate.map((step) => step.start + step.duration));
      if (lastEnd > dish.finishBeforeEat + EPSILON) continue;
      if (chainFits(candidate, placed, oven)) {
        chosen = candidate;
        break;
      }
    }

    if (!chosen) {
      unresolved.push({
        dishKeys: [dishKey],
        reason: `The ${dishKey} oven steps overlap another dish or cannot meet its finish time.`,
        suggestedFix: dish.canHoldWarm ? "move dinner 25 min later" : "finish the dish on the stovetop",
      });
      // Keep the requested schedule visible, while marking the conflict rather than shortening it.
      chosen = shiftedChain(chain, 0);
    }
    placed.push(...chosen);
    const moved = chosen.some((step) => Math.abs(step.start - step.originalStart) > EPSILON);
    if (moved) notes.push(`${dishKey} is scheduled earlier so it can hold warm until dinner.`);
  }

  // Add transition notes and a useful rest-window note when a later dish starts after a passive gap.
  const timeline = buildTimeline(placed);
  for (let i = 1; i < timeline.length; i += 1) {
    const previous = timeline[i - 1];
    const current = timeline[i];
    if (current.from > previous.to + EPSILON) {
      notes.push(`Oven changes from ${previous.tempC}°C to ${current.tempC}°C before ${current.dishKeys.join(" and ")}.`);
    }
  }
  for (const entry of timeline) {
    const preceding = timeline.find((other) => other.to <= entry.from + EPSILON && other !== entry);
    if (preceding && preceding.dishKeys.some((key) => key !== entry.dishKeys[0])) {
      notes.push(`${entry.dishKeys.join(" and ")} go in while the earlier dish rests.`);
      break;
    }
  }

  const movedSteps = new Map(placed.map((step) => [step.id, step]));
  return {
    steps: steps.map((step) => movedSteps.get(step.id) ? { ...step, start: movedSteps.get(step.id)!.start } : step),
    ovenTimeline: timeline,
    notes,
    unresolved,
  };
}

export default ovenPlan;
