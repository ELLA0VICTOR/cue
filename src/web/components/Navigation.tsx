import { BRAND } from "../../config.ts";
import { content } from "../content.ts";
import { TextCueButton } from "./TextCueButton.tsx";

export function Navigation({ phone }: { phone?: string }) {
  return (
    <nav data-nav>
      <a class="logo" href="#top" aria-label={content.nav.home}>
        <svg viewBox="0 0 40 40" aria-hidden="true">
          <path d="M20 3C10.6 3 3 9.7 3 18c0 4.6 2.3 8.7 6 11.4L7.5 37l8-4.2c1.5.3 3 .5 4.5.5 9.4 0 17-6.7 17-15S29.4 3 20 3z" fill="currentColor" />
          <circle cx="20" cy="18" r="8.5" fill="none" stroke="var(--tomato)" stroke-width="2.6" />
          <path d="M20 18V12.5M20 18l-4 2.6" stroke="var(--tomato)" stroke-width="2.6" stroke-linecap="round" />
        </svg>
        {BRAND.name}
      </a>
      <div class="links">{content.nav.links.map(([href, label]) => <a key={href} href={href}>{label}</a>)}</div>
      <TextCueButton phone={phone} command="START" />
    </nav>
  );
}
