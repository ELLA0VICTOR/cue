import { createHmac } from "node:crypto";
import { setImmediate as drain } from "node:timers/promises";
import { describe, expect, it, vi } from "vitest";
import { createTelemetry } from "../src/stats/telemetry.ts";
import { sender } from "./fixtures/linq.ts";

describe("Merry Shipmas event telemetry", () => {
  it("sends the exact HMAC identifier with a 3 s timeout and no raw handle", async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 }));
    const timeout = vi.spyOn(AbortSignal, "timeout");
    const projectId = "fixture-project";
    const ingestKey = "fixture-key";
    try {
      createTelemetry({ projectId, ingestKey, request })(sender, false);
      expect(request).not.toHaveBeenCalled();
      await drain();
      const expected = createHmac("sha256", ingestKey).update(`${projectId}:linq:${sender}`).digest("hex").slice(0, 24);
      expect(request).toHaveBeenCalledExactlyOnceWith("https://app.merryshipmas.com/api/v1/public/users", expect.objectContaining({
        method: "POST", redirect: "error",
        headers: { "Content-Type": "application/json", "X-MS-Ingest-Key": ingestKey },
        body: JSON.stringify({ project_id: projectId, channel: "linq", hashed_person_id: `u_${expected}` }),
      }));
      expect(String(request.mock.calls[0]?.[1]?.body)).not.toContain(sender);
      expect(timeout).toHaveBeenCalledWith(3000);
    } finally {
      timeout.mockRestore();
    }
  });

  it("skips testers, dry-run events, and missing config, and absorbs a failed request", async () => {
    const request = vi.fn<typeof fetch>().mockRejectedValue(new Error("service unavailable"));
    const options = { projectId: "id", ingestKey: "key", request };
    createTelemetry(options)(sender, true);
    createTelemetry({ ...options, dryRun: true })(sender, false);
    createTelemetry({ request })(sender, false);
    createTelemetry(options)(sender, false);
    await drain();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("logs only the ingest HTTP status, including for a rejected event", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => undefined);
    const request = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response("Private response body", { status: 403 }));
    try {
      const ping = createTelemetry({ projectId: "fixture-project", ingestKey: "fixture-key", request });
      ping(sender, false);
      ping(sender, false);
      await drain();
      expect(log.mock.calls).toEqual([
        ["Merry Shipmas ingest HTTP 204"],
        ["Merry Shipmas ingest HTTP 403"],
      ]);
    } finally {
      log.mockRestore();
    }
  });
});
