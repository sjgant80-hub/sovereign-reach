# Sovereign Reach

### ▶ Live: https://sjgant80-hub.github.io/sovereign-reach/

A small local AI model that **picks a tool and does not guess**. On a question a computer can check (sums, dates, digits, letter counts, text fingerprints) the model does not answer from memory. It points at the one tool that fits, the tool runs real code, and **the tool's answer is the one kept**.

Around the model sits a small system: the tools, a memory of calls that were right, a check that a tool really ran, and a rule that two different models must make the same call. The runs on the live page measure how much of the score comes from that system and how much from the size of the model. Every pass mark was published before its run. Every miss is kept on the page, in red.

**The results are on the live page, not here.** The page is built from the files in `runs/` by code, so it cannot say more than the runs show.

## What's here

| File | What it holds |
|---|---|
| `kernel.mjs` | The tools, the reader (a model's line → a tool call), the runner (a plain guess is turned away; a bad value is a clean no, never a crash) and the mark (right or wrong by code; no model judges). |
| `chambers.mjs` | The memory look-up, the order models take turns in, the agreement rule, and what is remembered. |
| `tasks.mjs` | Makes fresh questions from a seed, so a set cannot be learned by heart. |
| `saving.mjs` | The sum behind "Your own numbers" on the page. |
| `proof.mjs` | Reads `runs/` and judges every pass mark again in code. |
| `build-house.mjs` | Builds `index.html` from `proof.mjs`, the code above and the house kit in `vendor/`. |
| `measure.mjs`, `inherit.mjs`, `revolver.mjs`, `revolver2.mjs`, `revolver3.mjs` | The scripts that made each run. They need [Ollama](https://ollama.com) and the local models. `ollama.mjs` is their shared caller. |
| `runs/` | Every run as it fell, and the `prereg-*.json` files: the pass marks, each committed before its run. |

## Check it yourself

```
node kernel.test.mjs && node tasks.test.mjs
node --test chambers.test.mjs saving.test.mjs house.test.mjs
node build-house.mjs --check
```

CI runs these on every push, then attacks the tests with small code changes (the witness mutation gate) on `kernel.mjs`, `tasks.mjs`, `chambers.mjs` and `saving.mjs`. The few changes that cannot alter behaviour are listed, with reasons, in `witness.baseline.json`. The gate's own output is in the [Actions tab](https://github.com/sjgant80-hub/sovereign-reach/actions).

## Credit

The design in which the model is a **tool the system reaches for** (called for one job, its output returned to be scored) and not the system itself is from **Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC — "NEXUS — Distributed Synthetic Intelligence: Architecture, Ethics, and the GEP-Native Mind," 2026** (§4). This is a small, checkable version of that idea.

Powered by the Konomi architecture, created by Thomas Frumkin.

Built by Kar. MIT licence (holder Simon Gant). Supplied by [AI Native Solutions](https://www.ai-nativesolutions.com).
