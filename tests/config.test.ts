import { describe, expect, it } from "vitest";
import { parseConfig } from "../src/config.ts";

describe("environment", () => {
  it("uses safe defaults and allows local forwarding without signature verification", () => {
    expect(parseConfig({})).toMatchObject({
      LINQ_VERIFY_SIGNATURES: true, LINQ_DRY_RUN: false, DEFAULT_TZ: "America/New_York", SEND_SOFT_LIMIT: 90,
    });
    expect(parseConfig({ LINQ_VERIFY_SIGNATURES: "false" }).LINQ_VERIFY_SIGNATURES).toBe(false);
  });

  it("rejects disabled signature verification in production", () => {
    expect(() => parseConfig({ NODE_ENV: "production", LINQ_VERIFY_SIGNATURES: "false" }))
      .toThrow(/LINQ_VERIFY_SIGNATURES \(Must be true in production\)/);
  });
});
