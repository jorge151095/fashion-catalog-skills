---
name: pr-local-review
description: Review the current branch's local work (commits not yet on main plus uncommitted changes) against this repository's pull request standards, fix the findings locally, push everything as one commit, and open the pull request if none exists. Use only when the user explicitly invokes /pr-local-review.
---

# Local Pull Request Review

The review standard is the one in `docs/agent-rules/pr-review.md`; this skill
changes only where the diff comes from and what happens with the findings.

1. Read `docs/agent-rules/pr-review.md` and `AGENTS.md` in full. Do not rely on
   memory or excerpts.
2. Collect the local change set, preserving unrelated user changes:
   - `git fetch origin main`
   - committed work: `git diff origin/main...HEAD`
   - pending work: `git status --short` plus `git diff HEAD` (include untracked
     files)
     Review both together as one pull request against `main`. Stop and ask if
     the branch is `main`, or if the working tree mixes in changes that clearly
     belong to another task.
3. Review the change set with every dimension in `docs/agent-rules/pr-review.md`
   and every rule in `AGENTS.md`, verifying call sites, fixtures, tests and
   existing utilities before treating something as a finding.
4. Report the findings in chat, grouped by severity as that document's review
   format asks. This skill never posts reviews or comments to GitHub; the only
   GitHub writes are the push and, when missing, the pull request itself.
5. Fix the findings locally, following "Applying fixes: one commit, one push" in
   `docs/agent-rules/pr-review.md`: re-review, then run `npm test` and
   `npm run check:bundle` (run `npm run bundle` first if recipes, the renderer or
   `skill-src/` changed), repeating until nothing is left to fix. A finding that
   needs a product decision is reported, not guessed.
6. Commit the pending work and the fixes together in **one** commit, with a
   Conventional Commits message in English that describes the whole change.
   If `main` must be merged in first, push the merge and that commit in the
   same push. Never commit or push per fix.
7. Push the branch once. If no pull request exists for it
   (`gh pr list --head <branch>`), open one against `main` with an English
   summary of the change and the verification performed. If one exists, report
   its URL instead of opening another. When a recipe's rendered text changes,
   the description says which recipes, their old and new versions, and how the
   new parity fixtures were produced.
8. Report what was found, what was fixed, what was left as a decision, the
   checks that ran, and the pull request URL.
