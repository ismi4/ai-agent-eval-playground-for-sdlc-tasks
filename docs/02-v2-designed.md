# v2 — Designed, deliberately not built

v2 exists so v1 can stay honest about scope. Nothing here ships in the five-hour build.

## Cross-family judge panel

v1 discloses same-vendor preference leakage. v2 adds a multi-family judge panel (OpenAI + Anthropic + open-weight) with inter-judge agreement reported as a first-class meta metric.

## Capability tree — only after falsification

v1 keeps flat tags. A hierarchical rollup encodes an untested empirical claim (“Delivery aggregates Bug-Fixing + Refactoring + …”). v2 may introduce a tree **only** after pairwise outcomes show stable clustering that justifies the edges.

## Tasks deferred from v1

| Task | Why deferred |
|------|----------------|
| T1 Git-derived bug fix | Harvesting pipeline; build fourth if time |
| T3 Test authoring | Stryker mutation score — too slow for budget |
| T4 Underspecified ticket | No automated oracle — pure judge + human |
| T7 Scope discipline | Cheap; add if T6 lands early |
| T8 Extension chain | Maintainability without proxy metrics |
| T9 Phantom API | Cheap hallucination integrity check |

## Confidence model (rejected as specified)

A weighted blend of heuristics is not a probability. v1 uses Bradley–Terry posteriors. v2 may learn a calibrated confidence model from accumulated human verdicts — not from hand-tuned weights.

## Participant profile scores — deleted, not deferred

“Delivery 9.2” contradicts evidence-over-scores. Not coming back as a scalar profile.

## Other v2 candidates

- Meta-review (judge-critiquing-judge) only after layer-one validation
- Human reference patch as anonymous contestant (wired as meta check in v1; full reporting in v2)
- Duplicate-pair bias measurement at scale
- Per-judge precision dashboard fed by append-only verdicts
