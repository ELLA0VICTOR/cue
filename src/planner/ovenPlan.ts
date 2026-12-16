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
  suggestedFix: "second-oven-or-stovetop";
}

export type OvenNote =
  | { kind: "moved"; dishKey: string; minutes: number }
  | { kind: "temperature"; at: number; tempC: number; dishKeys: string[] };

export interface OvenPlanResult {
  steps: OvenStep[];
  ovenTimeline: OvenTimelineEntry[];
  notes: OvenNote[];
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

function chainFits(chain: PlacedStep[], placed: PlacedStep[], oven: OvenConfig): boolean {
  for (let i = 1; i < chain.length; i += 1) {
    const previous = chain[i - 1]!;
    const current = chain[i]!;
    const originalGap = current.originalStart - (previous.originalStart + previous.duration);
    if (current.start < previous.start + previous.duration + originalGap - EPSILON) return false;
  }
  const steps = [...placed, ...chain].sort(byStart);
  for (const [index, step] of steps.entries()) {
    const active = steps.slice(0, index).filter((other) => other.start + other.duration > step.start + EPSILON);
    if (step.oven!.slots + active.reduce((slots, other) => slots + other.oven!.slots, 0) > oven.slots) return false;
    if (active.some((other) => other.oven!.tempC !== step.oven!.tempC)) return false;
    for (const previous of steps.slice(0, index)) {
      const change = step.oven!.tempC - previous.oven!.tempC;
      const rate = change > 0 ? oven.heatUpMinPer10C : oven.coolDownMinPer10C;
      const gap = step.start - previous.start - previous.duration;
      if (change && gap < Math.ceil(Math.abs(change) * rate / 10) - EPSILON) return false;
    }
  }
  return true;
}

function byStart(a: PlacedStep, b: PlacedStep): number {
  return a.start - b.start || a.dishKey.localeCompare(b.dishKey) || a.id.localeCompare(b.id);
}

export function buildOvenTimeline(placed: OvenStep[]): OvenTimelineEntry[] {
  const steps = placed.filter((step) => step.oven && step.duration > 0);
  const keys = [...new Set(steps.map((step) => step.oven!.tempC))];
  const entries: OvenTimelineEntry[] = [];
  for (const tempC of keys) {
    const atTemp = steps.filter((step) => step.oven!.tempC === tempC);
    const boundaries = [...new Set(atTemp.flatMap((step) => [step.start, step.start + step.duration]))].sort((a, b) => a - b);
    let previous: OvenTimelineEntry | undefined;
    for (let i = 1; i < boundaries.length; i++) {
      const from = boundaries[i - 1]!;
      const to = boundaries[i]!;
      const dishKeys = [...new Set(atTemp.filter((step) => step.start <= from && step.start + step.duration >= to)
        .map((step) => step.dishKey))].sort();
      if (!dishKeys.length) continue;
      if (previous?.to === from && previous.dishKeys.join() === dishKeys.join()) previous.to = to;
      else {
        previous = { from, to, tempC, dishKeys };
        entries.push(previous);
      }
    }
  }
  return entries.sort((a, b) => a.from - b.from || a.tempC - b.tempC);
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
  const notes: OvenNote[] = [];

  // Place dishes that must finish hot first. Fit dishes that can hold into the remaining time.
  const keys = ovenDishKeys.sort((a, b) => {
    const aStart = chainFor(steps, a)[0]?.start ?? 0;
    const bStart = chainFor(steps, b)[0]?.start ?? 0;
    const aHolds = Number(Boolean(dishByKey.get(a)?.canHoldWarm));
    const bHolds = Number(Boolean(dishByKey.get(b)?.canHoldWarm));
    return aHolds - bHolds || (aHolds ? bStart - aStart : aStart - bStart) || a.localeCompare(b);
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
        suggestedFix: "second-oven-or-stovetop",
      });
      // Keep the requested schedule visible, while marking the conflict rather than shortening it.
      chosen = shiftedChain(chain, 0);
    }
    placed.push(...chosen);
    const first = chosen[0]!;
    if (first.start !== first.originalStart) {
      notes.push({ kind: "moved", dishKey, minutes: first.originalStart - first.start });
    }
  }

  const timeline = buildOvenTimeline(placed);
  for (let i = 1; i < timeline.length; i += 1) {
    const previous = timeline[i - 1]!;
    const current = timeline[i]!;
    if (previous.tempC !== current.tempC && previous.to <= current.from) {
      notes.push({ kind: "temperature", at: previous.to, tempC: current.tempC, dishKeys: current.dishKeys });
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
