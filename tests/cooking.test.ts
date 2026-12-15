import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { markDone } from "../src/engine/flows/cooking.ts";
import type { Contact, Dinner, Notice } from "../src/engine/model.ts";
import type { ScheduledStep } from "../src/planner/schedule.ts";

const now = DateTime.utc(2026, 12, 25, 13, 0);
const contact = { clock: "24h" } as Contact;

function step(id: string, kind: ScheduledStep["kind"], parts: Partial<ScheduledStep> = {}): ScheduledStep {
  return {
    id, kind, dishId: "dish", dishKey: "test", dishLabel: "Test dish", seq: 1,
    text: "Prepare the dish", startsAt: now.plus({ minutes: 10 }), remindAt: now,
    durationMin: 10, status: "pending", dependsOn: [], rideAlong: false, batchCount: 1, ...parts,
  };
}

function acknowledge(previous: ScheduledStep, next: ScheduledStep, others: ScheduledStep[] = []) {
  const eatAt = now.plus({ hours: 1 });
  const plan: Dinner = {
    id: "test", mode: "real", status: "cooking", menuRaw: "", createdAt: now,
    schedule: { eatAt, requestedEatAt: eatAt, startsAt: now, tooSoon: false, quietHours: false,
      dishes: [], steps: [...others, previous, next], overnightSteps: [], warnings: [] },
  };
  const sent = { kind: "step", status: "sent", stepIds: [previous.id], sendAt: now } as Notice;
  return markDone(plan, contact, [sent], now);
}

describe("DONE", () => {
  it.each(["Season and marinate", "Steam the moi moi", "Rest off the heat"])("starts a passive step without completing it (%s)", (text) => {
    const previous = step("previous", "passive", { status: "sent", text });
    const next = step("next", "active");
    expect(acknowledge(previous, next)).toBe("Got it, you've started that step. Next at 13:10: Test dish, prepare the dish.");
    expect(previous.status).toBe("sent");
    expect(previous.passiveStartedAt?.toMillis()).toBe(now.toMillis());
  });

  it("offers to start early only after an active step when the next active step is ready", () => {
    const current = () => step("previous", "active", { status: "sent" });
    expect(acknowledge(current(), step("next", "active", { dependsOn: ["previous"] })))
      .toMatch(/can start the next one now/);
    expect(acknowledge(current(), step("next", "passive", { dependsOn: ["previous"] })))
      .toMatch(/Next at 13:10/);
  });

  it("keeps the next active step at its planned time when an upstream soak is still running", () => {
    const soak = step("soak", "passive", {
      status: "sent", startsAt: now.minus({ minutes: 15 }), passiveStartedAt: now.minus({ minutes: 5 }),
    });
    const current = step("previous", "active", { status: "sent", dependsOn: ["soak"] });
    const next = step("next", "active", { dependsOn: ["previous"] });
    expect(acknowledge(current, next, [soak])).toMatch(/Next at 13:10/);
  });
});
