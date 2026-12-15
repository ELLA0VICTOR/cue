import { Hono } from "hono";
import { BRAND } from "../config.ts";
import { landingCopy as copy } from "../engine/copy.ts";
import type { OfficialCount } from "../stats/leaderboard.ts";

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

export interface LandingAssets {
  template: string;
  css: string;
  javascript: string;
  openGraph: Uint8Array<ArrayBuffer>;
  changelog: string;
}

function text(value: string): string {
  const escapes: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return value.replace(/[&<>"']/g, (character) => escapes[character]!);
}

function entries(markdown: string): string {
  const sections = markdown.split(/^##\s+/m).slice(1);
  return sections.map((section) => {
    const [title, ...lines] = section.trim().split(/\r?\n/);
    const items = lines.filter((line) => /^[-*]\s+/.test(line))
      .map((line) => `<li>${text(line.slice(2))}</li>`);
    return `<article><h3>${text(title ?? "")}</h3><ul>${items.join("")}</ul></article>`;
  }).join("");
}

function zeroStats(): LocalStats {
  return { realCooks: 0, plansCreated: 0, practiceRuns: 0, stepsTexted: 0,
    countries: 0, updatedAt: new Date().toISOString(), sendsTotal: 0, contacts: 0 };
}

export function landingRoutes(options: {
  assets: LandingAssets;
  phone?: string;
  publicBaseUrl?: string;
  slug?: string;
  stats: () => Promise<LocalStats>;
  official: () => OfficialCount | null;
}) {
  const app = new Hono();
  const { assets, phone, publicBaseUrl, slug } = options;
  const releaseNotes = entries(assets.changelog);
  const base = publicBaseUrl ? new URL(publicBaseUrl).origin : undefined;
  const messages = copy.conversation.map(([outgoing, message]) =>
    `<p class="bubble ${outgoing ? "outgoing" : "incoming"}">${text(message)}</p>`,
  ).join("");
  const displayPhone = phone && /^\+1\d{10}$/.test(phone)
    ? `+1 (${phone.slice(2, 5)}) ${phone.slice(5, 8)}-${phone.slice(8)}` : phone;
  const button = (verb: "START" | "DEMO", label: string, css: string) =>
    phone ? `<a class="button ${css}" href="sms:${text(phone)}?&amp;body=${verb}">${text(label)}</a>` : "";
  const snippets: Record<string, string> = {
    title: text(copy.title), description: text(copy.description), brand: text(BRAND.name),
    headline: text(copy.headline), cta: button("START", copy.start, "primary"),
    number: text(displayPhone ?? copy.numberComing),
    numberClass: phone ? "" : "coming-soon",
    demoHeadline: text(copy.demoHeadline), demoDescription: text(copy.demoDescription), demoButton: button("DEMO", copy.demo, "secondary"),
    conversationLabel: text(copy.conversationLabel), sectionsLabel: text(copy.sectionsLabel), messages, how: text(copy.how),
    methods: copy.methods.map((line) => `<li>${text(line)}</li>`).join(""),
    counterTemplate: text(copy.counter), officialTemplate: text(copy.official), spots: text(copy.spots),
    changes: text(copy.changes), releaseNotes,
    deviceTitle: text(copy.deviceTitle), deviceCopy: text(copy.deviceCopy), byline: text(copy.byline), privacy: text(copy.privacy),
    script: slug ? `<script defer src="https://app.merryshipmas.com/u.js" data-project="${text(slug)}"></script>` : "",
    social: base ? `<link rel="canonical" href="${text(base)}/"><meta property="og:url" content="${text(base)}/">` : "",
    ogImage: text(`${base ?? ""}/og.png`),
  };
  let contactsWarned = false;

  app.get("/", async (context) => {
    const snapshot = await options.stats().catch(() => null);
    const official = options.official();
    const counters = snapshot ? copy.counter.replace("{cooks}", String(snapshot.realCooks))
      .replace("{plans}", String(snapshot.plansCreated)).replace("{steps}", String(snapshot.stepsTexted)) : "";
    const officialLine = official ? copy.official.replace("{count}", String(official.real_users)) : "";
    const slots = {
      ...snippets, counters: text(counters), official: text(officialLine),
      spotsHidden: snapshot && snapshot.contacts >= 90 ? "" : "hidden",
    };
    return context.html(assets.template.replace(/\{\{(\w+)\}\}/g, (_match, name: string) => slots[name as keyof typeof slots] ?? ""));
  });
  app.get("/stats.json", async (context) => {
    context.header("Cache-Control", "no-store");
    try {
      const { contacts, ...stats } = await options.stats();
      if (contacts >= 90 && !contactsWarned) {
        contactsWarned = true;
        console.warn("Linq contact count reached 90");
      }
      return context.json({ ...stats, spotsAlmostGone: contacts >= 90, official: options.official() });
    } catch {
      return context.json({ error: "stats_unavailable" }, 503);
    }
  });
  app.get("/changelog", (context) => context.html(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${text(copy.changes)} · ${text(BRAND.name)}</title><link rel="stylesheet" href="/styles.css"><main class="section standalone"><a class="wordmark" href="/">${text(BRAND.name)}</a><h1>${text(copy.changes)}</h1><div class="releases">${releaseNotes}</div></main></html>`,
  ));
  app.get("/styles.css", (context) => context.body(assets.css, 200, { "Content-Type": "text/css; charset=utf-8" }));
  app.get("/counters.js", (context) => context.body(assets.javascript, 200, { "Content-Type": "text/javascript; charset=utf-8" }));
  app.get("/og.png", (context) => context.body(assets.openGraph, 200, { "Content-Type": "image/png" }));
  return app;
}

export { zeroStats };
