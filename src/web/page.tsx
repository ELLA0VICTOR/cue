import type { LocalStats } from "../http/landing.ts";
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

export function Page({ phone, origin, slug, snapshot, official, releases }: {
  phone?: string;
  origin: string;
  slug?: string;
  snapshot: LocalStats | null;
  official: OfficialCount | null;
  releases: readonly Release[];
}) {
  return (
    <Layout origin={origin} slug={slug}>
      <Navigation phone={phone} />
      <main>
        <Hero phone={phone} />
        <Marquee />
        <HowItWorks />
        <PlanTimeline />
        <Demo phone={phone} />
        <Counters snapshot={snapshot} official={official} slug={slug} />
        <Changelog releases={releases} />
        <IphoneNote />
      </main>
      <Footer phone={phone} />
    </Layout>
  );
}
