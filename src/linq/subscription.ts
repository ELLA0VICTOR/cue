import { z } from "zod";
import { webhookSecretSchema } from "../config.ts";
import { LINQ_API_BASE } from "./client.ts";

export const LINQ_WEBHOOK_PATH = "/webhooks/linq";
export const LINQ_WEBHOOK_VERSION = "2026-02-03";
export const LINQ_EVENTS = ["message.received", "message.delivered", "message.failed"] as const;

const input = z.object({
  apiKey: z.string().min(1),
  baseUrl: z.url({ protocol: /^https$/ }),
  phone: z.string().regex(/^\+[1-9]\d{6,14}$/).optional(),
});
const created = z.object({ id: z.string().min(1), signing_secret: webhookSecretSchema });

export async function subscribeLinq(apiKey: string, baseUrl: string, phone?: string, request: typeof fetch = fetch) {
  const options = input.safeParse({ apiKey, baseUrl, phone: phone || undefined });
  if (!options.success) throw new Error("Set LINQ_API_KEY and an HTTPS PUBLIC_BASE_URL. LINQ_PHONE_NUMBER may be blank.");
  const targetUrl = new URL(LINQ_WEBHOOK_PATH, options.data.baseUrl);
  targetUrl.searchParams.set("version", LINQ_WEBHOOK_VERSION);
  const response = await request(`${LINQ_API_BASE}/webhook-subscriptions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${options.data.apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      target_url: targetUrl.href, subscribed_events: LINQ_EVENTS,
      ...(options.data.phone ? { phone_numbers: [options.data.phone] } : {}),
    }),
    redirect: "error", signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`Linq subscription request failed (HTTP ${response.status})`);
  const result = created.safeParse(await response.json().catch(() => null));
  if (!result.success) throw new Error("Linq did not return the subscription ID and signing secret");
  return result.data;
}
