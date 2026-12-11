# QWScope spec v0.1

Anonymous 1:1 web chat with strangers. Matched by virtual scene first, then interests.
No chat history. Revenue from cosmetics. UI language: Thai.
Deadline: Sat 12 Dec 2026, 10:00 Thai time. No new tasks after 08:05 (last 20%).

Lines marked (A) are orchestrator assumptions the user has not confirmed.

## Stack
Firebase only (Blaze). Auth: anonymous + Google (link). RTDB: queue, rooms, presence.
Firestore: users, inventory, items, wallet, purchases, bans, report_snapshots.
Cloud Functions 2nd gen, region asia-southeast1. Hosting.
(A) Web: Vite + React + TypeScript in `web/`. Functions: TypeScript in `functions/`,
bundled by esbuild. Tests: `node --test` on .ts files (Node strips types, so use
`.ts` import extensions and no enums). Emulator project ID: `demo-qwscope`.
Not doing: Redis/Postgres, missions/progress, friends, groups, voice/video, GPS, loot boxes.

## Features
1. Guest enters at once, ticks 18+, gets a random alias per session (animal + colour,
   e.g. "นกฮูกสีส้ม").
2. Matching. Input: 1 location + 1-3 interests.
   - Tier 1: same location + at least 1 shared interest -> match now, FIFO.
   - Waiting over 15 s -> move to the park (สวน) queue, tell the user, change scene.
     In the park prefer a shared interest, otherwise anyone.
   - Never rematch a pair that talked or blocked within 24 h.
   - (A) Park wait of 45 s with nobody -> "nobody here" screen with a retry button.
3. Session. Realtime 1:1. Messages live only in RTDB while at least 1 person is in the
   room; all deleted when both have left. Peer drops -> "อีกฝั่งออกไปแล้ว"; may
   reconnect within 60 s. Never log message content.
4. Question deck (icebreaker, against dead air). Button "ขอหัวข้อคุย" opens a deck of 4
   question cards: 2 AI (from the last 20 messages, or interests if none) + 2 mock for
   the scene. 1 draw per 30 s per room. (A) The user taps 1 card and it is sent to the
   chat as a message. (A) After 25 s of silence the button pulses.
   AI down -> all 4 cards are mock.
5. Safety: filter (phone numbers, profanity, spam), skip, block, show hotline 1323 on
   crisis signals. (A) A crisis message is still delivered; only its sender sees 1323.
   (A) Filter throws -> reject the message and ask to retry (fail closed).
6. Report: snapshot (messages + hash of both users) in its own Firestore collection,
   deleted after 7 days.
7. Login: soft gate on saving a character and on buying. Tell guests plainly that their
   things stay on this device only. The peer sees alias + avatar only, with no way to
   reach the account.
8. Cosmetics: hat, outfit, frame, bubble theme. Inventory in Firestore. Peer sees them.
9. Stripe test mode, direct purchase.

## Edge cases
- Match: two people take the same person at once; cancel/drop while queued; several tabs
  matching themselves; empty park (timeout + notice); queue holds only blocked people.
- Session: reconnect in/after 60 s; both drop together; send after peer left; 30 min idle.
- Messages: empty / too long; rapid send; spaced-out phone numbers; filter down.
- Deck: no messages yet; rapid press; AI down; duplicate questions.
- Report/block: report after peer left; repeat report; mutual reports.
- Account: guest clears localStorage; merge duplicates on login; login on 2 devices.
- Payment: webhook late/duplicate (idempotent); paid but page closed.

## Contract: ids
Locations: cafe, beach, library, rooftop, train. `park` is fallback only.
Interests: music, movies, games, food, travel, books, tech, life.

## Contract: RTDB
Peers must never see each other's uid: inside a room people are slot `a` or `b`.

| Path | Value | Client access |
| --- | --- | --- |
| /queue/{uid} | {location, interests:string[], joinedAt, sessionId, alias, avatar} | read own; delete own (onDisconnect) |
| /sessions/{uid} | {roomId, slot, sessionId} | read own |
| /recent/{uid}/{otherUid} | expiresAt ms (24 h) | none |
| /roomAuth/{roomId}/{uid} | 'a' or 'b' | read own |
| /roomUids/{roomId} | {a: uid, b: uid} | none |
| /rooms/{roomId}/meta | {location, createdAt, lastActivityAt} | members read |
| /rooms/{roomId}/people/{slot} | {alias, avatar, left:boolean} | members read |
| /rooms/{roomId}/presence/{slot} | {online, at} | members read; own slot write |
| /rooms/{roomId}/messages/{id} | {slot, text, ts, kind:'text' or 'deck'} | members read |

Matching runs in one transaction on /queue, so no person can be taken twice. One queue
entry per uid, so tabs cannot match themselves; a tab whose sessionId was replaced shows
"opened in another tab". Scheduled cleanup every minute: rooms where both are gone
(left, or offline > 60 s), or idle > 30 min.

## Contract: callable functions
| Name | Input | Output |
| --- | --- | --- |
| joinQueue | {location, interests, sessionId, alias, avatar} | {status:'matched' or 'waiting'} |
| moveToPark | {sessionId} (server checks 15 s) | {status} |
| leaveQueue | {sessionId} | {} |
| sendMessage | {roomId, text, kind} | {crisis:boolean} |
| drawDeck | {roomId} | {cards:[{id, text, source:'ai' or 'mock'}]} (4) |
| rejoinRoom | {roomId} | {ok:boolean} |
| leaveRoom | {roomId} | {} |
| blockPeer | {roomId} | {} |
| reportPeer | {roomId, reason} | {} |
| mergeGuest | {guestIdToken} | {} |
| saveAvatar | {avatar} | {} |
| createCheckout | {itemId} | {url} |
HTTP: stripeWebhook. Error reasons in HttpsError details.reason: rate-limited, blocked-text,
empty, too-long, peer-left, not-member, login-required, banned, too-early.
Limits: 500 chars per message; 5 messages per 5 s; deck 1 per 30 s per room.

Avatar = {hat, outfit, frame, bubble}, each an item id or null. The server drops items the
user does not own.
