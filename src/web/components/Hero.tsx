import { Fragment } from "hono/jsx";
import { clockTime, content } from "../content.ts";
import { PhoneMock } from "./PhoneMock.tsx";
import { SandboxActivation, WebPracticeLink } from "./TextCueButton.tsx";

const ticks = Array.from({ length: 60 }, (_, i) => {
  const angle = i * 6 * Math.PI / 180;
  const inner = i % 5 ? 262 : 252;
  return {
    x1: 300 + inner * Math.sin(angle), y1: 300 - inner * Math.cos(angle),
    x2: 300 + 274 * Math.sin(angle), y2: 300 - 274 * Math.cos(angle),
    width: i % 5 ? 2 : 4,
  };
});

export function Hero({ phone }: { phone?: string }) {
  return (
    <header class="hero" id="top">
      <svg class="garland" data-garland aria-hidden="true" />
      <div class="in">
        <div>
          <h1 aria-label={content.headline.join(" ")}>
            {content.headline.map((word, i) => <Fragment key={word}>{i > 0 && " "}<span style={`--i:${i}`}>{word}</span></Fragment>)}
          </h1>
          <p class="sub">{content.description}</p>
          <div class="practice-paths">
            <div class="practice-path">
              <h2>{content.practicePaths.iphone}</h2>
              <SandboxActivation phone={phone} />
            </div>
            <div class="practice-path practice-path-web">
              <h2>{content.practicePaths.browser}</h2>
              <WebPracticeLink />
              <p>{content.practicePaths.noSignup}</p>
            </div>
          </div>
        </div>
        <div class="stage">
          <svg class="dial" viewBox="0 0 600 600" aria-hidden="true">
            <circle cx="300" cy="300" r="290" fill="var(--tomato-d)" />
            <circle cx="300" cy="300" r="250" fill="none" stroke="currentColor" stroke-opacity=".22" stroke-width="2" />
            <g stroke="currentColor" stroke-opacity=".35" stroke-linecap="round">
              {ticks.map(({ x1, x2, y1, y2, width }, i) => <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke-width={width} />)}
            </g>
            <g class="hand">
              <path d="M300 300 L300 70" stroke="var(--saffron)" stroke-width="5" stroke-linecap="round" />
              <circle cx="300" cy="300" r="10" fill="var(--saffron)" />
            </g>
            <text x="300" y="44" text-anchor="middle" fill="currentColor" fill-opacity=".6" font-family="Unbounded,sans-serif" font-size="18" font-weight="700">{clockTime(content.timeline.dinnerTime)}</text>
          </svg>
          <svg class="steam" viewBox="0 0 400 400" preserveAspectRatio="none" aria-hidden="true">
            <path d="M60 400c-30-60 40-90 10-150s30-90 0-140" /><path d="M150 400c30-60-40-100-5-160s-25-90 5-150" />
            <path d="M260 400c-25-70 45-90 10-160s30-80 0-140" /><path d="M345 400c30-60-35-90 0-150s-25-90 5-140" />
          </svg>
          <PhoneMock />
        </div>
      </div>
    </header>
  );
}
