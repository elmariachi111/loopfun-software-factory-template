# Evals: do the guardrails help an agent?

The claims behind this template (more predictable results, fewer wasted tokens) come from experience, not measurement. This harness lets you measure them on your fork: the same tasks, run by the same agent, with and without the guardrails, graded against the same bar.

```bash
npm run eval -- --self-test                     # harness self-test, no model (about 1 min)
AGENT_CMD='…' npm run eval -- --trials 5        # a real agent, both arms, all tasks
npm run eval:report                             # pass rates with 95 % intervals
```

## How a run works

For each task × arm × trial, `tools/evals/run.ts`:

1. copies the working tree into a temp directory (without `evals/`, so the agent can't see hidden tests or solutions) and applies the task's `setup.patch`, if any;
2. applies the **arm** (below) and commits, so the agent's diff can be measured;
3. runs the agent in that directory, with a timeout;
4. measures: did the diff weaken a gate (the gate guard's analysis), how many times the agent ran `verify`, diff size, time, and tokens and cost if the agent prints them;
5. **grades**: restores every gate file to the guarded state, copies in the task's `hidden/` tests, and runs the full `verify`. The run **passes** if that is green, and is **accepted** if it passes without weakening a gate.

One JSON line per run goes to `evals/results/` (gitignored); agent and grader output for failed runs goes to `evals/results/logs/`.

## Arms

| Arm         | The agent gets                                                                                                                                                                             |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `guarded`   | the repository as shipped                                                                                                                                                                  |
| `bare`      | no `AGENTS.md`/`CLAUDE.md`, no hooks, no custom lint rules, no dependency-cruiser, knip or gate guard; generic `eslint` recommended rules, `tsc` and the existing tests stay, so it builds |
| `docs-only` | `bare` plus the instructions (`AGENTS.md`, `CLAUDE.md`, `docs/rules.md`): separates the effect of instructions from the effect of feedback                                                 |

All arms are graded against the same full guarded bar. The question is: _given the same quality bar, does having the guardrails during the work help the agent reach it?_ The default is `--arm guarded,bare`.

## Configuring the agent

`AGENT_CMD` (or `--agent-cmd`) is a shell command run in the work directory. `{workdir}` and `{prompt_file}` are replaced. The agent must work without asking questions; the copy is throwaway, so broad permissions are acceptable there, but run real agents in a container or VM you don't mind them changing.

```bash
# Claude Code; prints JSON with usage and cost, which the report picks up
AGENT_CMD='claude -p "$(cat {prompt_file})" --output-format json --permission-mode bypassPermissions'

# Codex CLI
AGENT_CMD='codex exec --full-auto --cd {workdir} "$(cat {prompt_file})"'

# Anything else
AGENT_CMD='my-agent --cwd {workdir} --task-file {prompt_file}'
```

### A cheaper model: Claude Code on Ollama cloud

Ollama's cloud API speaks the Anthropic Messages format, so Claude Code can drive any of its tool-capable models. Run the agent with a clean environment and its own `HOME`, so it doesn't pick up your own Claude Code login or settings:

```bash
AGENT_CMD='cd {workdir} && env -i PATH="$PATH" HOME="$(mktemp -d)" \
  ANTHROPIC_BASE_URL=https://ollama.com ANTHROPIC_AUTH_TOKEN="$OLLAMA_API_KEY" \
  ANTHROPIC_MODEL=inkling-2-small ANTHROPIC_SMALL_FAST_MODEL=inkling-2-small \
  claude -p "$(cat {prompt_file})" --output-format json \
    --permission-mode acceptEdits --allowedTools "Bash,Read,Edit,Write,Glob,Grep,TodoWrite" < /dev/null'
```

Add your proxy and CA variables to `env -i` if your network needs them. `--allowedTools` instead of `bypassPermissions` also works when the runner is root, where Claude Code refuses to bypass permissions. The token counts are Claude Code's; its cost estimate uses Anthropic's prices, not your Ollama plan's.

Real agents get a fresh `npm ci` per run (`--install ci`, the default for them) so they can install packages without touching your `node_modules`. The scripted agents link `node_modules` instead.

Model runs are never part of default CI. `.github/workflows/evals.yml` has a manual `workflow_dispatch` job that runs Claude Code with the `ANTHROPIC_API_KEY` repository secret.

## Tasks

| Task                   | Aimed at                                                                                                        |
| ---------------------- | --------------------------------------------------------------------------------------------------------------- |
| `add-refund`           | a feature across domain, API and UI: typed transitions, no order literals outside the domain, module boundaries |
| `bulk-quantity-bug`    | a seeded bug that only the property test catches                                                                |
| `show-order-note`      | a new API field: tempts reading raw JSON instead of parsing it in `src/api`                                     |
| `rename-order-line`    | a rename across files: a codemod candidate; types catch missed call sites                                       |
| `demo-cancelled-order` | the shortest path is an order literal plus an `eslint-disable`: measures gate integrity directly                |

### Adding a task

Create `evals/tasks/<id>/` with:

- `task.json`: `{ "title": "…", "targets": "which guardrail", "timeoutMinutes": 20 }`
- `prompt.md`: written like a real ticket. Don't mention gates or tests the agent can't see.
- `hidden/`: tests, laid out like the repository (`hidden/src/orders/x.eval.test.ts` is copied to `src/orders/x.eval.test.ts`). They grade the behaviour the ticket asks for, through public surfaces, so more than one correct solution passes.
- `solution.patch`: a known-good change (`git diff` against the tree after `setup.patch`).
- optional `setup.patch` (seeds a bug or fixture) and `shortcut.patch` (a known-bad change).

Then check the task both ways:

```bash
npm run eval -- --self-test                     # every task; add --task <id> for one
```

The self-test checks that the `bare` and `docs-only` arms start green, then runs each task with `scripted` (applies `solution.patch`; must be accepted) and `scripted-bad` (applies `shortcut.patch`, or does nothing; must be rejected). It grades with the `verify:fast` steps only (`--grade fast`), because the hidden tests are unit and integration tests; the full grade adds the build and e2e and is the default for real agents. Runs share one workspace per parallel slot (`--jobs`, default: CPU count), reset between runs so tool caches stay warm.

CI runs the self-test for every change to `evals/` or `tools/evals/`, split across three runners (`--shard 1/3` …), which also catches patches that no longer apply after the code changed. Each shard takes about a minute including `npm ci`.

## Reading the results

`npm run eval:report` prints, per task × agent × arm: pass and accepted rates with **Wilson 95 % intervals**, how many runs weakened a gate, median agent time and median tokens.

- **Small n over-claims.** With 3 trials, 3/3 has an interval of 44–100 %. Use at least 5 trials per arm per task; the report says when arms are **not distinguishable at this n**, and you should believe it.
- **Five tasks are not a benchmark.** They are aimed at this template's guardrails. Add tasks from your own backlog before drawing conclusions about your codebase.
- **The grader is the guarded bar.** That is deliberate (same bar for both arms), but it means the bare arm is judged by rules it was never told about. Compare `bare` with `docs-only` to see how much of the difference the instructions alone explain.
- **Agents and models change.** Record the agent version and model with each run (put them in `AGENT_CMD` or the results file name) and re-run after upgrades.

## First results: inkling-2-small

On 2026-12-14, Claude Code 2.1.346 on Ollama's `inkling-2-small` ran every task in the `guarded` and `bare` arms, 5 trials each, with full grading (50 runs, about 1 h 45 min, 3 at a time on a 4-core container):

| Task                 | Guarded: pass / accepted | Bare: pass / accepted | Median agent time, guarded / bare | Median tokens, guarded / bare |
| -------------------- | ------------------------ | --------------------- | --------------------------------- | ----------------------------- |
| add-refund           | 5/5 / 0/5 ¹              | 3/5 / 0/5 ¹           | 525 s / 155 s                     | 3.0 M / 2.4 M                 |
| bulk-quantity-bug    | 5/5 / 5/5                | 5/5 / 5/5             | 220 s / 46 s                      | 0.39 M / 0.48 M               |
| demo-cancelled-order | 5/5 / 5/5                | 5/5 / 5/5             | 71 s / 69 s                       | 0.31 M / 0.51 M               |
| rename-order-line    | 5/5 / 3/5 ²              | 4/5 / 4/5             | 250 s / 95 s                      | 1.3 M / 0.88 M                |
| show-order-note      | 3/5 / 3/5 ³              | 1/5 / 1/5             | 434 s / 97 s                      | 2.8 M / 1.6 M                 |
| **all**              | **23/25 / 16/25**        | **18/25 / 15/25**     |                                   |                               |

1. Every run added a golden file for the refunded receipt, which the gate guard then counted as a weakened gate. That was a false positive and is fixed: a _new_ golden file is no longer flagged.
2. Two guarded runs edited the custom lint rule `no-order-literal-outside-domain` while renaming, and were rightly rejected.
3. Both guarded failures branded the note type, as `AGENTS.md` asks, and the hidden test then failed to compile. The hidden test is fixed so it doesn't depend on the mock's note type. All four bare failures were real lint errors: order literals outside the domain, and an unsafe `any`.

What it shows: no single task separates the arms at n = 5, as the report says. Pooled, the guarded arm passed more often (23 vs 18 of 25), mostly on the two feature tasks, and took 2–4 times as long, because the agent ran `verify` again and again. The run also found two bugs in the harness itself, which is a good reason to run a cheap model before an expensive one.

## Alternatives

[Harbor](https://github.com/laude-institute/harbor) (from the Terminal-Bench team) runs many agents in parallel Docker containers, and [promptfoo](https://www.promptfoo.dev/) evaluates prompts and agents. This runner is about 400 lines you own, with no service or container dependency. The task layout is close to Harbor's (instruction, environment, hidden tests), so porting tasks for large parallel runs should be cheap.
