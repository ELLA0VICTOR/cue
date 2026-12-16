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

  it("disables the Luxor planner when its optional key is blank", () => {
    expect(parseConfig({ LUXOR_API_KEY: "  " }).LUXOR_API_KEY).toBeUndefined();
  });

  it("boots in signed production dry-run mode without live Linq credentials", () => {
    const env = {
      NODE_ENV: "production", DATABASE_URL: "postgresql://localhost/cue",
      HASH_SALT: "fake-production-salt-for-tests-12345", LINQ_DRY_RUN: "true", LINQ_PHONE_NUMBER: "",
    };
    expect(parseConfig(env)).toMatchObject({ LINQ_DRY_RUN: true, LINQ_VERIFY_SIGNATURES: true });
    expect(() => parseConfig({ ...env, LINQ_DRY_RUN: "false" })).toThrow(/LINQ_API_KEY/);
  });
});
