'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizePool, normalizeTokenInfo } = require('../src/normalize');
const { buildMemo, snapshotFromPools } = require('../src/memo');
const { isSolanaAddress } = require('../src/validate');

const MINT = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'; // BONK
const NOW = Date.parse('2026-12-15T12:00:00Z');

function rawPool(overrides = {}) {
  const a = {
    address: 'PoolAddr1111111111111111111111111111111111',
    name: 'BONK / SOL',
    base_token_price_usd: '0.0000123',
    quote_token_price_usd: '150.5',
    reserve_in_usd: '2500000',
    volume_usd: { m5: '1000', h1: '50000', h6: '300000', h24: '1200000' },
    price_change_percentage: { m5: '0.1', h1: '1.2', h6: '-3.4', h24: '8.9' },
    transactions: { m5: { buys: 10, sells: 8, buyers: 9, sellers: 7 }, h1: { buys: 200, sells: 180, buyers: 150, sellers: 140 }, h24: { buys: 4000, sells: 3600, buyers: 3000, sellers: 2800 } },
    fdv_usd: '900000000',
    market_cap_usd: '850000000',
    pool_created_at: '2023-01-01T00:00:00Z',
    ...overrides,
  };
  return {
    attributes: a,
    relationships: {
      base_token: { data: { id: `solana_${MINT}` } },
      quote_token: { data: { id: 'solana_So11111111111111111111111111111111111111112' } },
      dex: { data: { id: 'raydium' } },
    },
  };
}

test('validate: base58 Solana addresses', () => {
  assert.equal(isSolanaAddress(MINT), true);
  assert.equal(isSolanaAddress('not an address'), false);
  assert.equal(isSolanaAddress('0OIl'.repeat(10)), false);
  assert.equal(isSolanaAddress(''), false);
});

test('normalizePool extracts memo facts with focus orientation', () => {
  const p = normalizePool(rawPool(), MINT, NOW);
  assert.equal(p.baseMint, MINT);
  assert.equal(p.dex, 'raydium');
  assert.equal(p.reserveUsd, 2_500_000);
  assert.equal(p.volumeUsd.h24, 1_200_000);
  assert.equal(p.transactions.h24.buys, 4000);
  assert.ok(p.poolAgeHours > 24 * 365);
});

test('buildMemo: every fact cites a source, risks + unverifiable present', () => {
  const pools = [normalizePool(rawPool(), MINT, NOW)];
  const token = normalizeTokenInfo({ data: { attributes: { name: 'Bonk', symbol: 'BONK', decimals: 5, gt_score: 85, links: { websites: ['https://bonkcoin.com'], twitter_handle: 'bonk_inu' } } } });
  const memo = buildMemo({ mint: MINT, pools, token, sources: { pools: '/networks/solana/tokens/X/pools?page=1', info: '/networks/solana/tokens/X/info' }, generatedAt: '2026-12-15T12:00:00Z' });
  assert.match(memo.headline, /BONK/);
  assert.deepEqual(memo.sections.map((s) => s.id), ['summary', 'liquidity', 'activity', 'identity']);
  for (const s of memo.sections) for (const f of s.facts) assert.ok(f.source, `fact "${f.label}" missing source`);
  assert.ok(memo.unverifiable.length >= 5);
  assert.match(memo.disclaimer, /Not financial advice/);
});

test('buildMemo flags thin, young, sell-dominated pools', () => {
  const pools = [normalizePool(rawPool({
    reserve_in_usd: '4000',
    pool_created_at: '2026-12-15T06:00:00Z',
    transactions: { h24: { buys: 10, sells: 90, buyers: 9, sellers: 80 } },
    price_change_percentage: { h24: '-80' },
  }), MINT, NOW)];
  const memo = buildMemo({ mint: MINT, pools, token: null, sources: { pools: '/p', info: null } });
  const text = memo.observedRisks.map((r) => r.text).join(' ');
  assert.match(text, /thin/);
  assert.match(text, /only .* old/);
  assert.match(text, /Sells dominate/);
  assert.match(text, /steep drawdown/);
  assert.ok(memo.observedRisks.some((r) => r.level === 'high'));
});

test('snapshotFromPools captures monitor figures', () => {
  const snap = snapshotFromPools(MINT, [normalizePool(rawPool(), MINT, NOW)], '2026-12-15T12:00:00Z');
  assert.equal(snap.reserveUsd, 2_500_000);
  assert.equal(snap.volume24hUsd, 1_200_000);
  assert.equal(snap.poolCount, 1);
});
