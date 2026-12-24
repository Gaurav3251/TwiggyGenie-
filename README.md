# Twiggy Genie

Order food from any AI assistant over MCP, or from Genie, Twiggy's own chat.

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
npx @modelcontextprotocol/inspector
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

## REST API

All routes are under `/api` and need the bearer token, except health, areas, auth and eval token.

| Route | Purpose |
|---|---|
| `POST /auth/signup`, `POST /auth/login`, `POST /auth/logout` | accounts; logout revokes the token, or all with `{"everywhere": true}` |
| `GET /me`, `PUT /me` | profile |
| `GET /restaurants` | filters: `query`, `cuisine`, `veg_only`, `min_spice`, `max_price`, `min_rating`, `max_eta_minutes` |
| `GET /restaurants/{id}/menu` | menu |
| `GET /cart`, `POST /cart/items` | cart |
| `POST /orders/preview`, `POST /orders` | preview, then place |
| `GET /orders`, `GET /orders/{id}`, `GET /orders/{id}/stream`, `POST /orders/{id}/cancel` | tracking |
| `POST /chat` | Genie, streamed |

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

Results are written to `backend/evals/results.md`.

## Deploy to Vercel

`vercel.json` deploys `frontend/` and `backend/` as two [services](https://vercel.com/docs/services) in one project (beta).

1. Push the repo to GitHub and import it in Vercel.
2. Add `DATABASE_URL`, `GEMINI_API_KEY` and optionally `GROQ_API_KEY` as environment variables.
3. Run the database setup once on your machine with the same `DATABASE_URL`.
4. Deploy, then check `/api/health`, a demo login, and `/mcp` with MCP Inspector.
5. Keep Deployment Protection off for the production URL, so judges and MCP clients can reach it.

If Services does not work for your account: the backend also serves `frontend/dist` itself, so any host that runs `uvicorn app.main:app` after `npm run build` works.

## Feature status

| Requirement | Status |
|---|---|
| M1 Auth and profile | Done |
| M2 Commerce API and order simulator | Done |
| M3 MCP server | Done; tested with the official MCP client, not yet with Claude Desktop, Cursor or Inspector |
| M4 Genie agent | Done; a few conversations checked on live Gemini, full eval not run yet |
| M5 Guardrails in code | Done |
| M6 Evals | Script ready; no results yet |
| G1 Streamed tool trace | Tool calls and replies stream step by step, not word by word |
| G2 "Your usual" | Not started |
| G3 Live tracking | Done |
| Bonus (voice, Hinglish, group orders) | Voice and group orders not started; Hinglish understood in a live check, order previews stay in English |

## Behaviour to know

- Restaurants with `is_open: false` never take orders. Set `ENFORCE_OPEN_HOURS=true` to also check `open_hours` (IST).
- Each order stage lasts `ORDER_STEP_SECONDS` (60 by default).
- Chat limits protect the free LLM quota: 40 messages a day per user, 80 per network, 150 in total.
- Each network can create 60 accounts an hour and try a password 10 times per account in 15 minutes.
- All limits are settings (see `backend/app/core/config.py`), for example `CHAT_MESSAGES_TOTAL_DAY`.
- After pulling new code, run the database setup again: it applies new migrations.
- Free LLM tiers may use prompts to improve their products. Use test data only.

## Next steps

- Run the eval on at least 25 sample requests and record the results here.
- Deploy to Vercel and check the live link in an incognito window.
- Try `/mcp` from MCP Inspector, Claude Desktop or Cursor.
- Add frontend click tests (needs `@testing-library/react` and `jsdom`, both free).
- Then, if time allows: a landing page, "your usual", voice and group orders.

## AI usage log

| Date | Tool | Used for | Checked by |
|---|---|---|---|
| 2026-12-22 | Claude Code | Research, architecture, first version in TypeScript, tests and docs | <!-- your name and what you reviewed --> |
| 2026-12-23 | Claude Code | Rewrite of the backend in Python and FastAPI, feature-based restructure | <!-- your name and what you reviewed --> |
