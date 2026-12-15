import { z } from "zod";

const leaderboardUrl = "https://app.merryshipmas.com/api/v1/public/leaderboard";
const boardSchema = z.object({ projects: z.array(z.object({
  slug: z.string(), real_users: z.int().nonnegative(), returning_users: z.int().nonnegative(),
  messages_count: z.int().nonnegative(),
})) });
export type OfficialCount = z.infer<typeof boardSchema>["projects"][number];

export function createLeaderboard(slug?: string, request: typeof fetch = fetch) {
  let cached: OfficialCount | null = null;
  let running: Promise<void> | undefined;
  async function refresh() {
    if (!slug) return;
    try {
      const response = await request(leaderboardUrl, { redirect: "error", signal: AbortSignal.timeout(3000) });
      if (!response.ok) return;
      const result = boardSchema.safeParse(await response.json());
      if (result.success) cached = result.data.projects.find((project) => project.slug === slug) ?? null;
    } catch {
      // Keep the last successful snapshot when the leaderboard is temporarily unavailable.
    }
  }
  function tick(): Promise<void> {
    running ??= refresh().finally(() => { running = undefined; });
    return running;
  }
  return {
    get: () => cached,
    tick,
    start() {
      if (!slug) return () => undefined;
      void tick();
      const interval = setInterval(() => { void tick(); }, 60000);
      return () => clearInterval(interval);
    },
  };
}
