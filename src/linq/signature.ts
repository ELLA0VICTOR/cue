import { createHmac, timingSafeEqual } from "node:crypto";

export function verifyWebhookSignature(
  rawBody: Uint8Array, headers: Headers, secret: string, nowSeconds: number,
): boolean {
  const id = headers.get("webhook-id");
  const timestamp = headers.get("webhook-timestamp");
  const signatures = headers.get("webhook-signature");
  if (!id || !timestamp || !signatures || !/^\d{10,12}$/.test(timestamp) || !secret.startsWith("whsec_")) return false;
  if (Math.abs(nowSeconds - Number(timestamp)) > 300) return false;

  const key = Buffer.from(secret.slice(6), "base64");
  if (!key.length) return false;
  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.`).update(rawBody).digest();
  let valid = false;
  for (const signature of signatures.split(/\s+/)) {
    if (!/^v1,[A-Za-z0-9+/]{43}=$/.test(signature)) continue;
    const received = Buffer.from(signature.slice(3), "base64");
    if (received.length === expected.length) valid = timingSafeEqual(expected, received) || valid;
  }
  return valid;
}
