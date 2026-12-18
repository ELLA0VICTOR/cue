import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { DateTime } from "luxon";
import { z } from "zod";
import type { PublicTurn } from "../db/turns.ts";
import { webPracticeCopy } from "../engine/copy.ts";
import { withOvenPlan } from "../planner/ovenSchedule.ts";
import { parseMenuFallback, readDishWeight, resolveEatTime } from "../planner/parseMenu.ts";
import { scheduleMenu } from "../planner/schedule.ts";

const demoClock = DateTime.fromISO("2026-12-25T09:00:00", { zone: "Africa/Lagos" });
const inputText = z.string().trim().min(1).max(240).optional();
const brainInput = z.strictObject({ message: inputText, menu: inputText, text: inputText })
  .refine((input) => Object.values(input).filter(Boolean).length <= 1);

export function linqChecklistRoutes(options: {
  checkHealth: () => Promise<void>;
  readTurns: () => Promise<PublicTurn[]>;
}) {
  const app = new Hono();
  app.on("GET", ["/healthz", "/api/health"], async (context) => {
    try {
      await options.checkHealth();
      return context.json({ status: "ok" });
    } catch {
      return context.json({ status: "unavailable" }, 503);
    }
  });

  app.get("/api/turns", async (context) => {
    context.header("Cache-Control", "no-store");
    try {
      const turns = (await options.readTurns()).slice(0, 5).map(({ direction, status }) => ({ direction, status }));
      return context.json({ source: "live", count: turns.length, turns });
    } catch {
      return context.json({ error: "turns_unavailable" }, 503);
    }
  });

  app.post("/api/brain", bodyLimit({
    maxSize: 2048,
    onError: (context) => context.json({ error: "request_too_large" }, 413),
  }), async (context) => {
    context.header("Cache-Control", "no-store");
    const raw = await context.req.text();
    let body: unknown;
    try {
      body = raw ? JSON.parse(raw) : {};
    } catch {
      return context.json({ error: "invalid_request" }, 400);
    }
    const input = brainInput.safeParse(body);
    if (!input.success) return context.json({ error: "invalid_request" }, 400);
    const message = input.data.message ?? input.data.menu ?? input.data.text;
    const sample = !message || /^(?:start|demo)$/i.test(message);
    const menu = parseMenuFallback(sample ? webPracticeCopy.menu : message, demoClock);
    const valid = menu.items.length > 0 && menu.items.length <= 8
      && (menu.defaultServings ?? 1) <= 200 && menu.items.every((item) =>
        (item.servings ?? 1) <= 200 && (readDishWeight(item.notes ?? item.label)?.value ?? 0) <= 45);
    const eatAt = valid && menu.eatTime ? resolveEatTime(menu.eatTime, demoClock, "Africa/Lagos") : null;
    if (!eatAt?.isValid) return context.json({ error: "menu_or_time_required" }, 422);
    const plan = withOvenPlan(scheduleMenu(menu, eatAt, demoClock, { quietHours: false }), demoClock);
    return context.json({
      status: "ok",
      mode: "preview",
      dishCount: plan.dishes.length,
      stepCount: plan.steps.length,
      ovenBlockCount: plan.oven?.ovenTimeline.length ?? 0,
    });
  });
  return app;
}
