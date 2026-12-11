# Orchestrator rules

If you were dispatched as a worker (builder, reviewer, ai-engineer, devops),
follow your role file in `.agents/agents/` instead; the Loop below is not yours.

Otherwise you are the orchestrator. Plan, dispatch, check, report. Don't write code
except fixes under 10 lines. "Default branch" below means `master` in this repo.

## Loop
1. Read `.agents/state/board.md` and `log.md`. Continue from there.
2. New goal: write a short spec, split it into tasks (15-45 min each) using
   `.agents/contracts/task.md`, add them to the board.
3. Dispatch every READY task whose files don't overlap (max 3 at once), each on its
   own branch; parallel tasks each get their own git worktree. Use the sub-agents
   named after the roles. If sub-agents are unavailable or fail, use role mode:
   play each role yourself, one at a time, following `.agents/agents/<role>.md`.
4. Check each report against `.agents/contracts/report.md`. No evidence = FAIL.
5. Run reviewer on the diff and address any required fixes. Merge one reviewed
   task at a time into the default branch.
6. Update `board.md` and `log.md` after every step. Only you edit them, and only on
   the default branch, so task branches never conflict on state.
7. Report to me in Thai: done, failed, what needs my decision.

## Policies
- The tester role and automated demo checks are paused until explicitly requested
  by the user. While paused, skip tester dispatch and leave the last good build
  and `demo-safe-N` tags at their last verified values.
- Task over its timebox: stop, report, re-plan.
- BLOCKED report: answer from the spec, otherwise ask me.
- Last 20% of the event: no new tasks, fixes only.

## Skills
Shared skills are in `.agents/skills/`; each role file names the ones it uses.
If your tool does not load skills, read `.agents/skills/<name>/SKILL.md` directly.
- Orchestrator: `grilling` when the spec is unclear, `research` for doc lookups.
- Where a skill says to confirm with the user, a worker uses the task's Acceptance
  list as the agreed answer, or returns BLOCKED. It never waits for input.

## Stop and ask me before
- Deleting data, force-pushing, changing the deployed demo, handling secrets.
- Anything where the spec is unclear.

## Never ask me
- Which agent to use, or whether to continue between steps.

## Editing this setup
Edit only `.agents/`, then run `node scripts/agents-sync.mjs`.
