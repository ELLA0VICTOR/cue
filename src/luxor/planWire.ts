import { DateTime, IANAZone } from "luxon";
import { z } from "zod";
import { stepKinds } from "../planner/dishes.ts";
import { parsedMenuSchema } from "../planner/parseMenu.ts";
import { overnightSteps } from "../planner/schedule.ts";
import type { Schedule } from "../planner/schedule.ts";

const timestamp = z.int().min(-8.64e15).max(8.64e15);
const id = z.string().min(1);

export const planInputSchema = z.object({
  menu: parsedMenuSchema,
  eatAt: timestamp,
  now: timestamp,
  zone: z.string().refine(IANAZone.isValidZone),
  quietHours: z.boolean(),
});

const planOutputSchema = z.object({
  requestedEatAt: timestamp,
  eatAt: timestamp,
  startsAt: timestamp,
  tooSoon: z.boolean(),
  quietHours: z.boolean(),
  dishes: z.array(z.object({
    id, key: z.string(), label: z.string(), servings: z.int().positive(), assumedServings: z.boolean(),
    assumedWeight: z.object({ value: z.number().positive(), unit: z.enum(["kg", "lb"]) }).optional(),
    estimated: z.boolean(), holdNote: z.string().optional(), safety: z.string().optional(),
  })),
  steps: z.array(z.object({
    id, dishId: id, dishKey: z.string(), dishLabel: z.string(), seq: z.int().positive(), text: z.string(),
    startsAt: timestamp, remindAt: timestamp, durationMin: z.int().nonnegative(),
    kind: z.enum(stepKinds), status: z.literal("pending"), dependsOn: z.array(id),
    rideAlong: z.boolean(), practiceSecondary: z.boolean().optional(), batchCount: z.int().positive(),
    ovenC: z.number().optional(), conflict: z.boolean().optional(),
  })),
  warnings: z.array(z.enum(["twoRicePots", "activeCollision", "ovenCollision", "thawTooSoon"])),
});

export function encodePlan(schedule: Schedule): z.infer<typeof planOutputSchema> {
  return planOutputSchema.parse({
    ...schedule,
    requestedEatAt: schedule.requestedEatAt.toMillis(),
    eatAt: schedule.eatAt.toMillis(),
    startsAt: schedule.startsAt.toMillis(),
    steps: schedule.steps.map((step) => ({
      ...step, startsAt: step.startsAt.toMillis(), remindAt: step.remindAt.toMillis(),
    })),
  });
}

export function decodePlan(data: unknown, request: z.infer<typeof planInputSchema>): Schedule {
  const result = planOutputSchema.parse(data);
  const dishes = new Set(result.dishes.map(({ id }) => id));
  const ids = new Set(result.steps.map(({ id }) => id));
  if (result.requestedEatAt !== request.eatAt || result.quietHours !== request.quietHours
    || dishes.size !== request.menu.items.length || dishes.size !== result.dishes.length
    || ids.size !== result.steps.length
    || result.steps.some((step) => !dishes.has(step.dishId) || step.dependsOn.some((id) => !ids.has(id)))) {
    throw new Error("Invalid planner result");
  }
  const date = (value: number) => DateTime.fromMillis(value, { zone: request.zone });
  const eatAt = date(result.eatAt);
  const steps = result.steps.map((step) => ({ ...step, startsAt: date(step.startsAt), remindAt: date(step.remindAt) }));
  return {
    ...result, eatAt, steps, startsAt: date(result.startsAt), requestedEatAt: date(result.requestedEatAt),
    overnightSteps: overnightSteps(steps, eatAt),
  };
}
