# Cue: Christmas dinner cook-along by text

Build spec for Codex. Merry Shipmas (NERDCONF), Linq challenge.
Owner: Victor. Spec written Dec 15 2026. v1 must be live on Dec 16.

"Cue" is the chosen name. Keep it in one constant (`BRAND.name`) so it can change in one line.

---

## 1. What we are building

You text Cue what you're cooking and when you want to eat:

> jollof for 30, chicken, moi moi, dodo. eat at 7

Cue works backwards from the eat time, sends back the plan, and then texts each step at the moment it is due:

> 4:10 PM · Jollof: wash the rice until the water runs clear (10 min)

Reply `late 20` and every later step moves by 20 minutes. Reply `done` to tick a step. Family helpers can join with a code and get their own steps. Everything happens in one ordinary iMessage conversation. No app, no dashboard, no login.

Practice mode runs the whole plan sped up (about 8 minutes) so you can rehearse, and so judges can feel the product before Christmas.

### Why this fits the Linq brief

Linq brief (quoted from the event site): "Build a product that lets someone complete a meaningful task entirely through iMessage. No new apps. No dashboards. Just a conversation."

The meaningful task is getting a whole holiday meal on the table at the same time. The landing page only explains and links to the number; the product itself is 100% conversation.

### Judging (out of 100) and what each part means for the build

| Part | Points | What we do about it |
|---|---|---|
| Progress across versions + changes from feedback (also the tie-break) | 40 | Ship v1 Dec 16, v2 Dec 17, v3 Dec 18, v4 Dec 19. Public changelog on the landing page. Each version names the tester note it answers. |
| Does it work | 20 | Deterministic scheduler with tests. Practice mode that a judge can finish in 8 minutes. |
| Real outside users | 20 | Public live counter of real cooks (hashed, testers excluded). |
| Do I remember it | 20 | The "4:10 PM · wash the rice" text arriving by itself. Nigerian dishes next to turkey. Helper hand-off. |

Event facts (from merryshipmas.com/rules, read Dec 15): building started Dec 12 03:00 UTC; submissions close Sun Dec 20 07:59 UTC (08:59 WAT); judging Dec 21-23. Needs a live public link with no password wall. To unlock submitting: test 2 other projects via the tester link, get notes from 2 testers, ship 1 change from their feedback.

---

## 2. Linq: what is confirmed (docs read Dec 15 2026)

Source: docs.linqapp.com (iMessage Partner API v3) and linqapp.com/hackathon.

- Base URL `https://api.linqapp.com/api/partner`. Header `Authorization: Bearer $LINQ_API_KEY`.
- Node SDK: `npm install @linqapp/sdk`, `import LinqAPIV3 from '@linqapp/sdk'`, `new LinqAPIV3({ apiKey })`. We use plain `fetch` behind our own `LinqClient` interface so tests can fake it; the SDK is optional.
- Reply in an existing chat: `POST /v3/chats/{chat_id}/messages` with body `{ "parts": [{ "type": "text", "value": "..." }], "idempotency_key": "..." }`.
- New chat (we should rarely need it, see inbound-first): `POST /v3/chats` with `from`, `to: [handle]`, `message: { parts, idempotency_key }`.
- Parts rules: no two consecutive `text` parts in one message. A `link` part must be the only part. Max 100 parts. So one text part per message; put line breaks inside it.
- Typing indicator: `POST /v3/chats/{chat_id}/typing` (start, lasts ~85 s), `DELETE` to stop. iMessage only; returns 204 on SMS too but shows nothing.
- Media: send `{ "type": "media", "url": "https://..." }` (public HTTPS, max 10 MB). Inbound photos arrive as `media` parts with a `url` on cdn.linqapp.com; HEIC is converted to JPEG, voice memos to M4A.
- Webhooks: create with `POST /v3/webhook-subscriptions` `{ "target_url": "https://<host>/webhooks/linq?version=2026-02-03", "subscribed_events": ["message.received","message.delivered","message.failed"] }`. The response gives a signing secret (`whsec_...`).
- `message.received` payload (version 2026-02-03), fields we use:
  - `event_id` (dedupe on this), `event_type`, `created_at`
  - `data.chat.id` (chat id to reply to), `data.chat.is_group`
  - `data.id` (message id), `data.direction` ("inbound")
  - `data.sender_handle.handle` (E.164 phone or email), `data.sender_handle.is_me`
  - `data.parts[]` (`{type:"text", value}` or `{type:"media", url, mime_type, ...}`)
  - `data.service` ("iMessage" / "SMS" / "RCS"), `data.sent_at`
- Signature (Standard Webhooks): headers `webhook-id`, `webhook-timestamp`, `webhook-signature` (`v1,<base64>`, may hold several space-separated). Signed string is `${id}.${timestamp}.${rawBody}` using the RAW body bytes. Key = base64-decode(secret without `whsec_`). HMAC-SHA256, base64, constant-time compare against each `v1,` value. Reject if timestamp older than 5 minutes.
- Delivery: must answer within 10 seconds. At-least-once, retried with backoff for up to 1 hour on 5xx/429/timeouts. Return 200 fast, process async, dedupe by `event_id`.
- Rate limits: 30 messages per 60 s per sender-recipient pair (429 + `Retry-After`, code 1007). About 7,000 messages per day per line recommended.
- Protocol is chosen automatically: iMessage, then RCS, then SMS. `preferred_service` is deprecated; don't set it. Error 2032 says SMS/RCS outside US/Canada needs an international plan. iMessage to non-US iPhones is not mentioned and is untested.
- Linq has no scheduled-send feature. We build our own scheduler (section 5).

### Sandbox: use the Merry Shipmas event sandbox, not the generic one

Official starter repo: github.com/nerdconf/shipmas-starter. Its README (current version, read Dec 15 18:50 UTC) says:

- Event sandbox signup: **linqapp.com/s/events/merry-shipmas**. "Extended event access runs Dec 11, 2026 through Jan 1, 2027 PT", "covering the full sprint and Dec 21 to Dec 23 judging".
- The generic sandbox at dashboard.linqapp.com/sandbox-signup (linqapp.com/hackathon) gives a number that stays active for 7 days. That's the source of the "7 days" claim. Use the event link instead.
- The companion page needs a one-tap `sms:+1...?&body=START` button "so testers text first (avoids Error 2008)".
- The Linq prize needs "a working iMessage integration and an open public companion page". "A demo video (up to 60 seconds) is optional." (An older copy of the README, dated Dec 11, said the video was required and recorded on a real iPhone. The current file says optional. We make one anyway; see v4.)
- Past sandbox limits: "graduate to a paid Linq plan that keeps your exact same phone number" (paying is Victor's call).
- Help: `#help-linq` at merryshipmas.com/chat.

General sandbox rules (linqapp.com/hackathon):
- Inbound-first: we can only message people who texted the number first. Our whole flow starts with the user texting, so this is fine. Helpers also text first (join code).
- Up to 100 unique contacts per number, no message cap. The Dec 11 copy of the starter README spoke of "100 sandbox messages" instead; the current README doesn't give a number. Until Victor confirms in `#help-linq`, treat sends as a budget (section 5.1).
- First outbound message in a new chat cannot contain links, `reply_to` or effects. Rule for us: never put a URL in the first reply to a new user.

Design consequences:
- Phone number, API key and webhook secret live only in env vars, and the landing page reads the number from config. Swapping the number is a redeploy, not a code change.
- Count unique contacts and total sends. At 90 contacts, log a warning; the landing page shows "Spots are almost gone".
- Keep a `LINQ_DRY_RUN=true` mode that logs sends instead of calling Linq, plus a terminal simulator, so development doesn't spend sandbox contacts or messages.

### Local development with the Linq CLI

The starter recommends prototyping with `@linqapp/cli` (v2.8.1, Node 22+), the `linq-ai` plugin (github.com/linq-team/linq-ai) and Linq's `llms.txt`.
- `npx @linqapp/cli login --token <event sandbox token>` (use the event sandbox account, not `linq signup`, which creates a separate shared line with a 20-contact list).
- `linq webhooks listen --forward-to http://localhost:8787/webhooks/linq --events message.received` creates a temporary subscription, forwards each event with its exact body and `webhook-*` headers, and deletes the subscription on Ctrl+C. No tunnel needed.
- That temporary subscription has its own signing secret. If the CLI doesn't show it, local runs can set `LINQ_VERIFY_SIGNATURES=false`. The app must refuse to start with that flag when `NODE_ENV=production`.
- Real phone texts still use the real number, so keep CLI testing to a couple of phones.

### Event telemetry and leaderboard (from the starter README)

- Real users are counted by the event through a server-side ping (section 9). Keys come from `app.merryshipmas.com/ms/build` → **Connect your app** (Victor's step).
- Public leaderboard: `GET https://app.merryshipmas.com/api/v1/public/leaderboard` (no auth, CORS `*`, 15 s cache). Returns `{ as_of, event, projects: [{ slug, name, one_liner, public_url, challenge, city, community, real_users, returning_users, messages_count, first_dollar, versions_count, updated_at }], community_cup }`.

### Still not confirmed

- Power-ups "Shelled" and "Luxor": power-up prizes on the rules page ($700 and $400). The event chat has a `#help-shelled` channel. What they require is unknown until Victor sends the Power-Ups screen.
- How `versions_count` on the leaderboard gets filled (probably versions logged on the event site). Victor checks `/ms/build`.

---

## 3. Architecture

One always-on Node service. The scheduler must run continuously, so serverless (Vercel/Netlify functions) is the wrong fit.

```
iPhone ──iMessage──▶ Linq ──webhook──▶ Hono app (/webhooks/linq)
                                          │  verify, dedupe, enqueue
                                          ▼
                                  Conversation engine ──▶ LLM (menu parse, Q&A)
                                          │
                              Postgres (users, plans, steps, outbox)
                                          ▲
               Scheduler loop (every 15 s) ┘──▶ Linq send (POST /v3/chats/{id}/messages)
Landing page  ◀── same Hono app (GET /, /stats.json, /changelog)
```

### Stack

- Node 22, TypeScript (strict), ESM.
- Hono for HTTP (webhook, landing page, stats). `@hono/node-server`.
- Postgres + Drizzle ORM + drizzle-kit migrations.
- zod for all external input (webhooks, LLM output).
- Luxon for time zones.
- Vitest for tests.
- Optional LLM through an OpenAI-compatible chat completions endpoint: env `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`. Use JSON mode and validate with zod.
- Optional Luxor planner: the same deterministic scheduler runs in a disposable VM with networking disabled. Cue falls back to local scheduling if the VM is unavailable or misses the 60-second deadline.
- Hosting: Railway (one service + one Postgres) is the quickest path. Any always-on VPS works too (Victor has used Vultr). The service must not sleep. Render's free tier sleeps, so avoid it.

### Folder layout

```
src/
  index.ts            // boot: http server + scheduler loop
  config.ts           // env parsing with zod, BRAND constants
  http/
    webhook.ts        // POST /webhooks/linq
    landing.ts        // GET / , /stats.json , /changelog
  linq/
    client.ts         // LinqClient interface + fetch impl + dry-run impl
    signature.ts      // Standard Webhooks verify
  engine/
    router.ts         // inbound text -> intent
    intents.ts        // regex intents (done, late, next, stop...)
    flows/            // onboarding, planning, cooking, helpers, practice
    copy.ts           // ALL user-facing message text lives here
  planner/
    dishes.ts         // dish library (data)
    parseMenu.ts      // LLM + fallback -> MenuItem[]
    schedule.ts       // backward scheduler (pure functions)
    shift.ts          // late / per-dish shifts (pure)
    batch.ts          // merge close steps, quiet hours (pure)
  scheduler/
    loop.ts           // picks due outbox rows, sends, marks sent
  db/
    schema.ts
    queries.ts
  stats/
    users.ts          // hashing + counters
scripts/
  sim.ts              // terminal chat against the engine (dry run)
  subscribe.ts        // creates the Linq webhook subscription
public/
  index.html, styles.css, og.png
tests/
```

### Env vars

```
DATABASE_URL=
LINQ_API_KEY=
LINQ_PHONE_NUMBER=+1XXXXXXXXXX     # shown on landing page
LINQ_WEBHOOK_SECRET=whsec_...
LINQ_DRY_RUN=false
LLM_BASE_URL=
LLM_API_KEY=
LLM_MODEL=
LUXOR_API_KEY=                       # optional server-side planner sandbox
LINQ_VERIFY_SIGNATURES=true         # false allowed only outside production (CLI forwarding)
SEND_SOFT_LIMIT=90
MS_PROJECT_ID=                      # from app.merryshipmas.com/ms/build -> Connect your app
MS_PROJECT_SLUG=
MS_INGEST_KEY=                      # server-side only
HASH_SALT=                          # random 32+ chars
TESTER_HANDLE_HASHES=               # comma list, excluded from public counts
PUBLIC_BASE_URL=https://...
DEFAULT_TZ=America/New_York
```

---

## 4. Data model (Postgres)

```
users
  id uuid pk
  handle_hash text unique         -- sha256(HASH_SALT + handle); raw handle is NOT stored
  chat_id text                    -- Linq chat id for replies
  tz text                         -- IANA, e.g. Africa/Lagos
  display_name text null
  service text                    -- iMessage / SMS / RCS (last seen)
  state text                      -- see state machine
  is_tester boolean default false
  created_at, last_seen_at

plans
  id uuid pk
  owner_user_id uuid fk
  mode text                       -- 'real' | 'practice'
  speed numeric default 1         -- practice: e.g. 24 (1 real min = 24 plan min)
  eat_at timestamptz              -- in plan time
  status text                     -- draft | confirmed | cooking | done | cancelled
  join_code text unique null      -- e.g. "MOI482"
  menu_raw text
  created_at

plan_dishes
  id uuid pk, plan_id fk
  dish_key text                   -- library key or 'custom:<slug>'
  label text                      -- "Jollof rice (30)"
  servings int
  assignee_user_id uuid null      -- helper who owns it (v2)

steps
  id uuid pk, plan_id fk, dish_id fk
  seq int
  text text                       -- "Wash the rice until the water runs clear"
  starts_at timestamptz           -- plan time (real clock for real mode)
  duration_min int
  kind text                       -- active | passive | check
  status text                     -- pending | sent | done | skipped
  depends_on uuid[]               -- previous step(s) in the dish chain

outbox                            -- every scheduled outbound text
  id uuid pk
  user_id fk, plan_id fk null
  send_at timestamptz             -- real wall clock
  body text
  step_ids uuid[]                 -- steps this text announces
  status text                     -- pending | sending | sent | failed | cancelled
  attempts int default 0
  linq_message_id text null
  last_error text null

inbound_events
  event_id text pk                -- Linq event_id, dedupe
  received_at timestamptz
  processed boolean

metrics_daily                     -- for the public counter
  day date, real_users int, plans int, steps_sent int
```

Privacy: we never store the raw phone number. We reply through `chat_id`. The hash exists only to recognize returning users and count them. `delete` wipes the user's rows.

---

## 5. Scheduler

- One loop in the same process, every 15 seconds.
- `SELECT ... FROM outbox WHERE status='pending' AND send_at <= now() ORDER BY send_at LIMIT 20 FOR UPDATE SKIP LOCKED`, mark `sending`, send, mark `sent` with `linq_message_id`.
- `idempotency_key = outbox.id` on every send, so a crash mid-send never double-texts.
- On 429: respect `Retry-After`, put back to `pending` with `send_at = now() + retryAfter`.
- On other errors: `attempts++`, back off 30 s / 2 min / 5 min, then `failed` and log.
- Late catch-up: if a pending row is more than 10 minutes overdue (server was down), merge all overdue rows for that user into one text: "Sorry, I was offline for a bit. You should now be on: ..." Never fire five stale texts in a row.
- Practice plans use the same outbox. Their `send_at` values are compressed (section 8).
- Changing a plan (late, skip, cancel) = cancel that plan's pending outbox rows and regenerate them from `steps`. Outbox is always derived from steps; steps are the source of truth.

### 5.1 Send budget

The sandbox limit may be 100 contacts or 100 messages (section 2). Design so the product still works if it's messages:
- Count every outbound send in `metrics_daily` and in a running total; expose `sendsTotal` in `/stats.json` (internal field, not shown on the page).
- `SEND_SOFT_LIMIT` env (default 90). Past it: log a warning on every send and stop optional texts (typing indicators don't count as messages, but skip "Still with me?" nudges and the end-of-dinner photo line).
- Practice run: at most 6 outbound texts per run (batch harder: up to 3 steps per text, group by 20-minute plan windows).
- Real plan: aim for 12 or fewer step texts by batching; passive steps ride along (section 6.4).
- Never send a reply that only says "ok". Acknowledge `done` with the next step in the same text.

---

## 6. Planner

The LLM never invents timings for known dishes. It only turns free text into structured items. A deterministic library and scheduler produce the plan. This keeps the core reliable and testable.

### 6.1 Menu parsing

Input: free text, e.g. "jollof for 30, chicken, moi moi, dodo. eat at 7".

Output (zod):

```ts
const ParsedMenu = z.object({
  items: z.array(z.object({
    dishKey: z.string(),          // library key, or "custom"
    label: z.string(),            // what the user called it
    servings: z.number().int().positive().nullable(),
    notes: z.string().nullable(), // "frozen", "already marinated", "store-bought"
    custom: z.object({            // only when dishKey === "custom"
      steps: z.array(z.object({ text: z.string(), minutes: z.number().int(), kind: z.enum(["active","passive","check"]) })),
      finishBeforeEatMin: z.number().int(),
    }).nullable(),
  })),
  eatTime: z.object({ hour: z.number(), minute: z.number(), dayHint: z.string().nullable() }).nullable(),
  defaultServings: z.number().int().positive().nullable(),
});
```

- System prompt gives the LLM the list of library keys with aliases ("jollof", "party jollof", "jollof rice" -> `jollof_rice`; "dodo", "fried plantain" -> `dodo`).
- Fallback when the LLM fails or times out (5 s): a regex alias matcher over the same alias table plus a time regex (`eat at 7`, `7pm`, `19:00`, `by 3`). Hour without am/pm: assume PM if 1-11 (dinner), 12 = noon.
- Servings: if none given, use `defaultServings` or 8, and say so in the plan text.
- Unknown dish: the LLM fills `custom.steps` with conservative times. Mark these in the plan as "(my estimate)".

### 6.2 Dish library (seed data, `planner/dishes.ts`)

Each dish: `key`, `aliases[]`, `steps[]` (text, minutes, kind, optional `scale` rule), `finishBeforeEatMin` (how long before eating it should be ready), `holdNote`, `safety`.

Scaling: base times are for 8-10 servings. `scale` adds minutes per extra 10 servings on the slow steps, and batch steps (frying) repeat per batch. Above 40 servings of rice, the plan says "use two pots" and keeps times.

Starting library (times in minutes; Codex should implement these as data, not code):

**Nigerian**

- `jollof_rice`: blend tatashe, tomatoes, scotch bonnet, onion (15, active); fry the pepper base in oil until the oil floats on top (35, active, +10 per extra 10 servings); add stock, seasoning, bay leaves, taste for salt (5, active); wash the rice until the water runs clear (10, active); add rice, cover with foil and lid, cook on low (35, passive, +10 per extra 10 servings); check, stir from the bottom, add a splash of stock if dry (3, check, placed halfway); rest off the heat, covered (10, passive). Finish 15 min before eating (holds well covered).
- `fried_rice`: parboil rice (15, passive); cut carrots, green beans, green pepper, onion (25, active); cook liver or prawns (15, active); stir-fry rice with veg in batches (8 per batch, batch = 8 servings). Finish 10 min before.
- `moi_moi`: soak beans (90 min passive; if eat time allows, suggest the night before); peel the beans (40, active); blend with peppers and onion (15, active); mix in oil, stock, seasoning, eggs or fish (10, active); fill leaves or tins (20, active); steam (55, passive); rest (10, passive). Finish 10 min before.
- `chicken_nigerian`: season and marinate (60 min passive minimum, overnight is better); boil with onion and seasoning (35, passive; hen: 55); fry or grill until golden (20 per batch of 10 pieces, active). Safety: 74°C / 165°F in the thickest part. Finish 15 min before.
- `turkey_nigerian`: marinate overnight; boil (50); grill or fry (25). Safety 74°C / 165°F.
- `beef_stew`: boil beef with onion and seasoning (50, passive); fry pepper base until oil floats (35, active); combine and simmer (15, passive). Finish 10 min before.
- `dodo`: peel and slice plantains (10 per 6 plantains, active); fry (5 per batch, active). Finish 0 min before (serve hot). Always the last thing.
- `nigerian_salad` / `coleslaw`: chop and shred (25, active); chill (30, passive); dress just before serving (5, active). Finish 0.
- `egusi_soup`: boil meat and stockfish (40, passive); fry ground egusi (15, active); simmer (20, passive); add leaves (5, active).
- `pepper_soup_goat`: boil goat meat with pepper soup spice (70, passive); add spice and scent leaves (10).
- `puff_puff`: mix batter (10, active); let it rise (50, passive); fry (30, active). Finish 20 min before.
- `chapman`: mix (10, active); chill (30, passive). Finish 0.
- `zobo`: boil (30), steep and cool (60), strain and chill (60). Suggest the day before.

**Western**

- `roast_turkey`: if frozen: needs about 24 h in the fridge per 2 kg (4-5 lb); if the eat time doesn't allow it, warn clearly and suggest cold-water thawing guidance or a different plan. Take out of the fridge (45, passive); preheat oven to 165°C / 325°F (15); roast about 13 min per lb / 29 min per kg unstuffed (passive, computed from weight; ask weight if missing, default 6 kg / 13 lb and say so); baste or check (5, check, every hour); check the thickest part of the thigh reads 74°C / 165°F (5, check); rest under foil (40, passive). Finish 0 (resting window is part of the plan; carve last).
- `glazed_ham` (pre-cooked): 12 min per lb at 165°C / 325°F; glaze for the last 20.
- `roast_chicken`: 20 min per lb + 15 at 190°C / 375°F; rest 15.
- `roast_potatoes`: peel and cut (20); parboil (10); drain and rough up (5); roast at 220°C / 425°F (50). Uses the turkey's resting time when possible.
- `mashed_potatoes`: peel (20); boil (20); mash with butter and milk (10). Finish 10 before.
- `stuffing`: prep (20); bake (40).
- `gravy`: make from drippings during the turkey's rest (15).
- `pigs_in_blankets`: wrap (15); bake (25).
- `brussels_sprouts`: trim (15); roast (25).
- `green_beans`: trim (10); boil (6).
- `mac_and_cheese`: boil pasta (10); make sauce (10); bake (30).
- `cranberry_sauce`: simmer (15); cool (60). Suggest the day before.
- `christmas_pudding`: steam to reheat (60).
- `pie`: bake (55); cool (120). Suggest the day before.

Food safety lines are fixed text from the library, never from the LLM.

### 6.3 Backward scheduling (`planner/schedule.ts`, pure)

For each dish: `readyAt = eatAt - finishBeforeEatMin`. Walk its steps from last to first: each step `startsAt = nextStep.startsAt - step.minutes`. A `check` step is placed at the midpoint of the passive step it belongs to and does not consume time.

Then:
1. **Earliest start check.** If the earliest step is before `now + 5 min`, the eat time is too soon. Reply with the earliest realistic eat time (rounded up to 5 min) and two choices: `ok` to move dinner to that time, or name a new time.
2. **Active-time collisions.** One cook can do one active step at a time. If two active steps overlap, move the one from the dish with more slack earlier (v1: simple greedy pass, max 3 passes). If it can't resolve, keep it and add "(two things at once here, a helper would help)" to that text. v2 uses helpers to resolve this.
3. **Oven.** v1: if two oven steps at different temperatures overlap, warn in the plan summary. Special case built in: roast potatoes go into the turkey's resting window at high heat when that fits.
4. **Overnight steps.** Steps more than 10 hours before eating (soak beans, marinate, thaw) become a "night before" list.
5. **Quiet hours.** Default 23:00-06:00 local. Steps whose start falls in quiet hours are moved earlier into a single message at 22:30 the evening before, unless the user said otherwise.

### 6.4 Batching (`planner/batch.ts`, pure)

- Steps starting within 5 minutes of each other go in one text.
- One text never has more than 3 steps. If more, send the next text 2 minutes later.
- Passive steps that only say "keep cooking" are not sent on their own; they ride along with the next active step ("Rice is still cooking, leave the lid on").

### 6.5 Shifting (`planner/shift.ts`, pure)

- `late N` (minutes, default 15 if no number): shift every step that is not done/sent and the eat time by N. Regenerate outbox.
- v2: `late on rice 10`: shift only that dish's chain, re-run collision pass, report the new eat time if it moved.
- `skip moi moi`: mark its pending steps skipped, regenerate.
- `pause` / `resume` (v2).

---

## 7. Conversations and exact message copy

All copy lives in `engine/copy.ts`. Keep every message short enough to read on a lock screen. Times use the user's local clock: 12-hour with AM/PM for US numbers, 24-hour for everyone else unless they write times in 12-hour format (detect from their first time expression and remember it).

### 7.1 User state machine

```
NEW -> ASK_TZ? -> IDLE -> AWAIT_MENU -> AWAIT_CONFIRM -> COOKING -> DONE -> IDLE
                     \-> PRACTICE (same as COOKING with speed > 1)
```

### 7.2 Intent table (regex first, then LLM classifier only if nothing matches)

| User says (case-insensitive) | Intent |
|---|---|
| `hi`, `hello`, `hey`, `start`, `menu` | greet / start |
| `demo`, `try`, `practice` (without a menu) | practice with sample menu |
| `practice` + a menu, or `practice` while a draft exists | practice with their plan |
| `ok`, `yes`, `go`, `start cooking`, `👍` | confirm |
| `done`, `did it`, `✅`, `finished` | mark current step(s) done |
| `late 20`, `running 20 min late`, `20 mins behind`, `behind` | shift |
| `next`, `what's next`, `now?` | show next step |
| `plan`, `schedule`, `show plan` | show remaining plan |
| `skip <dish>` | skip dish |
| `helper`, `add helper`, `invite` | create join code (v2) |
| `join <CODE>` | join as helper (v2) |
| `stop`, `cancel` | stop reminders for current plan |
| `delete` / `delete my data` | wipe user |
| `help`, `?` | help |
| anything with a food word + a time | menu |
| other question while cooking | short answer from the LLM with plan context |

### 7.3 First contact

User texts anything. If it already contains a menu, skip the greeting and go straight to planning.

Greeting (no links allowed in this first outbound message):

```
Hi, I'm Cue 🎄 I'll get your Christmas dinner on the table on time.

Tell me what you're cooking and when you want to eat. Like:
"jollof for 20, chicken, moi moi, dodo. eat at 7"

Want to see how it works first? Text DEMO for a 5-minute practice run.
```

Time zone: derive from the country code of the sender handle (`+234` -> Africa/Lagos, `+44` -> Europe/London, `+233` -> Africa/Accra, `+254` -> Africa/Nairobi, `+27` -> Africa/Johannesburg, `+353` -> Europe/Dublin, `+61` multiple, `+1` multiple). For countries with several zones, or an email handle, ask once, after the menu, before confirming:

```
Quick one so the times are right: which city are you cooking in?
```

LLM maps the city to an IANA zone; confirm in the plan ("Times are for New York").

### 7.4 Plan reply (AWAIT_CONFIRM)

```
Here's your plan for 7:00 PM 🍽️

Start at 3:05 PM.
3:05 Chicken: season and marinate
3:20 Moi moi: peel the soaked beans
4:10 Jollof: blend the peppers
...
6:50 Dodo: fry the plantain
7:00 Eat!

14 steps. I'll text each one when it's due.
Reply OK to start, or tell me what to change.
```

- If the plan has more than 10 lines, show the first 8 and "...and 6 more". `plan` shows all.
- Assumptions go on one line after the list: "I assumed 8 servings and a 6 kg turkey. Reply to change."
- Night-before steps come first under "Tonight:".
- Safety lines appear once in the plan if the menu has poultry: "Chicken is safe at 74°C in the thickest part."

### 7.5 Confirm

```
You're on. First text at 3:05 PM.
Reply DONE after each step, LATE 15 if you fall behind, or NEXT anytime.
```

### 7.6 Step texts (COOKING)

```
3:05 PM · Chicken: season and marinate (15 min)
```

Two or three steps:

```
4:10 PM
· Jollof: blend the peppers (15 min)
· Moi moi: blend the beans with peppers and onion (15 min)
Two at once. If someone's helping, hand them the moi moi.
```

- Only the first two step texts add "Reply DONE when finished". After that, no instructions line.
- If the previous active step hasn't been marked done when the next one fires, add nothing (no nagging). If 3 steps in a row have no reply, send one gentle line with the next text: "Still with me? Reply LATE 15 if you need more time."
- Show the typing indicator for 1-2 seconds before a step text on iMessage (start typing, wait 1500 ms, send). Skip on SMS.

### 7.7 Done

```
✅ Nice. Next at 3:20 PM: Moi moi, peel the soaked beans.
```

If they mark done early and the next step can start now:

```
✅ You're ahead. You can start the next one now: Moi moi, peel the soaked beans.
```

(v1: being ahead does not move the schedule. v2: offer `pull 15` to move everything earlier.)

### 7.8 Late

```
Moved everything back 20 min. Dinner is now 7:20 PM.
Next at 4:30 PM: Jollof, blend the peppers.
```

If the user names a hard deadline earlier ("guests arrive at 7"), v2 offers to squeeze instead of shift.

### 7.9 Next / Plan

`next`: the next pending step and its time. `plan`: remaining steps, max 12 lines.

### 7.10 Final texts

At eat time:

```
7:00 PM. Time to eat 🎉 Merry Christmas!
14 steps, on time. Reply with a photo of the table if you want, I'd love to see it.
```

Then state DONE, plan status `done`. If they send a photo after dinner: "That looks amazing." (v3 can say something specific with vision.)

### 7.11 Stop / delete / help

- `stop`: "Stopped. No more texts for this dinner. Text me a new menu anytime."
- `delete`: "Done. I've deleted everything about you." (wipe rows, keep a counter tick only)
- `help`: short list of commands.

### 7.12 Off-topic and safety

- Questions while cooking ("can I use basmati?") go to the LLM with the plan context and a strict system prompt: answer in at most 2 sentences, cooking only, never change food-safety temperatures, never give medical advice, never mention being built on any model.
- Anything unrelated: "I only do dinner timing, but I'm good at it. Send me a menu."
- STOP-style words in any case must stop texts (carrier norm).

---

## 8. Practice mode

The feature judges will actually try, since judging (Dec 21-23) ends before Christmas dinner.

- `demo`: sample menu "jollof rice for 10, chicken, dodo, coleslaw, eat in 3 hours", runs the full plan compressed so the whole thing fits in about 8 minutes.
- `practice` after their own draft plan: same, with their menu.
- Speed: `speed = max(1, ceil(planMinutes / 8))`. Minimum 20 seconds between texts, and at most 6 texts per run (section 5.1). Show both clocks:

```
[Practice · 1 min = 22 min of cooking]
Plan time 4:10 PM · Jollof: blend the peppers (15 min)
```

- `late 20` works in practice mode too, so judges can feel the reshuffle.
- At the end:

```
Practice done. That's how Christmas Day will feel.
Send me your real menu when you're ready, or DEMO to run it again.
```

- Practice plans use real outbox rows, so the same code path is tested.

---

## 9. Real users (20 points)

### 9.1 Official event telemetry (this is what the judges see)

From the starter README. On every real inbound text turn (direction inbound, `sender_handle.is_me` false, sender not in `TESTER_HANDLE_HASHES`), fire and forget, never blocking the reply:

```ts
import { createHmac } from "node:crypto";
const digest = createHmac("sha256", env.MS_INGEST_KEY)
  .update(`${env.MS_PROJECT_ID}:linq:${sender}`).digest("hex");
await fetch("https://app.merryshipmas.com/api/v1/public/users", {
  method: "POST",
  headers: { "Content-Type": "application/json", "X-MS-Ingest-Key": env.MS_INGEST_KEY },
  body: JSON.stringify({ project_id: env.MS_PROJECT_ID, channel: "linq", hashed_person_id: `u_${digest.slice(0, 24)}` }),
  redirect: "error",
  signal: AbortSignal.timeout(3000),
});
```

- `sender` is the raw handle from the webhook, used only in memory for this hash. Never send it raw, never log it.
- `MS_INGEST_KEY` stays server-side. If either env var is missing, skip silently (local dev).
- The landing page also gets the event's script tag in `<head>`: `<script defer src="https://app.merryshipmas.com/u.js" data-project="MS_PROJECT_SLUG"></script>` (slug injected from env at render time).
- The server fetches the public leaderboard every 60 s, finds our `slug`, and caches `real_users`, `returning_users`, `messages_count`. The landing page shows "Official Merry Shipmas count: X real cooks". If our slug isn't found, hide that line.
- Test once on the deployed URL: `/ms/build` should switch from "Waiting for first ping..." to "Connected · live".

### 9.2 Our own counter

- A "real user" = a unique `handle_hash` that has created at least one plan or practice run, is not `is_tester`, and is not in `TESTER_HANDLE_HASHES`. Peer testers, other builders and voters don't count for judging, so Victor adds their hashes to the exclude list (a small script `npm run hash -- +1555...` prints the hash; never commit raw numbers).
- Public `GET /stats.json`: `{ realCooks, plansCreated, practiceRuns, stepsTexted, countries: number, updatedAt }`. `countries` counts distinct calling codes. Use the stored 1–3 digit code from the handle when available. If there is no code, use a recognized, confirmed planning city whose time zone matches the city entry. Leave unknown locations out.
- Landing page shows the counters live (fetch every 30 s).
- Log every send/receive count into `metrics_daily` so Victor can screenshot growth day by day for the submission.
- No fake numbers, ever. If the count is small, it's small.

---

## 10. Landing page (`public/index.html`, served at `/`)

One page, fast, mobile-first, no framework needed (plain HTML + a little JS for counters). Festive but clean: warm off-white background, deep green and tomato red accents, one bold headline font.

Sections:
1. **Hero.** "Christmas dinner, cued by text." Sub: "Text Cue what you're cooking and when you want to eat. It texts you every step right when it's due." Big button **Text Cue** with `href="sms:+1XXXXXXXXXX?&body=START"` (the form the starter README asks for, so people text first and avoid Error 2008). Show the number in large type too.
2. **Try it in 5 minutes.** Second button `sms:+1XXXXXXXXXX?&body=DEMO`: "Watch a whole dinner play out, sped up."
3. **Example conversation.** A phone-shaped mockup with real bubbles: menu in, plan out, a step text, `late 20`, the reshuffle reply. Use the exact copy from section 7.
4. **How it works.** Three short lines: tell it the menu, it works backwards, it texts each step.
5. **Live counter.** "X cooks · Y dinners planned · Z steps texted" from `/stats.json`, plus the official event count from the leaderboard (section 9.1). Add the event `u.js` script tag in `<head>`.
6. **Changelog.** v1 Dec 16, v2 Dec 17... each with 2-3 bullets and "From tester feedback:" where it applies. Read from `CHANGELOG.md` at build time or a JSON file.
7. **Works best on iPhone.** "Cue lives in iMessage. From an iPhone anywhere in the world it's a normal iMessage. From other phones it's an SMS to a US number, and your carrier may charge for that."
8. **Footer.** "Built for Merry Shipmas · Linq challenge." Privacy line: "We don't store your phone number. Text DELETE anytime."

Open Graph image (`og.png`) with the hero line and a phone showing the "4:10 PM · wash the rice" text. Page title "Cue · Christmas dinner, on time".

No login, no password, no dashboard.

---

## 11. Helpers (v2)

- Host texts `helper` -> "Share this with your helper: text JOIN MOI482 to this number." (send the number as plain text; no link needed). Max 4 helpers per plan.
- Helper texts `JOIN MOI482` (they text first, so the inbound-first rule is met) -> "Hi! You're helping Ada's dinner. What's your name?" -> then: "Which dishes are yours? 1 Jollof 2 Chicken 3 Moi moi 4 Dodo. Reply with numbers, like 2 4."
- Host gets: "Tunde joined and took Chicken and Dodo."
- From then on, steps for a dish go to its assignee instead of the host. The host gets a one-line heads-up at each helper step only if the host asked (`updates on`).
- Helper `done` tells the host: "Tunde finished: fry the chicken ✅".
- Collision pass now treats each person as a separate cook, so two active steps at once is fine if they belong to different people.
- Host can reassign: `give dodo to Tunde`.
- `late` from a helper shifts only that helper's dishes and tells the host the new eat time if it moved.

---

## 12. Test plan

### Automated (Vitest), required before each deploy

- `signature.test.ts`: valid signature passes; tampered body, old timestamp (> 5 min), wrong secret, multiple signatures in header (one valid) all behave correctly. Use a fixed secret and recorded fixture.
- `webhook.test.ts`: duplicate `event_id` processed once; response returns 200 in under 100 ms (processing async); `is_me` messages ignored.
- `schedule.test.ts`: jollof-only plan for 7 PM gives the expected start times; mixed Nigerian menu; turkey by weight; earliest-start check returns a later eat time when too soon; overnight steps land in "Tonight"; quiet hours move steps; two active steps get de-collided.
- `shift.test.ts`: `late 20` shifts only pending steps and the eat time; done/sent steps untouched; skip dish removes its pending steps.
- `batch.test.ts`: steps within 5 min merge; max 3 per text.
- `parseMenu.test.ts`: fallback parser on 15 sample menus (including "jollof for 30, chicken, moi moi. eat at 7", "turkey 14lb, roast potatoes, gravy, sprouts, eat at 3pm", "fried rice and dodo by 19:00"). LLM path mocked.
- `intents.test.ts`: every row of the intent table.
- `outbox.test.ts`: due rows sent once with idempotency key; 429 reschedules; >10 min overdue rows merged into one catch-up text.
- `practice.test.ts`: demo plan finishes within 9 minutes of real time with >= 20 s gaps and no more than 6 outbound texts.
- `telemetry.test.ts`: hash matches the starter README formula for a fixed key/project/sender; tester and `is_me` senders send nothing; a failing telemetry call never blocks or breaks the reply.
- `config.test.ts`: `LINQ_VERIFY_SIGNATURES=false` with `NODE_ENV=production` refuses to start.
- `copy.test.ts`: no first-message text contains `http`.

### Simulator

`npm run sim` opens a terminal chat as a fake user (`--tz Africa/Lagos --handle +2348000000000`). It runs the real engine, a fake clock you can fast-forward (`/ff 30m`), and the dry-run Linq client printing outbound texts. Codex uses this for every flow before touching the real number.

### Linq CLI (real webhook, local server)

`npx @linqapp/cli webhooks listen --forward-to http://localhost:8787/webhooks/linq --events message.received` (section 2). Use it once the engine works in the simulator, with Victor's own phone only.

### Manual on real phones (Victor), each version

1. From his iPhone or a friend's iPhone (iMessage): text `hi`, then `demo`, watch the full practice run, send `late 20` mid-way.
2. Real plan for "eat in 2 hours" with 2 dishes; receive at least 3 timed texts on time (within 30 s).
3. From a Nigerian iPhone: confirm iMessage delivery works internationally (this is the main open question).
4. From an Android phone (if available): see whether SMS arrives at all; note the result honestly on the landing page.
5. Kill the server for 12 minutes during a practice run, restart, confirm one catch-up text, no flood.

---

## 13. Version plan (one visible version per day)

Each version: tag `vX.Y.Z` in git, add a `CHANGELOG.md` entry with date, bullets, and "From tester feedback:" lines. Landing page changelog updates from that file.

### v1.0, Wed Dec 16 (ship by evening WAT)

- Webhook with signature check + dedupe.
- Menu parsing (LLM + fallback) with the dish library above (at minimum the Nigerian list plus roast turkey, roast potatoes, gravy, roast chicken, mashed potatoes).
- Backward scheduler, batching, earliest-start check, overnight list.
- Outbox scheduler loop.
- Commands: menu, ok, done, late N, next, plan, stop, delete, help, demo, practice.
- Landing page with number, START and DEMO buttons, example conversation, live counter, changelog, event `u.js` tag.
- Event telemetry ping on real inbound turns (section 9.1); confirm "Connected · live" on `/ms/build`.
- Deployed on an always-on host with a public URL.
- Out of v1: helpers, per-dish late, photos, oven optimisation, pull-earlier.

Same day: Victor tests 2 other projects through the event's tester link and asks 2 testers for notes (submission gate).

### v1.1 / v2.0, Thu Dec 17

- Helpers with join codes (section 11).
- Per-dish late (`late on rice 10`) and `pull 15` when ahead.
- At least one change taken from tester notes, named in the changelog (this also satisfies the "ship 1 change from feedback" gate).

### v3.0, Fri Dec 18

- Photo check: user sends a photo of a pot ("is this done?"); vision model replies in at most 2 sentences with what to look for. Never confirms meat safety from a photo; always points to the thermometer temperature. (Only if the LLM provider supports images; otherwise skip.)
- Shopping list on request (`list`): grouped ingredients for the menu and servings.
- Oven planning: one oven, temperatures, resting-window trick, warnings in plan.
- More tester-feedback fixes.

### v4.0, Sat Dec 19

- Dinner recap text at the end ("Dinner at 7:06, 6 minutes off. 3 cooks, 18 steps.").
- Shareable recap image (generated PNG, sent as a `media` part in a follow-up message, never as the first message).
- Polish copy, edge cases from real users, final landing page with real counts and screenshots.
- 60-second demo video (optional per the current starter README, still worth it for judges and People's Choice). Record the real iMessage conversation on an iPhone screen recording, with Cue's number visible. Shot list:
  1. 0-5 s: landing page, tap **Text Cue**.
  2. 5-15 s: send "jollof for 20, chicken, moi moi, dodo. eat at 7"; the plan arrives.
  3. 15-25 s: reply OK; first timed step text arrives (use practice mode so it lands on camera).
  4. 25-35 s: reply "running 20 min late"; the reshuffle reply ("Dinner is now 7:20 PM").
  5. 35-45 s: a helper's phone texts JOIN, picks the chicken; host gets "Tunde took Chicken".
  6. 45-55 s: step texts on both phones; final "Time to eat" text.
  7. 55-60 s: landing page counter and the line "Christmas dinner, on time. By text."
  Upload unlisted to YouTube; link it on the landing page and in the submission.
- Submit Saturday evening WAT, well before Sun Dec 20 08:59 WAT.

---

## 14. Risks

1. **Wrong sandbox.** The generic sandbox number lasts 7 days and would die mid-judging. The event sandbox (linqapp.com/s/events/merry-shipmas) runs to Jan 1 2027 PT per the starter README. Confirm the dashboard shows that end date. The number is an env var either way.
2. **100-contact (or 100-message) cap.** Linq's page says contacts; an older starter copy said messages. The send budget (section 5.1) keeps the product usable either way. Testers count toward it, so test with few phones. Ask in `#help-linq` which it is.
3. **International reach.** iPhones anywhere should work over iMessage (unconfirmed until the Nigerian iPhone test). Android users outside US/Canada will likely not receive SMS (error 2032). Say this plainly on the page.
4. **LLM parse errors.** Deterministic library + fallback parser + the user confirms the plan before anything is scheduled.
5. **Food safety.** Fixed temperatures and thaw times from the library, never generated.
6. **Server downtime during a real dinner.** Always-on host, catch-up merge, idempotent sends.
