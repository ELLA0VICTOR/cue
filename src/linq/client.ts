export interface LinqClient {
  send(input: { chatId: string; body: string; idempotencyKey: string }): Promise<{ messageId: string }>;
  startTyping?(chatId: string): Promise<void>;
  stopTyping?(chatId: string): Promise<void>;
}

export class LinqSendError extends Error {
  readonly status: number;
  readonly retryAfterMs?: number;

  constructor(status: number, retryAfterMs?: number) {
    super(`Linq returned HTTP ${status}`);
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

export function dryRunLinq(print: (body: string, chatId: string) => void = (body) => console.log(body)): LinqClient {
  return {
    async send({ body, chatId, idempotencyKey }) {
      print(body, chatId);
      return { messageId: `dry-run-${idempotencyKey}` };
    },
  };
}
import { z } from "zod";

export const LINQ_API_BASE = "https://api.linqapp.com/api/partner/v3";


const messageResponse = z.object({ message: z.object({ id: z.string().min(1) }) });
const rateResponse = z.object({ error: z.object({ retry_after: z.number().nonnegative() }) });
const sandboxRecipientError = z.object({ error: z.object({ code: z.literal(2008) }) });

function retryAfter(value: string | null, now: number): number | undefined {
  if (!value) return undefined;
  if (/^\d+$/.test(value)) {
    const seconds = Number(value);
    return Number.isSafeInteger(seconds * 1000) ? seconds * 1000 : undefined;
  }
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(date - now, 0) : undefined;
}

export function fetchLinq(apiKey: string, request: typeof fetch = fetch, now = Date.now): LinqClient {
  async function call(chatId: string, path: string, method: string, body?: unknown): Promise<Response> {
    const response = await request(`${LINQ_API_BASE}/chats/${encodeURIComponent(chatId)}/${path}`, {
      method, headers: { Authorization: `Bearer ${apiKey}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}), redirect: "error", signal: AbortSignal.timeout(5000),
    });
    if (response.ok) return response;
    if (path === "messages" && response.status === 403) {
      const blocked = sandboxRecipientError.safeParse(await response.json().catch(() => null));
      if (blocked.success) console.warn("Linq sandbox rejected the recipient (code=2008)");
    }
    let delay: number | undefined;
    if (response.status === 429) {
      delay = retryAfter(response.headers.get("Retry-After"), now());
      if (delay === undefined) {
        const parsed = rateResponse.safeParse(await response.json().catch(() => null));
        if (parsed.success) delay = parsed.data.error.retry_after * 1000;
      }
    }
    throw new LinqSendError(response.status, delay);
  }

  return {
    async send({ chatId, body, idempotencyKey }) {
      const response = await call(chatId, "messages", "POST", {
        message: { parts: [{ type: "text", value: body }], idempotency_key: idempotencyKey },
      });
      const parsed = messageResponse.safeParse(await response.json().catch(() => null));
      if (!parsed.success) throw new Error("Linq returned an invalid message response");
      console.info("Linq accepted outbound message");
      return { messageId: parsed.data.message.id };
    },
    async startTyping(chatId) { await call(chatId, "typing", "POST"); },
    async stopTyping(chatId) { await call(chatId, "typing", "DELETE"); },
  };
}
