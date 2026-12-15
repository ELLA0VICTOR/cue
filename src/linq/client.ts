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

export function dryRunLinq(print: (body: string) => void = console.log): LinqClient {
  return {
    async send({ body, idempotencyKey }) {
      print(body);
      return { messageId: `dry-run-${idempotencyKey}` };
    },
  };
}
