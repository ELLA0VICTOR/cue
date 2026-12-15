import { describe, expect, it } from "vitest";
import { verifyWebhookSignature } from "../src/linq/signature.ts";
import { now, secret, sign } from "./fixtures/linq.ts";

const raw = Buffer.from('  { "text": "Jollof 🎄" }\r\n');

describe("Standard Webhooks", () => {
  it("checks the signature over the exact UTF-8 body bytes", () => {
    const headers = sign(raw);
    expect(verifyWebhookSignature(raw, headers, secret, now.toSeconds())).toBe(true);
    expect(verifyWebhookSignature(Buffer.from(raw.toString().trim()), headers, secret, now.toSeconds())).toBe(false);
  });

  it("rejects an old or future delivery and the wrong secret", () => {
    const at = now.toSeconds();
    expect(verifyWebhookSignature(raw, sign(raw, at - 301), secret, at)).toBe(false);
    expect(verifyWebhookSignature(raw, sign(raw, at + 301), secret, at)).toBe(false);
    const other = `whsec_${Buffer.alloc(24, 1).toString("base64")}`;
    expect(verifyWebhookSignature(raw, sign(raw), other, at)).toBe(false);
  });

  it("accepts a valid v1 entry among bad or unknown signatures", () => {
    const headers = sign(raw);
    headers.set("webhook-signature", `v2,unknown v1,${Buffer.alloc(32).toString("base64")} ${headers.get("webhook-signature")}`);
    expect(verifyWebhookSignature(raw, headers, secret, now.toSeconds())).toBe(true);
  });
});
