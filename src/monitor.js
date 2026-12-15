'use strict';
/**
 * Watchlist monitoring math, shared by the server tests and mirrored in the
 * browser UI: compare two snapshots of the same token and flag material
 * changes, above all sharp liquidity drops.
 */

const pctChange = (from, to) => {
  if (from == null || to == null || from === 0) return null;
  return ((to - from) / Math.abs(from)) * 100;
};

/**
 * diffSnapshots(prev, next) -> { changes, flags }
 * flags: [{ level: 'alert'|'watch'|'info', text }]
 */
function diffSnapshots(prev, next) {
  const changes = {
    reservePct: pctChange(prev.reserveUsd, next.reserveUsd),
    volume24hPct: pctChange(prev.volume24hUsd, next.volume24hUsd),
    pricePct: pctChange(prev.priceUsd, next.priceUsd),
    poolCountDelta: (next.poolCount ?? 0) - (prev.poolCount ?? 0),
  };
  const flags = [];
  if (changes.reservePct != null && changes.reservePct <= -30) {
    flags.push({ level: 'alert', text: `Liquidity dropped ${Math.abs(changes.reservePct).toFixed(1)}% since the previous check — possible LP removal or heavy selling.` });
  } else if (changes.reservePct != null && changes.reservePct <= -15) {
    flags.push({ level: 'watch', text: `Liquidity down ${Math.abs(changes.reservePct).toFixed(1)}% since the previous check.` });
  } else if (changes.reservePct != null && changes.reservePct >= 50) {
    flags.push({ level: 'info', text: `Liquidity up ${changes.reservePct.toFixed(1)}% since the previous check.` });
  }
  if (changes.pricePct != null && changes.pricePct <= -40) {
    flags.push({ level: 'alert', text: `Price down ${Math.abs(changes.pricePct).toFixed(1)}% since the previous check.` });
  }
  if (changes.poolCountDelta < 0) {
    flags.push({ level: 'watch', text: `Indexed pool count fell by ${Math.abs(changes.poolCountDelta)} — a venue may have been drained or delisted.` });
  }
  if (prev.poolAddress && next.poolAddress && prev.poolAddress !== next.poolAddress) {
    flags.push({ level: 'info', text: 'The deepest pool changed since the previous check; figures now describe a different pool.' });
  }
  return { changes, flags };
}

module.exports = { diffSnapshots, pctChange };
