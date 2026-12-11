# Task template (orchestrator -> worker)

```markdown
TASK T3 | role: builder | timebox: 45 min
Goal: one sentence on what must be true when done.
Acceptance:
- [ ] testable check 1
- [ ] testable check 2
Branch: t3-rooms-api
Files allowed: src/api/rooms.ts, src/api/rooms.test.ts
Depends on: T1 (done)
Context: links to spec section, related files
Do not: add libraries, touch other files, deploy
```

Two tasks running at once never share a file in "Files allowed".
