# AGENTS.md: rules for coding agents on Cue

Read SPEC.md first. It is the source of truth. If something in the code disagrees with SPEC.md, stop and ask.

## Goal
Cue is a Christmas dinner cook-along that lives entirely in an iMessage conversation through Linq. v1 must be live on Dec 16. Small, working, deployed beats big and unfinished.

## Hard rules
1. Every user-facing message string lives in `src/engine/copy.ts`. No inline copy anywhere else.
2. Planner code (`src/planner/*`) is pure functions with no I/O and no `Date.now()`. Pass `now` and time zones in. This is what makes it testable.
3. The LLM never decides cooking times for library dishes and never writes food-safety text. It only parses menus, maps cities to time zones, estimates custom dishes (marked "my estimate"), and answers short cooking questions.
4. Validate every webhook (Standard Webhooks signature over the raw body) and every LLM response (zod). Reject or fall back, never crash.
5. Webhook handler answers 200 fast and processes async. Dedupe on `event_id`.
6. Every outbound send goes through the outbox and uses `idempotency_key = outbox.id`. Nothing calls Linq directly from a request handler except the immediate reply path, which also writes an outbox row first.
7. Never put a URL in the first message to a new contact (Linq sandbox rule).
8. Never store raw phone numbers. Store `handle_hash` (sha256 with `HASH_SALT`) and the Linq `chat_id`.
9. Secrets only in env vars. Never commit `.env`, API keys, phone numbers or webhook secrets. Keep `.env.example` up to date.
10. Respect Linq rate limits: 30 messages per minute per pair; on 429 use `Retry-After`.
11a. Treat every outbound text as costly: the sandbox may cap messages. Batch steps, cap practice runs at 6 texts, never send a bare "ok" (SPEC.md section 5.1).
11b. Event telemetry (SPEC.md section 9.1) hashes the sender server-side; never send or log a raw phone number, never put `MS_INGEST_KEY` in browser code.
11. No dashboards, no logins, no admin UI. The landing page explains and links to the number; that's all.

## Working style
- TypeScript strict, ESM, Node 22. Hono, Drizzle + Postgres, zod, Luxon, Vitest.
- Run `npm run typecheck && npm test` before saying a task is done. Report the real output.
- Use `npm run sim` (dry-run Linq, fake clock) to check every conversation flow before testing on a real phone. Real phones cost sandbox contacts (max 100).
- Small commits with clear messages. Tag each daily release `vX.Y.Z` and add a dated `CHANGELOG.md` entry; the landing page reads it.
- Changelog entries that come from tester notes start with "From tester feedback:".
- Don't add dependencies beyond the stack without a one-line reason in the PR/commit message.
- If a Linq API detail is unclear, check docs.linqapp.com (iMessage Partner API v3) or the OpenAPI spec at cdn.linqapp.com/openapi/linq-api-v3.yaml rather than guessing, and note what you checked.

## Out of scope unless SPEC.md's version plan says otherwise
Helpers (v2), per-dish late (v2), photos/vision (v3), shopping list (v3), oven optimisation (v3), recap image (v4).
