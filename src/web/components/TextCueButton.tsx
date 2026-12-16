import { content, formatNumber } from "../content.ts";

function messageLink(phone: string, body: "START" | "DEMO" | "activate") {
  return `sms:${phone}?&body=${body}`;
}

export function SandboxActivation({ phone }: { phone?: string }) {
  if (!phone) return <p>{content.number.missing}</p>;
  const path = content.practicePaths;
  return (
    <p class="activation">
      <a href={messageLink(phone, "activate")}>{path.activate}</a>{path.then}
      <a href={messageLink(phone, "DEMO")}>{path.demo}</a>{path.to}
      <strong class="activation-number">{formatNumber(phone)}</strong>
    </p>
  );
}

export function TextCueButton({ phone }: { phone?: string }) {
  if (phone) return <a class="btn go" href={messageLink(phone, "START")}>{content.buttons.start}</a>;
  return <span class="btn go" role="link" aria-disabled="true" aria-label={content.number.missing}>{content.buttons.start}</span>;
}

export function WebPracticeLink({ ghost = false }: { ghost?: boolean }) {
  return <a class={ghost ? "btn ghost" : "btn go"} href="#practice">{content.practicePaths.open}</a>;
}
