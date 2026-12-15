# MemoAgent Solana

**A read-only due-diligence and monitoring agent for Solana tokens.**
Give it a token mint; it gathers CoinGecko Onchain data, writes a structured
research memo where every figure cites the endpoint it came from, lists what
the data *cannot* verify, and then monitors the token on your watchlist for
sharp liquidity changes.

**Data by CoinGecko API** (CoinGecko Onchain / GeckoTerminal).

- Live demo: https://memo-agent-solana.vercel.app
- GitHub repo: https://github.com/Ibnumaja789/MemoAgent-Solana
- Demo video: _TODO — video link_
- Built for the Superteam × CoinGecko "Long Tail" hackathon, AI Agents track.

## Screenshots

| Trending pools | Research memo |
| --- | --- |
| ![Trending Solana pools](docs/screenshots/01-home-trending.png) | ![Sourced research memo](docs/screenshots/02-research-memo.png) |

| What the data cannot verify | Watchlist monitor |
| --- | --- |
| ![Cannot-verify list](docs/screenshots/03-cannot-verify.png) | ![Watchlist monitoring log](docs/screenshots/04-watchlist-monitor.png) |


## Why

Long-tail Solana tokens launch faster than anyone can research them. The usual
failure mode is not a lack of data — it is unsourced screenshots, cherry-picked
numbers, and tools that quietly guess at holder concentration or contract
safety. MemoAgent takes the opposite stance:

1. **Every number is sourced.** Each fact in the memo carries the exact
   CoinGecko Onchain endpoint it was read from.
2. **Unknowns are stated, not filled in.** Holder concentration, mint/freeze
   authority, bundled wallets, LP lock status — the memo lists these as
   unverifiable from this data instead of implying safety.
3. **Research continues after the memo.** Add the token to the watchlist and
   the agent re-checks it, logging liquidity / volume / price changes and
   flagging liquidity drops of 30%+ (alert) and 15%+ (watch).

MemoAgent never connects a wallet, never signs, and never trades. It is a
research aid, not financial advice.

## What it does

- **Trending pools** — pick a trending Solana pool, or paste any token mint.
- **Research memo** — Summary, Liquidity, Trading activity, and Token identity
  sections with narrative + sourced fact tables, observed-risk flags derived
  only from the fetched data (thin liquidity, young pool, sell dominance,
  steep drawdowns, extreme churn, single-pool dependence, low GT score,
  missing identity links), and an explicit "cannot verify" list.
- **Watchlist monitor** — re-check watched tokens on demand or automatically
  every 5 minutes; each check is appended to a monitoring log with percentage
  changes and flags. Watchlist and log persist in the browser (localStorage),
  so the app stays stateless and deployable anywhere.
- **Exports** — memo and monitoring log as JSON or CSV for your own records.

## Run locally

Zero dependencies; Node.js ≥ 18 only.

```bash
npm start          # http://localhost:3000  (PORT env to change)
npm test           # unit tests (memo writer, monitor diff, validation)
```

No API key is needed: by default the app uses the public GeckoTerminal API
(CoinGecko's onchain product) in **keyless** mode.

### CoinGecko modes

| Mode | `COINGECKO_MODE` | Base URL | Key |
| --- | --- | --- | --- |
| Keyless (default) | `keyless` | `https://api.geckoterminal.com/api/v2` | none |
| Demo | `demo` | `https://api.coingecko.com/api/v3/onchain` | `COINGECKO_API_KEY`, sent as `x-cg-demo-api-key` |
| Pro / Analyst | `pro` (or `analyst`) | `https://pro-api.coingecko.com/api/v3/onchain` | `COINGECKO_API_KEY`, sent as `x-cg-pro-api-key` |

The key is read from the **server** environment only. It is never sent to the
browser, logged, or written to disk. See `.env.example`.

## Deploy on Vercel

The repo is Vercel-ready (`api/index.js` + `vercel.json`, no build step):

1. Import the GitHub repo in Vercel (framework preset: Other).
2. Optionally set `COINGECKO_MODE` / `COINGECKO_API_KEY` in Project Settings →
   Environment Variables. Without them the deployment runs keyless.
3. Deploy. `/api/health` should return `{"ok":true,...}`.

## API

| Route | Description |
| --- | --- |
| `GET /api/health` | App, network, CoinGecko mode, attribution |
| `GET /api/trending` | Trending Solana pools with normalized figures |
| `GET /api/memo?mint=<mint>` | Full research memo + baseline snapshot |
| `GET /api/snapshot?mint=<mint>` | Lightweight figures for watchlist re-checks |

## Project layout

```
server.js          zero-dependency HTTP server + API routes
api/index.js       Vercel serverless entry
src/coingecko.js   CoinGecko Onchain client (keyless/demo/pro, cached, sourced)
src/normalize.js   raw pool/token objects -> flat memo facts
src/memo.js        deterministic memo writer + observed-risk flags
src/monitor.js     snapshot diffing + liquidity-drop flags
src/validate.js    Solana address validation
public/            UI (memo view, watchlist, log, exports)
test/              node:test unit tests
docs/              submission draft + demo video script
```

## Honest limits

- CoinGecko Onchain pool data cannot see holder concentration, authorities,
  bundling, or LP locks; the memo says so explicitly.
- Keyless mode is rate-limited upstream; the client caches briefly, backs off
  once on HTTP 429, and serves stale cache rather than failing the page.
- Risk flags are heuristics over observed data, not a safety verdict.

## License

MIT. Data by CoinGecko API.
