# Cue

Cue schedules a Christmas dinner over iMessage. The Node 22 service hosts the companion page, receives Linq webhooks, and runs the reminder outbox. PostgreSQL keeps the schedule and queued work across restarts.

## Local development

```powershell
npm ci
Copy-Item .env.example .env
npm run typecheck
npm test
npm run sim -- --tz Africa/Lagos --now 2026-12-25T09:00:00
```

Put your local Postgres connection string in `DATABASE_URL` and a random secret of at least 32 characters in `HASH_SALT` to run the HTTP service with a database. Generate a salt once with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` and keep it the same across redeploys.

```powershell
npm run db:migrate
npm run dev
```

For Linq CLI forwarding, keep `LINQ_DRY_RUN=true`. If the temporary subscription's secret is unavailable, set `LINQ_VERIFY_SIGNATURES=false` in your local `.env`. Production requires signature verification.

```powershell
npx @linqapp/cli login --token <event-sandbox-token>
npx @linqapp/cli webhooks listen --forward-to http://localhost:8787/webhooks/linq --events message.received
```

## Hosting

Cue needs one continuously running Node service and a PostgreSQL database. The included [Dockerfile](Dockerfile) builds the app, applies migrations on startup, and serves the page and API on port 8787. Use a single app replica for this version.

The [Northflank Sandbox plan](https://northflank.com/pricing) offers always-on compute and a PostgreSQL add-on at no cost within its allowance, with a payment method required for verification. Create a Sandbox project, add private PostgreSQL, and link the add-on's `POSTGRES_URI` as the app's `DATABASE_URL`. Create a combined service from the source repository using the Dockerfile. Expose port 8787 as HTTP and use the generated HTTPS domain for `PUBLIC_BASE_URL`. Use `/healthz` as the HTTP health check.

On an existing always-on host, create the database and set the same variables. Install with `npm ci --include=dev`, run `npm run build`, apply `npm run db:migrate`, then start with `npm start`. Put an HTTPS reverse proxy or tunnel in front of the service if the host supplies no public HTTPS endpoint.

For a personal machine, [Tailscale Funnel](https://tailscale.com/docs/use-cases/application-testing/share-local-dev-server-with-internet) can give Cue a public HTTPS address. Bind Cue to `127.0.0.1` with `BIND_HOST=127.0.0.1`, then point `tailscale funnel 8787` at the app. Use the URL it prints as `PUBLIC_BASE_URL`. The machine, Cue process, and PostgreSQL must stay running for reminders to go out.

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | PostgreSQL connection string or the host's private database reference |
| `HASH_SALT` | Random 32-character or longer secret |
| `LINQ_VERIFY_SIGNATURES` | `true` |
| `LINQ_DRY_RUN` | `true` until the live Linq subscription is ready |
| `PUBLIC_BASE_URL` | Your production HTTPS URL |
| `LINQ_API_KEY`, `LINQ_PHONE_NUMBER`, `LINQ_WEBHOOK_SECRET` | Leave blank for initial dry-run deployment |
| `MS_PROJECT_ID`, `MS_PROJECT_SLUG`, `MS_INGEST_KEY` | From Merry Shipmas **Connect your app**. Set the ingest key on the service only. |
| `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` | Optional OpenAI-compatible provider. Built-in menu parsing runs when these are absent. |
| `DEFAULT_TZ`, `TESTER_HANDLE_HASHES`, `SEND_SOFT_LIMIT` | Optional. Defaults are `America/New_York`, an empty exclusion list, and 90 sends. |

Open the generated URL and `/stats.json`. The page shows **Number coming soon** with an empty `LINQ_PHONE_NUMBER`. With signature verification enabled, `POST /webhooks/linq` returns 503 until a signing secret is configured. For a signed dry-run smoke test, temporarily set a randomly generated test signing secret in `LINQ_WEBHOOK_SECRET`. Keep `LINQ_DRY_RUN=true` and replace the test secret with the live subscription secret when they issue it.

## Turn on live Linq

Once you have the Merry Shipmas sandbox key and number, set `LINQ_API_KEY`, `LINQ_PHONE_NUMBER`, and `PUBLIC_BASE_URL` in your local, ignored `.env`. Run from this repository with Node 22:

```powershell
npm ci
npm run subscribe
```

The command creates one subscription for `message.received`, `message.delivered`, and `message.failed` at `/webhooks/linq?version=2026-02-03`. It scopes the subscription to the supplied number. Copy the printed `LINQ_WEBHOOK_SECRET` into the hosted app environment with `LINQ_API_KEY` and `LINQ_PHONE_NUMBER`. Set `LINQ_DRY_RUN=false`, keep `LINQ_VERIFY_SIGNATURES=true`, and restart the service with those variables. The START and DEMO links appear when the number is set.

To exclude a tester, run `npm run hash -- <tester-handle>` with your production `HASH_SALT` and append the printed digest to `TESTER_HANDLE_HASHES`. Check the website counter and Merry Shipmas **Connect your app** page after the first real inbound text.

The [Linq send API](https://docs.linqapp.com/channel/imessage/api/resources/chats/subresources/messages/methods/send/) currently requires `parts` and `idempotency_key` inside `message`. Cue uses the documented wrapper with the outbox UUID as the key. The [Linq webhook guide](https://docs.linqapp.com/channel/imessage/guides/webhooks/) documents the versioned payloads and Standard Webhooks signature.
