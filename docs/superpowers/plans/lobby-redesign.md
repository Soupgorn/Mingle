# Lobby Redesign Implementation Plan

> **For agentic workers:** Execute task-by-task with `superpowers:executing-plans` or `superpowers:subagent-driven-development` after the plan is approved.

**Goal:** Adapt the RE:Connect Figma lobby into the existing mingle app while preserving its working pair and group matchmaking and limiting app use to desktop PCs.

**Architecture:** Keep the current Next.js lobby and API flow. Rebuild the lobby presentation around the Figma’s illustrated scene, top navigation, quest strip, avatar shortcuts, and conversation panel; keep state and API calls in the existing components. Add a root-level client gate for phone and tablet platforms while keeping the PC interface unchanged.

**Tech Stack:** Next.js App Router, React, TypeScript, CSS in `src/app/globals.css`, Supabase APIs and Postgres migrations where scene compatibility requires them.

**Spec:** Figma frame [RE:Connect / 01 Main Home](https://www.figma.com/design/T9HFKqBGna1svLgcDXzZuF/RE---Connect?node-id=152-44&m=dev); [CI reference](../../brand-guidelines.md); [Sprint plan](../../sprint-plan.md); current product behavior in `src/components/entry/lobby.tsx` and `src/lib/client/model.ts`.

**Access design:** [PC-only website access](../specs/2026-12-12-pc-only-access-design.md).

## Design calls for review

- Use the Figma visual language: warm cream `#FFF3E0`, brown `#4B3427`, yellow `#FFBF01`, soft cream `#FFFAF2`, muted brown `#806B5A`, and border `#DDCDB9`. The earlier CI sheet has close but slightly different swatches; use the Figma values for this screen unless the CI owner says otherwise.
- Use Chakra Petch for headings/brand and Mali for Thai interface text, as shown in Figma, with the app’s existing Thai-safe fallbacks.
- Keep pair mode and group mode. Group sizes remain 3, 4, and 5; do not copy the Figma’s “2–5” option because it conflicts with the shipped group contract and would duplicate pair mode.
- Keep the implemented 300-coin daily quest reward and progress behavior; the Figma’s `+30` is a visual placeholder that conflicts with current product behavior.
- Adopt the four supplied room contexts: café, garden, football, and sea. Keep existing room and queue records readable during the scene-ID transition; the implementation task must provide a non-destructive compatibility path for legacy `beach`, `library`, and `rooftop` IDs.
- Do not enable background music in this redesign. The supplied note says web distribution rights are unconfirmed; playback can be a separate task after rights and audio behavior are approved.
- Keep existing routes and actions. Do not add visible links to unimplemented Friends or personal-area pages.

## Global constraints

- Preserve authentication, age confirmation, queue, room, moderation, and quest API behavior.
- Restrict app routes to desktop PCs; phones and tablets, including iPadOS desktop mode and landscape tablets, receive the desktop-required notice.
- Retain semantic controls, keyboard operation, visible focus, and readable status/error messages.
- No automated tests or tester-agent run in this sprint unless the user re-enables them.
- Do not apply remote migrations, deploy, or push without a separate explicit request.

## Review focus

- Legacy scene IDs in saved choices, active rooms, and waiting queues must remain understandable through rollout.
- Selecting group mode must never submit a two-person group or silently change the selected 3/4/5 size.
- Quest loading, completion, claim, and post-claim balance feedback must retain the current 300-coin behavior.
- Loading, unauthenticated, backend-error, queue-waiting, and matchmaking states must remain visible and actionable.
- Phone and tablet user agents must receive only the desktop-required notice; desktop PCs, including touch-screen PCs, must retain the app.
- Navigation must not point to absent pages.

---

### Task 1: Establish the Figma visual foundation

**Files:**
- Modify: `src/app/globals.css`
- Modify: `src/app/layout.tsx`
- Modify: `src/components/entry/visuals.tsx`
- Reference: `docs/brand-guidelines.md`

**Interfaces:** Reuse the existing `TopBar` component and app-level layout. Keep its supported destinations (`/`, `/shop`, `/settings`, `/terms`).

- [x] Add the Figma color tokens and font families with fallbacks, replacing the purple/lavender base palette only where the shared app shell requires it.
- [x] Restyle the existing `TopBar` to the Figma cream/brown treatment without introducing links to unfinished routes.
- [x] Check the brand, nav, focus states, and device notice using a local preview; do not run the tester or automated tests.

### Task 2: Align scene identifiers and content

**Files:**
- Modify: `src/lib/client/model.ts`
- Modify: `src/lib/server/queue.ts`
- Modify: `src/lib/server/icebreaker/deck.ts`
- Modify: `src/app/globals.css`
- Create: a timestamped migration under `supabase/migrations/` if the `rooms.location` and `queue.location` constraints need widening
- Reference: `assets/context/context-cafe.md`, `assets/context/context-garden.md`, `assets/context/context-football.md`, `assets/context/context-sea.md`

**Interfaces:** The lobby continues to send the selected scene ID in the existing `location` field for pair and group queues. Persisted room IDs remain valid and readable.

- [x] Define the selectable scene IDs as `cafe`, `garden`, `football`, and `sea`, with the names and short descriptions from the supplied context files.
- [x] Update client and server scene validation and icebreaker fallback decks to recognize all four selectable scenes.
- [x] Add a forward-only database migration allowing the new IDs in both pair-room and pair-queue constraints while retaining legacy IDs; do not rewrite or delete existing room/queue records.
- [x] Preserve display and return-to-lobby behavior for legacy `beach`, `library`, and `rooftop` records until they expire or finish.
- [x] Inspect the migration diff and scene lists for matching IDs; do not apply it to remote Supabase in this task.

### Task 3: Rebuild the lobby around the Figma layout

**Files:**
- Modify: `src/components/entry/lobby.tsx`
- Modify: `src/components/entry/visuals.tsx`
- Modify: `src/app/globals.css`
- Add local Figma-exported illustration assets under `assets/brand/` or a focused `assets/scenes/` directory as needed

**Interfaces:** Preserve the current lobby’s profile initialization, queue join/cancel/move, mode selection, group size selection, daily quest load/claim, notices, and error handling.

- [x] Arrange the desktop lobby as a full-height illustrated room on the left and a conversation setup card on the right, with the existing avatar/outfit and shop/wardrobe shortcuts.
- [x] Recreate the topic chips as accessible multi-select controls and the four scene tiles as a single-select control using scene data from Task 2.
- [x] Keep pair/group choice distinct; show group size options `3`, `4`, and `5` only when group mode is active.
- [x] Render the existing pair daily quest in the top scene strip with its actual progress and `300` coin reward; show the group quest in its existing group-chat surface.
- [x] Keep the PC lobby layout desktop-first and leave phone/tablet handling to the root-level device gate.
- [x] Use the locally supplied Mingle SVG avatar layers for the character preview, with the existing drawn character as fallback. Use the packaged lobby scene illustrations already in `public/assets/scenes/lobby/`.

### Task 4: Close the redesign handoff

**Files:**
- Update: `docs/brand-guidelines.md` if final font/color choices differ from the Figma reference
- Update: `docs/sprint-plan.md` to link this implementation plan once approved for execution

- [x] Compare the local PC lobby preview with Figma frame `152:44` at 1440×900 and verify the desktop-required notice on narrow viewport emulation; record intentional product differences.
- [x] Run `git diff --check` and inspect the final changed-file list; typecheck and regular Next.js build pass, with no test suite or tester agent run as requested.
- [x] Leave deployment and remote migration application untouched; the user separately requested this feature-branch push.

Preview notes: the 1440×900 local view confirmed the full-width striped wall, wood floor, packaged furniture illustration, and approximately two-thirds scene / one-third conversation card. The browser session used for that view had an existing saved legacy avatar; the registration SVG layers are wired for new profiles and explicit registration avatars, but that path was not visually confirmed in the authenticated preview. The provided Figma nav includes unfinished destinations, so the existing shop/settings/terms links remain. Pair/group size rules and the 300-coin quest also retain the current product behavior.

## Not in scope

- Redesigning chat, shop, settings, or onboarding pages.
- Implementing a Friends or personal-area page.
- Changing the daily quest reward, pair/group rules, or group-size contract to match visual placeholder text.
- Enabling background music or changing the AI prompt behavior based on room context documents.

### Task 5: Restrict app access to desktop PCs

**Files:**
- Create: `src/components/device-access.tsx`
- Modify: `src/app/layout.tsx`
- Modify: `src/app/globals.css`
- Reference: `docs/superpowers/specs/2026-12-12-pc-only-access-design.md`

**Interfaces:** The server layout passes its existing page children through the client gate. APIs remain available under their existing server authorization; this is a user-interface restriction, not a security boundary.

- [x] Detect narrow viewports and common phone/tablet platforms in a client effect, including iPadOS desktop mode while allowing touchscreen PCs.
- [x] Show an accessible checking state before the client decision, then either render the existing app or show the desktop-required notice.
- [x] Update the notice copy to require a desktop PC; ensure the app is not interactive behind it and viewport changes recalculate narrow-screen access.
- [x] Run `git diff --check`; do not run tests or the tester agent.

Manual preview note: the Windows desktop browser rendered the lobby while DevTools was set to the iPad Pro 13 preset at 1376×1032. That preset did not emulate a mobile platform, so this confirms desktop access but does not visually confirm the tablet notice; phone/tablet platform detection is implemented, and the notice still needs a real device or an emulation that overrides the browser platform.
