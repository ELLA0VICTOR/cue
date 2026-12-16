# Cue

Cue schedules a Christmas dinner over iMessage. The Node 22 service hosts the companion page, receives Linq webhooks, and runs the reminder outbox. PostgreSQL keeps the schedule and queued work across restarts.

## Built with Shelled

Shelled supplied [the oven planner](src/planner/ovenPlan.ts) and [its original tests](src/planner/ovenPlan.test.ts) in [commit `a40af3a`](https://github.com/ELLA0VICTOR/cue/commit/a40af3a9676e9c095da5d8210dab12048cf482a0). The integration runs after Cue builds the schedule locally or in Luxor. It preserves cooking durations and falls back to the original schedule on an unresolved clash or planner error.

Try a turkey dinner in [web practice](https://cue.dixmail.xyz/practice/plan) to see the oven timeline and the same plan reply Cue sends by text.

## Luxor Agent Cloud planner

When `LUXOR_API_KEY` is set, Cue parses the menu on its server and uses the [Sandbox SDK](https://luxor.ai/docs/sandbox/sdk) from [src/luxor/planner.ts](src/luxor/planner.ts). It uploads a bundled copy of [scripts/luxor-runner.ts](scripts/luxor-runner.ts) and a JSON request containing the parsed menu, time zone, and scheduling times. The VM runs the same deterministic planner as Cue. Both directions of networking are disabled in the VM. The SDK key, contact identity, and Linq credentials stay on Cue's server.

Cue closes each session after the job and sets a 60-second deadline and VM lifetime. If the key is absent, another sandbox job is in flight, or an SDK call fails, Cue schedules locally. The reply and outbox use the same flow in either case. `/stats.json` exposes the latest successful run in the current process as `luxorPlanner`. When there hasn't been a live run in that process, the landing page labels the bundled verification run below as a test.

### Verify a run

Add `LUXOR_API_KEY` to your ignored local `.env`. Build the runner before using the simulator. The `--luxor` flag runs real sandbox compute and keeps outgoing texts in the terminal.

```powershell
npm run build
npm run sim -- --luxor --tz Africa/Lagos --now 2026-12-25T09:00:00
```

Enter `jollof for 30, chicken, moi moi, dodo. eat at 7`, then `/quit` to print the sandbox result. Verified December 16, 2026 at 14:42:16 UTC in sandbox `01a27f4d-3782-72e6-8cf1-f3b80430ff49`. The run finished in 7.555 seconds, including cleanup. The planner returned 19 steps, starting at 12:55 for a 19:00 dinner in Africa/Lagos.

The recipe connectivity probe used [King Arthur Baking's shortbread recipe](https://www.kingarthurbaking.com/recipes/shortbread-cookies-recipe) in sandbox `01a27f46-9445-710f-9d34-352b7dd5bf41`. The workspace reported `RESTRICTED_NETWORK`, the recipe hostname could not resolve, and Chromium timed out. The probe closed after 17.287 seconds. Cue ships the offline planner path. [Network restrictions](https://luxor.ai/docs/sandbox/sessions#restricted-network) · [CLI reference](https://luxor.ai/docs/sandbox/cli)

For production, add `LUXOR_API_KEY` as a runtime secret in Northflank's `cue-env`, then restart **Services → cue**. Send a new menu with a dinner time and check the landing page or `/stats.json` for a run marked `live`.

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

Cue needs one continuously running Node service and a PostgreSQL database. The [Dockerfile](Dockerfile) applies migrations before starting the server, then listens on `PORT` (8080 by default in the container). The migrator locks the database while applying pending migrations, and the app acquires a separate lock before starting the scheduler. Use one app replica.

### Northflank Developer Sandbox

1. Open your team's **Billing → Plans** and confirm **Developer Sandbox** is active. Northflank requires a payment method for verification. Keep the project on Northflank Cloud and under the Sandbox allowance. [Northflank pricing](https://northflank.com/pricing)
2. Choose **Create new → Project**. Enter `cue` and select **Europe – West** (`europe-west`). Use **US – East** only if Europe – West is unavailable to your Sandbox. Keep the app and DB in this project. [Northflank regions](https://northflank.com/cloud/northflank/regions)
3. In the project, choose **Create new → Addon → PostgreSQL**. Name it `cue-postgres`. Use the smallest Sandbox compute and storage options the form offers, one primary and zero read replicas. Leave **Publicly accessible** off. Use the default database version and leave paid backup options off. [PostgreSQL addon](https://northflank.com/docs/v1/application/databases-and-persistence/deploy-databases-on-northflank/deploy-postgresql-on-northflank)
4. Open **Secrets → Create secret group**. Name it `cue-env` and select **Runtime variables**. Under **Linked addons**, configure `cue-postgres`, select its private **`POSTGRES_URI`** field, and add `DATABASE_URL` as its alias. Use the standard URI, which starts with `postgresql://`, and leave the linked value masked. Also link the private `POSTGRES_URI_ADMIN` field as `DATABASE_BOOTSTRAP_URL` for the first deploy. This lets the migrator grant the normal account permission to set up tables and its migration history in the Cue database. Apply the group to the Cue service. If that service does not exist yet, let the group apply to the new project's only service. [Linked addon secrets](https://northflank.com/docs/v1/application/databases-and-persistence/connect-database-secrets-to-workloads)
5. Add the following values to `cue-env`. Generate `HASH_SALT` in your local terminal with the command below. Keep credential values in the runtime secret group. Leave the optional keys empty or unset if the form requires a value.

   ```powershell
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

   | Key | Initial value |
   |---|---|
   | `HASH_SALT` | The random value from your terminal. Keep it unchanged across deploys. |
   | `PORT` | `8080` |
   | `LINQ_DRY_RUN` | `true` |
   | `LINQ_VERIFY_SIGNATURES` | `true` |
   | `LINQ_API_KEY`, `LINQ_PHONE_NUMBER`, `LINQ_WEBHOOK_SECRET` | Blank |
   | `MS_PROJECT_ID`, `MS_PROJECT_SLUG`, `MS_INGEST_KEY` | Blank |
   | `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` | Blank |
   | `PUBLIC_BASE_URL` | Blank until the service has a public URL |

6. In the team dashboard, open **Integrations → Git → Link GitHub** and grant access to the private `cue` repository. Choose **Create new → Service → Combined**. Set name `cue`, repository to your GitHub `cue` repository, branch `main`, build method **Dockerfile**, Dockerfile path `/Dockerfile`, and build context `/`. Keep the default Sandbox build resources and image command. Confirm the service inherits `cue-env`. Under **Networking**, set name `http`, port `8080`, protocol **HTTP**, accessibility **Public**. Under **Resources**, select the smallest included deployment plan (`nf-compute-10` if offered, 0.1 vCPU and 256 MiB), set instances to `1`, and leave autoscaling off. Choose **Recreate** under **Advanced resource options → Pod rollout strategy** if available. Set an HTTP readiness probe on port `8080`, path `/healthz`. Create the service. [Git integration](https://northflank.com/docs/v1/application/getting-started/link-your-git-account) · [Combined services](https://northflank.com/docs/v1/application/getting-started/build-and-deploy-your-code) · [Health checks](https://northflank.com/docs/v1/application/observe/configure-health-checks)
7. Once the deployment is ready, copy its generated public HTTPS URL from the service's networking page. Northflank currently documents generated `*.code.run` addresses. In `cue-env`, unlink `POSTGRES_URI_ADMIN`, save the displayed URL as `PUBLIC_BASE_URL`, and save the group. Open **Services → cue** and click **Restart**. The standard `POSTGRES_URI` link remains the source of `DATABASE_URL`. Check `/healthz` for HTTP 200, the page for **Number coming soon** and no SMS links, and the current container logs for one `Cue scheduler started (dry-run=true)` line. [Public ports](https://northflank.com/docs/v1/application/network/configure-ports) · [Secret group restarts](https://northflank.com/docs/v1/application/secure/manage-secret-groups)
8. Confirm **Billing → Usage → By project → cue** shows no charge. You can also inspect **cue → Settings → Billing**. Usage updates hourly. [Northflank billing](https://northflank.com/docs/v1/application/billing/monitor-spending)

### Other hosts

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

Once you have the Merry Shipmas sandbox key and number, set `LINQ_API_KEY`, `LINQ_PHONE_NUMBER` (international format with a leading `+`), and `PUBLIC_BASE_URL=https://cue.dixmail.xyz` in your local, ignored `.env`. Run from this repository with Node 22:

```powershell
npm ci
npm run subscribe
```

The command creates one subscription for `message.received`, `message.delivered`, and `message.failed` at `/webhooks/linq?version=2026-02-03`, filtered to the supplied number. Linq returns the signing secret only when the subscription is created. Save it as `LINQ_WEBHOOK_SECRET` in your local `.env` and in **Secrets → cue-env** in Northflank. Set the same `LINQ_API_KEY`, `LINQ_PHONE_NUMBER`, and `PUBLIC_BASE_URL` in Northflank. Keep `LINQ_VERIFY_SIGNATURES=true`. When all four values are in place, set `LINQ_DRY_RUN=false`, save, and click **Services → cue → Restart**. Check `/healthz` and look for the phone number and SMS links on the landing page.

### Test Cue on iPhone

1. Open the public landing page. From Apple Messages, text `activate` to Cue's sandbox number first. Use the same iMessage address for the rest of the test. If you already sent START and got no reply, send `activate`, then try START again.
2. Send `START`. On a new chat, Cue greets you and asks what you’re cooking and when you want to eat.
3. Send `DEMO`. Cue sends sped-up practice reminders. After the first reminder, send `LATE 20` once to move the plan back. Let the demo run until Cue says “Practice done.”
4. In Northflank’s service logs, look for `Cue scheduler started (dry-run=false)`, `Linq inbound text processed`, `Linq accepted outbound message`, and `Linq delivery confirmed` for an iMessage delivery receipt. A failure receipt logs `Linq delivery failed (code=…)`. Linq’s webhook delivery history should show HTTP 200 for accepted events.

Linq’s published webhook payload has no documented sandbox activation flag. If the sandbox blocks a message before forwarding it, Cue cannot send an in-chat prompt. If Linq refuses the outbound reply with error 2008, the service logs `Linq sandbox rejected the recipient (code=2008)`. In either case, the landing page tells the tester to send `activate` first.

To exclude a tester, run `npm run hash -- <tester-handle>` with your production `HASH_SALT` and append the printed digest to `TESTER_HANDLE_HASHES`. Check the website counter and Merry Shipmas **Connect your app** page after the first real inbound text.

The [Linq send API](https://docs.linqapp.com/channel/imessage/api/resources/chats/subresources/messages/methods/send/) currently requires `parts` and `idempotency_key` inside `message`. Cue uses the documented wrapper with the outbox UUID as the key. The [Linq webhook guide](https://docs.linqapp.com/channel/imessage/guides/webhooks/) documents the versioned payloads and Standard Webhooks signature.
