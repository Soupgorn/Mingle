# Icebreaker Context and On-Demand Loading

## Goal

Generate Icebreaker cards from the last 20 room messages, and load them only after someone opens the deck. Keep the four-card balance at two AI cards and two preset cards when AI succeeds, with four preset cards as fallback.

## Backend task · AI context

Files: `src/lib/server/icebreaker/room.ts`, `src/app/api/group/icebreaker/route.ts`.

- Read up to the latest 20 room message texts for both direct and group rooms.
- Send those texts and the room scene to the existing generator. Do not send aliases, user IDs, or unrelated profile data.
- Preserve the existing AI/preset ratio, timeout, validation, cooldown, history filters, and room-shared persistence.
- If the room has no messages, preserve the existing interests fallback where applicable.

## UI task · On-demand deck

Files: `src/components/chat/chat.tsx`, `src/components/chat/group-chat.tsx`, `src/components/icebreaker/panel.tsx`, `src/app/globals.css`.

- Match the supplied chat reference: keep the question button in the conversation header and show the deck in the conversation area when opened.
- Fetch the deck only when the button is pressed. Remove group deck polling on the room's 10-second timer.
- While a request is pending, render two individual placeholders for the two AI card slots. Preserve up to two preset cards from the previous deck during refresh. The server still returns the full four-card deck together.
- Keep loading, errors, and retry action scoped to the deck. Closing the deck hides it without cancelling or duplicating an in-flight request.
- Keep native buttons, announce loading with a persistent status region, hide placeholders from assistive technology, and respect reduced-motion and forced-colors preferences.

## Acceptance

- Opening chat does not call the icebreaker API.
- Pressing the question button shows two card-shaped skeletons for the two AI slots and only the deck area indicates loading.
- Successful response shows two AI and two preset cards, while AI failure shows four preset cards.
- Generator receives at most 20 recent message texts without names or IDs for direct and group rooms.
- Deck remains shared, selectable, and retryable after an error.
- Server logs classify AI disabled, missing key, provider errors, invalid output, timeout/network errors, and message-query errors without logging secrets or chat text.
- Typecheck passes. Automated tests remain paused by project policy.
