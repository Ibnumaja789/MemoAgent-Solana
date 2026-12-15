'use strict';
/**
 * MemoAgent's research-memo writer.
 *
 * Deterministic and source-bound by design: every figure in the memo is
 * copied from a CoinGecko Onchain response and carries the endpoint it
 * came from. The agent never invents a number, never predicts price, and
 * always lists what the data cannot verify (holder concentration, mint /
 * freeze authority, bundle wallets, contract safety) instead of guessing.
 */

const fmtUsd = (v) => {
  if (v == null) return 'not reported';
  if (Math.abs(v) >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (Math.abs(v) >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  if (Math.abs(v) >= 1e3) return `$${(v / 1e3).toFixed(1)}K`;
  return `$${v.toFixed(2)}`;
};
const fmtPrice = (v) => (v == null ? 'not reported' : v >= 0.01 ? `$${v.toFixed(4)}` : `$${v.toPrecision(3)}`);
const fmtPct = (v) => (v == null ? 'not reported' : `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`);
const fmtAge = (h) => {
  if (h == null) return 'not reported';
  if (h < 1) return `${Math.round(h * 60)} minutes`;
  if (h < 48) return `${h.toFixed(1)} hours`;
  return `${(h / 24).toFixed(1)} days`;
};
const fmtInt = (v) => (v == null ? 'not reported' : Math.round(v).toLocaleString('en-US'));

/** Observed-risk flags: only statements the fetched data directly supports. */
function observedRisks(pool, allPools, token) {
  const risks = [];
  if (pool.reserveUsd != null && pool.reserveUsd < 10_000) {
    risks.push({ level: 'high', text: `Main-pool liquidity is thin (${fmtUsd(pool.reserveUsd)} reserve). Small orders can move the price a lot, and exiting may be hard.` });
  } else if (pool.reserveUsd != null && pool.reserveUsd < 50_000) {
    risks.push({ level: 'medium', text: `Main-pool liquidity is modest (${fmtUsd(pool.reserveUsd)} reserve). Expect noticeable price impact on anything but small orders.` });
  }
  if (pool.poolAgeHours != null && pool.poolAgeHours < 24) {
    risks.push({ level: 'high', text: `Main pool is only ${fmtAge(pool.poolAgeHours)} old. There is almost no trading history to judge behaviour from.` });
  } else if (pool.poolAgeHours != null && pool.poolAgeHours < 24 * 7) {
    risks.push({ level: 'medium', text: `Main pool is young (${fmtAge(pool.poolAgeHours)} old). History is short; early liquidity can disappear.` });
  }
  const t24 = pool.transactions.h24;
  if (t24.buys != null && t24.sells != null && t24.buys + t24.sells > 0) {
    const sellShare = t24.sells / (t24.buys + t24.sells);
    if (sellShare > 0.6) risks.push({ level: 'medium', text: `Sells dominate the last 24h (${fmtInt(t24.sells)} sells vs ${fmtInt(t24.buys)} buys, ${Math.round(sellShare * 100)}% sell-side transactions).` });
  }
  if (pool.priceChangePct.h24 != null && pool.priceChangePct.h24 <= -50) {
    risks.push({ level: 'high', text: `Price is down ${fmtPct(pool.priceChangePct.h24)} in 24h — the token is in a steep drawdown right now.` });
  } else if (pool.priceChangePct.h24 != null && pool.priceChangePct.h24 >= 200) {
    risks.push({ level: 'medium', text: `Price is up ${fmtPct(pool.priceChangePct.h24)} in 24h. Entries after a move this large historically face sharp reversals; the memo takes no view on direction.` });
  }
  if (pool.volumeUsd.h24 != null && pool.reserveUsd != null && pool.reserveUsd > 0 && pool.volumeUsd.h24 / pool.reserveUsd > 20) {
    risks.push({ level: 'medium', text: `24h volume (${fmtUsd(pool.volumeUsd.h24)}) is over 20x the pool reserve — churn is extreme relative to available liquidity.` });
  }
  if (allPools.length === 1) {
    risks.push({ level: 'medium', text: 'Only one pool is indexed for this token. If that pool is drained or delisted, there is no alternative venue in the data.' });
  }
  if (token && token.gtScore != null && token.gtScore < 40) {
    risks.push({ level: 'medium', text: `GeckoTerminal GT score is low (${Math.round(token.gtScore)}/100), which reflects weak pool, transaction, and info signals.` });
  }
  if (!token || (!token.websites.length && !token.twitter)) {
    risks.push({ level: 'low', text: 'No website or social links are attached to the token info record, so the project identity could not be cross-checked from this data.' });
  }
  if (!risks.length) {
    risks.push({ level: 'info', text: 'No risk flags triggered from the fetched pool data. That is absence of evidence, not evidence of safety — see the unverifiable list below.' });
  }
  return risks;
}

const UNVERIFIABLE = [
  'Holder concentration and top-wallet behaviour (not in CoinGecko Onchain pool data).',
  'Mint authority, freeze authority, and token-2022 extensions (needs on-chain account inspection).',
  'Bundled / sniper wallets in the creation block and insider allocation.',
  'Whether liquidity is locked or burned, and for how long.',
  'Team identity, roadmap credibility, and off-chain claims (website/social content is listed, not audited).',
  'Future price direction. This memo describes observed data only and is not financial advice.',
];

/**
 * Build the structured memo. `sources` maps fact groups to endpoint paths.
 */
function buildMemo({ mint, pools, token, sources, generatedAt = new Date().toISOString() }) {
  const pool = pools[0];
  const totalReserve = pools.reduce((s, p) => s + (p.reserveUsd || 0), 0);
  const totalVolume24h = pools.reduce((s, p) => s + (p.volumeUsd.h24 || 0), 0);
  const symbol = (token && token.symbol) || (pool.name ? pool.name.split('/')[0].trim() : 'Token');
  const name = (token && token.name) || symbol;

  const fact = (label, value, source) => ({ label, value, source });
  const sections = [
    {
      id: 'summary', title: 'Summary',
      narrative: `${name} (${symbol}) trades on Solana; the deepest indexed pool is ${pool.name || 'unnamed'} on ${pool.dex || 'an unknown DEX'} with ${fmtUsd(pool.reserveUsd)} in reserve and ${fmtUsd(pool.volumeUsd.h24)} of 24h volume. The pool is ${fmtAge(pool.poolAgeHours)} old and price moved ${fmtPct(pool.priceChangePct.h24)} in 24h. ${pools.length} pool(s) are indexed in total.`,
      facts: [
        fact('Token', `${name} (${symbol})`, sources.info || sources.pools),
        fact('Mint', mint, 'user input'),
        fact('Price (main pool)', fmtPrice(pool.priceUsd), sources.pools),
        fact('Indexed pools', String(pools.length), sources.pools),
        fact('Combined reserve, all indexed pools', fmtUsd(totalReserve), sources.pools),
        fact('Combined 24h volume, all indexed pools', fmtUsd(totalVolume24h), sources.pools),
      ],
    },
    {
      id: 'liquidity', title: 'Liquidity',
      narrative: `Main pool ${pool.poolAddress} (${pool.dex || 'DEX unknown'}) holds ${fmtUsd(pool.reserveUsd)} of reserve, created ${pool.poolCreatedAt || 'at an unreported time'} (${fmtAge(pool.poolAgeHours)} ago). Fully diluted valuation is ${fmtUsd(pool.fdvUsd)} and reported market cap is ${fmtUsd(pool.marketCapUsd)}.`,
      facts: [
        fact('Main pool', pool.poolAddress, sources.pools),
        fact('DEX', pool.dex || 'not reported', sources.pools),
        fact('Reserve (main pool)', fmtUsd(pool.reserveUsd), sources.pools),
        fact('Pool age', fmtAge(pool.poolAgeHours), sources.pools),
        fact('FDV', fmtUsd(pool.fdvUsd), sources.pools),
        fact('Market cap', fmtUsd(pool.marketCapUsd), sources.pools),
        ...pools.slice(1, 5).map((p) => fact(`Other pool ${p.name || p.poolAddress}`, `${fmtUsd(p.reserveUsd)} reserve · ${fmtUsd(p.volumeUsd.h24)} 24h volume`, sources.pools)),
      ],
    },
    {
      id: 'activity', title: 'Trading activity',
      narrative: `In the last 24h the main pool recorded ${fmtInt(pool.transactions.h24.buys)} buys and ${fmtInt(pool.transactions.h24.sells)} sells (${fmtInt(pool.transactions.h24.buyers)} unique buyers, ${fmtInt(pool.transactions.h24.sellers)} unique sellers). Price change: 1h ${fmtPct(pool.priceChangePct.h1)}, 6h ${fmtPct(pool.priceChangePct.h6)}, 24h ${fmtPct(pool.priceChangePct.h24)}.`,
      facts: [
        fact('Volume 1h / 6h / 24h', `${fmtUsd(pool.volumeUsd.h1)} / ${fmtUsd(pool.volumeUsd.h6)} / ${fmtUsd(pool.volumeUsd.h24)}`, sources.pools),
        fact('Buys / sells, 24h', `${fmtInt(pool.transactions.h24.buys)} / ${fmtInt(pool.transactions.h24.sells)}`, sources.pools),
        fact('Unique buyers / sellers, 24h', `${fmtInt(pool.transactions.h24.buyers)} / ${fmtInt(pool.transactions.h24.sellers)}`, sources.pools),
        fact('Buys / sells, 1h', `${fmtInt(pool.transactions.h1.buys)} / ${fmtInt(pool.transactions.h1.sells)}`, sources.pools),
        fact('Price change 1h / 6h / 24h', `${fmtPct(pool.priceChangePct.h1)} / ${fmtPct(pool.priceChangePct.h6)} / ${fmtPct(pool.priceChangePct.h24)}`, sources.pools),
      ],
    },
    {
      id: 'identity', title: 'Token identity',
      narrative: token
        ? `Token info record: ${token.name || 'unnamed'} (${token.symbol || '?'}), ${token.decimals != null ? token.decimals + ' decimals' : 'decimals not reported'}${token.gtScore != null ? `, GT score ${Math.round(token.gtScore)}/100` : ''}${token.coingeckoCoinId ? `, listed on CoinGecko as "${token.coingeckoCoinId}"` : ', not matched to a CoinGecko coin listing'}.`
        : 'No token info record was returned; identity below is limited to pool data.',
      facts: [
        fact('Decimals', token && token.decimals != null ? String(token.decimals) : 'not reported', sources.info || sources.pools),
        fact('Total supply (raw units)', (token && token.totalSupply) || 'not reported', sources.info || sources.pools),
        fact('GT score', token && token.gtScore != null ? `${Math.round(token.gtScore)}/100` : 'not reported', sources.info || sources.pools),
        fact('CoinGecko coin id', (token && token.coingeckoCoinId) || 'none', sources.info || sources.pools),
        fact('Website', token && token.websites.length ? token.websites[0] : 'none listed', sources.info || sources.pools),
        fact('Twitter / Telegram', token ? `${token.twitter || 'none'} / ${token.telegram || 'none'}` : 'not reported', sources.info || sources.pools),
      ],
    },
  ];

  return {
    agent: 'MemoAgent Solana',
    generatedAt,
    mint,
    symbol,
    name,
    headline: `${name} (${symbol}) — ${fmtUsd(pool.reserveUsd)} main-pool reserve, ${fmtUsd(pool.volumeUsd.h24)} 24h volume, pool age ${fmtAge(pool.poolAgeHours)}`,
    sections,
    observedRisks: observedRisks(pool, pools, token),
    unverifiable: UNVERIFIABLE,
    sources,
    disclaimer: 'Read-only research memo generated from CoinGecko Onchain data. Not financial advice. No wallet is connected and no trade is placed.',
  };
}

/** Flat snapshot used by the watchlist monitor. */
function snapshotFromPools(mint, pools, at = new Date().toISOString()) {
  const pool = pools[0];
  return {
    mint,
    at,
    poolAddress: pool.poolAddress,
    dex: pool.dex,
    priceUsd: pool.priceUsd,
    reserveUsd: pool.reserveUsd,
    volume24hUsd: pool.volumeUsd.h24,
    buys24h: pool.transactions.h24.buys,
    sells24h: pool.transactions.h24.sells,
    poolCount: pools.length,
  };
}

module.exports = { buildMemo, snapshotFromPools, observedRisks, UNVERIFIABLE, fmtUsd, fmtPrice, fmtPct, fmtAge };
