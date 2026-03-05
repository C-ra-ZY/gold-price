# AGENTS.md — gold-price

> Real-time gold price and USD/CNY exchange rate dashboard.
> Bun + Hono server with TypeScript. Vanilla HTML/CSS/JS frontend.

---

## Architecture

```
src/server.ts      – Hono app: serves static files + /api/market-data endpoint
src/market-data.ts – Data fetching logic (gold price + FX rates)
src/types.ts       – TypeScript interfaces for API shapes
src/__tests__/     – bun:test test files
public/index.html  – Single-page frontend (vanilla HTML/CSS/JS, Chinese locale)
Dockerfile         – oven/bun:alpine production image
docker-compose.yaml – Production deployment (host port 6888 → container 3000)
```

### Data flow

1. Client loads `index.html`, calls `GET /api/market-data` on page load and every 60 s.
2. Server fetches gold price from `proxy.kitco.com` (primary, CSV) or `api.gold-api.com` (fallback, JSON) and FX rates from `tw.rter.info` in parallel via `Promise.all`.
3. Server computes CNY-per-gram, CNY-per-ounce, returns combined JSON.

### Key constants (src/market-data.ts)

| Name | Value | Purpose |
|------|-------|---------|
| `PORT` | `process.env.PORT \|\| 3000` | Listen port (in server.ts) |
| `GOLD_API_URL` | `https://proxy.kitco.com/getPM?symbol=AU&currency=USD` | Gold spot price (primary, CSV) |
| `GOLD_API_FALLBACK_URL` | `https://api.gold-api.com/price/XAU` | Gold spot price (fallback, JSON) |
| `FX_API_URL` | `https://tw.rter.info/capi.php` | USD→CNY/CNH rates |
| `OUNCE_TO_GRAM` | `31.1034768` | Troy-ounce conversion |

---

## Build / Run / Test Commands

### Install dependencies

```bash
bun install
```

### Run locally

```bash
bun run src/server.ts    # production start (listens on :3000)
bun --watch run src/server.ts  # dev mode with auto-reload
# or via npm scripts:
bun start                # → bun run src/server.ts
bun run dev              # → bun --watch run src/server.ts
```

### Run tests

```bash
bun test
```

### Type check

```bash
bunx tsc --noEmit
```

### Docker

```bash
docker build -t gold-price:latest .
docker compose up -d                # exposes :6888
```

---

## Code Style

### Language & Runtime

- **Bun** (see Dockerfile: `oven/bun:alpine`).
- **TypeScript** — ESM modules (`import`/`export`). Strict mode enabled.
- **Hono** (`^4`) — HTTP framework with Bun-native static file serving via `hono/bun`.
- No `undici` — Bun's native `fetch` handles upstream API calls.

### Formatting

- **2-space indentation** throughout (TS, HTML, CSS).
- **Single quotes** for TS strings.
- **Trailing commas** in multi-line object/array literals.
- **Semicolons** — always used.
- **Max line length** — no strict limit; keep reasonable (~100–120 chars).
- **Blank lines** — one blank line between logical sections (after imports, between functions, between route handlers).

### Naming

- **Variables / functions** — `camelCase` (`fetchJson`, `fetchMarketData`, `usdToCny`).
- **Constants** — `UPPER_SNAKE_CASE` for true constants (`PORT`, `GOLD_API_URL`, `OUNCE_TO_GRAM`).
- **Types / Interfaces** — `PascalCase` (`MarketData`, `GoldData`, `FxRawResponse`).
- **CSS classes** — `kebab-case` (`metric-value`, `metric-label`).
- **HTML IDs** — `camelCase` (`usdPerOunce`, `cnyPerGram`).

### Imports

- Use ESM `import` statements. Group:
  1. Third-party packages (`hono`, `hono/bun`)
  2. Local modules (`./market-data.ts`, `./types.ts`)
- Use `import type` for type-only imports.
- Include `.ts` extension in local imports.

### Error Handling

- **Server-side**: Wrap async route handlers in try/catch. Log with `console.error` using a bracketed tag (`[market-data]`). Return appropriate HTTP status + JSON error body via `c.json()`.
- **Client-side**: try/catch around fetch calls. Show error in DOM with `.error` CSS class.
- **Validation**: Use optional chaining (`?.`) and nullish coalescing (`??`) for defensive data access. Throw descriptive `Error` with context (e.g., `Request failed [${status}] ${url}`).

### API Response Format

```json
{
  "gold": { "usdPerOunce": 2650.5, "lastUpdated": "...", "changeUsd": 12.3, "changePercent": 0.47, "previousClose": 2638.2, "source": "..." },
  "fx": { "usdToCny": 7.24, "usdToCnyTimestamp": "...", "usdToCnh": 7.25, "usdToCnhTimestamp": "...", "source": "..." },
  "computed": { "cnyPerGram": 616.8, "gramsPerOunce": 31.1, "usdPerGram": 85.2, "cnyPerOunce": 19188.6 },
  "fetchedAt": "2026-03-05T01:54:00.000Z"
}
```

Error response: `{ "error": "Failed to load market data" }` with HTTP 502.

### Frontend

- **Single HTML file** (`public/index.html`) — no build step, no bundler.
- **Inline CSS** in `<style>` tag, **inline JS** in `<script>` tag at bottom of body.
- **Locale**: Chinese (`zh-Hans`). All user-facing strings are in Chinese.
- **Number formatting**: Use `Intl.NumberFormat('zh-CN', ...)`.
- **Auto-refresh**: `setInterval(loadMarketData, 60_000)`.

### Testing

- **Test runner**: `bun:test` (built-in).
- **Test files**: `src/__tests__/*.test.ts`.
- **Mocking**: Use `mock()` from `bun:test` to mock `fetch` for upstream API responses.
- **Run**: `bun test`.

---

## Docker / Deployment

- **Base image**: `oven/bun:alpine`
- **Install**: `bun install --frozen-lockfile --production`
- **Env**: `NODE_ENV=production`
- **Port**: Container listens on 3000; docker-compose maps 6888→3000.
- **Restart policy**: `always`

---

## Common Pitfalls

1. **No CORS** — API is same-origin only (frontend served from same Hono instance).
2. **No caching** — Every `/api/market-data` call hits upstream APIs. Consider adding caching if rate-limited.
3. **Chinese locale** — All user-facing text is in Chinese. Maintain this convention.
4. **Static file serving** — `serveStatic` from `hono/bun` serves `public/` directory. The `/*` wildcard route must be placed so it doesn't shadow API routes.
5. **Bun server export** — The server uses `export default { port, hostname, fetch: app.fetch }` pattern for Bun's built-in server.
6. **Gold price dual-source** — Primary source (`proxy.kitco.com`) returns CSV with bid/ask/mid/change/changePercent/low/high. If it fails, falls back to `gold-api.com` (free, no key, but no change/previous close data).

---

## Adding New Features — Checklist

- [ ] Use ESM `import` statements — no CommonJS `require()`.
- [ ] Write TypeScript with strict mode. Define interfaces in `src/types.ts`.
- [ ] Use 2-space indentation, single quotes, trailing commas, semicolons.
- [ ] Wrap async route handlers in try/catch with `console.error('[tag]', error)`.
- [ ] Validate upstream data defensively with `?.` and `??`.
- [ ] Keep frontend in `public/` as static files — no build step.
- [ ] User-facing text in Chinese.
- [ ] Add tests in `src/__tests__/` using `bun:test`.
- [ ] Verify with `bun test` and `bunx tsc --noEmit`.
- [ ] Test locally with `bun run dev` at `http://localhost:3000`.
