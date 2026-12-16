import { BRAND } from "../../config.ts";
import { commands, content, conversation } from "../content.ts";
import { MessageIcon } from "./Icons.tsx";
import { SectionHeading } from "./SectionHeading.tsx";

export function HowItWorks() {
  const examples = [
    <div class="bub">{conversation[0]?.text}</div>,
    <svg class="mini" viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="60" r="54" fill="none" stroke="currentColor" stroke-width="4" />
      <path d="M60 14 A46 46 0 1 0 104 52" fill="none" stroke="var(--tomato)" stroke-width="6" stroke-linecap="round" stroke-dasharray="4 10" />
      <g class="hand"><path d="M60 60V22" stroke="var(--tomato)" stroke-width="5" stroke-linecap="round" /></g>
      <circle cx="60" cy="60" r="6" fill="currentColor" />
    </svg>,
    <div class="note"><div class="app"><MessageIcon size={20} /></div><div><b>{BRAND.name}</b><p>{content.how.step}</p></div></div>,
  ];
  return (
    <section class="how wrap" id="how">
      <SectionHeading text={content.how.heading} reveal />
      <div class="lines">
        {content.how.rows.map(([title, description], index) => (
          <div class="ln" data-reveal={index} key={title}>
            <div><h3>{title}</h3><p>{description}</p></div>
            <div class="vis">{examples[index]}</div>
          </div>
        ))}
      </div>
      <div class="cmds" data-reveal="0"><b>{content.how.commands}</b>
        {commands.map(([name, description]) => <div class="cmd" key={name}><code>{name}</code><span>{description}</span></div>)}
      </div>
    </section>
  );
}
