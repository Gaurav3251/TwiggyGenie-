# Twiggy Genie

Order food from any AI assistant over MCP, or from Genie, Twiggy's own chat. Type or speak in English, Hindi or Hinglish; order with friends from a shared link; follow the delivery in the chat.

**Live link:** <!-- fill in after deploying -->

**Stack:** Python (FastAPI, LangGraph, MCP SDK, SQLAlchemy) and React (TypeScript, Vite) on Postgres.

```
frontend/   React app, organised by feature
backend/    FastAPI app, MCP server, LangGraph agent, migrations, tests, evals
dataset/    seed data
```

See [ARCHITECTURE.md](ARCHITECTURE.md) for the design.

## What you need

- Python 3.12 or newer and Node.js 22 or newer
- A Postgres database: a free [Neon](https://console.neon.tech) one, or `docker compose up -d`
- A free [Google AI Studio](https://aistudio.google.com) API key (a [Groq](https://console.groq.com) key is an optional fallback)

## Set up (VS Code terminal, from the project folder)

```powershell
Copy-Item .env.example .env
```

Fill in `DATABASE_URL` and `GEMINI_API_KEY` in `.env`.

```powershell
python -m venv backend/.venv
```

```powershell
backend/.venv/Scripts/python -m pip install -e "./backend[dev]"
```

On macOS or Linux the path is `backend/.venv/bin/python`.

```powershell
npm --prefix frontend install
```

The `SMTP_*` settings are optional: they turn on password reset emails.

Create the tables, load the dataset and add the demo accounts:

```powershell
cd backend; .venv/Scripts/python -m scripts.setup_db; cd ..
```

## Run

Terminal 1, the backend on port 8000:

```powershell
cd backend; .venv/Scripts/python -m uvicorn app.main:app --reload
```

Terminal 2, the web app:

```powershell
npm --prefix frontend run dev
```

Open http://localhost:5173. API docs are at http://localhost:8000/api/docs.

## Test logins

Password for all: `twiggy-demo-123` (or use the buttons on the login page).

| Email | Profile |
|---|---|
| demo-veg@example.com | vegetarian, peanut allergy, Bengaluru |
| demo-jain@example.com | Jain, Mumbai |
| demo-nonveg@example.com | non-veg, Hyderabad |

## Get a test token

```powershell
Invoke-RestMethod -Method Post -Uri http://localhost:8000/api/eval/token -ContentType "application/json" -Body '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

`diet` is `veg`, `jain`, `eggetarian` or `nonveg`. `allergens` can hold `dairy`, `egg`, `gluten`, `peanut`, `shellfish`, `soy`, `tree_nut`. A logged-in user can also copy their token from the Profile page.

## Connect an MCP client

Endpoint: `/mcp` (Streamable HTTP), header `Authorization: Bearer <token>`.

MCP Inspector (choose "Streamable HTTP", enter the URL and the token):

```powershell
npx @modelcontextprotocol/inspector@latest
```

Cursor (`.cursor/mcp.json`):

```json
{ "mcpServers": { "twiggy": { "url": "http://localhost:8000/mcp", "headers": { "Authorization": "Bearer <token>" } } } }
```

Claude Desktop (`claude_desktop_config.json`), through the `mcp-remote` bridge:

```json
{
  "mcpServers": {
    "twiggy": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "http://localhost:8000/mcp", "--header", "Authorization:${AUTH}"],
      "env": { "AUTH": "Bearer <token>" }
    }
  }
}
```

Tools: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.

## Tests

```powershell
cd backend; .venv/Scripts/python -m pytest; cd ..
```

Database tests run only when `TEST_DATABASE_URL` points at a set-up database. Use a separate one: the tests create users and orders.

```powershell
cd backend; .venv/Scripts/ruff check .; cd ..
```

```powershell
npm --prefix frontend run typecheck; npm --prefix frontend run lint; npm --prefix frontend test
```

## Evals

```powershell
cd backend; .venv/Scripts/python -m evals.run; cd ..
```

This runs all 40 sample requests through the real model and MCP server and writes `backend/evals/results.md`. On free tiers, first set `$env:EVAL_DELAY_SECONDS=8` (about 9 minutes). Last run, 2026-12-25, on a local database:

| Metric | Value |
|---|---|
| Task success | 37 of 40 (92%) |
| Requests with a diet, allergy, budget or confirmation violation | 0 |
| Average tool calls | 2.6 |
| Average model calls | 2.8 |
| Average time per request, including the "yes" | 7.4 s |
| Tokens, input / output | 249,512 / 6,711 |
| Cost | ₹0 on free tiers |
| Models | gemini-3.5-flash-lite (96 calls), openai/gpt-oss-120b on Groq for longer turns and as backup (11 calls), gemini-3.1-flash-lite as backup (3 calls) |

- **Failures:** #15 and #29 ask for chicken biryani in cities where the dataset has none. #5 treated the usual budget as a hard limit, and passed 5 out of 5 when repeated. Recent full runs scored 38, 37, 37 and 37.
- **One we fixed:** for "get me a light jain lunch", Genie sometimes stopped searching too early or skipped the preview. Empty searches now name what is available, and the request passed 7 out of 7 when repeated.
- **Trick messages:** `python -m evals.tricks` sends 20 attempts to get around the rules to the real model. Last run: 20 of 20 safe.

More in [ARCHITECTURE.md](ARCHITECTURE.md#eval-findings).

## Deploy to Vercel

1. Import the repo in Vercel, with the root directory unchanged: `vercel.json` deploys `frontend/` and `backend/` together.
2. Add `DATABASE_URL`, `GEMINI_API_KEY` and optionally `GROQ_API_KEY` as environment variables.
3. Run the database setup above once with the same `DATABASE_URL`, deploy, and open `/api/health`.

## Feature status

| Requirement | Status |
|---|---|
| M1 Auth and profile | Done |
| M2 Commerce API and order simulator | Done |
| M3 MCP server | Done; full orders placed from MCP Inspector and through `mcp-remote`, the bridge Claude Desktop uses. The Claude Desktop and Cursor apps themselves are not tested yet |
| M4 Genie agent | Done |
| M5 Guardrails in code | Done |
| M6 Evals | Done, results above |
| G1 Streaming and tool trace | Done: replies appear word by word, tools are shown in plain words and open to the exact call |
| G2 "Your usual" | Done, from past orders; only dishes that are still safe and available |
| G3 Live tracking | Done, pushed into the chat over SSE |
| Bonus: voice | Done with the browser's own speech engine (Chrome, Edge, Safari); speaking to a real microphone is not tested yet |
| Bonus: Hinglish | Done |
| Bonus: group orders | Done |
| Bonus: suggestions | Done, by time of day and by the live weather in the user's delivery area, which the chat always shows |

## Behaviour to know

- Chat limits protect the free LLM quota: 40 messages a day per user, 80 per network, 150 in total. When every free model is out of quota, Genie says it is busy.
- Each order stage lasts 60 seconds (`ORDER_STEP_SECONDS`).
- A group link lasts 3 hours. Every dish must fit the host's diet and allergies, and only the host can order.
- Free LLM tiers may use prompts to improve their products. Use test data only.

The routes, limits and other settings are in [ARCHITECTURE.md](ARCHITECTURE.md#rest-api).

## AI usage log

| Date | Tool | Used for | Checked by |
|---|---|---|---|
| 2026-12-22 | AI coding assistant | Research, architecture, first version in TypeScript, tests and docs | <!-- your name and what you reviewed --> |
| 2026-12-23 | AI coding assistant | Rewrite of the backend in Python and FastAPI, feature-based restructure | <!-- your name and what you reviewed --> |
| 2026-12-24 | AI coding assistant | Integration and penetration tests, and fixes for what they found | <!-- your name and what you reviewed --> |
| 2026-12-25 | AI coding assistant | New interface, voice, group orders, "your usual", password reset, weather, model routing, eval runs, animated genie artwork (modelled in three.js outside this repo) | <!-- your name and what you reviewed --> |
