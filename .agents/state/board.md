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

| Icebreaker AI context | Up to 20 recent text messages for direct/group rooms | DONE locally; reviewer PASS; merged to master | codex/icebreaker-ai-context |
| [Icebreaker on-demand UI](../../docs/superpowers/plans/2026-12-12-icebreaker-context-and-loading.md) | Click-to-load deck; per-card skeletons | DONE locally; reviewer PASS; merged to master | codex/icebreaker-on-demand |
| Icebreaker relevance polish | Context-first prompts, two AI-slot skeletons, safe failure diagnostics | DONE locally; reviewer PASS; merged to master | codex/icebreaker-context-relevance, codex/icebreaker-partial-skeletons |
| [AI Icebreaker endpoint core](../../docs/superpowers/plans/2026-12-12-ai-icebreaker-endpoint.md) | Prompt, validation, retry, interest fallback | DONE locally; reviewer PASS; merged to master | codex/icebreaker-endpoint-core |
| AI Icebreaker context integration | Anonymized recent messages, actual sender mapping, filtering and truncation | IN PROGRESS | codex/icebreaker-endpoint-role |

T1–T10 below are from [spec v0.1](../../docs/spec.md) and do not apply to v0.4.

| ID | Task | Role | Status | Depends | Branch |
| --- | --- | --- | --- | --- | --- |
| T1 | Scaffold: web, functions, rules, emulators, stubs | builder | IN PROGRESS | - | t1-scaffold |
| T2 | Pure logic: matching + message filter, with tests | builder | IN PROGRESS | - | t2-core-logic |
| T3 | Question deck logic, mock cards, AI adapter | ai-engineer | IN PROGRESS | - | t3-deck |
| T4 | Functions: queue, rooms, presence, cleanup | builder | WAITING | T1 T2 | t4-rooms |
| T5 | Functions: sendMessage, report, block, drawDeck | builder | WAITING | T1 T2 T3 | t5-messages |
| T6 | Web: entry, matching, scenes, chat, deck UI | builder | WAITING | T1 | t6-web-chat |
| T7 | Login, guest merge, cosmetics | builder | WAITING | T4 T6 | t7-cosmetics |
| T8 | Stripe test checkout + webhook | builder | WAITING | T7 | t8-stripe |
| T9 | Two-browser run of the demo path + edge cases | tester | WAITING | T5 T6 | - |
| T10 | First deploy (needs user approval + Firebase project) | devops | WAITING | T9 | - |
| T11 | Document the two-person pull-to-PR workflow | builder | DONE | - | codex/t11-agile-workflow |
| T12 | Document two concurrent v0.4 sprints | builder | DONE | - | codex/t12-sprint-plan |

Demo path: 2 desktop sessions sign in with Google -> confirm 18+ -> same scene and shared interest -> matched -> chat both ways -> one leaves -> the other sees the departure. Use the sprint plan for the remaining demo checks.
Last good build: (none)
