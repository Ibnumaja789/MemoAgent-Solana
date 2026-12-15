# MemoAgent Solana — demo video script (≤3 minutes, English)

Format: screen recording of the live demo, voiceover (or captions). Keep every
claim true to what is on screen; use a real trending token, not a mock.
Target runtime ≈ 2:30.

## Scene 1 — Problem (0:00–0:25)
*Screen: home page.*
> "Long-tail Solana tokens launch faster than anyone can research them. The
> tools people use show unsourced numbers and imply safety they cannot prove.
> MemoAgent is a read-only research agent built on CoinGecko Onchain data —
> it writes due-diligence memos where every figure cites its source."

## Scene 2 — Pick a token (0:25–0:50)
*Screen: trending pools list; click one pool. (Alternative: paste a mint.)*
> "Here are today's trending Solana pools, straight from CoinGecko Onchain.
> I'll pick one — or I could paste any token mint — and ask the agent for a
> memo."

## Scene 3 — The memo (0:50–1:40)
*Screen: memo sections; scroll slowly. Highlight a fact row's source column,
the observed-risks list, then the "cannot verify" list.*
> "The agent gathers the token's pools and info record, then writes a
> structured memo: summary, liquidity, trading activity, and token identity.
> Every fact names the exact endpoint it came from, so any number can be
> audited. Risk flags only state what the data supports — thin liquidity, a
> young pool, sell-dominated flow. And this section is the honest part: what
> this data cannot verify, like holder concentration or mint authority.
> No flags never means 'safe'."

## Scene 4 — Watchlist monitoring (1:40–2:15)
*Screen: click "Watch this token", then "Re-check watchlist now"; show the
monitoring log row. Toggle auto re-check.*
> "Research shouldn't stop at first look. I add the token to the watchlist,
> and the agent re-checks it — on demand, or automatically every five
> minutes. Each check is logged with liquidity, volume, and price changes.
> A liquidity drop over thirty percent raises an alert flag, so LP removals
> and heavy selling don't go unnoticed."

## Scene 5 — Exports + close (2:15–2:40)
*Screen: export memo CSV / log JSON buttons; footer attribution.*
> "Memos and the monitoring log export as JSON or CSV. MemoAgent is
> zero-dependency, runs keyless for anyone, and never connects a wallet,
> signs, or trades. Data by CoinGecko API. Thanks for watching."

## Production notes
- Record at 1080p if possible; keep the mint/pool names readable.
- If the chosen token shows no risk flags, say so honestly ("no flags
  triggered — and the memo still lists what it cannot verify") rather than
  hunting for a scarier token on camera.
- End card (3s): "MemoAgent Solana — Data by CoinGecko API" + demo URL + repo.
