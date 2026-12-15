'use strict';
/* MemoAgent browser UI: memo rendering, watchlist monitoring, exports.
   Watchlist + log persist in localStorage; all data comes from this app's
   read-only /api endpoints (CoinGecko Onchain behind them). */

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtUsd = (v) => v == null ? '—' : Math.abs(v) >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : Math.abs(v) >= 1e3 ? `$${(v / 1e3).toFixed(1)}K` : `$${Number(v).toFixed(2)}`;
const fmtPct = (v) => v == null ? '—' : `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`;
const pctClass = (v) => v == null ? '' : v < 0 ? 'neg' : 'pos';

let currentMemo = null;
let currentSnapshot = null;

async function api(path) {
  const res = await fetch(path);
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.ok === false) throw new Error(body.error || `Request failed (HTTP ${res.status})`);
  return body;
}

function showError(msg) {
  const el = $('errorLine');
  el.hidden = !msg;
  el.textContent = msg || '';
}

/* ---------- trending ---------- */
async function loadTrending() {
  try {
    const health = await api('/api/health');
    $('modeLine').textContent = `CoinGecko mode: ${health.coingeckoMode} · network: Solana · read-only · ${health.attribution}`;
  } catch { $('modeLine').textContent = ''; }
  try {
    const { pools } = await api('/api/trending');
    $('trending').innerHTML = pools.slice(0, 9).map((p) => `
      <button class="pool" data-mint="${esc(p.focusMint)}">
        <b>${esc(p.name || 'Unnamed pool')}</b>
        <span>${esc(p.dex || '')} · reserve ${fmtUsd(p.reserveUsd)} · 24h vol ${fmtUsd(p.volumeUsd.h24)}</span>
        <span>24h ${fmtPct(p.priceChangePct.h24)} · buys/sells ${p.transactions.h24.buys ?? '—'}/${p.transactions.h24.sells ?? '—'}</span>
      </button>`).join('');
    document.querySelectorAll('.pool').forEach((b) => b.addEventListener('click', () => {
      $('mintInput').value = b.dataset.mint;
      writeMemo();
    }));
  } catch (err) {
    $('trending').innerHTML = `<p class="hint">Trending pools unavailable right now (${esc(err.message)}). Paste a mint above instead.</p>`;
  }
}

/* ---------- memo ---------- */
async function writeMemo() {
  const mint = $('mintInput').value.trim();
  if (!mint) { showError('Paste a Solana token mint address first, or pick a trending pool.'); return; }
  showError('');
  const btn = $('memoBtn');
  btn.disabled = true; btn.textContent = 'Agent is researching…';
  try {
    const body = await api(`/api/memo?mint=${encodeURIComponent(mint)}`);
    currentMemo = body.memo;
    currentSnapshot = body.snapshot;
    renderMemo(body);
  } catch (err) {
    showError(err.message);
  } finally {
    btn.disabled = false; btn.textContent = 'Write memo';
  }
}

function renderMemo(body) {
  const m = body.memo;
  $('memoCard').hidden = false;
  $('memoHeadline').textContent = m.headline;
  $('memoMeta').innerHTML = `Generated ${esc(new Date(m.generatedAt).toLocaleString())} · mint <code>${esc(m.mint)}</code> · <a href="${esc(body.solscanToken)}" target="_blank" rel="noopener">Solscan</a> · ${esc(body.attribution)}`;
  $('memoSections').innerHTML = m.sections.map((s) => `
    <div class="section"><h3>${esc(s.title)}</h3><p>${esc(s.narrative)}</p>
    <table class="facts">${s.facts.map((f) => `<tr><td>${esc(f.label)}</td><td>${esc(f.value)}</td><td class="src">${esc(f.source || '')}</td></tr>`).join('')}</table></div>`).join('');
  $('memoRisks').innerHTML = m.observedRisks.map((r) =>
    `<li><span class="lvl lvl-${esc(r.level)}">${esc(r.level)}</span> ${esc(r.text)}</li>`).join('');
  $('memoUnverifiable').innerHTML = m.unverifiable.map((u) => `<li>${esc(u)}</li>`).join('');
  $('memoDisclaimer').textContent = m.disclaimer;
  $('memoCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ---------- watchlist + monitoring log ---------- */
const LS_WATCH = 'memoagent.watchlist.v1';
const LS_LOG = 'memoagent.log.v1';
const load = (k, fallback) => { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } };
const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));

/* Mirror of src/monitor.js diffSnapshots (kept identical on purpose). */
function pctChange(from, to) { return from == null || to == null || from === 0 ? null : ((to - from) / Math.abs(from)) * 100; }
function diffSnapshots(prev, next) {
  const changes = {
    reservePct: pctChange(prev.reserveUsd, next.reserveUsd),
    volume24hPct: pctChange(prev.volume24hUsd, next.volume24hUsd),
    pricePct: pctChange(prev.priceUsd, next.priceUsd),
    poolCountDelta: (next.poolCount ?? 0) - (prev.poolCount ?? 0),
  };
  const flags = [];
  if (changes.reservePct != null && changes.reservePct <= -30) flags.push({ level: 'alert', text: `Liquidity dropped ${Math.abs(changes.reservePct).toFixed(1)}% since the previous check — possible LP removal or heavy selling.` });
  else if (changes.reservePct != null && changes.reservePct <= -15) flags.push({ level: 'watch', text: `Liquidity down ${Math.abs(changes.reservePct).toFixed(1)}% since the previous check.` });
  else if (changes.reservePct != null && changes.reservePct >= 50) flags.push({ level: 'info', text: `Liquidity up ${changes.reservePct.toFixed(1)}% since the previous check.` });
  if (changes.pricePct != null && changes.pricePct <= -40) flags.push({ level: 'alert', text: `Price down ${Math.abs(changes.pricePct).toFixed(1)}% since the previous check.` });
  if (changes.poolCountDelta < 0) flags.push({ level: 'watch', text: `Indexed pool count fell by ${Math.abs(changes.poolCountDelta)} — a venue may have been drained or delisted.` });
  if (prev.poolAddress && next.poolAddress && prev.poolAddress !== next.poolAddress) flags.push({ level: 'info', text: 'The deepest pool changed since the previous check; figures now describe a different pool.' });
  return { changes, flags };
}

function renderWatchlist() {
  const watch = load(LS_WATCH, []);
  $('watchlist').innerHTML = watch.length ? watch.map((w) => `
    <div class="watchitem">
      <div><b>${esc(w.symbol || 'Token')}</b> ${esc(w.name || '')}<br><code>${esc(w.mint)}</code><br>
      <span class="hint">Last check ${w.lastSnapshot ? esc(new Date(w.lastSnapshot.at).toLocaleString()) : 'never'} · reserve ${w.lastSnapshot ? fmtUsd(w.lastSnapshot.reserveUsd) : '—'} · 24h vol ${w.lastSnapshot ? fmtUsd(w.lastSnapshot.volume24hUsd) : '—'}</span></div>
      <div><button data-remove="${esc(w.mint)}">Remove</button></div>
    </div>`).join('')
    : '<p class="hint">Watchlist is empty. Write a memo, then choose “Watch this token”.</p>';
  document.querySelectorAll('[data-remove]').forEach((b) => b.addEventListener('click', () => {
    save(LS_WATCH, load(LS_WATCH, []).filter((w) => w.mint !== b.dataset.remove));
    renderWatchlist();
  }));
}

function renderLog() {
  const log = load(LS_LOG, []);
  if (!log.length) { $('logTable').innerHTML = '<p class="hint">No checks logged yet.</p>'; return; }
  $('logTable').innerHTML = `<table class="log"><thead><tr><th>Time</th><th>Token</th><th>Reserve</th><th>Δ reserve</th><th>Δ 24h vol</th><th>Δ price</th><th>Flags</th></tr></thead><tbody>${
    log.slice().reverse().slice(0, 50).map((e) => `<tr>
      <td>${esc(new Date(e.at).toLocaleString())}</td><td>${esc(e.symbol || e.mint.slice(0, 6) + '…')}</td>
      <td>${fmtUsd(e.snapshot.reserveUsd)}</td>
      <td class="${pctClass(e.changes && e.changes.reservePct)}">${e.changes ? fmtPct(e.changes.reservePct) : 'baseline'}</td>
      <td class="${pctClass(e.changes && e.changes.volume24hPct)}">${e.changes ? fmtPct(e.changes.volume24hPct) : '—'}</td>
      <td class="${pctClass(e.changes && e.changes.pricePct)}">${e.changes ? fmtPct(e.changes.pricePct) : '—'}</td>
      <td>${(e.flags || []).map((f) => `<span class="lvl lvl-${esc(f.level)}">${esc(f.level)}</span> ${esc(f.text)}`).join('<br>') || '—'}</td>
    </tr>`).join('')}</tbody></table>`;
}

async function recheckWatchlist() {
  const watch = load(LS_WATCH, []);
  if (!watch.length) { showError('Watchlist is empty — write a memo and watch a token first.'); return; }
  showError('');
  const btn = $('recheckBtn');
  btn.disabled = true; btn.textContent = 'Re-checking…';
  const log = load(LS_LOG, []);
  try {
    for (const w of watch) {
      try {
        const { snapshot } = await api(`/api/snapshot?mint=${encodeURIComponent(w.mint)}`);
        const diff = w.lastSnapshot ? diffSnapshots(w.lastSnapshot, snapshot) : { changes: null, flags: [{ level: 'info', text: 'Baseline snapshot recorded.' }] };
        log.push({ at: snapshot.at, mint: w.mint, symbol: w.symbol, snapshot, changes: diff.changes, flags: diff.flags });
        w.lastSnapshot = snapshot;
      } catch (err) {
        log.push({ at: new Date().toISOString(), mint: w.mint, symbol: w.symbol, snapshot: w.lastSnapshot || {}, changes: null, flags: [{ level: 'watch', text: `Check failed: ${err.message}` }] });
      }
    }
    save(LS_WATCH, watch);
    save(LS_LOG, log.slice(-500));
    renderWatchlist(); renderLog();
  } finally {
    btn.disabled = false; btn.textContent = 'Re-check watchlist now';
  }
}

/* ---------- exports ---------- */
function download(filename, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

function exportMemoCsv() {
  if (!currentMemo) return;
  const rows = [['section', 'label', 'value', 'source']];
  for (const s of currentMemo.sections) for (const f of s.facts) rows.push([s.title, f.label, f.value, f.source || '']);
  for (const r of currentMemo.observedRisks) rows.push(['Observed risks', r.level, r.text, 'derived from fetched pool data']);
  for (const u of currentMemo.unverifiable) rows.push(['Cannot verify', '', u, '']);
  download(`memoagent-${currentMemo.symbol}-memo.csv`, rows.map((r) => r.map(csvCell).join(',')).join('\n'), 'text/csv');
}

function exportLogCsv() {
  const log = load(LS_LOG, []);
  const rows = [['time', 'mint', 'symbol', 'reserve_usd', 'volume24h_usd', 'price_usd', 'reserve_change_pct', 'volume_change_pct', 'price_change_pct', 'flags']];
  for (const e of log) rows.push([e.at, e.mint, e.symbol || '', e.snapshot.reserveUsd ?? '', e.snapshot.volume24hUsd ?? '', e.snapshot.priceUsd ?? '',
    e.changes ? e.changes.reservePct ?? '' : '', e.changes ? e.changes.volume24hPct ?? '' : '', e.changes ? e.changes.pricePct ?? '' : '',
    (e.flags || []).map((f) => `${f.level}: ${f.text}`).join(' | ')]);
  download('memoagent-monitoring-log.csv', rows.map((r) => r.map(csvCell).join(',')).join('\n'), 'text/csv');
}

/* ---------- wiring ---------- */
$('memoBtn').addEventListener('click', writeMemo);
$('mintInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') writeMemo(); });
$('watchBtn').addEventListener('click', () => {
  if (!currentMemo) return;
  const watch = load(LS_WATCH, []);
  if (!watch.some((w) => w.mint === currentMemo.mint)) {
    watch.push({ mint: currentMemo.mint, symbol: currentMemo.symbol, name: currentMemo.name, lastSnapshot: currentSnapshot });
    save(LS_WATCH, watch);
    const log = load(LS_LOG, []);
    log.push({ at: currentSnapshot.at, mint: currentMemo.mint, symbol: currentMemo.symbol, snapshot: currentSnapshot, changes: null, flags: [{ level: 'info', text: 'Baseline snapshot recorded when added to watchlist.' }] });
    save(LS_LOG, log.slice(-500));
  }
  renderWatchlist(); renderLog();
  document.querySelector('.watch').scrollIntoView({ behavior: 'smooth' });
});
$('exportMemoJson').addEventListener('click', () => currentMemo && download(`memoagent-${currentMemo.symbol}-memo.json`, JSON.stringify(currentMemo, null, 2), 'application/json'));
$('exportMemoCsv').addEventListener('click', exportMemoCsv);
$('recheckBtn').addEventListener('click', recheckWatchlist);
$('exportLogJson').addEventListener('click', () => download('memoagent-monitoring-log.json', JSON.stringify(load(LS_LOG, []), null, 2), 'application/json'));
$('exportLogCsv').addEventListener('click', exportLogCsv);
$('clearLog').addEventListener('click', () => { save(LS_LOG, []); renderLog(); });

let autoTimer = null;
$('autoToggle').addEventListener('change', (e) => {
  clearInterval(autoTimer);
  if (e.target.checked) autoTimer = setInterval(recheckWatchlist, 5 * 60 * 1000);
});

loadTrending();
renderWatchlist();
renderLog();
