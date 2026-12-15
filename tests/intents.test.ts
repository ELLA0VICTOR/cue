import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { detectIntent } from "../src/engine/intents.ts";

const now = DateTime.fromISO("2026-12-25T09:00", { zone: "Africa/Lagos" });

describe("intent routing", () => {
  it.each([
    ["hi", "greet"], ["hello", "greet"], ["hey", "greet"], ["START", "greet"], ["menu", "greet"],
    ["demo", "demo"], ["try", "demo"], ["practice", "practice"], ["practice: jollof at 7", "practice"],
    ["ok", "confirm"], ["yes", "confirm"], ["go", "confirm"], ["start cooking", "confirm"], ["👍", "confirm"],
    ["done", "done"], ["did it", "done"], ["✅", "done"], ["finished", "done"],
    ["late 20", "late"], ["running 20 min late", "late"], ["20 mins behind", "late"], ["behind", "late"],
    ["next", "next"], ["what's next", "next"], ["now?", "next"],
    ["plan", "plan"], ["schedule", "plan"], ["show plan", "plan"], ["skip moi moi", "skip"],
    ["helper", "helper"], ["add helper", "helper"], ["invite", "helper"], ["join MOI482", "join"],
    ["STOP", "stop"], ["cancel", "stop"], ["Unsubscribe", "stop"],
    ["delete", "delete"], ["delete my data", "delete"], ["help", "help"], ["?", "help"],
    ["jollof for 30, chicken at 7", "menu"], ["can I use basmati?", "other"],
  ])("routes %s as %s", (input, kind) => {
    expect(detectIntent(input, now).kind).toBe(kind);
  });

  it("keeps intent parameters and uses 15 minutes when no delay is supplied", () => {
    expect(detectIntent("running 20 min late", now)).toEqual({ kind: "late", minutes: 20 });
    expect(detectIntent("behind", now)).toEqual({ kind: "late", minutes: 15 });
    expect(detectIntent("skip moi moi", now)).toEqual({ kind: "skip", dish: "moi moi" });
    expect(detectIntent("practice jollof at 7", now)).toEqual({ kind: "practice", menu: "jollof at 7" });
  });
});
