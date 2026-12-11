# mingle — Design v0.4 (Cloudflare Workers + Supabase)

Deadline: 10:00, Sat 12 Dec 2026 (Thailand time) · Deliverables: a working link (`*.workers.dev`) + repo

> ✅ = agreed · 🟡 = default I picked (not yet confirmed, can change) · ⛔ = still open

---

## 0. Decisions

### Stack
| Topic | Decision | |
|---|---|---|
| Shape | **Monolith**: one Next.js app (App Router, TypeScript) serving both pages and API (Route Handlers). No separate backend | ✅ |
| Hosting | **Cloudflare Workers (Paid, $5/month)** running Next.js via **OpenNext** (`@opennextjs/cloudflare`). SSR, RSC, Route Handlers and middleware all work (Node runtime + `nodejs_compat`; never use `runtime = 'edge'`) · Enable **Smart Placement** so the worker runs near the Singapore Supabase · Use `name.workers.dev`; bind a domain later (the domain must use Cloudflare DNS) | ✅ |
| Database | **Supabase Postgres**, region `ap-southeast-1` (Singapore). The old spec's "no Postgres" is dropped | ✅ |
| Auth | **Supabase Auth, Google only** · Guests can dress up; the outfit is kept in localStorage | ✅ |
| Realtime | **Supabase Realtime**: `postgres_changes` (messages, matching, room state) + Presence (instant online status) | ✅ |
| Matching | **Postgres function** + `pg_advisory_xact_lock` per location, so no one can be matched twice | ✅ |
| Scheduled jobs | **pg_cron** every 10 s (sweep) + hourly (delete expired reports / recent pairs) | ✅ |
| Messages | Temporary table tied to the room with `ON DELETE CASCADE`; closing the room deletes everything | ✅ |
| AI | OpenRouter free models, icebreaker only · timeout **15 s** · on failure or exhausted quota, fall back to mock · no paid credits | ✅ |
| Filter | Rule-based, in TypeScript (no AI) | ✅ |
| Shop + coins | **Coin system**: top up via Stripe Checkout (test mode) to get coins, then spend coins in the shop · Packs ฿35 = 100, ฿99 = 330 (300+30), ฿199 = 700 (600+100) · Items cost 50–300 coins · **No free coins** · No loot boxes · Build it if time allows; decide at 07:00 | ✅ |
| Timeline | First deploy at **04:30** | ✅ |
| Worker name | `mingle` (worker names can't contain dots) → `mingle.<account>.workers.dev` · `mingle.in.th` as a custom domain later | 🟡 |
| Screens | **Desktop only** (minimum width ~1280px) · Mobile/tablet visitors see a "Please use a computer" page and cannot enter chat | ✅ |
| Terms / Privacy | `/terms` page, drafted by me in Thai (18+, no chat history, reports kept 7 days, AI sends messages to an external provider and can be turned off, coins are non-refundable and have no real-money value). You review it before the demo | ✅ |
| Admin | No admin page · View reports and insert `bans` by hand in the Supabase Table Editor | ✅ |

### Users
| Topic | Decision | |
|---|---|---|
| Logging in with an outfit still in localStorage | Account has no character yet → move the outfit in · Account already has one → **the account wins**; clear localStorage | ✅ |
| 18+ | One checkbox after the first login; stored as `age_confirmed_at` | ✅ |
| Alias | Fixed per account, user-set, 2–20 characters, passes the filter, duplicates allowed, no tag. Default is a random animal + color. Editable outside chat | ✅ |
| What the partner sees | Alias + avatar only (rooms use slots `a`/`b` instead of user ids) | ✅ |
| Multiple tabs | 1 user = 1 active tab. The newest tab wins; older tabs show "Open in another tab" | ✅ |
| Avatar | 4 slots: hat, outfit, frame, bubble theme · 3 free items per slot · Until assets arrive, use emoji/simple shapes, stored as item ids | ✅ |
| AI setting | `ai_enabled` is on by default, disclosed on the 18+ screen with a link to the Terms · Can be turned off in settings | ✅ |

### Matching
| Topic | Decision | |
|---|---|---|
| Location / Interest | Placeholders in one config file: cafe, beach, library, rooftop at night / music, movies & series, games, sports, food, travel, technology, art & comics · Scene assets from the design team before 07:00 | ✅ |
| Rules | **Location must match** · Interest overlap ≥1 is preferred; otherwise match the longest waiter in that location **immediately** | ✅ |
| After 15 s (own location empty) | Popup "N people are waiting at X. Move there?" X = the location with the most **people in queue** (excluding blocked/recent pairs). The count updates live | ✅ |
| Press "Move" | **Match immediately with someone waiting in X** (chat in scene X). If X has emptied, wait in X instead · Prevents two users swapping places | ✅ |
| Don't move | Keep waiting, no re-ask; a "Move" button stays available | ✅ |
| All locations empty | No popup, keep waiting · **No park/fallback location** | ✅ |
| Waiting too long | No match after 2 minutes total → leave queue, show "Nobody's here right now" + retry | ✅ |
| Find someone new | After skipping or the partner leaving, "Find someone new" requeues immediately with the same location + interests. A separate "Change settings" button | ✅ |
| Repeat prevention | Recent partners excluded for **1 hour** · Blocks are **permanent** · Bans checked before joining the queue | ✅ |

### Chat room
| Topic | Decision | |
|---|---|---|
| Leave vs disconnect | Leave/skip/block = ends immediately; the partner sees "Your partner left" · Network drop = 60 s grace, then treated as left · Nobody left = room deleted | ✅ |
| Inactivity | **Tracked per person** · Sending a message **or typing** counts as activity · 3 min → status on that person's avatar (both sides see it; design team will supply the look, 💤 for now) · 10 min → only that person is kicked; the partner sees the system message "{alias} was removed from the room for being AFK" + a find-new button · A kicked user cannot rejoin that room · Both AFK for 10 min → room closes | ✅ |
| Typing | The partner sees "typing..." via Realtime broadcast | ✅ |
| Filter | 1–500 characters (empty after trim = not sent) · 5 messages / 5 s · Spam = same message 3 times in a row, or a link · Phone = strip spaces/dashes/dots + convert Thai digits, then ≥9 digits → blocked with a reason · Profanity → `***` · Filter error = not sent | ✅ |
| Never log content | No `console.log` of messages; only room id / filter result may be logged | ✅ |
| Icebreaker | See 2.5 · Visible to both sides · **Clicking a card sends it as a message immediately** (through the filter, with a 💡 label) and the cards disappear for both · 30 s/room cooldown **applies only to AI calls** · If anyone in the room has AI off → mock only (without revealing who) | ✅ |
| 1323 hotline | **Removed** | ✅ |
| Report | Reasons: abusive/harassing, sexual content, spam/ads, likely under 18, other + optional detail field (filtered) · Allowed while you're still in the room · Server copies the last 50 messages itself · HMAC of both user ids · 1 report per person per room · Mutual reports both kept · Deleted after 7 days | ✅ |

### ⛔ Still open
1. **Supabase project**: create it (Singapore region) and enable the Google provider. Needs a Google OAuth Client ID/Secret from Google Cloud Console (you do this)
2. **Cloudflare account + Workers Paid**: you sign up and add the card yourself, then `wrangler login` · Deploy from the CLI (`opennextjs-cloudflare deploy`); no repo needed
3. **Secrets** (you set them with `wrangler secret put`): `SUPABASE_SERVICE_ROLE_KEY`, `OPENROUTER_API_KEY`, `HMAC_SECRET`
4. Domain `mingle.in.th`: `.in.th` must be registered through a Thai registrar (requires documents), not in time for the demo → demo on `.workers.dev` · Once registered, point the nameservers to Cloudflare, then bind it as a Custom Domain
5. The Google OAuth consent screen must be set to **Publish app** before the demo (in Testing mode only test users can log in)

---

### Compared with Product Spec v0.7 (message.txt) — 12 Dec 2026
This design is the baseline. Taken from the spec only: desktop only (block mobile), AFK kick rules (system message, no rejoin, room closes if both AFK), coin wording in the Terms, an extensible `items` table (ready for preset outfits / quest hats / emotes in v1).
Kept ours: logic in Next Route Handlers (no Edge Functions / monorepo), move-location popup as the fallback (no park), forecast icebreaker + OpenRouter + AI-off switch, `postgres_changes`, alias fixed per account, 3-min status, rate limit 5 per 5 s, TS filter on the server, normal messages table (not UNLOGGED), no 1323 card, HMAC-based reports + manual bans.

## 1. Architecture

```mermaid
flowchart LR
  U["Browser"] -->|"pages + fetch /api/*"| V["Cloudflare Workers<br/>Smart Placement<br/>Next.js via OpenNext<br/>SSR + Route Handlers"]
  U -->|"Google OAuth"| SA["Supabase Auth"]
  U -->|"subscribe: postgres_changes + Presence<br/>reads via RLS"| RT["Supabase Realtime"]
  V -->|"service role<br/>RPC / insert"| PG[("Supabase Postgres<br/>ap-southeast-1")]
  RT --- PG
  V -->|icebreaker| OR["OpenRouter free models"]
  CRON["pg_cron every 10 s"] --> PG
```

Principles:
- **The client only reads** (through RLS + Realtime). Every write goes to `/api/*`, which checks the session with `@supabase/ssr` and writes with the service role
- **Logic that must be atomic lives in Postgres functions** (matching, leaving a room, sweep). Route Handlers do the work that needs TS (filter, HMAC, AI calls)
- State-changing RPCs are `REVOKE`d from `anon`/`authenticated`; only `service_role` can call them

---

## 2. Flows

### 2.1 Visit → login → lobby

```mermaid
flowchart TD
  A["Open site"] --> B{"Logged in?"}
  B -- No --> G["Guest mode: can dress up<br/>outfit kept in localStorage"]
  G -->|"press Chat / Save"| L["Google Sign-In via Supabase Auth"]
  B -- Yes --> P
  L --> P{"Profile exists?"}
  P -- No --> C["POST /api/profile/init<br/>random animal+color alias<br/>avatar = localStorage outfit if any"]
  P -- Yes --> W["Use the account's character (account wins)"]
  C --> X["Clear localStorage"]
  W --> X
  X --> AG{"age_confirmed_at?"}
  AG -- No --> AC["Tick 18+ confirmation"] --> LB
  AG -- Yes --> LB["Lobby: pick 1 location + 1-3 interests"]
```

### 2.2 Matching

```mermaid
flowchart TD
  S["Press Find someone"] --> J["POST /api/queue/join<br/>check ban (HMAC) + leftover room"]
  J --> FM["RPC find_match(user, loc, interests)<br/>advisory lock on loc"]
  FM --> M1{"Anyone in this loc's queue with ≥1 shared interest?<br/>heartbeat < 20 s, not blocked, not paired in last 1 h"}
  M1 -- Yes --> R["Remove them from queue<br/>create rooms + room_members a/b<br/>record recent_pairs"]
  M1 -- No --> M2{"Anyone at all in this loc's queue?"}
  M2 -- Yes --> R
  M2 -- No --> Q["insert queue (self)<br/>client heartbeats every 10 s"]
  R --> CH["Both sides see the new room_members<br/>via postgres_changes → enter chat"]
  Q -->|"after 15 s"| CNT["GET /api/queue/counts<br/>waiters per loc, excluding blocked/recent"]
  CNT --> HAS{"Any loc X with waiters?"}
  HAS -- No --> KEEP["Keep waiting, no popup<br/>recount every 3 s"]
  KEEP --> HAS
  HAS -- Yes --> POP{"N people waiting at X. Move?<br/>still in the original queue"}
  POP -- "matched before answering" --> CH
  POP -- "Don't move" --> STAY["Keep waiting, no re-ask<br/>Move button available"]
  POP -- Move --> MV["RPC move_and_match(user, X)<br/>lock old loc + X in order (no deadlock)<br/>leave old queue, then find_match in X"]
  STAY -->|press Move| MV
  MV -- found --> R
  MV -- "X already empty" --> Q
  Q -->|"2 min total"| EMPTY["Leave queue: Nobody's here right now + retry"]
  Q -->|"cancel / close tab / disconnect"| LQ["POST /api/queue/leave<br/>or heartbeat missing > 20 s → sweep removes"]
```

Race handling:
- **Two people grabbing the same person / two people joining at once and missing each other**: `pg_advisory_xact_lock(hashtext(loc))` serializes matching within a location
- **Disconnect while waiting**: no onDisconnect needed; the matcher skips anyone whose heartbeat is older than 20 s and sweep removes them
- **Multiple tabs**: `sessions(user_id, tab_id)`; a new tab overwrites the row, old tabs subscribed to it see a different tab_id and stop
- **Moving right after being matched**: `move_and_match` first checks the user is still queued; if not (already matched), it does nothing

### 2.3 Chat room states

```mermaid
stateDiagram-v2
  [*] --> Active: room created
  Active --> PartnerOffline: partner heartbeat missing > 20 s / Presence leave
  PartnerOffline --> Active: back within 60 s
  PartnerOffline --> PartnerLeft: over 60 s
  Active --> PartnerLeft: partner skips / leaves / blocks
  Active --> PartnerIdle: partner no send/typing for 3 min (avatar status)
  PartnerIdle --> Active: partner types / sends
  PartnerIdle --> PartnerLeft: 10 min (partner kicked + AFK system message)
  PartnerLeft --> Closed: self leaves
  Closed --> [*]: DELETE rooms (messages cascade)
```

- **Online/offline**: the UI uses Presence on channel `room:{id}` (instant). The server's source of truth is `room_members.last_seen` (heartbeat every 10 s)
- **60 s**: the remaining side calls `POST /api/room/expire-partner` at 60 s; the server checks `last_seen` before confirming, and the 10 s sweep is the backup
- **Both disconnect**: sweep sees both `last_seen` > 60 s → deletes the room
- **Sending after the partner left**: `/api/messages` rejects it
- **Inactivity (per person)**: `room_members.last_active` updates on send or typing (client sends `typing` every ≤5 s while typing) · The 3-min status is computed from `last_active` · Sweep kicks anyone at 10 min (both at 10 min → delete the room) · Users see a warning bar before they get kicked

### 2.4 Sending a message

```mermaid
sequenceDiagram
  participant C as Client
  participant A as POST /api/messages
  participant P as Postgres
  participant O as Partner
  C->>A: roomId, text
  A->>P: check membership + room active + own slot
  A->>A: trim / 1-500 chars
  A->>P: rate limit: count this slot's messages in 5 s · last 2 identical?
  A->>A: links · phone (normalized ≥9 digits)
  alt rule broken
    A-->>C: 422 + reason
  else passes
    A->>A: profanity → ***
    A->>P: insert messages {room_id, sender: a|b, text} + last_message_at
    P-->>O: postgres_changes (RLS: room members only)
    A-->>C: 200
  end
  Note over A: any exception = not sent (fail closed) · never log text
```

### 2.5 Icebreaker (forecast system)

```mermaid
flowchart TD
  B["Press Get a topic (anyone in the room)"] --> AI{"rooms.ai_allowed?<br/>(both have AI on)"}
  AI -- No --> MK["4 mock cards for the scene"]
  AI -- Yes --> POOL{"Follow-ups in the pool<br/>for the topic just sent?"}
  POOL -- "No (first round)" --> CD1{"30 s cooldown passed?"}
  CD1 -- No --> W["Show seconds remaining"]
  CD1 -- Yes --> GEN["Call OpenRouter once (15 s timeout)<br/>2 topics + 5 follow-ups each → store in pool"]
  GEN --> R1["Cards: 2 AI + 2 mock"]
  GEN -. "error / slow / quota" .-> MK
  POOL -- Yes --> R2["3 cards from follow-ups (no AI call)<br/>+ 4th card: See more"]
  R2 -->|press See more| CD1
  R1 --> SEND["Click a card → sent as a message immediately<br/>(filtered, 💡 label) cards disappear for both"]
  R2 --> SEND
  MK --> SEND
  SEND --> MEM["Remember which topic was sent (picks the pool next round)"]
```

- Cards are stored in `rooms.icebreaker` → **both sides see them** via postgres_changes
- Follow-ups come from **the topic just sent**. If a mock card was sent or nothing has been sent yet → mix from both topics
- Sent to the AI: last 20 messages (if none → both users' interests) + scene · AI output must pass the filter before display · Drop topics that repeat `icebreaker_history`
- `ai_allowed` = both users' `ai_enabled` when the room is created. Turning AI off mid-chat applies from the next room 🟡
- Sending messages to an external provider is disclosed in the Terms

### 2.6 Report / Block

```mermaid
flowchart TD
  RP["Press Report"] --> R1["POST /api/report"]
  R1 --> R2{"Still a room member?"}
  R2 -- No --> RX["403"]
  R2 -- Yes --> R3["insert report_snapshots<br/>id = roomId + reporterHash<br/>ON CONFLICT DO NOTHING (repeat presses do nothing)"]
  R3 --> R4["messages = last 50 from DB<br/>reporter/reported = HMAC user id<br/>expire_at = now + 7 days"]
  BL["Press Block"] --> B1["POST /api/block"]
  B1 --> B2["Look up partner's user id from room_members (server)<br/>insert blocks (permanent)"]
  B2 --> B3["leave_room automatically"]
```

`bans.user_hash` uses the same HMAC, so a ban can be issued from a report without storing real user ids in the report.

---

### 2.7 Coin top-up + purchase (group 3)

```mermaid
sequenceDiagram
  participant C as Client
  participant A as /api
  participant S as Stripe
  participant P as Postgres
  C->>A: POST /api/topup/checkout {pack}
  A->>S: Checkout Session (test mode, metadata user+pack)
  A-->>C: url → Stripe payment page
  S->>A: webhook checkout.session.completed (may be late/duplicated)
  A->>A: verify signature
  A->>P: credit_topup(session_id) — ref UNIQUE prevents double credit
  P-->>C: Realtime wallets → balance updates (coins arrive even if the page was closed)
  C->>A: POST /api/shop/buy {item}
  A->>P: buy_item: lock wallet, check coins/already owned, deduct + inventory
  A-->>C: ok / not enough coins / already owned
```

## 3. Database (Supabase Postgres)

```sql
-- permanent
profiles        (id uuid PK → auth.users, alias text, avatar jsonb,
                 age_confirmed_at timestamptz, ai_enabled bool default true, created_at)
blocks          (blocker uuid, blocked uuid, created_at, PK(blocker, blocked))
recent_pairs    (user_a uuid, user_b uuid, until timestamptz)        -- 1 h, cron deletes
bans            (user_hash text PK, reason text, until timestamptz)
report_snapshots(id text PK,  -- roomId:reporterHash
                 room_id uuid, reporter_hash text, reported_hash text, reason text,
                 detail text, location text, messages jsonb, created_at, expire_at)  -- cron deletes on expiry
items           (id text PK, slot text, name text, image text,      -- slot is text: new kinds (preset outfits, emotes, effects) = insert rows, no migration
                 price_coins int,                                      -- null = not purchasable
                 source text check (source in ('free','coins','quest')),  -- quest reserved for v1 (quest hats)
                 location_tag text, active bool default true)          -- location-limited items / hide items

-- shop + coins (group 3)
wallets         (user_id uuid PK, balance int CHECK (balance >= 0))
coin_ledger     (id bigserial, user_id uuid, delta int, reason text,  -- topup | purchase
                 ref text UNIQUE, created_at)                          -- ref = stripe session id / purchase id
topups          (stripe_session_id text PK, user_id uuid, pack text,
                 coins int, amount_thb int, status text, created_at)
inventory       (user_id uuid, item_id text, acquired_at, PK(user_id, item_id))

-- temporary
sessions        (user_id uuid PK, tab_id text, updated_at)
queue           (user_id uuid PK, location text, interests text[],
                 alias text, avatar jsonb, joined_at, last_seen)
rooms           (id uuid PK, location text, status text, created_at,
                 last_message_at, a_alias, a_avatar, b_alias, b_avatar,
                 ai_allowed bool,          -- false if anyone in the room has AI off (set at creation)
                 icebreaker jsonb,         -- cards currently shown (null = none)
                 icebreaker_pool jsonb,    -- AI topics + 5 follow-ups each (never sent to client)
                 icebreaker_at, icebreaker_history jsonb)
room_members    (room_id uuid → rooms ON DELETE CASCADE, slot char(1), user_id uuid,
                 last_seen, last_active, left_at, PK(room_id, slot))
messages        (id bigserial, room_id uuid → rooms ON DELETE CASCADE,
                 sender char(1), text text, created_at)
```

RLS (read-only; every write goes through the service role):
- `profiles`: read/write own row only (alias and avatar are changed through the API so they pass the filter)
- `rooms`, `messages`: `SELECT` when `exists(room_members where room_id = … and user_id = auth.uid())`
- `room_members`: `SELECT` only rows where `user_id = auth.uid()` → **the partner's user id is never visible** (the partner's alias and avatar live in `rooms` columns)
- `sessions`: own row only
- `queue`, `blocks`, `recent_pairs`, `bans`, `report_snapshots`: not readable by clients
- `wallets`, `inventory`: own rows only · `coin_ledger`, `topups`: not readable by clients
- Realtime: publication enabled for `messages`, `rooms`, `room_members`, `sessions`, `wallets` (postgres_changes respects RLS)

Postgres functions (`SECURITY DEFINER`, granted to `service_role` only):
| Function | Purpose |
|---|---|
| `find_match(user, loc, interests)` | Lock loc → find partner (interest first, then longest waiter) → create room, or join queue |
| `move_and_match(user, target)` | Lock both locs in order → leave old queue → `find_match` in target |
| `queue_counts(user)` | Waiters per loc, excluding blocked/recent and stale heartbeats |
| `leave_room(user, room)` | Set `left_at`; if both have left → `DELETE rooms` |
| `sweep()` | pg_cron every 10 s: remove queue entries with heartbeat > 20 s · members offline > 60 s or `last_active` > 10 min count as left · rooms with everyone gone → deleted |
| `purge()` | pg_cron hourly: delete expired `recent_pairs` and `report_snapshots` |
| `buy_item(user, item)` | Transaction: lock wallet → not already owned + enough coins → deduct + ledger + inventory |
| `credit_topup(session_id)` | Insert ledger with `ref = session id` (UNIQUE); duplicate = no-op → add to balance · Safe against duplicate/late webhooks |

---

## 4. API (Next.js Route Handlers)

| Route | Purpose |
|---|---|
| `POST /api/profile/init` | Create profile + random alias + move outfit from localStorage |
| `POST /api/profile/alias` | Check length 2–20 + filter; not editable during chat |
| `POST /api/profile/avatar` | Check the items exist |
| `POST /api/profile/age` | Set `age_confirmed_at` |
| `POST /api/profile/ai` | Turn AI on/off |
| `POST /api/session` | New tab announces its tab_id |
| `POST /api/queue/join` | Check ban/leftover room → `find_match` |
| `GET /api/queue/counts` | `queue_counts` |
| `POST /api/queue/move` | `move_and_match` |
| `POST /api/queue/leave` | Leave the queue |
| `POST /api/heartbeat` | Update `last_seen` for queue or room (every 10 s) · Can send `typing: true` → also updates `last_active` |
| `POST /api/messages` | Filter + rate limit + insert |
| `POST /api/room/leave` | `leave_room` |
| `POST /api/room/expire-partner` | Check partner's `last_seen` > 60 s → treat as left |
| `POST /api/block` | Insert blocks + leave |
| `POST /api/report` | Snapshot + HMAC |
| `POST /api/icebreaker` | `mode: open` (first round calls AI, later rounds draw from the pool) / `more` (See more = new AI call) · Cooldown only on AI calls |
| `POST /api/icebreaker/send` | Send a card as a message (filtered), clear cards · Remember the sent topic for the next round |
| `POST /api/topup/checkout` | Create a Stripe Checkout Session for the chosen pack (metadata: user, pack) |
| `POST /api/stripe/webhook` | Verify signature → `checkout.session.completed` → `credit_topup` |
| `POST /api/shop/buy` | `buy_item` |

Shared code: `lib/filter.ts` (used by chat and alias), `lib/config.ts` (locations, interests, mock topics per scene, animal/color names), `lib/hmac.ts`

---

## 5. Pages

| Route | Purpose |
|---|---|
| `/` | Home + dress-up (guests allowed) |
| `/lobby` | Pick location + interests → find someone (waiting screen, move-location popup) |
| `/chat/[roomId]` | Chat room: scene + both avatars |
| `/settings` | Alias, avatar, AI on/off |
| `/terms` | Terms / Privacy |
| `/shop` | Shop: items by slot + coin prices + balance · Buy = deduct coins immediately · Owned shows "Owned" + Equip button · Not enough coins → Top up button |
| `/topup` | Pick 1 of 3 packs → Stripe Checkout → back to `/topup?success`, shows "Adding coins..." until the balance updates (Realtime on `wallets`) |
| (every page) | On mobile/tablet (user agent + screen width check) → show "Please use a computer" instead of the content |

UI: Tailwind CSS + shadcn/ui + lucide-react 🟡 · desktop only

---

## 6. Timeline

| Time | Work |
|---|---|
| → 02:45 | Create Supabase + Google OAuth (you) · Scaffold Next + schema/RLS + login + profile/alias/18+ (me) |
| → 04:30 | `find_match` + queue + rooms + messages + heartbeat → **first deploy on Workers** |
| → 05:30 | Full filter, skip/block, multi-tab, sweep, move-location popup, basic dress-up |
| → 07:00 | Report, icebreaker, idle handling, scene assets |
| → 09:00 | Test on production with 2 machines + edge cases, fix bugs |
| → 10:00 | Freeze |
