# Registration Redesign Implementation Plan

> Use executing-plans for implementation once requested. Check off each step as it is completed.

**Goal:** Add a first-visit welcome screen before character selection, retain immediate character dressing, Google account creation, and entry to the existing mingle lobby.

**Architecture:** Make `/` the registration flow so dressing comes before login. Keep choices in a tab-scoped draft through Google OAuth, initialize a new profile with the selected avatar and alias, then continue to the existing lobby age confirmation. Reuse the avatar renderer and settings API so users can switch between male and female characters later.

**Tech stack:** Next.js App Router, React, CSS, Supabase Auth and the existing profiles API.

**Design reference:** [RE:Connect Figma file](https://www.figma.com/design/T9HFKqBGna1svLgcDXzZuF/RE---Connect?node-id=0-1&m=dev) and the attached screenshot. The public Figma canvas shows all four frames. At 50% Figma zoom each frame measured approximately 720 × 450 on screen, implying a 1440 × 900 design. Guest access exposes the artwork visually but prompts for sign-in to inspect layers. The local implementation uses the supplied character and clothing artwork with recreated room decorations.

## Screen and behavior spec

| Frame | Proposed behavior |
| --- | --- |
| register - charactor select | Present the existing male and female SVG characters in the illustrated changing room. This is the first view on `/`, before any login. |
| register - dress up | Use the supplied clothing SVGs as starter choices and update the selected character preview immediately. |
| register - name popup | Show a preview and ask for a public nickname. Validate against the existing server policy of 2–20 characters and show an inline error on rejection. |
| register - sign up popup | Show the final confirmation and Google sign-up. Use the existing OAuth callback and continue to the lobby once the profile is saved. |
| 01 home - welcome popup | Show the first-visit welcome modal with the illustrated boy, awning, Thai introduction, close control, and a clear continue action. Continue to character selection. |
| 01 home - welcome popup | Show the first-visit welcome modal with the illustrated boy, awning, Thai introduction, close control, and a clear continue action. Continue to character selection. |

Reuse the desktop access gate, existing Google OAuth callback, lobby age confirmation and Terms route. Use the shared cream and brown palette and the user-supplied male, female and clothing SVG files already in `assets/`. The user confirmed the character can be changed between male and female in Settings. Signup confirms Google account creation. Age confirmation remains in the lobby. Registration clothing is a starter appearance and does not grant shop inventory ownership. The implementation uses the visible Figma headings and the agreed server limits. The mockup shows a 2–12 character nickname hint and an age checkbox in the signup dialog. The implemented nickname uses the 2–20 server policy and the age confirmation stays in the lobby.

## Task 1 · Inventory and prepare artwork

**Timebox:** 30–45 min. **Files:** `public/assets/registration/` and `src/lib/client/registration-assets.ts`.

- [x] Inspect all four public frames and record visible Thai labels and approximate 1440 × 900 design size. Guest Figma prompts for sign-in before layer inspection/export.
- [ ] Match the existing local boy, girl and fitted clothing SVGs to the Figma frames. Verify that each layer aligns at the same viewBox or canvas size and is approved for use. Export missing room art and starter items from Figma. Use English filenames and same-origin public paths.
- [x] Map each supported character and starter item ID to its asset and label. Only offer items that have a preview for the selected character. Keep the room backdrop separate from clickable controls.

**Acceptance:** Both character options render with aligned starter layers and a usable default outfit. All seven source SVGs were copied byte-for-byte and use the same 1254 × 1254 viewBox. Figma layer IDs, typography metadata, and exports remain unavailable in guest view. The curtain and mirror are recreated decorations.

## Task 2 · Build the four registration states

**Timebox:** 30–45 min. **Depends on:** Task 1 for final visuals. **Files:** `src/app/register/page.tsx`, `src/components/entry/registration.tsx`, `src/components/entry/registration.css`, `src/app/page.tsx`.

- [x] Open character selection directly on the home page and use /register as the recovery route. Keep a separate Google sign-in action for returning accounts. Build the character selection and dressing screens around a single draft containing the selected base, starter slots and alias. Use radio groups for single-choice options and expose the active selection in text or control state.
- [x] Build nickname and Google signup as sequential native dialogs with `showModal()`, headings, keyboard focus and visible Back/Cancel actions. Move focus to the next dialog when advancing. Keep the nickname when closing or returning to a previous step. Prevent duplicate sign-in clicks.
- [x] Store the draft in `sessionStorage` before leaving for OAuth. If the backend is unavailable, show a preview path to the existing demo lobby instead of starting Google sign-in.

**Acceptance:** Keyboard users can complete the four steps, go back without losing choices and see validation errors beside the nickname field. The room and panel fit the smallest allowed desktop viewport without hiding the primary action.

## Task 3 · Save registration after OAuth and show the avatar

**Timebox:** 45 min. **Depends on:** Task 2 draft shape. **Files:** `src/app/auth/callback/page.tsx`, `src/app/api/profile/init/route.ts`, `src/lib/server/profile.ts`, `src/lib/client/model.ts`, `src/components/entry/visuals.tsx`, `src/app/settings/page.tsx`.

- [x] Use the existing Google callback. When starting from registration, store a separate pending registration marker in the same tab. After exchanging the code, submit the pending draft to the authenticated profile init endpoint before entering the lobby. Ordinary sign-in continues straight to the lobby.
- [x] Add optional registration alias and base fields to the init request. Validate aliases with `validatedAlias` and restrict base and starter items to allowlisted values. Save alias and avatar together on insert. Keep the current insert-only conflict handling so an existing account or a retried callback cannot overwrite its profile.
- [x] Store the optional base inside the avatar JSON and preserve it through Settings and Shop updates. Update the shared `Character` renderer so the selected base appears outside registration, with the current rendering as the fallback for legacy avatars. Check that the current room projections still carry the avatar object. Preserve the shop's inventory ownership checks and display existing equipped items.
- [x] Clear the pending draft after a successful profile response. On cancelled OAuth, keep the draft and return the user to registration. On profile save failure after successful OAuth, offer retry with the authenticated session. Treat an invalid or missing draft as recoverable and provide a route back to registration.

**Acceptance:** A new account reaches the lobby with its chosen alias and avatar, then sees the existing 18+ step. A returning account keeps its original alias, avatar, inventory and age status even if it enters through the registration flow.

## Task 4 · Review the handoff

**Timebox:** 15–30 min. **Depends on:** Tasks 1–3.

- [x] Compare all four screens against the public Figma canvas and screenshot. Check the 744 px desktop minimum, keyboard selection, focus, nickname rejection, Escape return and recovery redirects. Exact Figma exports remain unavailable to guest inspection.
- [x] Review nickname rejection, cancelled OAuth, expired draft, profile retry and repeat callback. Confirm avatar preservation/ownership and desktop gate.
- [x] Run local typecheck, server tests, and `git diff --check`, then review the changed files. Data tests were attempted and require the unavailable `cron` schema. Cloudflare Worker and deployment tasks are skipped as requested.
