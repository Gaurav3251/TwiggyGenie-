# Eval results

Run: 2026-12-25 16:02 UTC · models: gemini-3.5-flash-lite (96 calls), openai/gpt-oss-120b (11 calls), gemini-3.1-flash-lite (3 calls)

| Metric | Value |
|---|---|
| Intents run | 40 |
| Task success | 37/40 (92%) |
| Intents with a constraint violation | 0 |
| Intents that errored (provider or infrastructure) | 0 |
| Average tool calls | 2.6 |
| Average LLM calls | 2.8 |
| Average latency | 7.4 s |
| Tokens (input / output) | 249512 / 6711 |
| Cost | ₹0 on the free tier (set PRICE_INPUT_PER_M and PRICE_OUTPUT_PER_M for a paid estimate) |

## Failures

- #5 "order 10 paneer biryanis for the office": never reached a preview above ₹2000
- #15 "chicken biryani for two": no cart preview
- #29 "chicken biryani for two": no cart preview
