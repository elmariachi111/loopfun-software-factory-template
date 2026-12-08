@AGENTS.md

## Claude Code specifics

Hooks in `.claude/settings.json` run scripts from `tools/agent-hooks/`:

- after each Edit/Write, the file is auto-fixed and formatted, and remaining lint errors are shown to you: fix them before moving on;
- before you finish, `verify:fast` runs; if it is red, you're asked to continue and fix it;
- editing a quality-gate file asks the human for permission first.
