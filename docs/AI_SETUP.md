# Turning on the AI helper (Windows, PowerShell)

The checker works without it. The helper only adds the "What does this mean? Ask the AI" explanation. Its keys go ONLY in the Python service's settings file, never in the web app, the API settings, Git or a chat.

1. In `services\research-engine`, copy `.env.example` to `.env` (the file is ignored by Git).
2. Fill it in. You can use one or both:
   - **Ollama (tried first):** remove the `#` from `AI_MODEL=` and put a name shown by `ollama list` after it (pick a model of several billion parameters; the tiny SmolLM failed). Keep Ollama running. See docs/LOCAL_AI.md.
   - **Claude (backup):** put your key after `ANTHROPIC_API_KEY=`. It is used only if Ollama fails or its answer breaks the safety rules. With no Ollama model set, Claude answers everything. Set a monthly spending limit in your Anthropic account first. Optional: `ANTHROPIC_MODEL=claude-haiku-5-5` for faster, cheaper answers.
   - Leave `AI_PROVIDER` out. If your file has `AI_PROVIDER=anthropic`, Ollama is skipped.
3. Also set `ENGINE_SECRET=` in the same file, to the same value as in `apps\api\.dev.vars`.
4. Test the model before trusting it: `python eval_assist.py`. It prints, for 5 made-up scans, whether the answer passed the rules, and if not, why. It tests Ollama first, then Claude if a key is set (the Claude part costs money).
5. Start the service as usual (`python -m uvicorn main:app --port 8000`). It reads `.env` by itself. A value typed in the window overrides the file.
6. In the app: check a pack, then press "What does this mean? Ask the AI".

The answer says which model gave it. With "Offline check only" switched on (or `MEDIGUARD_MODE=offline`), Claude is not used.

## If it does not work
| You see | Meaning | Fix |
|---|---|---|
| "AI help is not set up yet" | The Python service has no key or model | Check `.env` is in `services\research-engine` and restart the service |
| "The AI explanation is not available" | The model answered but broke a rule, or could not be reached | Run `python eval_assist.py` and read the "why" lines |
| "The AI helper is busy" | Too many requests at once | Wait a minute, or raise `AI_CONCURRENCY` for a stronger server |
| "Too many requests" | Your daily limit of 20 AI requests | Try tomorrow, or raise the limit in `apps/api/src/app.ts` |

## Off switches and safeguards

Add to `services/research-engine/.env` and restart the checker window:

- `MEDIGUARD_AI=off` switches the AI helper off.
- `MEDIGUARD_ONLINE_LOOKUP=off` stops online lookups.

Emails, phone numbers, ID numbers and labelled or titled names are removed before text goes to any AI. A name with no label or title cannot be recognised. Emergency wording is checked in English only.
