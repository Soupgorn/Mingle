# Task board

Status values: WAITING, READY, IN PROGRESS, DONE, BLOCKED, FAIL.
Spec: `docs/spec.md`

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
| T11 | Document the two-person pull-to-PR workflow | builder | IN PROGRESS | - | codex/t11-agile-workflow |

Demo path: 2 browsers enter as guests -> tick 18+ -> same scene + shared interest -> matched
-> chat both ways -> draw deck, send a card -> one leaves -> other sees "อีกฝั่งออกไปแล้ว".
Last good build: (none)
