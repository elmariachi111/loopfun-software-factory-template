# Review checklist

Code review, by a human or a model, covers **only what the gates can't**. Don't re-check types, lint, formatting, boundaries, dead code or test results: CI already did, deterministically.

1. **Gate guard.** If the PR has the `gates-changed` label, read every flagged item in the job summary. Is each gate change justified in the PR description, and is it in its own commit?
2. **Naming:** do new names match the business vocabulary? ([rules.md#naming](rules.md#naming))
3. **Placement:** does new code live in the module that owns the concept? ([rules.md#placement](rules.md#placement))
4. **Tests:** is the test level right for the change, and does the test check behaviour rather than implementation? ([rules.md#test-level](rules.md#test-level))
5. **Replacement:** was the old code deleted, not kept alongside? ([rules.md#delete](rules.md#delete))
6. **Copy:** is user-facing text clear and in the domain's words? ([rules.md#copy](rules.md#copy))
7. **Golden files:** if goldens changed, did the task ask for the new output?

If a review comment could have been a tool check, open an issue to make it one.
