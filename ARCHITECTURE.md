# Twiggy Genie architecture

Status: core built.

## Diagram

```mermaid
flowchart LR
  subgraph Browser
    UI[React app: chat, tool trace, cart]
  end
  EXT[Claude Desktop / Cursor / Inspector]
  subgraph Vercel
    API[Express: REST API and auth]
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
web             React (Vite) UI
server
  domain        diet, allergen, ETA, order status, stated allergies (pure, unit tested)
  db            Drizzle schema, migrations, setup and seed
  services      auth, catalogue, cart, orders, usage limit
  http          REST routes
  mcp           MCP tools
  agent         LangGraph graph, replies, models, MCP client
shared          types used by web and server
api             Vercel function entry point
evals           eval runner and results
tests           unit and integration tests
dataset         seed data
```

REST routes and MCP tools are thin adapters over the same services, so each rule exists once.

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
| One Express app on Vercel | one URL, no cold-start sleep of free servers | functions time out at 300 s |
| Status from timestamps | no worker | status changes are not events; the stream polls |
| Genie calls `/mcp` over HTTP | same path as external clients | an extra request per tool call |
| Flash-Lite | largest free quota | weaker reasoning, covered by code rules |
| Own auth with opaque, hashed tokens | no third party, revocable | no password reset |

## Scaling later

The server holds no state in memory, so it can run as many instances. Next steps would be catalogue caching, a geo index, and a queue for order events.
