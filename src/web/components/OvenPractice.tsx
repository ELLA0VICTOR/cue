import { formatClock, ovenCopy, planReply } from "../../engine/copy.ts";
import type { Schedule } from "../../planner/schedule.ts";
import { Bubble } from "./Bubble.tsx";

export function OvenPracticeForm({ menu = ovenCopy.sample }: { menu?: string }) {
  return (
    <form class="oven-practice-form" action="/practice/plan" method="get">
      <label for="oven-menu">{ovenCopy.practiceLabel}</label>
      <input id="oven-menu" name="menu" type="text" value={menu} maxLength={240} required />
      <button type="submit" class="btn go">{ovenCopy.submit}</button>
    </form>
  );
}

export function OvenPractice({ menu, plan }: { menu: string; plan: Schedule | null }) {
  const timeline = plan?.oven?.ovenTimeline.map(({ from, to, tempC, dishKeys }) => {
    const clock = (minutes: number) => formatClock(plan.eatAt.plus({ minutes }), "12h");
    return { key: `${from}:${tempC}`, label: ovenCopy.range(clock(from), clock(to), tempC, dishKeys.join(" and ")) };
  });
  return (
    <main class="prac oven-practice">
      <div class="wrap">
        <a href="/#practice" class="practice-timeline">{ovenCopy.back}</a>
        <h1>{ovenCopy.heading}</h1>
        <p>{ovenCopy.sampleClock}</p>
        <OvenPracticeForm menu={menu} />
        {plan ? <div class="in">
          <div data-oven-timeline>
            {plan.oven?.unresolved.length ? <p>{ovenCopy.original}</p> : null}
            {timeline?.length ? (
              <ol>
                {timeline.map(({ key, label }) => <li key={key}>{label}</li>)}
              </ol>
            ) : <p>{ovenCopy.noOven}</p>}
          </div>
          <section data-oven-reply aria-label={ovenCopy.preview} class="ck big">
            <Bubble side="cue" text={planReply(plan, "12h", "Lagos")} />
          </section>
        </div> : <p role="alert">{ovenCopy.invalid}</p>}
      </div>
    </main>
  );
}
