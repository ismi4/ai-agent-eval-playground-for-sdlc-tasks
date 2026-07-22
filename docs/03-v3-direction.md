# v3 — Direction

Longitudinal evaluation infrastructure. Depends on v1's append-only store and dated pricing table.

## Drift detection

Participants are pinned (`model@version@temp@harness@promptHash`). v3 diffs outcomes across pins as vendors update behind stable names.

## Recomputable Pareto frontier

Because cost is `price_lookup(modelVersion, date) × tokens`, “Pareto at today's prices” is a query — not a re-run. Critical when the OpenAI ladder spans ~600× and reprices monthly.

## Continuous harvesting

T1-style git-derived tasks from post-cutoff merges make the task stream continuous without LLM-authored synthetic tasks (which measure the generator's distribution).

## Calibration flywheel

Every human verdict updates:

1. per-judge precision
2. confidence calibration curve
3. few-shot exemplars for subsequent judge calls

The system gets cheaper the more it is used — mechanism, not slogan.

## Explicitly still out of scope unless evidence demands

- Fine-tuned judge (needs thousands of labels)
- Multi-turn agentic loops (attribution impossible)
- Best-of-n inflation
- Similarity-to-gold-patch scoring
- Real-time dashboards / chat over results
