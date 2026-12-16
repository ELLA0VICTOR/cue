import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { landingRoutes } from "../src/http/landing.ts";
import { createLeaderboard } from "../src/stats/leaderboard.ts";

const changelog = readFileSync("CHANGELOG.md", "utf8");

function setup(overrides: Partial<Parameters<typeof landingRoutes>[0]> = {}) {
  return landingRoutes({
    changelog, publicBaseUrl: "https://cue.example.test",
    stats: async () => ({
      realCooks: 2, plansCreated: 3, practiceRuns: 1, stepsTexted: 7, countries: 2,
      sendsTotal: 11, contacts: 2, updatedAt: "2026-12-25T09:00:00.000Z",
    }),
    official: () => null, ...overrides,
  });
}

describe("companion page", () => {
  it("shows Number coming soon without sms links and serves the real stats and release notes", async () => {
    const app = setup();
    const root = await (await app.request("/")).text();
    expect(root).toContain("Number coming soon");
    expect(root).not.toContain("sms:");
    expect(root).not.toContain("Text activate");
    expect(root).toMatch(/<a[^>]*href="#practice"[^>]*>Try the web practice<\/a>/);
    expect(root).toContain('data-count="realCooks" data-value="2"');
    expect(root).toContain('data-count="plansCreated" data-value="3"');
    expect(root).toContain('data-count="stepsTexted" data-value="7"');
    expect(root).toContain('data-count="countries" data-value="2"');
    expect(root).toContain("Updated every 30 seconds.");
    expect(root).toContain("Verified test plan built in a Luxor sandbox");
    expect(root).not.toContain("Official Merry Shipmas count");
    expect(root).toContain("https://cue.example.test/og.png");
    expect(root).toContain('href="/favicon.svg"');
    expect(root).toContain("v1.0.0");
    expect((await app.request("/og.png")).headers.get("content-type")).toBe("image/png");
    expect((await app.request("/favicon.svg")).headers.get("content-type")).toMatch(/^image\/svg\+xml/);
    expect((await app.request("/css/main.css")).headers.get("content-type")).toMatch(/^text\/css/);
    expect((await app.request("/js/main.js")).status).toBe(200);
    expect((await app.request("/design/landing.html")).status).toBe(404);
    expect(await (await app.request("/changelog")).text()).toContain("From tester feedback:");
    expect(await (await app.request("/stats.json")).json()).toMatchObject({
      sendsTotal: 11, countries: 2, official: null, luxorPlanner: { source: "verification" },
    });
  });

  it("renders both inbound-first sms links and the official count when configured", async () => {
    const phone = ["+1", "202", "555", "0147"].join("");
    const app = setup({ phone, slug: "cue", official: () => ({
      slug: "cue", real_users: 18, returning_users: 3, messages_count: 25,
    }) });
    const root = await (await app.request("/")).text();
    expect(root).toContain(`sms:${phone}?&amp;body=START`);
    expect(root).toContain(`sms:${phone}?&amp;body=DEMO`);
    expect(root).toContain(`sms:${phone}?&amp;body=activate`);
    expect(root).toMatch(/Have an iPhone\?[\s\S]*Text activate<\/a>, then <a[^>]*>DEMO<\/a> to <strong[^>]*>\+1 \(202\) 555-0147<\/strong>/);
    expect(root).toContain('src="https://app.merryshipmas.com/u.js" data-project="cue"');
    expect(root).toMatch(/Official Merry Shipmas count: <b data-official-count="[^"]*">18<\/b> real cooks/);
    expect(root).not.toContain("Number coming soon");
  });

  it("keeps both web practice links in the browser even with a Linq number", async () => {
    const root = await (await setup({ phone: "+12025550147" }).request("/")).text();
    expect(root.match(/<a[^>]*href="#practice"[^>]*>Try the web practice<\/a>/g)).toHaveLength(2);
    expect(root).toMatch(/<header[\s\S]*No iPhone\?[\s\S]*href="#practice"[\s\S]*<\/header>/);
    const practice = root.match(/<section[^>]*id="practice"[\s\S]*?<\/section>/)?.[0];
    expect(practice).toBeDefined();
    expect(practice).toMatch(/\btabindex="-1"/i);
    expect(practice).toContain("sped-up preview of the iMessage texts");
    expect(practice).toContain('role="log" aria-label="Practice chat with Cue"');
    expect(practice).toContain("See a helper take over a dish");
    expect(practice).toContain('data-helper-chat="host"');
    expect(practice).toContain('data-helper-chat="helper"');
    for (const command of ["OK", "DONE", "LATE 20"]) expect(practice).toContain(`data-practice-action="${command}"`);
    expect(practice).toContain('href="#plan">See the plan timeline</a>');
    expect(root).toContain('src="/js/web-practice.js"');
    expect(practice).not.toContain("sms:");
    expect(root).toContain("v1.1.0");
    expect(root).toContain("From tester feedback: @duc-34");
    expect(root).toContain("@zhanghui");
  });

  it("shows only the sandbox run metadata in the companion page and public stats", async () => {
    const luxorRun = { sandboxId: "sandbox-verification-test", ranAt: "2026-12-16T12:34:56.000Z", durationMs: 2890 };
    const app = setup({ luxorRun: () => luxorRun });
    const root = await (await app.request("/")).text();
    expect(root).toContain("Last plan built in a Luxor sandbox");
    expect(root).toContain("sandbox-verification-test");
    expect(root).toContain("2026-12-16 12:34:56 UTC");
    expect(root).toContain("2.89");
    expect((await (await app.request("/stats.json")).json()).luxorPlanner).toEqual({ ...luxorRun, source: "live" });
  });

  it("opens the turkey oven timeline from web practice and renders the Cue plan reply", async () => {
    const app = setup();
    const root = await (await app.request("/")).text();
    expect(root).toContain('action="/practice/plan"');
    expect(root).toContain('data-practice-action="LATE 20"');
    const response = await app.request("/practice/plan?menu=" +
      encodeURIComponent("roast turkey 6kg, roast potatoes, mac and cheese, eat at 7 PM"));
    expect(response.status).toBe(200);
    const page = await response.text();
    expect(page).toMatch(/data-oven-timeline[^>]*>[\s\S]*165°C · Roast turkey[\s\S]*180°C · Mac and cheese[\s\S]*220°C · Roast potatoes/);
    expect(page).toContain("set the oven to 180°C for mac and cheese");
    expect(page).toContain("set the oven to 220°C for roast potatoes");
    expect((await app.request("/practice/plan")).status).toBe(200);
    expect((await app.request("/practice/plan?menu=turkey")).status).toBe(422);
  });
});

it("changes the cached leaderboard only when a valid snapshot comes back", async () => {
  const request = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ projects: [{ slug: "cue", real_users: 2, returning_users: 1, messages_count: 11 }] }))
    .mockRejectedValueOnce(new Error("timeout"))
    .mockResolvedValueOnce(Response.json({ projects: [] }));
  const leaderboard = createLeaderboard("cue", request);
  await leaderboard.tick();
  expect(leaderboard.get()?.real_users).toBe(2);
  await leaderboard.tick();
  expect(leaderboard.get()?.real_users).toBe(2);
  await leaderboard.tick();
  expect(leaderboard.get()).toBeNull();
});
