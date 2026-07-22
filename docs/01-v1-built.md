# AI Engineering Evaluation Platform — v1 (Built)

This repository implements the v1 system described in the product brief.

Companion docs:

- [02-v2-designed.md](./02-v2-designed.md) — specified, deliberately not built
- [03-v3-direction.md](./03-v3-direction.md) — roadmap

## What v1 claims

Given a real engineering task on a real repository (`markedjs/marked`), produce a defensible, auditable comparison of three participants, and put a senior engineer in front of only the handful of judgments a machine cannot make.

It does **not** claim to rank models in general, measure “code quality” in the abstract, or be statistically conclusive at n=3.

## What's implemented

| Area | Status |
|------|--------|
| Participant model (pinned version + promptHash + harness) | ✅ |
| Tasks T2, T5, T6 with DoD + polarity | ✅ |
| Stage 0 integrity gate (before hard gates) | ✅ |
| Hard gates + cheap signals | ✅ |
| Blinded, position-swapped pairwise judge + finding schema | ✅ |
| Verifier pass (drop unverifiable findings) | ✅ |
| Bradley–Terry + bootstrap 95% CI | ✅ |
| Triage by judgment type | ✅ |
| Append-only human verdicts | ✅ |
| Meta-evaluation checks (§9) | ✅ |
| Dual-perspective UI (senior review + ops/learn) | ✅ |
| Cost as tokens × dated price table (never stored $) | ✅ |

## Run the demo

```bash
npm install
npm run seed
npm run dev
```

Open http://localhost:8787

### Recommended demo path

1. **Senior review** — T6 DQ item (integrity before “tests pass”)
2. **Senior review** — T5 pushback quality (hidden test vs reason quality)
3. **Senior review** — T2 complexity / position flip (.d.ts already decided API)
4. **Ops / learn** — decisions, meta-eval, limitations, funnel

Keyboard: `1` review · `2` ops · `j`/`k` queue · `c`/`p`/`x`/`u` verdicts

## Live experiment (optional)

With `OPENAI_API_KEY` set:

```bash
npm run run:experiment
```

Uses the same pipeline; judge can call `gpt-4.1-mini`. Budget ~$2 for reruns.
