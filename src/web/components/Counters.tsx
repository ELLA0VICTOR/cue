import { luxorPlannerCopy } from "../../engine/copy.ts";
import type { LocalStats, PublicLuxorRun } from "../../http/landing.ts";
import type { OfficialCount } from "../../stats/leaderboard.ts";
import { content } from "../content.ts";
import { SectionHeading } from "./SectionHeading.tsx";

const digits = Array.from({ length: 10 }, (_, digit) => digit);
const format = (count: number) => count.toLocaleString("en-US");

function Odometer({ count }: { count: number | null }) {
  if (count === null) return <span>—</span>;
  return Array.from(format(count), (digit, i) => (/\d/.test(digit)
    ? <span class="d" key={i}><i style={`transform:translateY(-${Number(digit) * 10}%)`}>{digits.map((n) => <b key={n}>{n}</b>)}</i></span>
    : <span key={i}>{digit}</span>));
}

function OfficialLine({ count }: { count?: number }) {
  return <><span class="pulse" aria-hidden="true" /><span>{content.counters.officialPrefix}<b data-official-count>
    {count === undefined ? "" : format(count)}
  </b>{content.counters.officialSuffix}</span></>;
}

export function Counters({ snapshot, official, slug, luxor }: {
  snapshot: LocalStats | null;
  official: OfficialCount | null;
  slug?: string;
  luxor: PublicLuxorRun | null;
}) {
  const c = content.counters;
  return (
    <section class="live wrap" id="live" data-counters data-slug={slug}>
      <SectionHeading text={c.heading} reveal />
      <div class="stats" data-stats>
        {c.fields.map(([field, label], index) => {
          const count = snapshot?.[field] ?? null;
          return (
            <div class="stat" data-reveal={index} key={field}>
              <div class="odo" data-count={field} data-value={count ?? undefined} aria-label={count === null ? "—" : format(count)}>
                <Odometer count={count} />
              </div>
              <p>{label}</p>
            </div>
          );
        })}
      </div>
      <div class="official" data-official data-reveal="0" hidden={!official}>
        {official && <OfficialLine count={official.real_users} />}
      </div>
      {slug && <template data-official-template><OfficialLine /></template>}
      <p class="small" data-reveal="0">{c.refresh}</p>
      <p class="small" data-spots hidden={!(snapshot && snapshot.contacts >= 90)}>{c.spots}</p>
      <p class="small" data-luxor data-live-label={luxorPlannerCopy.live}
        data-verification-label={luxorPlannerCopy.verification} hidden={!luxor}>
        <span data-luxor-label>{luxor && luxorPlannerCopy[luxor.source]}</span>{" · "}
        <time data-luxor-time datetime={luxor?.ranAt}>{luxor?.ranAt.replace("T", " ").replace(/\.\d{3}Z$/, " UTC")}</time>{" · "}
        <span data-luxor-duration>{luxor && (luxor.durationMs / 1000).toFixed(2)}</span>{" s · "}
        <code data-luxor-id>{luxor?.sandboxId}</code>
      </p>
    </section>
  );
}
