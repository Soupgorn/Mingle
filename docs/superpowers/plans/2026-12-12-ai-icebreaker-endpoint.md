# AI Icebreaker Endpoint Hardening

## Goal

Bring the existing direct-room and group Icebreaker routes in line with the supplied endpoint spec while preserving their authentication, shared-room persistence, and card UI.

## Task A · Provider, prompt, validation, retry, and fallback

Files: `src/lib/server/icebreaker/openrouter.ts`, `src/lib/server/icebreaker/prompt.ts`, `src/lib/server/icebreaker/fallback.ts`, `tests/server/icebreaker.test.mjs`, `tests/server/icebreaker-fallback.test.mjs`.

- Return two Thai topics with 3–5 valid follow-ups per topic and a model/fallback status.
- Use the supplied Thai voice guide; disable model reasoning; parse fenced JSON; tidy and validate each item; keep valid topics when at least three follow-ups pass.
- Retry once for transient, parse, or validation failures. Never retry 401/403. Keep the 15-second per-attempt timeout and fallback behavior.
- Build curated fallback topics for all app interest IDs, deduplicate in interest order, then use a safe default.
- Keep logs free of keys and user content.

## Task B · Context integration

Files: `src/lib/server/icebreaker/room.ts`, `src/app/api/group/icebreaker/route.ts`, `src/lib/server/icebreaker/context.ts`, `tests/server/icebreaker-context.test.mjs`.

- Load up to the latest 20 chat messages, truncate each to 300 characters, drop empty/non-chat and unsafe/private messages, and map speakers from their actual sender to `You`, `A`, `B`, etc.
- Keep real participant names server-side for output validation only. Never send names or IDs to OpenRouter.
- Return model/fallback topics from the generator, then adapt them to the existing shared card deck and follow-up pool.

Safety phrase checks are deferred per the user's latest instruction; this task is limited to context relevance.

## Existing project constraints

- Preserve the current `/api/icebreaker` and `/api/group/icebreaker` routes and their room authorization/cooldown behavior.
- `.gitignore` already ignores `.env` and `.env.*`.
- The referenced `demo/icebreaker-demo.mjs` is not present in this repository. Use this supplied spec as the reference.
- The user chose to leave the current OpenRouter key unchanged. Do not revoke or replace it.

## Acceptance

- Unit tests cover prompt request options, parsing, tidy, per-item validation, retry/no-retry behavior, and every fallback.
- Context tests cover real sender mapping, non-chat/private-message filtering, alias redaction, and the 300-character limit.
- Four synthetic API contexts from the supplied spec can be run against OpenRouter when the existing key works.
- Typecheck and server unit tests pass. The live integration result is recorded without storing secrets or raw user content.
