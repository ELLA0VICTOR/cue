import { content } from "../content.ts";
import { SectionHeading } from "./SectionHeading.tsx";

export interface Release {
  version: string;
  date: string;
  planned: boolean;
  notes: string[];
}

export function readReleases(markdown: string): Release[] {
  return markdown.split(/^##\s+/m).slice(1).map((section) => {
    const [title = "", ...lines] = section.trim().split(/\r?\n/);
    const [version = "", rawDate = ""] = title.split(/\s+·\s+/, 2);
    const planned = rawDate.endsWith(" (Planned)");
    const date = rawDate.replace(/ \(Planned\)$/, "");
    const time = Date.parse(date + " UTC");
    return {
      version,
      date: Number.isNaN(time) ? date : new Date(time)
        .toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" }).replaceAll(",", ""),
      planned,
      notes: lines.filter((line) => /^[-*]\s+/.test(line)).map((line) => line.slice(2)),
    };
  });
}

export function Changelog({ releases, standalone = false }: { releases: readonly Release[]; standalone?: boolean }) {
  return (
    <section class="log wrap" id="log">
      {standalone ? <h1>{content.changelog.title}</h1> : <SectionHeading text={content.changelog.heading} reveal />}
      <div class="vers">
        {releases.map((release, index) => (
          <article class={release.planned ? "ver planned" : "ver"} data-reveal={standalone ? undefined : index} key={release.version}>
            <div><h3>{release.version}</h3><p class="d">{release.date}</p>
              <span class={release.planned ? "tag next" : "tag"}>{release.planned ? content.changelog.planned : content.changelog.shipped}</span>
            </div>
            <ul>{release.notes.map((note) => <li key={note}>{note}</li>)}</ul>
          </article>
        ))}
      </div>
    </section>
  );
}
