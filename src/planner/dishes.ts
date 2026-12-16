import { dishCopy } from "../engine/copy.ts";

export const stepKinds = ["active", "passive", "check"] as const;
export type StepKind = (typeof stepKinds)[number];
export type DishKey = keyof typeof dishCopy;

export interface DishWeight {
  value: number;
  unit: "kg" | "lb";
}

type Scale =
  | { extraPerTen: number }
  | { batchSize: number; servingsPerUnit?: number };

export interface DishStep {
  text: string;
  minutes: number;
  kind: StepKind;
  scale?: Scale;
  ovenC?: number;
  rideAlong?: boolean;
  practiceSecondary?: boolean;
  checkAt?: "midpoint" | "hourly" | "end";
  weightTiming?: { minutesPerPound: number; minutesPerKg?: number; extraMinutes?: number };
  variant?: { when: RegExp; minutes: number };
  omitIf?: RegExp;
}

interface DishDefinition {
  key: DishKey;
  label: string;
  aliases: readonly string[];
  steps: readonly DishStep[];
  finishBeforeEatMin: number;
  holdNote?: string;
  safety?: string;
  defaultWeight?: DishWeight;
  fridgeThaw?: { text: string; kgPerDay: number };
}

type StepData = Omit<DishStep, "text" | "minutes" | "kind">;
type StepSeed = [minutes: number, kind: StepKind, data?: StepData];

function dish(
  key: DishKey, aliases: readonly string[], finishBeforeEatMin: number, steps: StepSeed[],
  options: Pick<DishDefinition, "defaultWeight" | "fridgeThaw"> = {},
): DishDefinition {
  const copy = dishCopy[key];
  return {
    key,
    ...copy,
    aliases,
    finishBeforeEatMin,
    ...options,
    steps: steps.map(([minutes, kind, data], index) => ({
      text: copy.steps[index]!, minutes, kind, ...data,
    })),
  };
}

export const dishes = {
  jollof_rice: dish("jollof_rice", ["party jollof rice", "party jollof", "jollof rice", "jollof"], 15, [
    [15, "active"],
    [35, "active", { scale: { extraPerTen: 10 } }],
    [5, "active"],
    [10, "active"],
    [35, "passive", { scale: { extraPerTen: 10 } }],
    [3, "check", { checkAt: "midpoint" }],
    [10, "passive", { practiceSecondary: true }],
  ]),
  fried_rice: dish("fried_rice", ["nigerian fried rice", "fried rice"], 10, [
    [15, "passive"], [25, "active"], [15, "active"], [8, "active", { scale: { batchSize: 8 } }],
  ]),
  moi_moi: dish("moi_moi", ["moi moi", "moin moin", "moimoi", "moinmoin", "bean pudding"], 10, [
    [90, "passive"], [40, "active"], [15, "active"], [10, "active"], [20, "active"],
    [55, "passive"], [10, "passive", { practiceSecondary: true }],
  ]),
  chicken_nigerian: dish("chicken_nigerian", [
    "nigerian chicken", "fried chicken", "grilled chicken", "boiled chicken", "chicken", "hen",
  ], 15, [
    [60, "passive", { omitIf: /\balready marinated\b/i }],
    [35, "passive", { variant: { when: /\bhen\b/i, minutes: 55 } }],
    [20, "active", { scale: { batchSize: 10 } }],
  ]),
  turkey_nigerian: dish("turkey_nigerian", [
    "nigerian turkey", "fried turkey", "grilled turkey",
  ], 0, [[720, "passive", { omitIf: /\balready marinated\b/i }], [50, "passive"], [25, "active"]]),
  beef_stew: dish("beef_stew", ["nigerian beef stew", "beef stew"], 10, [
    [50, "passive"], [35, "active"], [15, "passive"],
  ]),
  dodo: dish("dodo", ["fried plantains", "fried plantain", "dodo", "plantains", "plantain"], 0, [
    [10, "active", { scale: { batchSize: 6, servingsPerUnit: 2 } }],
    [5, "active", { scale: { batchSize: 6, servingsPerUnit: 2 } }],
  ]),
  nigerian_salad: dish("nigerian_salad", ["nigerian salad", "salad"], 0, [
    [25, "active"], [30, "passive", { practiceSecondary: true }], [5, "active"],
  ]),
  coleslaw: dish("coleslaw", ["coleslaw", "cole slaw"], 0, [
    [25, "active"], [30, "passive", { practiceSecondary: true }], [5, "active"],
  ]),
  egusi_soup: dish("egusi_soup", ["egusi soup", "egusi"], 0, [
    [40, "passive"], [15, "active"], [20, "passive"], [5, "active"],
  ]),
  pepper_soup_goat: dish("pepper_soup_goat", ["goat meat pepper soup", "goat pepper soup", "pepper soup"], 0, [
    [70, "passive"], [10, "active"],
  ]),
  puff_puff: dish("puff_puff", ["puff puff", "puffpuff"], 20, [
    [10, "active"], [50, "passive", { rideAlong: true }], [30, "active"],
  ]),
  chapman: dish("chapman", ["chapman"], 0, [
    [10, "active"], [30, "passive"],
  ]),
  zobo: dish("zobo", ["zobo drink", "zobo"], 0, [
    [30, "passive"], [60, "passive", { rideAlong: true }], [60, "passive"],
  ]),
  roast_turkey: dish("roast_turkey", ["roasted turkey", "roast turkey", "whole turkey", "turkey"], 0, [
    [45, "passive"], [15, "passive", { ovenC: 165 }],
    [0, "passive", { ovenC: 165, weightTiming: { minutesPerPound: 13, minutesPerKg: 29 } }],
    [5, "check", { checkAt: "hourly" }], [5, "check", { checkAt: "end", ovenC: 165 }],
    [40, "passive"],
  ], { defaultWeight: { value: 6, unit: "kg" }, fridgeThaw: { text: dishCopy.roast_turkey.steps[6], kgPerDay: 2 } }),
  roast_chicken: dish("roast_chicken", ["roasted chicken", "roast chicken", "whole chicken"], 0, [
    [0, "passive", { ovenC: 190, weightTiming: { minutesPerPound: 20, extraMinutes: 15 } }],
    [15, "passive"],
  ], { defaultWeight: { value: 4, unit: "lb" } }),
  roast_potatoes: dish("roast_potatoes", ["roasted potatoes", "roast potatoes", "roasties"], 0, [
    [20, "active"], [10, "passive"], [5, "active"], [50, "passive", { ovenC: 220 }],
  ]),
  baked_mac: dish("baked_mac", ["baked mac and cheese", "mac and cheese", "mac & cheese", "macaroni and cheese"], 0, [
    [30, "passive", { ovenC: 180 }],
  ]),
  mashed_potatoes: dish("mashed_potatoes", ["mashed potatoes", "potato mash", "mash"], 10, [
    [20, "active"], [20, "passive"], [10, "active"],
  ]),
  gravy: dish("gravy", ["turkey gravy", "gravy"], 0, [[15, "active"]]),
  brussels_sprouts: dish("brussels_sprouts", ["brussels sprouts", "brussel sprouts", "sprouts"], 0, [
    [15, "active"], [25, "passive"],
  ]),
} satisfies Record<DishKey, DishDefinition>;

export function isDishKey(value: string): value is DishKey {
  return Object.hasOwn(dishes, value);
}
