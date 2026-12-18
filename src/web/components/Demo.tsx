import { helperCopy, webPracticeCopy } from "../../engine/copy.ts";
import { content } from "../content.ts";
import { Bubble } from "./Bubble.tsx";
import { OvenPracticeForm } from "./OvenPractice.tsx";

export function Demo() {
  const d = content.demo;
  return (
    <section class="prac" id="practice" tabIndex={-1} aria-labelledby="practice-heading" data-practice>
      <div class="wrap in">
        <div>
          <h2 id="practice-heading">{d.heading}</h2>
          <p class="lead">{d.lead}</p>
          <p class="instructions">{webPracticeCopy.instructions}</p>
          <a class="practice-timeline" href="#plan">{webPracticeCopy.timeline}</a>
          <OvenPracticeForm />
          <a class="practice-timeline" href="/api/turns">{webPracticeCopy.liveActivity}</a>
          <form class="oven-practice-form" data-brain-test hidden>
            <label for="brain-menu">{webPracticeCopy.testMenu}</label>
            <input id="brain-menu" name="message" type="text" value={webPracticeCopy.menu} maxLength={240} required />
            <button class="btn go" type="submit">{webPracticeCopy.testPlan}</button>
            <output aria-live="polite" />
          </form>
          <noscript><p>{webPracticeCopy.script}</p></noscript>
          <p hidden role="alert" data-practice-error>{webPracticeCopy.unavailable}</p>
        </div>
        <div class="clocks" aria-label={d.label}>
          <div class="ck"><small>{d.realClock}</small><b data-real-clock>{d.initialReal}</b></div>
          <div class="ck"><small>{d.planClock}</small><b data-plan-clock>—</b></div>
          <div class="ratio" aria-hidden="true"><i data-progress /></div>
          <div class="web-chat">
            <div class="web-chat-heading">{webPracticeCopy.chat}</div>
            <div class="web-chat-thread" role="log" aria-label={webPracticeCopy.chat}
              aria-live="polite" aria-relevant="additions text" data-practice-chat tabIndex={0}>
              <Bubble text={webPracticeCopy.menu} side="me" />
            </div>
            <div class="web-chat-actions">
              {webPracticeCopy.actions.map((action) => (
                <button key={action} class="btn" type="button" data-practice-action={action} disabled>{action}</button>
              ))}
              <button class="btn" type="button" data-practice-action="undo" hidden>{webPracticeCopy.undo}</button>
              <button class="btn" type="button" data-practice-action="restart" hidden>{webPracticeCopy.restart}</button>
            </div>
          </div>
        </div>
        <details class="helper-practice" data-helper-practice>
          <summary>{helperCopy.practiceButton}</summary>
          <div class="helper-practice-threads" data-helper-threads hidden>
            <div role="region" aria-label={helperCopy.practiceHost} class="web-chat">
              <h3 class="web-chat-heading">{helperCopy.practiceHost}</h3>
              <div data-helper-chat="host" class="web-chat-thread" tabIndex={0} />
            </div>
            <div role="region" aria-label={helperCopy.practiceHelper} class="web-chat">
              <h3 class="web-chat-heading">{helperCopy.practiceHelper}</h3>
              <div data-helper-chat="helper" class="web-chat-thread" tabIndex={0} />
            </div>
          </div>
          <noscript><p>{webPracticeCopy.script}</p></noscript>
          <p hidden data-helper-error role="alert">{webPracticeCopy.unavailable}</p>
        </details>
      </div>
    </section>
  );
}
