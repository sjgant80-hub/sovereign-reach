# Sovereign Reach

### ▶ Live: https://sjgant80-hub.github.io/sovereign-reach/

A small local AI model that **reaches for a tool instead of guessing**. On any question a computer can check — arithmetic, dates, hashing, text counting — the model does not answer from its weights. It picks the one tool that fits, the tool runs real code, and **the tool's answer is the one kept**. A tiny model on your own machine can then beat a big rented one on the checkable half of the world, because a reach can't be confidently wrong the way a recall can.

This is the whole estate's rule — *trust the check, not the model* — turned into one organ.

## What's here

- **`kernel.mjs`** — the rail (the tools, each a pure re-runnable function), the reader (model line → tool call), the runner (`resolve`: a direct guess on a checkable task is refused; a bad argument is a clean refusal, never a crash), and the mark (right/wrong by code, no model judging).
- **`tasks.mjs`** — generates fresh checkable questions from a seed, so nothing is memorised.
- **`measure.mjs`** — the head-to-head: a **small** local model *with* the rail against a **bigger** one *without* it, on the same fresh questions. `node measure.mjs --small qwen2.5:0.5b --big qwen2.5:7b`. Needs Ollama.
- **`index.html`** — the live page; its demo runs the gated `kernel.mjs` verbatim (injected by `make-page.mjs`, checked in CI).

## Proof

- Tests: `node kernel.test.mjs` (81), `node tasks.test.mjs` (16).
- Mutation gate (witness v0.2): `kernel.mjs` 38/40 killed, `tasks.mjs` 5/6 — the ignored mutants are reviewed-equivalent and listed with reasons in `witness.baseline.json`.
- The measurement is **pending** its first run on local models; until then there is no score, because an unmeasured claim is not a result.

## Credit

The architecture in which the model is a **tool the system reaches for** — invoked for one domain, its output returned to be scored — rather than the system itself, is from **Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC — "NEXUS — Distributed Synthetic Intelligence: Architecture, Ethics, and the GEP-Native Mind," 2026** (§4). This is a small, checkable version of that idea.

MIT.
