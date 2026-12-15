'use strict';
/**
 * CoinGecko Onchain client for MemoAgent.
 *
 * Modes (key read from server environment only, never sent to the browser):
 *  keyless (default) https://api.geckoterminal.com/api/v2
 *                    Public GeckoTerminal API — CoinGecko's onchain product.
 *                    No key, so the demo runs for anyone immediately.
 *  demo              https://api.coingecko.com/api/v3/onchain
 *                    header x-cg-demo-api-key
 *  pro               https://pro-api.coingecko.com/api/v3/onchain
 *                    header x-cg-pro-api-key (Analyst keys use this host)
 *
 * Every wrapper returns { data, source } where `source` is the exact
 * endpoint path, so the memo can cite where each figure came from.
 */
const HOSTS = {
  keyless: { base: 'https://api.geckoterminal.com/api/v2', header: null },
  demo: { base: 'https://api.coingecko.com/api/v3/onchain', header: 'x-cg-demo-api-key' },
  pro: { base: 'https://pro-api.coingecko.com/api/v3/onchain', header: 'x-cg-pro-api-key' },
};

function resolveMode(env = process.env) {
  const raw = String(env.COINGECKO_MODE || 'keyless').toLowerCase();
  if (raw === 'analyst') return 'pro';
  return HOSTS[raw] ? raw : 'keyless';
}

class UpstreamError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const cache = new Map();
const CACHE_TTL_MS = Number(process.env.CACHE_TTL_MS || 45_000);

async function fetchJson(path, { env = process.env, fetchImpl = fetch } = {}) {
  const mode = resolveMode(env);
  const { base, header } = HOSTS[mode];
  const url = base + path;
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return { data: hit.data, source: path, mode, cached: true };

  const headers = { accept: 'application/json' };
  if (header) {
    if (!env.COINGECKO_API_KEY) {
      throw new UpstreamError(500, `COINGECKO_MODE=${mode} needs COINGECKO_API_KEY in the server environment. Use keyless mode to run without a key.`);
    }
    headers[header] = env.COINGECKO_API_KEY;
  }

  let res;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      res = await fetchImpl(url, { headers, signal: AbortSignal.timeout(15_000) });
    } catch (err) {
      throw new UpstreamError(502, `Could not reach CoinGecko Onchain (${mode} mode): ${err.message}`);
    }
    if (res.status !== 429 || attempt === 1) break;
    await new Promise((r) => setTimeout(r, 2000)); // keyless tier backoff
  }
  if (res.status === 429) {
    if (hit) return { data: hit.data, source: path, mode, cached: true, stale: true };
    throw new UpstreamError(429, 'CoinGecko Onchain rate limit hit. Wait a few seconds and retry, or configure a demo/pro API key.');
  }
  if (res.status === 404) {
    throw new UpstreamError(404, 'Not found on CoinGecko Onchain. Check the address and that the token trades on Solana.');
  }
  if (!res.ok) throw new UpstreamError(502, `CoinGecko Onchain returned HTTP ${res.status} (${mode} mode).`);
  const data = await res.json();
  cache.set(url, { at: Date.now(), data });
  return { data, source: path, mode, cached: false };
}

const trendingPools = (opts) => fetchJson('/networks/solana/trending_pools?page=1', opts);
const tokenPools = (mint, opts) => fetchJson(`/networks/solana/tokens/${encodeURIComponent(mint)}/pools?page=1`, opts);
const tokenInfo = (mint, opts) => fetchJson(`/networks/solana/tokens/${encodeURIComponent(mint)}/info`, opts);

module.exports = { HOSTS, resolveMode, UpstreamError, fetchJson, trendingPools, tokenPools, tokenInfo, _cache: cache };
