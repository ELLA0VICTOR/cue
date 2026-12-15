import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { copy, planReply, stepMessage } from "../src/engine/copy.ts";
import { batchSteps } from "../src/planner/batch.ts";
import { parseMenuFallback } from "../src/planner/parseMenu.ts";
import { scheduleMenu } from "../src/planner/schedule.ts";

const now = DateTime.fromISO("2026-12-25T09:00", { zone: "Africa/Lagos" });

describe("plan copy", () => {
  it("shows each dish's servings and suggests soaking moi moi beans the night before", () => {
    const menu = parseMenuFallback("for 30 guests: jollof, chicken for 14, moi moi, dodo. eat at 7", now);
    const plan = scheduleMenu(menu, now.set({ hour: 19 }), now);
    const reply = planReply(plan, "24h");
    expect(reply).toContain("Servings: Jollof rice (30), Chicken (14), Moi moi (30), Dodo (30).");
    expect(reply).toContain("You can soak the beans the night before.");
    expect(reply).not.toMatch(/https?:/i);
  });

  it("joins consecutive actions as one instruction and keeps first-contact copy free of URLs", () => {
    const plan = scheduleMenu(
      parseMenuFallback("jollof for 30, chicken, moi moi, dodo. eat at 7", now),
      now.set({ hour: 19 }), now,
    );
    const batch = batchSteps(plan.steps).find(({ steps }) => steps[0]?.dishKey === "moi_moi" && steps.length === 3);
    expect(stepMessage(batch!, "24h"))
      .toMatch(/Moi moi: blend the beans .*?, then mix in oil.*?, then fill the leaves or tins \(45 min\)/);
    expect(copy.greeting).not.toMatch(/https?:/i);
  });
});
