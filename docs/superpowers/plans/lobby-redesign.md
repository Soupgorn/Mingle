# Lobby Redesign Implementation Plan

> **For agentic workers:** Execute task-by-task with `superpowers:executing-plans` or `superpowers:subagent-driven-development` after the plan is approved.

**Goal:** Adapt the RE:Connect Figma lobby into the existing mingle app while preserving its working pair and group matchmaking, quest rewards, and responsive tablet support.

**Architecture:** Keep the current Next.js lobby and API flow. Rebuild the lobby presentation around the Figma’s illustrated scene, top navigation, quest strip, avatar shortcuts, and conversation panel; keep state and API calls in the existing components. Use shared CSS tokens and the existing component patterns rather than adding a UI framework.

**Tech Stack:** Next.js App Router, React, TypeScript, CSS in `src/app/globals.css`, Supabase APIs and Postgres migrations where scene compatibility requires them.

**Spec:** Figma frame [RE:Connect / 01 Main Home](https://www.figma.com/design/T9HFKqBGna1svLgcDXzZuF/RE---Connect?node-id=152-44&m=dev); [CI reference](../../brand-guidelines.md); [Sprint plan](../../sprint-plan.md); current product behavior in `src/components/entry/lobby.tsx` and `src/lib/client/model.ts`.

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
- Keep the current desktop-first shell and make the redesigned lobby work at the supported iPad widths in portrait and landscape.
- Retain semantic controls, keyboard operation, visible focus, and readable status/error messages.
- No automated tests or tester-agent run in this sprint unless the user re-enables them.
- Do not apply remote migrations, deploy, or push without a separate explicit request.

## Review focus

- Legacy scene IDs in saved choices, active rooms, and waiting queues must remain understandable through rollout.
- Selecting group mode must never submit a two-person group or silently change the selected 3/4/5 size.
- Quest loading, completion, claim, and post-claim balance feedback must retain the current 300-coin behavior.
- Loading, unauthenticated, backend-error, queue-waiting, and matchmaking states must remain visible and actionable.
- Narrow tablet layouts must keep all controls reachable without clipping; navigation must not point to absent pages.

---

### Task 1: Establish the Figma visual foundation

**Files:**
- Modify: `src/app/globals.css`
- Modify: `src/app/layout.tsx`
- Modify: `src/components/entry/visuals.tsx`
- Reference: `docs/brand-guidelines.md`

**Interfaces:** Reuse the existing `TopBar` component and app-level layout. Keep its supported destinations (`/`, `/shop`, `/settings`, `/terms`).

- [ ] Add the Figma color tokens and font families with fallbacks, replacing the purple/lavender base palette only where the shared app shell requires it.
- [ ] Restyle the existing `TopBar` to the Figma cream/brown treatment without introducing links to unfinished routes.
- [ ] Check the brand, nav, and focus states at desktop and iPad widths using a local preview; do not run the tester or automated tests.

### Task 2: Align scene identifiers and content

**Files:**
- Modify: `src/lib/client/model.ts`
- Modify: `src/lib/server/queue.ts`
- Modify: `src/lib/server/icebreaker/deck.ts`
- Modify: `src/app/globals.css`
- Create: a timestamped migration under `supabase/migrations/` if the `rooms.location` and `queue.location` constraints need widening
- Reference: `assets/context/context-cafe.md`, `assets/context/context-garden.md`, `assets/context/context-football.md`, `assets/context/context-sea.md`

**Interfaces:** The lobby continues to send the selected scene ID in the existing `location` field for pair and group queues. Persisted room IDs remain valid and readable.

- [ ] Define the selectable scene IDs as `cafe`, `garden`, `football`, and `sea`, with the names and short descriptions from the supplied context files.
- [ ] Update client and server scene validation and icebreaker fallback decks to recognize all four selectable scenes.
- [ ] Add a forward-only database migration allowing the new IDs in both pair-room and pair-queue constraints while retaining legacy IDs; do not rewrite or delete existing room/queue records.
- [ ] Preserve display and return-to-lobby behavior for legacy `beach`, `library`, and `rooftop` records until they expire or finish.
- [ ] Inspect the migration diff and scene lists for matching IDs; do not apply it to remote Supabase in this task.

### Task 3: Rebuild the lobby around the Figma layout

**Files:**
- Modify: `src/components/entry/lobby.tsx`
- Modify: `src/components/entry/visuals.tsx`
- Modify: `src/app/globals.css`
- Add local Figma-exported illustration assets under `assets/brand/` or a focused `assets/scenes/` directory as needed

**Interfaces:** Preserve the current lobby’s profile initialization, queue join/cancel/move, mode selection, group size selection, daily quest load/claim, notices, and error handling.

- [ ] Arrange the desktop lobby as a full-height illustrated room on the left and a conversation setup card on the right, with the existing avatar/outfit and shop/wardrobe shortcuts.
- [ ] Recreate the topic chips as accessible multi-select controls and the four scene tiles as a single-select control using scene data from Task 2.
- [ ] Keep pair/group choice distinct; show group size options `3`, `4`, and `5` only when group mode is active.
- [ ] Render the existing pair daily quest in the top scene strip with its actual progress and `300` coin reward; show the group quest in its existing group-chat surface.
- [ ] Reflow the panel and scene for iPad portrait and landscape without clipping controls or replacing the current desktop-only phone notice.
- [ ] Export the actual static Figma scene/avatar assets locally; avoid temporary Figma URLs and use the design’s actual image layers rather than approximating them with emoji.

### Task 4: Close the redesign handoff

**Files:**
- Update: `docs/brand-guidelines.md` if final font/color choices differ from the Figma reference
- Update: `docs/sprint-plan.md` to link this implementation plan once approved for execution

- [ ] Compare the local lobby preview with Figma frame `152:44` at 1440×900 and representative iPad portrait/landscape sizes; record any intentional differences caused by existing product behavior.
- [ ] Run `git diff --check` and inspect the final changed-file list; no test suite or tester agent is part of this plan under the current instruction.
- [ ] Stop before deployment, remote migration application, or push unless separately requested.

## Not in scope

- Redesigning chat, shop, settings, or onboarding pages.
- Implementing a Friends or personal-area page.
- Changing the daily quest reward, pair/group rules, or group-size contract to match visual placeholder text.
- Enabling background music or changing the AI prompt behavior based on room context documents.
