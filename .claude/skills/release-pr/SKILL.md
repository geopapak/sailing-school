---
name: release-pr
description: Open the release PR from release/next to main (release train in docs/product/WORKFLOW.md). Checks that release/next passes `npm run qa`, writes the change list, opens the PR. Never merges.
disable-model-invocation: true
---

# Release PR: `release/next` → `main`

The release train (`docs/product/WORKFLOW.md`, «Git και κυκλοφορία»): task PRs go to `release/next` with cheap CI (Chromium). One release PR to `main` runs the full E2E (Chromium, WebKit, Firefox). Merge to `main` and deploy are the owner's only.

Answer the owner in Greek. PR title and body in English.

## Steps

1. **State of the branches.**
   ```
   git fetch --prune origin
   git log --oneline origin/main..origin/release/next
   ```
   - Nothing ahead → stop and say there is nothing to release.
   - `origin/main` has commits that `release/next` lacks (`git log origin/release/next..origin/main`) → stop and report them. They must come into `release/next` first; ask the owner.
   - An open PR from `release/next` to `main` already exists → report its link and stop.

2. **Run every check on `release/next`**, in a temporary worktree, so the owner's working folder is not touched:
   ```
   git worktree add ../ss-release origin/release/next
   cd ../ss-release && npm ci && ALL_BROWSERS=1 npm run qa
   ```
   Install browsers that are missing only with the owner's yes (it is a download). Without WebKit or Firefox, say which ones were not run; CI runs them anyway. Any failure → stop, report the failing step and its output, open no PR. Remove the worktree at the end (`git worktree remove ../ss-release`).

3. **Change list.** From `git log --merges --format='%s%n%b' origin/main..origin/release/next` and the specs/backlog items they name:
   - group by item (S-xxx), one line each, in plain words;
   - list content that is still `review: coach` (it stays out of the public build) and open owner decisions;
   - list what was **not** checked (for example the real-device checklist).

4. **Open the PR** with base `main` and head `release/next`.
   - Title: `release: <short summary>`
   - Body: the change list, the QA result (which browsers ran), what was not checked, and at the end:
     `🤖 Generated with [Claude Code](https://claude.com/claude-code)`
   - With `gh`: `gh pr create --base main --head release/next --title ... --body-file ...`.
   - Without `gh`: in the browser pane, `https://github.com/geopapak/sailing-school/compare/main...release/next?expand=1&title=...&body=...`, then press «Create pull request». Never put personal data in the URL.

5. **Report** in Greek: the PR link, what goes out, what CI checks now, and that the merge (and any deploy) is the owner's.

## Never
- Merge, enable auto-merge, push to `main`, or deploy.
- Change a version number or tag without the owner asking.
- Skip a failing check or mark a failing test as skipped to get the PR green.
