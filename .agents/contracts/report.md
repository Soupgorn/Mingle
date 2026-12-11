# Report template (worker -> orchestrator)

```markdown
REPORT T3 | role: builder
STATUS: DONE | BLOCKED | FAIL
Changed: file list
Evidence: commands run + last lines of output
Acceptance: each check marked met / not met
Notes: what's left, risks, questions for the orchestrator
```

- No Evidence counts as FAIL.
- tester: STATUS is PASS or FAIL, with PASS/FAIL per acceptance check, plus OVERALL.
- reviewer: STATUS is PASS or FAIL; FAIL lists MUST FIX items as file:line + why.
  Its Evidence is the diff range and files read.
- BLOCKED means a decision is needed; say exactly which one.
