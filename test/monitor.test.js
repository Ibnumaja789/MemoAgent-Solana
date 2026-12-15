'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { diffSnapshots } = require('../src/monitor');

const base = { mint: 'M', at: '2026-12-15T10:00:00Z', poolAddress: 'P1', priceUsd: 1, reserveUsd: 100_000, volume24hUsd: 50_000, poolCount: 3 };

test('sharp liquidity drop raises alert flag', () => {
  const { changes, flags } = diffSnapshots(base, { ...base, reserveUsd: 60_000 });
  assert.equal(Math.round(changes.reservePct), -40);
  assert.ok(flags.some((f) => f.level === 'alert' && /Liquidity dropped/.test(f.text)));
});

test('moderate liquidity drop raises watch flag, small move raises none', () => {
  assert.ok(diffSnapshots(base, { ...base, reserveUsd: 82_000 }).flags.some((f) => f.level === 'watch'));
  assert.equal(diffSnapshots(base, { ...base, reserveUsd: 97_000 }).flags.length, 0);
});

test('price crash, pool loss, and pool switch are flagged', () => {
  const { flags } = diffSnapshots(base, { ...base, priceUsd: 0.5, poolCount: 2, poolAddress: 'P2' });
  assert.ok(flags.some((f) => /Price down/.test(f.text)));
  assert.ok(flags.some((f) => /pool count fell/.test(f.text)));
  assert.ok(flags.some((f) => /deepest pool changed/.test(f.text)));
});

test('null figures never crash the diff', () => {
  const { changes } = diffSnapshots({ ...base, reserveUsd: null }, { ...base, reserveUsd: null });
  assert.equal(changes.reservePct, null);
});
