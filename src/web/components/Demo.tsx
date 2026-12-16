import { clockTime, content, formatNumber } from "../content.ts";
import { Bubble } from "./Bubble.tsx";
import { SectionHeading } from "./SectionHeading.tsx";
import { SandboxActivation, TextCueButton } from "./TextCueButton.tsx";

export function Demo({ phone }: { phone?: string }) {
  const d = content.demo;
  return (
    <section class="prac" id="practice" data-practice data-start={d.start} data-minutes={d.minutes} data-ratio={d.ratio}
      data-final-real={d.finalReal}>
      <div class="wrap in">
        <div data-reveal="0">
          <SectionHeading text={d.heading} />
          <p class="lead">{d.lead}</p>
          <SandboxActivation phone={phone} />
          <TextCueButton phone={phone} command="DEMO" />
          <p class="soon">{phone ? formatNumber(phone) : content.number.missing}</p>
        </div>
        <div class="clocks" aria-label={d.label}>
          <div class="ck" data-reveal="0"><small>{d.realClock}</small><b data-real-clock>{d.initialReal}</b></div>
          <div class="ck" data-reveal="1"><small>{d.planClock}</small><b data-plan-clock>{clockTime(d.start)}</b></div>
          <div class="ratio" data-reveal="2"><i data-progress /></div>
          <div class="ck big" data-reveal="3"><Bubble text={d.preview} side="cue" /></div>
        </div>
      </div>
    </section>
  );
}
