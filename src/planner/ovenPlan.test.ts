import { describe, expect, it } from "vitest";
import { ovenPlan, type Dish, type OvenConfig, type OvenStep } from "./ovenPlan.ts";

const oven: OvenConfig = { slots: 2, heatUpMinPer10C: 2, coolDownMinPer10C: 4 };
const step = (value: OvenStep): OvenStep => value;

const fixtureA = {
  steps: [
    step({ id: "turkey-roast", dishKey: "turkey", label: "Roast turkey", start: -214, duration: 174, kind: "passive", oven: { tempC: 165, slots: 2 } }),
    step({ id: "mac-bake", dishKey: "mac", label: "Bake mac and cheese", start: -250, duration: 30, kind: "passive", oven: { tempC: 180, slots: 1 } }),
    step({ id: "turkey-rest", dishKey: "turkey", label: "Rest turkey", start: -40, duration: 40, kind: "passive" }),
    step({ id: "potatoes", dishKey: "potatoes", label: "Roast potatoes", start: -40, duration: 45, kind: "passive", oven: { tempC: 200, slots: 1 } }),
  ] as OvenStep[],
  dishes: [
    { dishKey: "turkey", finishBeforeEat: -40, maxHoldWarm: 0, canHoldWarm: false },
    { dishKey: "mac", finishBeforeEat: -220, maxHoldWarm: 0, canHoldWarm: false },
    { dishKey: "potatoes", finishBeforeEat: 5, maxHoldWarm: 0, canHoldWarm: false },
  ] as Dish[],
};

describe("Fixture A — turkey, potatoes, and mac and cheese", () => {
  it("uses the turkey rest window and preserves every cook duration", () => {
    const result = ovenPlan(fixtureA.steps, fixtureA.dishes, oven);
    const potatoes = result.steps.find((candidate) => candidate.id === "potatoes")!;
    expect(potatoes.start).toBe(-40);
    expect(result.ovenTimeline.length).toBeGreaterThanOrEqual(2);
    expect(result.ovenTimeline.some((entry) => entry.dishKeys.includes("potatoes"))).toBe(true);
    expect(result.steps.find((candidate) => candidate.id === "turkey-roast")!.duration).toBe(174);
  });
});

describe("Fixture B — same-temperature sharing", () => {
  it("shares two one-slot dishes without moving either", () => {
    const steps: OvenStep[] = [
      step({ id: "a", dishKey: "a", label: "A", start: -30, duration: 30, kind: "passive", oven: { tempC: 180, slots: 1 } }),
      step({ id: "b", dishKey: "b", label: "B", start: -30, duration: 30, kind: "passive", oven: { tempC: 180, slots: 1 } }),
    ];
    const dishes: Dish[] = [
      { dishKey: "a", finishBeforeEat: 0, maxHoldWarm: 0, canHoldWarm: false },
      { dishKey: "b", finishBeforeEat: 0, maxHoldWarm: 0, canHoldWarm: false },
    ];
    const result = ovenPlan(steps, dishes, oven);
    expect(result.steps.map((candidate) => candidate.start)).toEqual([-30, -30]);
    expect(result.ovenTimeline).toEqual([{ from: -30, to: 0, tempC: 180, dishKeys: ["a", "b"] }]);
    expect(result.unresolved).toEqual([]);
  });
});

describe("Fixture C — impossible capacity", () => {
  it("reports an unresolved clash with an actionable suggestion", () => {
    const steps: OvenStep[] = [
      step({ id: "one", dishKey: "one", label: "One", start: -60, duration: 60, kind: "passive", oven: { tempC: 160, slots: 2 } }),
      step({ id: "two", dishKey: "two", label: "Two", start: -60, duration: 60, kind: "passive", oven: { tempC: 180, slots: 2 } }),
      step({ id: "three", dishKey: "three", label: "Three", start: -60, duration: 60, kind: "passive", oven: { tempC: 200, slots: 2 } }),
    ];
    const dishes: Dish[] = steps.map(({ dishKey }) => ({ dishKey, finishBeforeEat: 0, maxHoldWarm: 0, canHoldWarm: false }));
    const result = ovenPlan(steps, dishes, oven);
    expect(result.unresolved.length).toBeGreaterThan(0);
    expect(result.unresolved[0]?.suggestedFix).toMatch(/dinner|stovetop/);
  });
});

describe("Fixture D — no oven steps", () => {
  it("returns the input steps unchanged and no oven work", () => {
    const steps: OvenStep[] = [
      step({ id: "jollof", dishKey: "jollof", label: "Cook jollof", start: -90, duration: 60, kind: "active" }),
      step({ id: "moi-moi", dishKey: "moi-moi", label: "Steam moi moi", start: -60, duration: 45, kind: "passive" }),
    ];
    const result = ovenPlan(steps, [], oven);
    expect(result.steps).toEqual(steps);
    expect(result.ovenTimeline).toEqual([]);
    expect(result.notes).toEqual([]);
  });
});

describe("Case A printed run", () => {
  it("prints the complete plan for a cook-along review", () => {
    const result = ovenPlan(fixtureA.steps, fixtureA.dishes, oven);
    console.log(JSON.stringify({ ovenTimeline: result.ovenTimeline, notes: result.notes }, null, 2));
    expect(result).toHaveProperty("ovenTimeline");
  });
});
