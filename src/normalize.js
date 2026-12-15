'use strict';
/** Turn raw CoinGecko Onchain pool/token objects into flat, memo-ready facts. */

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function mintFromRelId(id) {
  if (!id) return null;
  const i = id.indexOf('_');
  return i >= 0 ? id.slice(i + 1) : id;
}

/** focusMint decides which side's price describes the token under research. */
function normalizePool(pool, focusMint = null, now = Date.now()) {
  const a = (pool && pool.attributes) || {};
  const rel = (pool && pool.relationships) || {};
  const baseMint = mintFromRelId(rel.base_token && rel.base_token.data && rel.base_token.data.id);
  const quoteMint = mintFromRelId(rel.quote_token && rel.quote_token.data && rel.quote_token.data.id);
  const focusIsQuote = focusMint != null && focusMint === quoteMint;
  const tx = a.transactions || {};
  const win = (w) => {
    const t = tx[w] || {};
    return { buys: num(t.buys), sells: num(t.sells), buyers: num(t.buyers), sellers: num(t.sellers) };
  };
  const createdAt = a.pool_created_at || null;
  const ageHours = createdAt ? Math.max(0, (now - Date.parse(createdAt)) / 3_600_000) : null;
  return {
    poolAddress: a.address || null,
    name: a.name || null,
    dex: (rel.dex && rel.dex.data && rel.dex.data.id) || null,
    baseMint,
    quoteMint,
    focusIsQuote,
    priceUsd: num(focusIsQuote ? a.quote_token_price_usd : a.base_token_price_usd),
    reserveUsd: num(a.reserve_in_usd),
    volumeUsd: {
      m5: num(a.volume_usd && a.volume_usd.m5),
      h1: num(a.volume_usd && a.volume_usd.h1),
      h6: num(a.volume_usd && a.volume_usd.h6),
      h24: num(a.volume_usd && a.volume_usd.h24),
    },
    priceChangePct: {
      m5: num(a.price_change_percentage && a.price_change_percentage.m5),
      h1: num(a.price_change_percentage && a.price_change_percentage.h1),
      h6: num(a.price_change_percentage && a.price_change_percentage.h6),
      h24: num(a.price_change_percentage && a.price_change_percentage.h24),
    },
    transactions: { m5: win('m5'), h1: win('h1'), h24: win('h24') },
    fdvUsd: num(a.fdv_usd),
    marketCapUsd: num(a.market_cap_usd),
    poolCreatedAt: createdAt,
    poolAgeHours: ageHours,
  };
}

function normalizeTokenInfo(payload) {
  const a = (payload && payload.data && payload.data.attributes) || null;
  if (!a) return null;
  const links = a.links || {};
  return {
    name: a.name || null,
    symbol: a.symbol || null,
    decimals: num(a.decimals),
    totalSupply: a.total_supply != null ? String(a.total_supply) : null,
    description: a.description || null,
    imageUrl: a.image_url || null,
    websites: Array.isArray(links.websites) ? links.websites.filter(Boolean) : [],
    twitter: links.twitter_handle || null,
    telegram: links.telegram_handle || null,
    discord: links.discord_url || null,
    coingeckoCoinId: a.coingecko_coin_id || null,
    gtScore: num(a.gt_score),
    gtScoreDetails: a.gt_score_details || null,
    categories: Array.isArray(a.categories) ? a.categories : [],
  };
}

module.exports = { num, normalizePool, normalizeTokenInfo };
