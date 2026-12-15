# MemoAgent Solana — submission draft

Track: **Long Tail: AI Agents with CoinGecko Data** (Superteam × CoinGecko)
Listing: https://superteam.fun/earn/listing/long-tail-ai-agents-with-coingecko-data/
Deadline: 15 Dec 2026 23:59 UTC (16 Dec 2026 06:59 WIB)

- Demo: https://memo-agent-solana.vercel.app (paste without https:// if the form pre-fills it: memo-agent-solana.vercel.app)
- GitHub repo: https://github.com/Ibnumaja789/MemoAgent-Solana
- Demo video: _TODO — X/YouTube link_
- Team X: @mazaibnu

## Pitch (short)

MemoAgent Solana is a read-only due-diligence agent: paste a Solana token mint
and it writes a structured research memo from CoinGecko Onchain data where
every figure cites its source endpoint, flags only risks the data actually
supports, states plainly what cannot be verified, and then monitors the token
on a watchlist for sharp liquidity drops. No wallet, no signing, no trades.

## Long description

Long-tail Solana tokens launch faster than anyone can research them, and the
tools people reach for often make it worse: unsourced numbers, implied safety
verdicts, and silence about what the data cannot see. MemoAgent is built on
the opposite principles.

**Research memo.** Given a mint (or a pick from trending Solana pools), the
agent fetches the token's pools and info record from CoinGecko Onchain and
writes a four-section memo — Summary, Liquidity, Trading activity, Token
identity — with a short narrative and a fact table per section. Every fact
carries the exact endpoint it came from, so a reader can audit any number in
one click. Observed-risk flags are derived only from the fetched data: thin
or modest liquidity, young pools, sell-dominated order flow, steep 24h
drawdowns or parabolic run-ups, volume that dwarfs the reserve, single-pool
dependence, low GT score, and missing identity links. Just as important, the
memo ends with an explicit list of what this data cannot verify — holder
concentration, mint/freeze authority, bundled wallets, LP lock status — so
"no flags" is never mistaken for "safe".

**Monitoring.** Research should not stop at first look. Any memo'd token can
be added to a watchlist; the agent re-checks it on demand or every five
minutes, diffs each new snapshot against the previous one, and appends the
result to a monitoring log. A liquidity drop of 30% or more raises an alert
flag (possible LP removal or heavy selling), 15%+ raises a watch flag, and
price crashes, disappearing pools, and deepest-pool switches are flagged too.
The watchlist and log live in the browser, keeping the deployment stateless.

**Exports.** Memos and the monitoring log export as JSON or CSV, so the
agent's work can be archived, shared, or fed into other tooling.

The app is zero-dependency Node.js and runs keyless out of the box via the
public GeckoTerminal API, so judges can open the demo and research a token
immediately; demo/pro CoinGecko keys are supported server-side for higher
rate limits. It is strictly read-only: no wallet connection, no signing, no
trade execution, and the memo states it is not financial advice.

## Role of the CoinGecko API

CoinGecko Onchain data is the product's only data source and its core:

- `GET /networks/solana/trending_pools` — discovery: trending pools to research.
- `GET /networks/solana/tokens/{mint}/pools` — pool reserve/liquidity, volume
  windows, buy/sell transactions and unique traders, price change, FDV/market
  cap, pool age: the substance of the memo and every watchlist snapshot.
- `GET /networks/solana/tokens/{mint}/info` — token identity: name, symbol,
  decimals, GT score, CoinGecko coin match, website/social links.

Three client modes are implemented (keyless GeckoTerminal public API by
default; demo and pro/Analyst CoinGecko hosts with server-side keys), with
short-TTL caching, one 429 backoff retry, and stale-cache fallback. Every
figure in the UI is attributed "Data by CoinGecko API", and each memo fact
names its endpoint.

## Solana usage

The agent is Solana-native: it validates Solana mint addresses, researches
Solana DEX pools (Raydium, Orca, PumpSwap, Meteora, …) through CoinGecko
Onchain's `solana` network, links each memo to Solscan, and is designed for
the long-tail Solana memecoin workflow — research before any manual decision,
then monitor liquidity while you hold or wait. It deliberately never touches
a wallet: all interaction is read-only data.

## Checklist before submitting

- [x] Public GitHub repo created (Ibnumaja789/MemoAgent-Solana), text files
      pushed, README links updated with demo + repo URLs.
- [ ] Screenshots uploaded to docs/screenshots/ in the repo (README embeds
      4 images; PNG upload via GitHub web if the connector cannot).
- [x] Vercel deployment live (memo-agent-solana.vercel.app); `/api/health`
      ok keyless; home loads; memo generates for a real mint; trending renders.
- [ ] Demo video (≤3 min) recorded/uploaded following `docs/DEMO_VIDEO_SCRIPT.md`.
- [ ] Submission form: demo link, repo link, video link pasted **without**
      `https://` where the field pre-fills it; verify the full ID by tapping
      and scrolling the field before submitting.
- [ ] Pitch + long description + CoinGecko role + Solana usage pasted from
      this file; team X `@mazaibnu`.
- [ ] Screenshot of "Submission Received!" saved.
