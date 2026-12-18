<p align="center">
  <img src="./public/favicon.svg" width="72" height="72" alt="Cue logo" />
</p>

<h1 align="center">Cue</h1>

<p align="center"><strong>Christmas dinner, cued by text.</strong></p>

<p align="center">
  Text your menu and dinner time. Cue sends each cooking step when it’s due, and helpers can claim and finish dishes in their own iMessage chats.
</p>

<p align="center">
  <a href="https://cue.dixmail.xyz/#practice"><strong>Try the web practice</strong></a> ·
  <a href="#try-it">iPhone instructions</a> ·
  <a href="https://cue.dixmail.xyz/practice/plan">Oven planner</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="./CHANGELOG.md">Changelog</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Linq-iMessage-1676DF?style=for-the-badge&amp;labelColor=1F2A26" alt="Linq iMessage" />
  <img src="https://img.shields.io/badge/Node.js-22-5FA04E?style=for-the-badge&amp;logo=nodedotjs&amp;logoColor=white&amp;labelColor=1F2A26" alt="Node.js 22" />
  <img src="https://img.shields.io/badge/TypeScript-Strict-3178C6?style=for-the-badge&amp;logo=typescript&amp;logoColor=white&amp;labelColor=1F2A26" alt="TypeScript strict mode" />
  <img src="https://img.shields.io/badge/Hono-SSR-F65C2A?style=for-the-badge&amp;logo=hono&amp;logoColor=white&amp;labelColor=1F2A26" alt="Server-rendered Hono" />
  <img src="https://img.shields.io/badge/PostgreSQL-Drizzle-4169E1?style=for-the-badge&amp;logo=postgresql&amp;logoColor=white&amp;labelColor=1F2A26" alt="PostgreSQL with Drizzle" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Luxor-Sandbox-225441?style=for-the-badge&amp;labelColor=1F2A26" alt="Luxor Agent Cloud sandbox" />
  <img src="https://img.shields.io/badge/Shelled-One_Oven-B73B25?style=for-the-badge&amp;labelColor=1F2A26" alt="Oven planner built with Shelled" />
  <img src="https://img.shields.io/badge/Northflank-Docker-24548E?style=for-the-badge&amp;logo=docker&amp;logoColor=white&amp;labelColor=1F2A26" alt="Docker on Northflank" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-225441?style=for-the-badge&amp;labelColor=1F2A26" alt="MIT License" /></a>
</p>

<p align="center">
  <a href="https://cue.dixmail.xyz/"><img src="./public/og.png" width="880" alt="Cue's iMessage conversation showing a jollof reminder and the plan shifting after LATE 20" /></a>
</p>

## Try it

Cue was built for the **Merry Shipmas Linq challenge**. The live app’s companion site gives judges a browser rehearsal and the current sandbox number. The dinner itself can be planned, delegated, and finished in iMessage.

| Browser practice · no iPhone or signup | iMessage · live Linq sandbox |
| --- | --- |
| [Open web practice](https://cue.dixmail.xyz/#practice). Tap **OK** to start the sped-up dinner, **DONE** after a reminder, then **LATE 20**. The timeline moves with the chat. Tap **Undo** to restore the previous timing. | [Open Cue](https://cue.dixmail.xyz/). From Apple Messages, text <code>activate</code> to the displayed number first. Then send <code>DEMO</code> for the sped-up cook-along or <code>START</code> to enter a menu. |
| **See a helper take over a dish** opens the host and helper chats side by side. Find the helper’s reminder and the host’s completion text. | To try a real plan, send <code>jollof for 8, dodo, eat at 7 PM</code>, answer the city prompt if it appears, and reply <code>OK</code>. A second iMessage contact can join using the host’s code. |
| [Try the one-oven dinner](https://cue.dixmail.xyz/practice/plan). The sample shows when turkey, mac and cheese, and roast potatoes use the same oven at different temperatures. | Every helper also sends <code>activate</code> before <code>JOIN &lt;code&gt;</code>. Judges using one device can see both roles in the browser preview. |

The browser rehearsals use an accelerated clock and in-memory conversations. They do not send iMessages.

## How Cue works

| Stage | What the cook does | What Cue does |
| --- | --- | --- |
| **Plan** | Send dishes, servings, and an eat time. | Clarifies missing details, resolves the local clock, and builds a schedule backwards from dinner. The draft shows servings and timing assumptions before the host confirms. |
| **Cook** | Reply `OK`, then follow the reminders. | Batches nearby work and texts it when due. `DONE` on an active step marks it complete. On a soak, steam, or other passive step, it records the start and keeps later times in place. |
| **Recover** | Send `NEXT`, `PLAN`, `LATE 20`, or `SKIP <dish>`. | Shows the next step or remaining plan, moves pending work when the host is late, and removes future reminders for a skipped dish. `STOP` ends the dinner’s reminders. |
| **Delegate** | Send `HELPER` and share the join code with a second cook. | Sends the assigned dish’s reminders to the helper. The host sees progress without forwarding messages or tracking who has replied. |

### A helper handoff over iMessage

1. **Host** sends `HELPER` after saving a dinner plan. Cue returns a join code. Up to four helpers can join a dinner, and the code expires at dinner or after 24 hours, whichever comes first.
2. **Helper** sends `activate`, then `JOIN <code>`, gives a first name, and picks a dish by number or sends `ANY` for the next available dish. The helper can send `OK` to confirm readiness.
3. **Cue** sends that dish’s upcoming tasks to the helper. When the helper completes an active step, Cue texts the host, for example, “Ada finished: peel and slice the plantains, then fry the plantains.”
4. **Helper** can send `LATE 20` to move their own pending work. If the delay pushes service back, the host sees a direct update such as “Ada moved Dodo back 20 min. Dinner is now at 7:20 PM.” `HELPERS` lists assignments, and `LEAVE` hands the helper’s remaining reminders back to the host.

## Architecture

Cue runs a single Hono service with one scheduler and a PostgreSQL database. The companion page uses server-side Hono JSX and a small browser bundle.

```mermaid
flowchart TD
    MSG["Host and helper iMessage chats"] --> LINQ["Linq iMessage API"]
    LINQ --> HOOK["Hono webhook · signature verification"]
    HOOK --> INBOX["PostgreSQL inbox · event deduplication"]
    INBOX --> ENGINE["Conversation engine · shared dinner and ownership"]
    ENGINE --> PLAN["Deterministic planner · local or Luxor"]
    PLAN --> OVEN["Shelled · one-oven scheduling"]
    OVEN --> ENGINE
    ENGINE --> OUTBOX["PostgreSQL outbox · replies and reminders"]
    OUTBOX --> SCHEDULER["Single scheduler · due messages and retries"]
    SCHEDULER --> LINQ
```

| Layer | Technology | Responsibility |
| --- | --- | --- |
| Messaging | Linq Partner API v3, Standard Webhooks | Accepts inbound iMessages and delivery receipts. Validates signatures before enqueueing verified events. |
| App and browser | Node.js 22, TypeScript, Hono JSX, esbuild | Hosts the public page, browser practice, and webhook in one service. |
| Planning | Luxon, Zod, typed dish library | Resolves time zones, validates inputs, and schedules the tested dish durations. |
| Storage and delivery | PostgreSQL, Drizzle | Persists conversations, assignments, and reminders. Uses the outbox ID as Linq’s idempotency key and respects `Retry-After` on HTTP 429. |
| Verification | Vitest, fake-clock simulator | Checks scheduling, helper ownership, delivery, signatures, and browser practice without sending live messages. |
| Hosting | Northflank, Docker | Builds and runs one service with a private PostgreSQL addon and automatic startup migrations. |

### Repository map

| Area | Start here |
| --- | --- |
| Conversation commands and replies | [Router](src/engine/router.ts), [copy](src/engine/copy.ts), [helper flow](src/engine/flows/helpers.ts) |
| Menu, schedule, and oven planning | [Planner](src/planner/), [Shelled integration](src/planner/ovenSchedule.ts) |
| Message ingress and delivery | [Webhook](src/http/webhook.ts), [Linq client](src/linq/client.ts), [scheduler](src/scheduler/loop.ts) |
| Web practice | [Landing routes](src/http/landing.ts), [practice session](src/web/practiceSession.ts), [helper preview](src/web/helperPractice.ts) |
| Storage and startup | [Schema](src/db/schema.ts), [migrations](drizzle/), [Dockerfile](Dockerfile) |

## Built with Shelled

Shelled supplied [`ovenPlan.ts`](src/planner/ovenPlan.ts) and [its original tests](src/planner/ovenPlan.test.ts) in [commit `a40af3a`](https://github.com/ELLA0VICTOR/cue/commit/a40af3a9676e9c095da5d8210dab12048cf482a0). Cue applies the one-oven planner after building the dinner schedule, whether that schedule came from local compute or Luxor. It keeps cooking durations intact and fits dishes around oven capacity and temperature changes. If a clash remains, Cue keeps the original times and suggests a second oven or a stovetop alternative.

The [oven practice page](https://cue.dixmail.xyz/practice/plan) shows the result as time and temperature blocks, alongside the same summary format the cook gets by text.

## Luxor Agent Cloud

When `LUXOR_API_KEY` is configured, Cue uses the [Luxor Sandbox SDK](https://luxor.ai/docs/sandbox/sdk) from [`src/luxor/planner.ts`](src/luxor/planner.ts). It sends a parsed menu and scheduling inputs to the same deterministic planner bundled by [`scripts/luxor-runner.ts`](scripts/luxor-runner.ts). The VM runs with network access disabled and a 60-second deadline. Sender identity and Linq credentials stay on Cue’s server. Cue closes the sandbox after the job and falls back to local planning if the key is absent, a job is already running, or the sandbox fails.

The [public stats endpoint](https://cue.dixmail.xyz/stats.json) includes the latest successful sandbox run from the current process. A bundled verification run is labelled separately until a live run is available. The recorded verification returned **19 steps in 7.555 seconds**, including cleanup, for jollof, chicken, moi moi, and dodo. Sandbox ID `01a27f4d-3782-72e6-8cf1-f3b80430ff49`.

<details>
<summary>Reproduce the sandbox run</summary>

Set `LUXOR_API_KEY` in the ignored local `.env`. Build the runner, then use the simulator. This uses real Luxor compute and keeps outgoing texts in the terminal.

```powershell
npm run build
npm run sim -- --luxor --tz Africa/Lagos --now 2026-12-25T09:00:00
```

Enter `jollof for 30, chicken, moi moi, dodo. eat at 7`, then `/quit` to print the sandbox result. The original network probe against [King Arthur Baking’s shortbread recipe](https://www.kingarthurbaking.com/recipes/shortbread-cookies-recipe) could not resolve the hostname in the restricted workspace. Cue ships offline sandbox planning. [Luxor network restrictions](https://luxor.ai/docs/sandbox/sessions#restricted-network) · [Luxor CLI reference](https://luxor.ai/docs/sandbox/cli)

</details>

## Changes from reviewer feedback

| Feedback | What shipped |
| --- | --- |
| @duc-34 asked for a clearer way to test Cue without an iPhone. | v1.1.0 puts the web practice at the top of the landing page, alongside the iPhone activation instructions. |
| @zhanghui reported confusion with the desktop demo and asked for an in-browser chat. | v1.1.2 added working **OK**, **DONE**, **LATE 20**, and **Undo** controls tied to the browser timeline. |
| Linq’s v4 ask was to let someone finish a task over iMessage. | v1.3.0 added join codes, dish assignments, and host notifications. v1.3.1 added a direct serving-time update when a helper’s delay pushes dinner back. |

The [full changelog](./CHANGELOG.md) records releases and planned work. The [live changelog](https://cue.dixmail.xyz/changelog) shows what’s deployed.

## Run locally

With Node.js 22 installed, start with the simulator. It needs no database or provider keys.

```powershell
npm ci
npm run sim -- --tz Africa/Lagos --now 2026-12-25T09:00:00
```

Try `jollof for 8, dodo, eat at 7 PM`, `OK`, and `/ff 4h`. Use `/as ada` and `/as host` to switch between two simulated chats for a helper test. Use `/quit` to exit.

To run the HTTP app with local PostgreSQL, create `.env` if it does not exist, then set `DATABASE_URL` and `HASH_SALT`. Keep the same salt across restarts and deploys.

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
npm run db:migrate
npm run dev
```

The local app uses port `8787` by default. Keep `LINQ_DRY_RUN=true` while testing locally. Run `npm run typecheck`, `npm test`, and `npm run build` before shipping a change.

Set `CUE_TEST_DATABASE_URL` to a local PostgreSQL connection to include the country-count integration test in `npm test`. The test uses temporary tables.

## Deployment and operations

The [Dockerfile](./Dockerfile) runs pending database migrations before opening port `8080`. PostgreSQL advisory locks protect migrations and ensure only one scheduler runs. For the Northflank Sandbox, use **one combined service, one private PostgreSQL addon, and one application instance** with autoscaling off. Confirm Sandbox coverage on your team’s billing page. [Northflank pricing](https://northflank.com/pricing)

<details>
<summary>Northflank setup and environment variables</summary>

1. Create a project in a supported Northflank region. Create a private PostgreSQL addon with one primary, no read replicas, and the smallest included plan.
2. Create a runtime secret group named `cue-env`. Link the addon’s private `POSTGRES_URI` to `DATABASE_URL`. If the normal database user lacks migration permissions, also link `POSTGRES_URI_ADMIN` to `DATABASE_BOOTSTRAP_URL` for the first deploy. Remove the admin link after migrations succeed.
3. Create one **Combined** service from the GitHub repository’s `main` branch. Use `/Dockerfile` and build context `/`. Inherit `cue-env`. Expose public HTTP on container port `8080` and configure HTTP readiness at `/healthz`. Keep one replica on the smallest included compute plan.
4. Put the service’s public HTTPS origin into `PUBLIC_BASE_URL`, then restart the service. Check `/healthz` for HTTP 200 and look for one `Cue scheduler started (dry-run=true)` line in the startup logs. With an empty `LINQ_PHONE_NUMBER`, the landing page shows **Number coming soon**.
5. Check **Billing → Usage** for the project once usage reporting updates. [Combined services](https://northflank.com/docs/v1/application/getting-started/build-and-deploy-your-code) · [Linked database secrets](https://northflank.com/docs/v1/application/databases-and-persistence/connect-database-secrets-to-workloads) · [Health checks](https://northflank.com/docs/v1/application/observe/configure-health-checks) · [Billing](https://northflank.com/docs/v1/application/billing/monitor-spending)

| Variables | Configuration |
| --- | --- |
| `NODE_ENV`, `PORT`, `PUBLIC_BASE_URL` | Set production mode, container port `8080`, and the public HTTPS origin. |
| `DATABASE_URL`, `DATABASE_BOOTSTRAP_URL` | Use the application PostgreSQL URL and, if needed, a temporary admin URL for initial migrations. |
| `HASH_SALT`, `TESTER_HANDLE_HASHES` | Set a stable random salt of at least 32 characters. Optionally exclude test identities with a comma-separated list of hashes. |
| `LINQ_DRY_RUN`, `LINQ_VERIFY_SIGNATURES` | Start with both set to `true`. Enable live sends after setting the Linq credentials. Signature verification is required in production. |
| `LINQ_API_KEY`, `LINQ_PHONE_NUMBER`, `LINQ_WEBHOOK_SECRET` | Supply the API key, the sending number in E.164 format, and the subscription signing secret when ready to go live. |
| `LUXOR_API_KEY` | Optional. Enables the sandbox planner. |
| `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` | Optional OpenAI-compatible menu parser and cooking Q&A. Cue includes a deterministic menu parser. |
| `MS_PROJECT_ID`, `MS_PROJECT_SLUG`, `MS_INGEST_KEY` | Optional Merry Shipmas integration. Keep the ingest key server-side. |
| `DEFAULT_TZ`, `SEND_SOFT_LIMIT` | Optional. Defaults are `America/New_York` and 90 sends before the soft-limit warning. |

The same service can run on another always-on host with PostgreSQL and a public HTTPS origin. Install with `npm ci --include=dev`, build with `npm run build`, apply `npm run db:migrate`, and start with `npm start`. See [`.env.example`](./.env.example) for the complete configuration template.

</details>

<details>
<summary>Register and verify live Linq</summary>

1. Add `LINQ_API_KEY`, `LINQ_PHONE_NUMBER`, and `PUBLIC_BASE_URL` to the ignored local `.env`. Run `npm ci`, then `npm run subscribe` from the repository.
2. The script registers `message.received`, `message.delivered`, and `message.failed` at `/webhooks/linq?version=2026-02-03`. Linq returns the signing secret when the subscription is created. Save it as `LINQ_WEBHOOK_SECRET` in the local `.env` and the service’s runtime secrets.
3. Add the API key, phone number, and public origin to `cue-env`. Keep `LINQ_VERIFY_SIGNATURES=true`, set `LINQ_DRY_RUN=false`, and restart the service. Check `/healthz`, then use the iPhone test above.
4. In service logs, look for `Cue scheduler started (dry-run=false)`, `Linq inbound text processed`, `Linq accepted outbound message`, and `Linq delivery confirmed`. If the sandbox refuses an outbound reply with code 2008, Cue logs the rejection. Send `activate` from the same iMessage address before retrying. [Linq webhook guide](https://docs.linqapp.com/channel/imessage/guides/webhooks/) · [Linq send API](https://docs.linqapp.com/channel/imessage/api/resources/chats/subresources/messages/methods/send/)

For temporary local forwarding, keep `LINQ_DRY_RUN=true`. Sign in with `npx @linqapp/cli login --token <event-sandbox-token>`, then run `npx @linqapp/cli webhooks listen --forward-to http://localhost:8787/webhooks/linq --events message.received`. If the listener does not supply a signing secret, use `LINQ_VERIFY_SIGNATURES=false` in local development only.

</details>

### Privacy and public metrics

Cue hashes sender handles before storing identities. Signed webhook events are deduplicated, and live delivery goes through the outbox. Dry-run traffic is excluded from live delivery and official telemetry. When Merry Shipmas ingestion is configured, Cue sends a keyed digest server-side. The landing page displays the official count when the public leaderboard returns the project’s slug.

### Linq checklist endpoints

| Route | Successful response |
| --- | --- |
| `GET /api/health` | `{"status":"ok"}`, the same database health check as `/healthz`. |
| `GET /api/turns` | `{"source":"live","count":2,"turns":[{"direction":"outbound","status":"delivered"},{"direction":"inbound","status":"processed"}]}`. Up to five processed inbound and sent outbound iMessage events, newest first. Outbound states are `accepted`, `delivered`, or `failed`. |
| `POST /api/brain` | Send `{"message":"jollof and dodo at 7 PM"}` or `{}` for the built-in sample. Returns `status`, `mode`, `dishCount`, `stepCount`, and `ovenBlockCount`. |

The mirror shows transport statuses only. The browser tester runs the planner locally and returns counts without sending iMessages or event telemetry. Both are linked from web practice.

To exclude a test identity, run `npm run hash -- <tester-handle>` with the production `HASH_SALT` and add the resulting digest to `TESTER_HANDLE_HASHES`. The [public stats](https://cue.dixmail.xyz/stats.json) and [health check](https://cue.dixmail.xyz/healthz) are available without credentials.

## License

[MIT](./LICENSE) · [Product specification](./SPEC.md) · [Release history](./CHANGELOG.md)
