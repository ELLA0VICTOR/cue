import { content } from "../content.ts";
import { TextCueButton, WebPracticeLink } from "./TextCueButton.tsx";

export function ClosingCta({ phone }: { phone?: string }) {
  return (
    <>
      <p class="big" data-reveal="0">{content.closing}</p>
      <div class="cta" data-reveal="0">
        <TextCueButton phone={phone} />
        <WebPracticeLink ghost />
      </div>
    </>
  );
}
