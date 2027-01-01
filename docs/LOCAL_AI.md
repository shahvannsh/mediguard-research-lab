# Using a free local AI model (Ollama or similar) for the AI helper

The helper can use any server that speaks the OpenAI-style chat API. Ollama does (checked in its documentation: /v1/chat/completions, with JSON mode). Nothing was run against a real local model when this was written, so measure first.

Quick version: see docs/AI_SETUP.md (settings go in `services\research-engine\.env`). The steps below set the same things in the window instead.

Ollama is the default and is tried first. If `ANTHROPIC_API_KEY` is set, Claude is the backup when Ollama fails, is too slow (`AI_TIMEOUT`, 90 s) or breaks a safety rule. Without a key, nothing is sent to Anthropic. The API waits up to 130 s, so keep `AI_TIMEOUT` at 90 or less.

## Try it (PowerShell, in services\research-engine)
1. Install Ollama and download a model: `ollama pull <model>`. Look up the exact model name in the Ollama library; run `ollama list` to see what you have.
2. Tell the Python service to use it:
```
$env:AI_MODEL="<the name shown by ollama list>"
python eval_assist.py          # measures it first
python -m uvicorn main:app --port 8000
```
Optional: `AI_BASE_URL` (default http://localhost:11434/v1), `AI_API_KEY` (only if your server needs one), `AI_TIMEOUT` (seconds, default 90), `AI_CONCURRENCY` (default 2).

## First real result (owner's machine, 24 December 2026)
`SmolLM` (a tiny model) passed **0 of 5** scenarios: every answer was rejected by the rules and users would have seen the fixed fallback text. Nothing unsafe reached anyone, which is the point of the rules, but the model was not usable. `eval_assist.py` now prints the reason for each rejection and the start of the model's reply. Try a model with several billion parameters, and compare before deciding.

## Nemotron
NVIDIA's Nemotron models are open-weight and NVIDIA states they are ready for commercial use. Older ones fall under the NVIDIA Open Model License (attribution required if you redistribute; it ends if you sue over the model for IP infringement). Newer ones list a different licence, OpenMDW-1.1. **Read the licence on the exact model's page before using it in a product.** Some small Nemotron models are English only. I did not confirm which sizes are in the Ollama library.

## What a small local model changes
| | Local small model | Hosted large model |
|---|---|---|
| Cost per use | none, but you pay for hardware | per request |
| Privacy | text stays on your machine (unless the Claude backup is set) | text goes to the provider |
| Speed | depends on your computer; CPU-only can take many seconds | usually quick |
| Following the rules (JSON, short plain bullets, no reassurance) | usually weaker: more answers rejected, so more users see the fixed fallback text | stronger |
| Hindi and Marathi | often poor | better |

## Safety
The same code rules apply to every model: it can only add concern, reassuring phrases are rejected, lines with technical terms are dropped, and a rejected answer becomes a fixed fallback message. So a weak model is more likely to be unhelpful than unsafe. But the phrase filter cannot catch everything. **Run `python eval_assist.py`, read the answers yourself, and show them to a pharmacist before putting any model in front of users.** A "PASSED the rules" line means the rules were obeyed, not that the advice is good.

## Running it for real users
A model on your laptop is fine for testing. For a public app you need a server that can run it, and CPU-only servers are slow. The helper is optional (the checker works without it), so you can launch without it and add it once a model passes your review.
