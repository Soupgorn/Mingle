# Task board

Status values: WAITING, READY, IN PROGRESS, DONE, BLOCKED, FAIL.
Current design: [Design v0.4](../../docs/design-v0.4.md)
Current plan: [two concurrent sprints](../../docs/sprint-plan.md)

`master` now contains the integrated Sprint 1–7 work and the lobby redesign with PC-only access. Older sprint/task branches remain as historical source branches; their finished changes are represented in the integration history.

| Work | Sprint items | Status | Branch |
| --- | --- | --- | --- |
| Next.js / OpenNext setup | S1-B1 | DONE locally | codex/mingle-sprints |
| RE Connect Figma lobby visual refresh | Supplied character layers, room artwork and progressive loading | Integrated to master | codex/mingle-sprints |
| Lobby fidelity at 1440 × 900 | Figma frame 152:44 layout using profile avatar and existing topics and quest | DONE locally; screenshot and mocked browser flows checked | master (local workspace) |
| My Space fidelity at 1440 × 900 | Profile, wardrobe, scenes and settings from Figma frames 25–28 | DONE locally; four screenshots and mocked browser flows checked | master (local workspace) |
| Schema, RLS, atomic matching, moderation, room lifecycle | S1-A1, S1-A3, S1-A4, S2-A1, S2-A2, S2-A3 | DONE locally | codex/sprint-data |
| Profile, queue, room and safety routes, icebreakers | S1-A2, S1-A3, S1-A4, S2-A1, S2-A2, S2-A3 | Integrated; two-account verification pending | codex/sprint-api |
| Login, lobby, chat, safety and icebreaker UI | S1-B2, S1-B3, S2-B1, S2-B2 | Integrated; live verification and Terms review pending | codex/sprint-web |
| Draft Terms and two-account demo checklist | S2-B0 | DONE | codex/mingle-sprints |
| [Registration redesign](../../docs/superpowers/plans/2026-12-12-registration-redesign.md) | Artwork, registration screens, OAuth profile setup, handoff | DONE locally; OAuth provider/DB integration not exercised | codex/registration-redesign |
| Chat room Figma redesign (frames 165:54, 165:403, 327:234, 156:50, 158:53) | Matching and found states, first-chat safety, pair chat and question-card view | DONE locally; typecheck passed; visual comparison and DB migration application pending | master (local workspace) |
