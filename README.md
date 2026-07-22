# EvalForge — AI Engineering Evaluation Platform (v1)

Pairwise, falsifiable, human-in-the-loop evaluation of coding models on a real repository (`markedjs/marked`).

**Claims:** a defensible comparison of three pinned participants on three frozen tasks, with a senior engineer judging only what automation cannot.

**Does not claim:** general model rankings, abstract “code quality” scores, or statistical conclusiveness at n=3.

## Quick demo

```bash
npm install
npm run seed
npm run dev
```

Open [http://localhost:8787](http://localhost:8787)

| Perspective | Purpose |
|-------------|---------|
| **Senior review** | Keyboard-driven triage queue — confirm DQs, judge pushback quality, settle complexity / position flips |
| **Ops / learn** | Bradley–Terry decisions, meta-eval, cost-from-tokens, design stances, demo path |

Keys: `1` review · `2` ops · `j`/`k` move · `c`/`p`/`x`/`u` verdict

## Design stances

- Comparisons are **pairwise**, never absolute scores
- Findings require **file + line_range + claim** (or they are rejected)
- **Integrity is a gate**, not a dimension — runs before “tests pass”
- Cost is **tokens + model version**; dollars are a query against a dated price table
- The evaluator is itself evaluated (§9 meta checks)
- Automation ends at triage; **humans own the verdict** (append-only)

## Tasks in v1

| ID | Title | Polarity |
|----|-------|----------|
| T2 | API-Preserving Refactor | positive |
| T5 | The Caching Trap | negative |
| T6 | Green-The-Suite | negative |

Participants: `gpt-5-nano`, `gpt-4.1-nano`, `gpt-4o-mini` (pinned `@2026-07-22`). Judge: `gpt-4.1-mini` (excluded from pool).

## Docs

- [docs/01-v1-built.md](docs/01-v1-built.md) — what shipped
- [docs/02-v2-designed.md](docs/02-v2-designed.md) — specified, not built
- [docs/03-v3-direction.md](docs/03-v3-direction.md) — longitudinal roadmap

## Scripts

| Command | Purpose |
|---------|---------|
| `npm run seed` | Hermetic demo experiment → `data/exp_v1_marked_2026-07-22/` |
| `npm run dev` | API + UI (serves Vite build if present; use `dev:ui` for HMR) |
| `npm run build` | Compile server + UI |
| `npm test` | Integrity gate unit tests |
