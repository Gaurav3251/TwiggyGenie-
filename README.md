# Twiggy Genie

Order food from any AI assistant over MCP, or from Genie, Twiggy's own chat.

**Live link:** <!-- fill in after deploying -->

## What you need

- Node.js 22 or newer
- A free [Neon](https://console.neon.tech) Postgres database
- A free [Google AI Studio](https://aistudio.google.com) API key (a [Groq](https://console.groq.com) key is an optional fallback)

## Run it (VS Code terminal)

```powershell
npm install
```

```powershell
Copy-Item .env.example .env
```

Fill in `DATABASE_URL` and `GEMINI_API_KEY` in `.env`, then create the tables, load the dataset and add the demo accounts:

```powershell
npm run db:setup
```

```powershell
npm run dev
```

Open http://localhost:3000.

## Test logins

Password for all: `twiggy-demo-123` (or use the buttons on the login page).

| Email | Profile |
|---|---|
| demo-veg@twiggy.test | vegetarian, peanut allergy, Bengaluru |
| demo-jain@twiggy.test | Jain, Mumbai |
| demo-nonveg@twiggy.test | non-veg, Hyderabad |

## Get a test token

```powershell
Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/eval/token -ContentType "application/json" -Body '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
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
{ "mcpServers": { "twiggy": { "url": "http://localhost:3000/mcp", "headers": { "Authorization": "Bearer <token>" } } } }
```

Claude Desktop (`claude_desktop_config.json`), through the `mcp-remote` bridge:

```json
{
  "mcpServers": {
    "twiggy": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "http://localhost:3000/mcp", "--header", "Authorization:${AUTH}"],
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
| `POST /auth/signup`, `POST /auth/login` | accounts |
| `GET /me`, `PUT /me` | profile |
| `GET /restaurants` | filters: `query`, `cuisine`, `veg_only`, `min_spice`, `max_price`, `min_rating`, `max_eta_minutes` |
| `GET /restaurants/:id/menu` | menu |
| `GET /cart`, `POST /cart/items` | cart |
| `POST /orders/preview`, `POST /orders` | preview, then place |
| `GET /orders`, `GET /orders/:id`, `GET /orders/:id/stream`, `POST /orders/:id/cancel` | tracking |
| `POST /chat` | Genie, streamed |

## Tests and evals

```powershell
npm test
```

```powershell
npm run typecheck
```

The database tests run only when `TEST_DATABASE_URL` points at a set-up database (use a separate one; the tests create users and orders).

```powershell
npm run eval
```

Results are written to `evals/results.md`.

## Deploy to Vercel

1. Push the repo to GitHub and import it in Vercel.
2. Add `DATABASE_URL`, `GEMINI_API_KEY` and optionally `GROQ_API_KEY` as environment variables.
3. Run `npm run db:setup` once on your machine with the same `DATABASE_URL`.
4. Deploy, then check `/api/health`, a demo login, and `/mcp` with MCP Inspector.
5. In the Vercel project, keep Deployment Protection off for the production URL, so judges and MCP clients can reach it.

## Feature status

| Requirement | Status |
|---|---|
| M1 Auth and profile | Done |
| M2 Commerce API and order simulator | Done |
| M3 MCP server | Done; tested with the official MCP client, not yet with Claude Desktop, Cursor or Inspector |
| M4 Genie agent | Built; tested with a scripted model, not yet with a live LLM |
| M5 Guardrails in code | Done |
| M6 Evals | Script ready; no results yet |
| G1 Streamed tool trace | Tool calls and replies stream step by step, not word by word |
| G2 "Your usual" | Not started |
| G3 Live tracking | Done |
| Bonus (voice, Hinglish, group orders) | Not started; Hinglish depends on the model |

## Behaviour to know

- Restaurants with `is_open: false` never take orders. Set `ENFORCE_OPEN_HOURS=true` to also check `open_hours` (IST).
- Each order stage lasts `ORDER_STEP_SECONDS` (60 by default).
- Each user can send 40 chat messages a day, to protect the free LLM quota.
- Free LLM tiers may use prompts to improve their products. Use test data only.

## AI usage log

| Date | Tool | Used for | Checked by |
|---|---|---|---|
| 2026-12-22 | Claude Code | Research, architecture, and the first version of the backend, MCP server, agent, UI, tests and docs | <!-- your name and what you reviewed --> |
