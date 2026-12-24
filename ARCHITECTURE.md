# Twiggy Genie architecture

Status: core built.

## Security

- Access: opaque tokens stored as hashes, revocable on logout; every query is scoped to the token's user.
- Abuse: rate limits are counted in Postgres so all instances share them; request bodies are capped at 64 KB.
- Agent: the model cannot place orders, and emptying a cart or cancelling needs the user's own words.
- Known limits: sign-up still reveals that an email is taken (there is no email verification), and MCP
  clients other than Genie cannot be forced to show a human the order preview.
- Tested by local penetration testing; the deployed site has not been tested.

## Diagram

```mermaid
flowchart LR
  subgraph Browser
    UI[React app: chat, tool trace, cart]
  end
  EXT[Claude Desktop / Cursor / Inspector]
  subgraph Vercel
    API[FastAPI: REST API and auth]
    AGENT[Genie: LangGraph]
    MCP[/mcp: Streamable HTTP, stateless/]
    SVC[Services]
    DOM[Domain rules: pure functions]
  end
  DB[(Neon Postgres)]
  LLM[Gemini, Groq fallback]

  UI -->|REST and SSE| API
  API --> AGENT
  AGENT -->|MCP with user token| MCP
  EXT -->|MCP with bearer token| MCP
  AGENT --> LLM
  API --> SVC
  MCP --> SVC
  SVC --> DOM
  SVC --> DB
  AGENT -->|checkpoints| DB
```

## Layout

```
frontend/src
  app/                routes and pages; the only place features are combined
  features/           auth, profile, chat, cart, orders (api, components, hooks)
  components/ lib/ config/ types/   shared code
backend/app
  core/               settings, database, security, errors, logging
  features/           auth, users, catalog, cart, orders
                      (router, schemas, models, service, and pure rules)
  agent/              LangGraph graph, state, prompts, fixed replies, chat route
  mcp_server/         MCP tools and bearer auth
  integrations/       llm providers, mcp_client
backend/migrations    Alembic
backend/scripts       database setup and seed
backend/tests         unit, integration
backend/evals         eval runner and results
```

Code is grouped by feature. A new feature gets its own folder under `backend/app/features` and, if it has a UI, under `frontend/src/features`.

Dependency rules:

- Frontend features import shared code only, never another feature. ESLint checks this.
- Routers and MCP tools are thin adapters over services, so each rule exists once.
- Safety rules (`catalog/rules.py`, `orders/lifecycle.py`) are pure functions with no database or framework code.

## Data model

| Table | Key columns |
|---|---|
| `users` | email, password_hash, diet, allergens, budget, city, address, lat, lng |
| `api_tokens` | token_hash, user_id, expires_at |
| `restaurants`, `dishes` | dataset ids kept (R001, D0001) |
| `cart_items` | user_id, dish_id, quantity (one cart per user, one restaurant per cart) |
| `confirmations` | id, user_id, cart_hash, total, expires_at, used_at |
| `orders` | items as a price snapshot, total, address, placed_at, cancelled_at |
| `chat_usage` | messages per user per day |
| LangGraph checkpoint tables | conversation state per thread |

Order status is calculated from `placed_at` and the current time. No cron job or worker is needed.

## Guardrails

| Rule | Enforced in |
|---|---|
| Allergen and diet | `add_to_cart`, `preview_order` and `place_order` in the service layer; search also filters them out |
| Closed restaurant | cart and order services |
| Confirmation | `place_order` needs an id that belongs to the user, is unexpired, unused and matches the current cart hash |
| Above ₹2,000 | preview flags it; `place_order` also needs an explicit large-order flag |
| Injected text | restaurant descriptions are never sent to the model; no tool can change the address |
| "Yes" before ordering (Genie) | the model is not given `place_order`; only a code node calls it after the user's yes |

**Limit:** for external MCP clients the server can check the confirmation id but cannot prove a human said yes. A client can call preview and place back to back. The id still stops stale, altered or invented orders.

## Agent graph

```mermaid
flowchart TD
  S([message]) --> R{router, code only}
  R -->|track my order| T[call tool]
  R -->|everything else| A[model]
  A -->|tool call| G[guarded tools] --> A
  A -->|preview ready| C[interrupt: wait for yes]
  C -->|yes| P[place order]
  C -->|no| E
  C -->|a change| A
  A -->|reply or one question| E([end])
```

**Ask or act:** Genie asks one question only when it cannot form a search (no food, cuisine or craving, or "make it two" with an empty cart). Otherwise it acts and states its assumptions.

## LLM cost controls

- Simple replies (yes, no, track) skip the model.
- Tools return short lists with only the fields needed.
- Old turns are trimmed; the cart is read from the database, not from history.
- A cap on tool loops per turn and on messages per user per day.
- Provider and model come from environment variables, with automatic fallback.

## Trade-offs

| Choice | Gain | Cost |
|---|---|---|
| Python backend, TypeScript UI | mature agent tooling; typed UI | API shapes are written on both sides |
| Sync database and agent code, in worker threads | simple to read and debug; works on Windows | one thread per active chat |
| Two Vercel services, one URL | one URL, no cold-start sleep of free servers | functions time out at 300 s; Vercel Services is in beta |
| Status from timestamps | no worker | status changes are not events; the stream polls |
| Genie calls `/mcp` over HTTP | same path as external clients | an extra request per tool call |
| Flash-Lite | largest free quota | weaker reasoning, covered by code rules |
| Own auth with opaque, hashed tokens | no third party, revocable | no password reset |

## Scaling later

The server holds no state in memory, so it can run as many instances. Next steps would be catalogue caching, a geo index, and a queue for order events.
