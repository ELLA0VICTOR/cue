import { readFile } from "node:fs/promises";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { jsx } from "hono/jsx";
import { DateTime } from "luxon";
import { z } from "zod";
import { BRAND } from "../config.ts";
import { ovenCopy } from "../engine/copy.ts";
import type { LuxorPlanRun } from "../luxor/planner.ts";
import { verifiedLuxorPlan } from "../luxor/verification.ts";
import { withOvenPlan } from "../planner/ovenSchedule.ts";
import { parseMenuFallback, readDishWeight, resolveEatTime } from "../planner/parseMenu.ts";
import { scheduleMenu } from "../planner/schedule.ts";
import type { OfficialCount } from "../stats/leaderboard.ts";
import { Changelog, readReleases } from "../web/components/Changelog.tsx";
import { content } from "../web/content.ts";
import { OvenPractice } from "../web/components/OvenPractice.tsx";
import { Layout } from "../web/layout.tsx";
import { Page } from "../web/page.tsx";

export interface LocalStats {
  realCooks: number;
  plansCreated: number;
  practiceRuns: number;
  stepsTexted: number;
  countries: number;
  updatedAt: string;
  sendsTotal: number;
  contacts: number;
}

export type PublicLuxorRun = LuxorPlanRun & { source: "live" | "verification" };

const styles = [
  "tokens", "base", "components/TextCueButton", "components/Navigation", "components/Hero",
  "components/PhoneMock", "components/Bubble", "components/Marquee", "components/HowItWorks",
  "components/PlanTimeline", "components/Demo", "components/Counters", "components/Changelog",
  "components/IphoneNote", "components/Footer", "components/ClosingCta", "reveal", "responsive",
];

function zeroStats(): LocalStats {
  return { realCooks: 0, plansCreated: 0, practiceRuns: 0, stepsTexted: 0,
    countries: 0, updatedAt: new Date().toISOString(), sendsTotal: 0, contacts: 0 };
}

export function landingRoutes(options: {
  changelog: string;
  phone?: string;
  publicBaseUrl?: string;
  slug?: string;
  stats: () => Promise<LocalStats>;
  official: () => OfficialCount | null;
  luxorRun?: () => LuxorPlanRun | null;
}) {
  const app = new Hono();
  const { changelog, phone, publicBaseUrl, slug } = options;
  const releases = readReleases(changelog);
  function getLuxorRun(): PublicLuxorRun {
    const live = options.luxorRun?.();
    if (live) return { ...live, source: "live" };
    return { ...verifiedLuxorPlan, source: "verification" };
  }
  const getOfficial = () => {
    const official = options.official();
    return official && official.slug === slug ? official : null;
  };
  const origin = (url: string) => new URL(publicBaseUrl ?? url).origin;
  let contactsWarned = false;
  let stylesheet: string | undefined;

  app.get("/", async (context) => {
    const snapshot = await options.stats().catch(() => null);
    const page = jsx(Page, {
      phone, origin: origin(context.req.url), slug, snapshot, official: getOfficial(), releases, luxor: getLuxorRun(),
    });
    return context.html(`<!doctype html>${page}`);
  });

  app.get("/stats.json", async (context) => {
    context.header("Cache-Control", "no-store");
    try {
      const { contacts, ...stats } = await options.stats();
      if (contacts >= 90 && !contactsWarned) {
        contactsWarned = true;
        console.warn("Linq contact count reached 90");
      }
      return context.json({ ...stats, spotsAlmostGone: contacts >= 90, official: getOfficial(), luxorPlanner: getLuxorRun() });
    } catch {
      return context.json({ error: "stats_unavailable" }, 503);
    }
  });

  app.get("/practice/plan", (context) => {
    const raw = context.req.query("menu") ?? ovenCopy.sample;
    const menu = z.string().trim().min(1).max(240).safeParse(raw);
    const now = DateTime.fromISO("2026-12-25T09:00", { zone: "Africa/Lagos" });
    const parsed = menu.success ? parseMenuFallback(menu.data, now) : null;
    const valid = parsed && parsed.items.length > 0 && parsed.items.length <= 8
      && (parsed.defaultServings ?? 1) <= 1000 && parsed.items.every((item) =>
        (item.servings ?? 1) <= 1000 && (readDishWeight(item.notes ?? item.label)?.value ?? 0) <= 45);
    const eatAt = valid && parsed.eatTime ? resolveEatTime(parsed.eatTime, now, "Africa/Lagos") : null;
    const schedule = parsed && eatAt?.isValid ? withOvenPlan(scheduleMenu(parsed, eatAt, now, { quietHours: false }), now) : null;
    const page = jsx(Layout, {
      origin: origin(context.req.url), slug,
      title: `${ovenCopy.heading} · ${BRAND.name}`,
      children: jsx(OvenPractice, { menu: raw.slice(0, 240), plan: schedule }),
    });
    return context.html(`<!doctype html>${page}`, schedule ? 200 : 422);
  });

  app.get("/changelog", (context) => {
    const page = jsx(Layout, {
      origin: origin(context.req.url),
      slug,
      title: `${content.changelog.title} · ${BRAND.name}`,
      children: jsx(Changelog, { releases, standalone: true }),
    });
    return context.html(`<!doctype html>${page}`);
  });

  app.get("/css/main.css", async (context) => {
    if (!stylesheet || process.env.NODE_ENV !== "production") {
      stylesheet = (await Promise.all(styles.map((file) => readFile(`public/css/${file}.css`, "utf8")))).join("\n");
    }
    return context.body(stylesheet, 200, { "Content-Type": "text/css; charset=utf-8" });
  });
  app.get("/js/web-practice.js", serveStatic({ path: "./dist/web-practice.js" }));
  app.get("/js/*", serveStatic({ root: "./public" }));
  app.get("/og.png", serveStatic({ path: "./public/og.png" }));
  app.get("/favicon.svg", serveStatic({ path: "./public/favicon.svg" }));
  return app;
}

export { zeroStats };
