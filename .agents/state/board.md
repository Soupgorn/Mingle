# Task board

Status values: WAITING, READY, IN PROGRESS, DONE, BLOCKED, FAIL.
Current design: [Design v0.4](../../docs/design-v0.4.md)
Current plan: [two concurrent sprints](../../docs/sprint-plan.md)

Sprint work starts with the shared contract in the plan. The next parallel pair is A on S1-A1 and B on S2-B0. This board retains the Firebase task history below. T1–T10 are from [spec v0.1](../../docs/spec.md) and do not apply to v0.4.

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
