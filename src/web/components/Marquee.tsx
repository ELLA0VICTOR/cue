import { content, dishes } from "../content.ts";

export function Marquee() {
  return (
    <div class="ticker" aria-label={content.marquee.label} data-marquee>
      <div class="row">
        {dishes.map((dish) => <span key={dish}>{dish}</span>)}
        {dishes.map((dish) => <span key={dish} aria-hidden="true">{dish}</span>)}
      </div>
    </div>
  );
}
