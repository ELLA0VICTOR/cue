import { clockTime, content, plan } from "../content.ts";
import { SectionHeading } from "./SectionHeading.tsx";

export function PlanTimeline() {
  const t = content.timeline;
  const range = t.axisEnd - t.axisStart;
  const percent = (minutes: number) => ((minutes - t.axisStart) / range * 100).toFixed(3) + "%";
  const position = `calc(var(--lane-offset) + (100% - var(--lane-offset)) * ${(t.dinnerTime - t.axisStart) / range})`;
  return (
    <section class="scrub" id="plan" data-timeline
      data-axis-start={t.axisStart} data-axis-end={t.axisEnd} data-dinner={t.dinnerTime}
      data-first={t.start} data-late-at={t.lateAt} data-late-minutes={t.lateMinutes}
      data-dinner-label={t.dinner} data-first-label={t.first} data-planning-label={t.planning}
      data-eat-label={t.eat} data-intro={t.intro} data-shifted={t.shifted} data-shifted-next={t.shiftedNext}
      data-step-caption={t.stepCaption} data-undo={t.undo}>
      <div class="stick">
        <div class="top" data-reveal="0">
          <div><SectionHeading text={t.heading} /><p class="lead">{t.lead}</p></div>
          <div class="clock"><small data-clock-label>{t.dinner}</small><span data-clock>{clockTime(t.dinnerTime)}</span></div>
        </div>
        <div class="chart" data-chart data-reveal="0">
          <div class="axis"><span /><div class="tk">
            {t.ticks.map((minute) => <span key={minute} style={`left:${percent(minute)}`}>{clockTime(minute).replace(":00", "")}</span>)}
          </div></div>
          {plan.map((lane) => (
            <div class="lane" key={lane.dish}><b>{lane.dish}</b><div class="trk" data-track>
              {lane.steps.map((step) => (
                <div key={step.start} class={`st lit${step.passive ? " p" : ""}`} data-step data-start={step.start}
                  data-minutes={step.minutes} data-dish={lane.dish} data-step-label={step.label}
                  style={`--c:${lane.color};left:${percent(step.start)};width:calc(${percent(t.axisStart + step.minutes)} - 3px)`}
                  title={`${clockTime(step.start)} · ${lane.dish}: ${step.label}`}>
                  <em>{step.minutes >= 25 ? step.label : ""}</em>
                </div>
              ))}
            </div></div>
          ))}
          <div class="eat" data-eat style={`left:${position}`}><span>{t.eat}{clockTime(t.dinnerTime).split(" ")[0]}</span></div>
          <div class="nowl" data-now-line />
          <div class="ph" data-playhead style={`left:${position}`} hidden><span>{clockTime(t.dinnerTime)}</span></div>
        </div>
        <div class="cap" data-reveal="0"><p data-caption>{t.initialCaption}</p><button class="btn" type="button" data-late hidden>{t.late}</button></div>
      </div>
    </section>
  );
}
