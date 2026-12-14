# Layer 6: the feedback loop

> What makes every other layer usable by agents: one command, fast, the same everywhere, with output that says what to do next.

## One entry point: `npm run verify`

```bash
npm run verify:fast            # everything except build + e2e; budget 30 s
npm run verify                 # everything; budget 120 s
npm run verify -- --only lint  # one step (comma-separate several)
npm run verify -- --list       # all steps with their layer and command
```

`tools/verify.ts` runs the steps declared in `tools/verify.steps.ts`. Steps in the same phase run in parallel, and phases run in order. Each step declares a **fix hint**, which is printed under its failure output together with the command to re-run just that step.

Every run writes **`.verify/report.json`** (step, status, duration, and the tail of a failing step's output) and appends to `.verify/history.jsonl`. Agents, the gate self-tests and the eval harness read these instead of parsing console output.

**Time budget.** verify prints its budget next to the actual time, warns above 80 % and **fails above 150 %**. A slow feedback loop is a bug: fix the slow step instead of raising the budget. On the sample app, `verify:fast` takes about 5 s and the full `verify` about 8 s on a developer laptop. CI runners are slower: see [Timings](../README.md#timings) in the README for measured CI numbers (`verify` 13.6 s).

## CI

`.github/workflows/ci.yml` runs `npm ci && npm run verify`, and nothing else: no CI-only checks, so green locally means green in CI. When `GITHUB_STEP_SUMMARY` is set, verify writes its timing table to the job summary. Actions are pinned by commit SHA. Playwright traces are uploaded when the job fails.

`mutation.yml` runs Stryker separately and does not block (see [testing.md](testing.md)).

### Make `verify` required

Branch protection can't live in the repo. Run this once (repo admin):

```bash
gh api -X PUT repos/OWNER/REPO/branches/main/protection \
  -F required_status_checks[strict]=true \
  -f 'required_status_checks[contexts][]=verify' \
  -F enforce_admins=false -F required_pull_request_reviews=null -F restrictions=null
```

## Pinned versions, with an update path

Every dependency is pinned exactly (`.npmrc`: `save-exact=true`). Node is pinned in `.nvmrc` and `engines`, and `engine-strict=true` refuses other versions. Pins without updates rot, so Renovate (`renovate.json`) opens grouped PRs before 6 am on Mondays, and each PR's CI run is the check: one for the lint, type and test toolchain, and one for Playwright together with the CI image (see [Hermetic environment](#hermetic-environment)). TypeScript is held below 6.1 per ADR 0002.

## Hermetic environment

`.devcontainer/devcontainer.json` uses the same image as CI: Playwright's official image for the pinned `@playwright/test` version, with Chromium and its OS libraries preinstalled, plus the exact Node version from `.nvmrc`. CI runs the browser jobs in that image instead of installing a browser per run: `playwright install --with-deps` spends its time in `apt-get`, which took anywhere from 24 s to over 15 minutes on GitHub's runners. `tools/playwright-image.test.ts` fails when an image tag and `package.json` disagree, and Renovate bumps both in one PR.

**Running an agent in a sandbox.** Run the coding agent inside the devcontainer and restrict outbound network to what it needs: the npm registry and the model API. Claude Code's reference devcontainer has a firewall script that does this. Any equivalent works. The agent then can't reach anything else, and its mistakes stay inside a disposable container.

## Agent hooks: feedback without asking

`.claude/settings.json` wires Claude Code to three small scripts in `tools/agent-hooks/`. The logic lives in the repo; the settings file only points at it.

| Hook                     | Script                | Effect                                                                                                                              |
| ------------------------ | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| PostToolUse (Edit/Write) | `check-file.ts`       | auto-fixes and formats the edited file, then shows the agent any remaining lint errors with their fix hints                         |
| Stop                     | `stop-verify.ts`      | runs `verify:fast`; if red, the stop is blocked and the failure summary becomes the agent's next instruction (once, to avoid loops) |
| PreToolUse (Edit/Write)  | `guard-gate-files.ts` | editing a quality-gate file (list in `tools/gate-files.ts`) asks the human first                                                    |

**Other harnesses:** the same loop is `npm run check:file -- <path>` after each edit and `npm run verify:fast` before finishing. `AGENTS.md` tells every agent to do that.
