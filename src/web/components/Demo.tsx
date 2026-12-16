import { clockTime, content, practiceMessages } from "../content.ts";
import { Bubble } from "./Bubble.tsx";

export function Demo() {
  const d = content.demo;
  return (
    <section class="prac" id="practice" tabIndex={-1} aria-labelledby="practice-heading" data-practice
      data-start={d.start} data-end={d.end} data-ratio={d.ratio}>
      <div class="wrap in">
        <div>
          <h2 id="practice-heading">{d.heading}</h2>
          <p class="lead">{d.lead}</p>
          <a class="practice-timeline" href="#plan">{content.practicePaths.tryLate}</a>
        </div>
        <div class="clocks" aria-label={d.label}>
          <div class="ck"><small>{d.realClock}</small><b data-real-clock>{d.initialReal}</b></div>
          <div class="ck"><small>{d.planClock}</small><b data-plan-clock>{clockTime(d.start)}</b></div>
          <div class="ratio" aria-hidden="true"><i data-progress /></div>
          <div class="ck big" aria-live="polite">
            {practiceMessages.map(({ at, text }) => (
              <div key={at} data-practice-message={at}><Bubble text={text} side="cue" /></div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
