export function Bubble({ text, side, at, from, wait, playback }: {
  text: string;
  side: "me" | "cue";
  at?: number;
  from?: number;
  wait?: number;
  playback?: boolean;
}) {
  return <span class={`m ${side}`} data-turn={playback} data-at={at} data-from={from} data-wait={wait}>{text}</span>;
}
