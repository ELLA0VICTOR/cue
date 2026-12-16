import { content } from "../content.ts";

function messageLink(phone: string, body: "START" | "DEMO" | "activate") {
  return `sms:${phone}?&body=${body}`;
}

export function SandboxActivation({ phone }: { phone?: string }) {
  if (!phone) return null;
  return <p class="activation"><a href={messageLink(phone, "activate")}>{content.activation.link}</a>{content.activation.instructions}</p>;
}

export function TextCueButton({ phone, command, variant = "go", icon = false, preview = false }: {
  phone?: string;
  command: "START" | "DEMO";
  variant?: "go" | "ghost";
  icon?: boolean;
  preview?: boolean;
}) {
  const label = command === "START" ? content.buttons.start : preview ? content.buttons.tryDemo : content.buttons.demo;
  const body = <>
    {icon && <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3C6.5 3 2 6.8 2 11.5c0 2.6 1.4 4.9 3.6 6.5L5 21.5l4-2.1c1 .2 2 .4 3 .4 5.5 0 10-3.8 10-8.5S17.5 3 12 3z" fill="currentColor" /></svg>}
    {label}
  </>;
  const classes = `btn ${variant}`;
  if (phone) return <a class={classes} href={messageLink(phone, command)}>{body}</a>;
  if (preview) return <a class={classes} href="#practice">{body}</a>;
  return <span class={classes} role="link" aria-disabled="true" aria-label={content.number.missing}>{body}</span>;
}
