import { content } from "../content.ts";
import { ClosingCta } from "./ClosingCta.tsx";

export function Footer({ phone }: { phone?: string }) {
  return (
    <footer>
      <ClosingCta phone={phone} />
      <div class="base" data-reveal="0"><span>{content.footer.byline}</span><span>{content.footer.privacy}</span></div>
    </footer>
  );
}
