'use strict';
/**
 * MemoAgent Solana server — zero external dependencies.
 * Run: npm start   (or: node server.js)   Port: $PORT (default 3000)
 *
 * Read-only research agent: it reads CoinGecko Onchain data and writes
 * sourced memos. No wallet connection, no signing, no trading, ever.
 *
 * API:
 *  GET /api/health
 *  GET /api/trending            trending Solana pools (pick one to research)
 *  GET /api/memo?mint=<mint>    full due-diligence memo for a token mint
 *  GET /api/snapshot?mint=<mint> lightweight figures for watchlist rechecks
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const cg = require('./src/coingecko');
const { normalizePool, normalizeTokenInfo } = require('./src/normalize');
const { buildMemo, snapshotFromPools } = require('./src/memo');
const { isSolanaAddress } = require('./src/validate');

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, 'public');
const ATTRIBUTION = 'Data by CoinGecko API';
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };

function sendJson(res, status, obj) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(obj));
}

/** Pools for a mint, deepest first; base-side pools preferred (FDV/mcap describe the base token). */
async function poolsForMint(mint) {
  const res = await cg.tokenPools(mint);
  const all = (res.data.data || [])
    .map((p) => normalizePool(p, mint))
    .filter((p) => p.baseMint === mint || p.quoteMint === mint)
    .sort((a, b) => (b.reserveUsd || 0) - (a.reserveUsd || 0));
  const baseSide = all.filter((p) => p.baseMint === mint);
  return { pools: baseSide.length ? baseSide : all, source: res.source, mode: res.mode };
}

async function handleTrending(res) {
  const r = await cg.trendingPools();
  const pools = (r.data.data || []).map((p) => {
    const n = normalizePool(p);
    return { ...n, focusMint: n.baseMint };
  });
  sendJson(res, 200, { ok: true, mode: r.mode, attribution: ATTRIBUTION, source: r.source, pools });
}

async function handleMemo(res, url) {
  const mint = (url.searchParams.get('mint') || '').trim();
  if (!isSolanaAddress(mint)) {
    return sendJson(res, 400, { ok: false, error: 'Enter a valid Solana mint address (base58, 32–44 characters).' });
  }
  const [{ pools, source: poolsSource, mode }, infoRes] = await Promise.all([
    poolsForMint(mint),
    cg.tokenInfo(mint).catch(() => null), // info enriches; pools are essential
  ]);
  if (!pools.length) {
    return sendJson(res, 404, { ok: false, error: 'No Solana pools found for this mint on CoinGecko Onchain. It may be unlisted, brand new, or not a tradable token mint.' });
  }
  const token = infoRes ? normalizeTokenInfo(infoRes.data) : null;
  const memo = buildMemo({
    mint, pools, token,
    sources: { pools: poolsSource, info: infoRes ? infoRes.source : null },
  });
  sendJson(res, 200, {
    ok: true, mode, attribution: ATTRIBUTION, readOnly: true,
    solscanToken: `https://solscan.io/token/${mint}`,
    memo,
    snapshot: snapshotFromPools(mint, pools),
  });
}

async function handleSnapshot(res, url) {
  const mint = (url.searchParams.get('mint') || '').trim();
  if (!isSolanaAddress(mint)) {
    return sendJson(res, 400, { ok: false, error: 'Enter a valid Solana mint address (base58, 32–44 characters).' });
  }
  const { pools, source, mode } = await poolsForMint(mint);
  if (!pools.length) {
    return sendJson(res, 404, { ok: false, error: 'No Solana pools found for this mint on CoinGecko Onchain.' });
  }
  sendJson(res, 200, { ok: true, mode, attribution: ATTRIBUTION, source, snapshot: snapshotFromPools(mint, pools) });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (url.pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, app: 'MemoAgent Solana', network: 'solana', coingeckoMode: cg.resolveMode(), attribution: ATTRIBUTION, readOnly: true });
    }
    if (url.pathname === '/api/trending') return await handleTrending(res);
    if (url.pathname === '/api/memo') return await handleMemo(res, url);
    if (url.pathname === '/api/snapshot') return await handleSnapshot(res, url);
    if (url.pathname.startsWith('/api/')) return sendJson(res, 404, { ok: false, error: 'Unknown API route.' });

    const rel = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const filePath = path.join(PUBLIC_DIR, rel);
    if (!filePath.startsWith(PUBLIC_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404, { 'content-type': 'text/plain' });
      return res.end('Not found');
    }
    res.writeHead(200, { 'content-type': MIME[path.extname(filePath)] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    const status = err instanceof cg.UpstreamError ? err.status : 500;
    sendJson(res, status, { ok: false, error: err.message || 'Unexpected server error.' });
  }
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`MemoAgent Solana running at http://localhost:${PORT} (CoinGecko mode: ${cg.resolveMode()})`);
    console.log(ATTRIBUTION);
  });
}

module.exports = server;
module.exports.server = server;
