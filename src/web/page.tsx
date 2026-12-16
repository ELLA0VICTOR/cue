import type { LocalStats, PublicLuxorRun } from "../http/landing.ts";
import type { OfficialCount } from "../stats/leaderboard.ts";
import { Layout } from "./layout.tsx";
import { Changelog, type Release } from "./components/Changelog.tsx";
import { Counters } from "./components/Counters.tsx";
import { Demo } from "./components/Demo.tsx";
import { Footer } from "./components/Footer.tsx";
import { Hero } from "./components/Hero.tsx";
import { HowItWorks } from "./components/HowItWorks.tsx";
import { IphoneNote } from "./components/IphoneNote.tsx";
import { Marquee } from "./components/Marquee.tsx";
import { Navigation } from "./components/Navigation.tsx";
import { PlanTimeline } from "./components/PlanTimeline.tsx";

export function Page({ phone, origin, slug, snapshot, official, releases, luxor }: {
  phone?: string;
  origin: string;
  slug?: string;
  snapshot: LocalStats | null;
  official: OfficialCount | null;
  releases: readonly Release[];
  luxor: PublicLuxorRun | null;
}) {
  return (
    <Layout origin={origin} slug={slug} practice>
      <Navigation phone={phone} />
      <main>
        <Hero phone={phone} />
        <Marquee />
        <HowItWorks />
        <PlanTimeline />
        <Demo />
        <Counters snapshot={snapshot} official={official} slug={slug} luxor={luxor} />
        <Changelog releases={releases} />
        <IphoneNote />
      </main>
      <Footer phone={phone} />
    </Layout>
  );
}
