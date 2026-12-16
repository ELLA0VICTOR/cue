import { content } from "../content.ts";
import { SectionHeading } from "./SectionHeading.tsx";

export function IphoneNote() {
  return (
    <section class="iph">
      <div class="wrap in">
        <svg viewBox="0 0 120 220" aria-hidden="true" data-reveal="0">
          <rect x="6" y="6" width="108" height="208" rx="26" fill="none" stroke="var(--cream)" stroke-width="5" />
          <rect x="44" y="16" width="32" height="10" rx="5" fill="var(--cream)" />
          <rect x="20" y="62" width="58" height="22" rx="11" fill="#e9e9eb" />
          <rect x="40" y="94" width="62" height="22" rx="11" fill="#0a84ff" />
          <rect x="20" y="126" width="70" height="34" rx="12" fill="#e9e9eb" />
        </svg>
        <div data-reveal="1"><SectionHeading text={content.iphone.heading} /><p>{content.iphone.description}</p></div>
      </div>
    </section>
  );
}
