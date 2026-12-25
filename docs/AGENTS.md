# docs: rules for `qa-brief.md`

Continues the brief checklist (a)–(e) from the root `AGENTS.md`, Project rules, item 4. Apply on every change to `docs/qa-brief.md`.

- (f) Start observing a timed result before the action that causes it; record the reference value before the screen changes; a following case with the same deadline reuses that observation.
- (g) Preparation runs before the «Вход» check. Recovery branches are chosen by the actual state on screen, not by the previous case's PASS. After a network cut the working state is always restored.
- (h) Never mix browser geometry, subjective colour judgement and a random example in one case. Conditional expectations (ties, rank order, interval nesting) are given as a list of allowed variants.
- (i) One reading everywhere: an ellipsis and P/R/CODE are not literal text; statuses are assigned by cause in one place (brief section 6); one table row per case, with `<br>` inside cells.
