// Bisaat: every game of a champion, struck off as you study them.
import { Chessground } from '../vendor/chessground/chessground.js';
import { S, loadState, save, flush, studiedOf, notesOf } from './store.js';
import { derive, filterGames, tally, toPgn, movetext, displayName, TYPE_NAMES, makeBackup, mergeBackup } from './logic.js';
import { positions } from './replay.js';
import { isNative, copyText, pasteText, shareText, onBack } from './native.js';

const VERSION = '1.0.0';
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (n) => n.toLocaleString('en-US');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ICON = {
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  first: '<svg viewBox="0 0 24 24"><path d="M6 5v14M18 6l-8 6 8 6z"/></svg>',
  prev: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
  last: '<svg viewBox="0 0 24 24"><path d="M18 5v14M6 6l8 6-8 6z"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 5l12 7-12 7z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>',
  flip: '<svg viewBox="0 0 24 24"><path d="M7 4v16M7 4L3.5 7.5M7 4l3.5 3.5M17 20V4M17 20l-3.5-3.5M17 20l3.5-3.5"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  save: '<svg viewBox="0 0 24 24"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
  restore: '<svg viewBox="0 0 24 24"><path d="M12 20V9M7 14l5-5 5 5M5 4h14"/></svg>',
  people: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5M16 5.2a3 3 0 0 1 0 5.6M17.5 14.3c1.7.6 2.7 2.2 3 4.7"/></svg>',
  info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/></svg>',
};
const SORTS = { old: 'Oldest first', new: 'Newest first', short: 'Shortest first', long: 'Longest first' };
const BATCH = 140;

let players = [];
let P = null;          // { player, games } for the open player
let list = [];         // games after filters
let F = null;          // filters for the open player
let rendered = 0;

// ---------- layers (game view, sheets) close with the Android back button / browser back
const layers = [];
function pushLayer(close) { layers.push(close); history.pushState({ layer: layers.length }, ''); }
function popLayer() { if (layers.length) history.back(); }
window.addEventListener('popstate', () => { const close = layers.pop(); if (close) close(); });
onBack(() => { if (layers.length) { history.back(); return true; } return false; });

// ---------- boot
init().catch((e) => { $('#hero').innerHTML = `<p class="loading">Could not load the games: ${esc(e.message)}</p>`; console.error(e); });

async function init() {
  await loadState();
  players = await (await fetch('data/players.json')).json();
  const pid = players.some((p) => p.id === S.player) ? S.player : players[0].id;
  await openPlayer(pid);
  wire();
  if (!isNative() && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}

async function openPlayer(pid) {
  $('#hero').innerHTML = '<p class="loading">Setting up the board…</p>';
  const data = await (await fetch(`data/players/${pid}.json`)).json();
  data.games.forEach((g, i) => { g.i = i; g.x = derive(g, data.player.canonical); });
  P = data; S.player = pid;
  const u = S.ui[pid] || {};
  F = { q: u.q || '', status: u.status || 'all', out: new Set(u.out || []), side: new Set(u.side || []), type: new Set(u.type || []), sort: u.sort || 'old' };
  $('#q').value = F.q; $('#clearQ').hidden = !F.q;
  renderHero(); renderChips(); applyFilters(); save();
}

function saveFilters() {
  S.ui[P.player.id] = { q: F.q, status: F.status, out: [...F.out], side: [...F.side], type: [...F.type], sort: F.sort };
  save();
}

// ---------- hero
function renderHero() {
  const p = P.player, t = tally(P.games);
  const [y0, y1] = p.span.split('-').map(Number);
  $('#hero').innerHTML = `
    <button class="who" id="who" aria-label="Choose a player">
      <span class="kicker">Player</span>
      <h1>${esc(p.name)} <i>▾</i></h1>
    </button>
    <p class="sub">${esc(p.title)} · born ${p.born}<br>${y0} to ${y1}, from age ${y0 - p.born}</p>
    <div class="stats">
      <div><b>${num(P.games.length)}</b><span>games</span></div>
      <div class="w"><b>${num(t.W)}</b><span>won</span></div>
      <div class="d"><b>${num(t.D)}</b><span>drawn</span></div>
      <div class="l"><b>${num(t.L)}</b><span>lost</span></div>
    </div>
    <div class="progress"><div class="bar"><i id="pbar"></i></div><p id="ptext"></p></div>`;
  $('#who').onclick = playersSheet;
  updateProgress();
}

function updateProgress() {
  const st = studiedOf(P.player.id);
  const done = P.games.reduce((n, g) => n + (st[g.id] ? 1 : 0), 0);
  const pct = P.games.length ? (100 * done) / P.games.length : 0;
  $('#pbar').style.width = `${pct}%`;
  $('#ptext').innerHTML = `<span><b>${num(done)}</b> of ${num(P.games.length)} studied</span><span>${pct < 10 && pct > 0 ? pct.toFixed(1) : Math.round(pct)}%</span>`;
}

// ---------- filters
function renderChips() {
  const types = new Set(P.games.map((g) => g.t));
  const chip = (group, val, label, extra = '') => `<button class="chip${F[group].has(val) ? ' on' : ''}" data-g="${group}" data-v="${val}">${extra}${label}</button>`;
  const out = [
    chip('out', 'W', 'Won', '<i class="dot" style="background:var(--win)"></i>'),
    chip('out', 'D', 'Drawn', '<i class="dot" style="background:var(--draw)"></i>'),
    chip('out', 'L', 'Lost', '<i class="dot" style="background:var(--loss)"></i>'),
    '<i class="chip-sep"></i>',
    chip('side', 'w', 'As White', '<i class="sw w"></i>'),
    chip('side', 'b', 'As Black', '<i class="sw b"></i>'),
    '<i class="chip-sep"></i>',
    ...Object.entries(TYPE_NAMES).filter(([k]) => types.has(k)).map(([k, v]) => chip('type', k, v)),
  ];
  $('#chips').innerHTML = out.join('');
  for (const b of $('#status').children) b.classList.toggle('on', b.dataset.s === F.status);
  $('#sortBtn').textContent = SORTS[F.sort];
}

function applyFilters() {
  list = filterGames(P.games, F, studiedOf(P.player.id));
  const any = F.q || F.status !== 'all' || F.out.size || F.side.size || F.type.size;
  $('#resetF').hidden = !any;
  updateCount();
  rendered = 0;
  $('#games').innerHTML = '';
  $('#empty').hidden = list.length > 0;
  renderMore();
}

function updateCount() {
  const st = studiedOf(P.player.id);
  const done = list.reduce((n, g) => n + (st[g.id] ? 1 : 0), 0);
  $('#count').textContent = `${num(list.length)} game${list.length === 1 ? '' : 's'}${F.status === 'all' ? ` · ${num(done)} studied` : ''}`;
}

const chrono = () => F.sort === 'old' || F.sort === 'new';

function renderMore(upto = 0) {
  const end = Math.min(list.length, Math.max(rendered + BATCH, upto));
  if (rendered >= end) return;
  const st = studiedOf(P.player.id);
  let html = '';
  let prevY = rendered > 0 ? list[rendered - 1].y : null;
  for (let i = rendered; i < end; i++) {
    const g = list[i];
    if (chrono() && g.y !== prevY) { html += yearHeader(g.y); prevY = g.y; }
    html += row(g, !!st[g.id]);
  }
  $('#games').insertAdjacentHTML('beforeend', html);
  rendered = end;
}

function yearStats(y) {
  const st = studiedOf(P.player.id);
  let n = 0, d = 0;
  for (const g of list) if (g.y === y) { n++; if (st[g.id]) d++; }
  return { n, d };
}

function yearHeader(y) {
  const { n, d } = yearStats(y);
  const age = y && P.player.born ? `age ${y - P.player.born}` : '';
  return `<li class="yh" data-y="${y}"><b>${y || 'Undated'}</b><span>${age}</span><em>${d ? `${d}/` : ''}${n} game${n === 1 ? '' : 's'}</em></li>`;
}

function refreshYearHeader(y) {
  const h = $(`#games .yh[data-y="${y}"]`);
  if (!h) return;
  const { n, d } = yearStats(y);
  h.querySelector('em').textContent = `${d ? `${d}/` : ''}${n} game${n === 1 ? '' : 's'}`;
}

export function prettyDate(d) {
  const [y, m, day] = (d || '').split('.');
  if (!y || y.includes('?')) return '';
  const mi = parseInt(m, 10);
  if (!mi) return y;
  const di = parseInt(day, 10);
  return di ? `${di} ${MONTHS[mi - 1]} ${y}` : `${MONTHS[mi - 1]} ${y}`;
}

function row(g, done) {
  const x = g.x;
  const opening = g.op ? esc(g.op) : g.v ? 'Chess960 start' : '';
  const round = g.r && g.r !== '?' && g.r !== '-' ? ` · R${esc(g.r)}` : '';
  const type = g.t !== 'classical' ? `<span class="type">${TYPE_NAMES[g.t] || g.t}</span>` : '';
  return `<li class="g${done ? ' done' : ''}" data-id="${g.id}">
    <button class="tick" aria-label="${done ? 'Mark as not studied' : 'Mark as studied'}"><i>${ICON.check}</i></button>
    <div class="body">
      <div class="l1"><span class="opp">vs ${esc(displayName(x.opp))}</span><span class="res ${x.out}">${x.out === '?' ? '*' : x.out}</span></div>
      <div class="l2"><i class="side ${x.side}"></i>${x.side === 'w' ? 'White' : 'Black'} · ${x.moves} moves${g.eco ? ` · <span class="eco">${esc(g.eco)}</span>` : ''} ${opening}</div>
      <div class="l3">${esc(g.e)}${g.s && g.s !== '?' ? ` · ${esc(g.s)}` : ''} · ${prettyDate(g.d) || g.y}${round} ${type}</div>
    </div>
  </li>`;
}

// ---------- strike off
function setStudied(id, on, { fromGame = false } = {}) {
  const st = studiedOf(P.player.id);
  const was = !!st[id];
  if (on === was) return;
  if (on) st[id] = Date.now(); else delete st[id];
  save();
  const g = P.games.find((x) => x.id === id);
  const li = $(`#games .g[data-id="${id}"]`);
  const hide = (F.status === 'todo' && on) || (F.status === 'done' && !on);
  if (hide) {
    const idx = list.indexOf(g);
    if (idx >= 0) { list.splice(idx, 1); if (idx < rendered) rendered--; }
    if (li) {
      if (fromGame) li.remove();
      else { li.classList.add('leaving'); setTimeout(() => li.remove(), 260); }
    }
    $('#empty').hidden = list.length > 0;
  } else if (li) {
    li.classList.toggle('done', on);
    li.querySelector('.tick').setAttribute('aria-label', on ? 'Mark as not studied' : 'Mark as studied');
  }
  updateCount(); updateProgress(); if (g) refreshYearHeader(g.y);
  if (!fromGame) toast(on ? 'Struck off' : 'Back on your list', () => setStudiedRestore(id, was, g));
}

function setStudiedRestore(id, was, g) {
  const st = studiedOf(P.player.id);
  if (was) st[id] = Date.now(); else delete st[id];
  save();
  // simplest correct thing: rebuild the list, keep the scroll position
  const y = window.scrollY; const n = rendered;
  applyFilters(); renderMore(n); window.scrollTo(0, y);
  updateProgress();
}

// ---------- wiring
function wire() {
  let qTimer = 0;
  $('#q').addEventListener('input', (e) => {
    clearTimeout(qTimer);
    $('#clearQ').hidden = !e.target.value;
    qTimer = setTimeout(() => { F.q = e.target.value.trim(); saveFilters(); applyFilters(); }, 160);
  });
  $('#clearQ').onclick = () => { $('#q').value = ''; $('#clearQ').hidden = true; F.q = ''; saveFilters(); applyFilters(); };
  $('#status').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    F.status = b.dataset.s; saveFilters(); renderChips(); applyFilters();
  });
  $('#chips').addEventListener('click', (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    const set = F[b.dataset.g]; const v = b.dataset.v;
    if (set.has(v)) set.delete(v); else set.add(v);
    b.classList.toggle('on', set.has(v)); saveFilters(); applyFilters();
  });
  $('#resetF').onclick = () => {
    F.q = ''; F.status = 'all'; F.out.clear(); F.side.clear(); F.type.clear();
    $('#q').value = ''; $('#clearQ').hidden = true; saveFilters(); renderChips(); applyFilters();
  };
  $('#sortBtn').onclick = sortSheet;
  $('#yearsTop').onclick = yearsSheet;
  $('#menuBtn').onclick = menuSheet;
  $('#games').addEventListener('click', (e) => {
    const li = e.target.closest('.g'); if (!li) return;
    if (e.target.closest('.tick')) setStudied(li.dataset.id, !studiedOf(P.player.id)[li.dataset.id]);
    else openGame(li.dataset.id);
  });
  new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) renderMore(); }, { rootMargin: '1200px' }).observe($('#more'));
  $('#toTop').onclick = () => $('#filters').scrollIntoView({ behavior: 'smooth' });
  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return; ticking = true;
    requestAnimationFrame(() => { ticking = false; onScroll(); });
  }, { passive: true });
}

function onScroll() {
  const past = $('#games').getBoundingClientRect().top < 0;
  $('#toTop').hidden = !past || !$('#game').hidden;
  const cur = $('#curYear');
  if (!past || !chrono()) { cur.classList.remove('on'); return; }
  // the last year header that has scrolled under the top bar
  const top = $('.top').getBoundingClientRect().bottom + 2;
  let y = '';
  for (const h of document.querySelectorAll('#games .yh')) { if (h.getBoundingClientRect().top <= top) y = h.dataset.y; else break; }
  cur.textContent = y ? `${y} · age ${y - P.player.born}` : '';
  cur.classList.toggle('on', !!y);
}

// ---------- sheets
function sheet(html, onOpen) {
  const el = $('#sheet'), card = el.querySelector('.sheet-card');
  card.innerHTML = `<div class="grab"></div>${html}`;
  el.hidden = false;
  card.scrollTop = 0;
  pushLayer(() => { el.hidden = true; card.innerHTML = ''; });
  el.querySelector('.sheet-bg').onclick = popLayer;
  if (onOpen) onOpen(card);
}
const closeSheet = () => { if (!$('#sheet').hidden) popLayer(); };

function sortSheet() {
  sheet(`<h2>Sort</h2><div class="sortlist">${Object.entries(SORTS).map(([k, v]) => `<button data-k="${k}" class="${F.sort === k ? 'on' : ''}">${v}${F.sort === k ? ' ✓' : ''}</button>`).join('')}</div>`, (c) => {
    c.querySelector('.sortlist').onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      F.sort = b.dataset.k; saveFilters(); renderChips(); applyFilters(); closeSheet();
    };
  });
}

function yearsSheet() {
  const st = studiedOf(P.player.id);
  const all = new Map();
  for (const g of P.games) { const a = all.get(g.y) || { n: 0, d: 0, inList: 0 }; a.n++; if (st[g.id]) a.d++; all.set(g.y, a); }
  for (const g of list) all.get(g.y).inList++;
  const tiles = [...all.entries()].sort((a, b) => a[0] - b[0]).map(([y, a]) => `
    <button class="yr${a.inList ? '' : ' none'}${a.d === a.n ? ' full' : ''}" data-y="${y}" ${a.inList ? '' : 'disabled'}>
      <b>${y || '?'}</b><small>age ${y - P.player.born} · ${a.n}</small>
      <div class="mini"><i style="width:${(100 * a.d) / a.n}%"></i></div>
    </button>`).join('');
  sheet(`<h2>Jump to a year</h2><p>From his first recorded games to now. The number is how many games that year; the bar is how many you have studied.${list.length < P.games.length ? ' Greyed years have no games under your current filters.' : ''}</p><div class="years">${tiles}</div>`, (c) => {
    c.querySelector('.years').onclick = (e) => {
      const b = e.target.closest('.yr'); if (!b || b.disabled) return;
      const y = +b.dataset.y;
      closeSheet();
      setTimeout(() => jumpToYear(y), 60);
    };
  });
}

function jumpToYear(y) {
  if (!chrono()) { F.sort = 'old'; saveFilters(); renderChips(); applyFilters(); }
  const idx = list.findIndex((g) => g.y === y);
  if (idx < 0) return;
  renderMore(idx + BATCH);
  const h = $(`#games .yh[data-y="${y}"]`);
  if (h) {
    const top = h.getBoundingClientRect().top + window.scrollY - $('.top').offsetHeight + 1;
    window.scrollTo({ top, behavior: 'instant' in document.documentElement.style ? 'instant' : 'auto' });
  }
}

function playersSheet() {
  const st = S.studied;
  sheet(`<h2>Players</h2><p>Every recorded game of each player, oldest first.</p>
    <div class="plist">${players.map((p) => {
      const d = Object.keys(st[p.id] || {}).length;
      return `<button data-id="${p.id}" class="${p.id === P.player.id ? 'on' : ''}"><b>${esc(p.name)}</b><small>${esc(p.title)} · ${num(p.games)} games · ${p.span.replace('-', ' to ')} · ${num(d)} studied</small></button>`;
    }).join('')}</div>
    <p class="small">More players will come in later versions. Your struck-off games are kept per player.</p>`, (c) => {
    c.querySelector('.plist').onclick = async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      closeSheet();
      if (b.dataset.id !== P.player.id) { await openPlayer(b.dataset.id); window.scrollTo(0, 0); }
    };
  });
}

function menuSheet() {
  const p = P.player;
  sheet(`<h2>Bisaat</h2><p>Version ${VERSION}</p>
    <div class="menu">
      <button data-a="backup">${ICON.save}<span>Back up my progress<small>Copy or share a code with your struck-off games and notes</small></span></button>
      <button data-a="restore">${ICON.restore}<span>Restore from a backup<small>Paste a code or pick a backup file</small></span></button>
      <button data-a="players">${ICON.people}<span>Players<small>${players.length} so far</small></span></button>
      <button data-a="about">${ICON.info}<span>About the games<small>Where the ${num(p.games)} games come from</small></span></button>
      <button data-a="reset" class="danger">${ICON.trash}<span>Un-strike every ${esc(p.short)} game<small>Start over for this player</small></span></button>
    </div>`, (c) => {
    c.querySelector('.menu').onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const a = b.dataset.a;
      closeSheet();
      setTimeout(() => ({ backup: backupSheet, restore: restoreSheet, players: playersSheet, about: aboutSheet, reset: resetSheet })[a](), 60);
    };
  });
}

function backupSheet() {
  flush();
  const code = makeBackup(S);
  const n = Object.values(S.studied).reduce((a, o) => a + Object.keys(o).length, 0);
  sheet(`<h2>Back up</h2><p>${num(n)} struck-off game${n === 1 ? '' : 's'}. Keep this code somewhere safe (a note, a chat with yourself). Restoring it on any phone brings your progress back. It does not replace what is there, it adds to it.</p>
    <textarea class="code" readonly>${esc(code)}</textarea>
    <div class="row"><button class="btn main" id="bCopy">Copy code</button><button class="btn" id="bShare">Share</button></div>`, (c) => {
    c.querySelector('#bCopy').onclick = async () => toast((await copyText(code)) ? 'Backup copied' : 'Could not copy. Select the text and copy it.');
    c.querySelector('#bShare').onclick = async () => { if (!(await shareText('Bisaat backup', code))) toast('Sharing is not available here. Use Copy.'); };
  });
}

function restoreSheet() {
  sheet(`<h2>Restore</h2><p>Paste a backup code, or pick a backup file. Games struck off in the backup are added to the ones struck off here.</p>
    <textarea class="code" id="rText" placeholder='{"app":"bisaat", ...}'></textarea>
    <div class="row"><button class="btn" id="rPaste">Paste</button><label class="btn">Pick a file<input type="file" id="rFile" accept=".json,.txt,application/json,text/plain"></label><button class="btn main" id="rGo">Restore</button></div>`, (c) => {
    c.querySelector('#rPaste').onclick = async () => { const t = await pasteText(); if (t) c.querySelector('#rText').value = t; else toast('Nothing to paste. Long-press the box and paste.'); };
    c.querySelector('#rFile').onchange = async (e) => { const f = e.target.files[0]; if (f) c.querySelector('#rText').value = await f.text(); };
    c.querySelector('#rGo').onclick = () => {
      try {
        const added = mergeBackup(S, c.querySelector('#rText').value);
        flush(); closeSheet(); applyFilters(); updateProgress();
        toast(`Restored. ${num(added)} game${added === 1 ? '' : 's'} added.`);
      } catch (err) { toast(err.message); }
    };
  });
}

function aboutSheet() {
  const p = P.player;
  const srcs = p.sources.map((s) => `<li><b>${esc(s.label)}</b>: ${num(s.games)} games${s.url ? ` (<a href="${esc(s.url)}" target="_blank" rel="noopener">source</a>)` : ''}</li>`).join('');
  sheet(`<h2>About the games</h2>
    <p>${num(p.games)} games of ${esc(p.name)}, ${p.span.replace('-', ' to ')}, ordered from his earliest recorded game to his latest.</p>
    <ul class="srcs">${srcs}</ul>
    <p>Every game was replayed move by move when the list was built. Games whose moves were not legal, or whose Chess960 start position was missing, were left out rather than guessed. Simuls, blitz, rapid, exhibition and computer games are included and marked. The type (Classical, Rapid, Blitz, Simul and so on) is read from the event name, so a few may be marked wrong.</p>
    <p>"Won", "Drawn" and "Lost" are always from ${esc(p.short)}'s side. Moves means full moves.</p>
    <p class="small">Board: chessground (GPL-3.0). Opening names: lichess-org/chess-openings (CC0). Bisaat is free software under GPL-3.0.</p>`);
}

function resetSheet() {
  const p = P.player;
  const n = Object.keys(studiedOf(p.id)).length;
  sheet(`<h2>Start over?</h2><p>This un-strikes all ${num(n)} ${esc(p.short)} games you marked as studied. Your notes stay. Back up first if you might want them back.</p>
    <div class="row"><button class="btn" id="xNo">Keep them</button><button class="btn danger" id="xYes">Un-strike all</button></div>`, (c) => {
    c.querySelector('#xNo').onclick = closeSheet;
    c.querySelector('#xYes').onclick = () => { S.studied[p.id] = {}; flush(); closeSheet(); applyFilters(); updateProgress(); toast('Every game is back on your list'); };
  });
}

// ---------- toast
let toastTimer = 0;
function toast(msg, undo) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button>Undo</button>' : ''}`;
  if (undo) t.querySelector('button').onclick = () => { t.classList.remove('on'); undo(); };
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), undo ? 3600 : 2400);
}

// ---------- game view
const G = { game: null, pos: [], ply: 0, cg: null, timer: 0, orientation: 'white', order: [] };

function openGame(id) {
  const wasOpen = !$('#game').hidden;
  G.order = list.length ? list : P.games;
  showGame(id);
  if (!wasOpen) pushLayer(closeGame);
}

function closeGame() {
  stopPlay();
  if (G.cg) { G.cg.destroy(); G.cg = null; }
  $('#game').hidden = true; $('#game').innerHTML = '';
  document.body.style.overflow = '';
  // bring the row you were on into view and flash it
  const li = G.game && $(`#games .g[data-id="${G.game.id}"]`);
  if (li) {
    const r = li.getBoundingClientRect();
    if (r.top < 60 || r.bottom > innerHeight) li.scrollIntoView({ block: 'center' });
    li.classList.add('flash'); setTimeout(() => li.classList.remove('flash'), 900);
  }
  onScroll();
}

function showGame(id) {
  stopPlay();
  const g = P.games.find((x) => x.id === id);
  if (!g) return;
  G.game = g; G.pos = positions(g); G.ply = 0;
  G.orientation = g.x.side === 'w' ? 'white' : 'black';
  const el = $('#game');
  const me = P.player.canonical;
  const st = studiedOf(P.player.id);
  const done = !!st[g.id];
  const score = g.res === '1/2-1/2' ? '½ – ½' : g.res === '1-0' ? '1 – 0' : g.res === '0-1' ? '0 – 1' : '*';
  const elo = (e) => (e ? ` · ${esc(e)}` : '');
  const idx = G.order.indexOf(g);
  const san = g.san.split(' ');
  let mv = '', n = 1, black = g.fen ? g.fen.split(' ')[1] === 'b' : false;
  if (g.fen) n = +g.fen.split(' ')[5] || 1;
  san.forEach((m, i) => {
    if (!black) mv += `<span class="mn">${n}.</span>`;
    else if (i === 0) mv += `<span class="mn">${n}…</span>`;
    mv += `<button class="mv" data-i="${i + 1}">${esc(m)}</button> `;
    if (black) n++;
    black = !black;
  });
  mv += `<span class="endres">${esc(g.res)}</span>`;
  const lichess = g.fen ? '' : `<a class="sm" href="https://lichess.org/analysis/pgn/${encodeURIComponent(movetext(g))}" target="_blank" rel="noopener">Lichess ↗</a>`;
  const pgn = toPgn(g);
  el.innerHTML = `
    <header class="gbar">
      <button class="icon" id="gBack" aria-label="Back">${ICON.back}</button>
      <div class="gt"><b>vs ${esc(displayName(g.x.opp))}</b><span>${esc(g.e)} · ${g.y}</span></div>
      <button class="sbtn${done ? ' on' : ''}" id="gDone">${ICON.check}<span>${done ? 'Studied' : 'Mark studied'}</span></button>
    </header>
    <div class="gscroll" id="gScroll"><div class="gin">
      <div class="head">
        <div class="players">
          <div class="pl"><span class="sd"><i class="side w"></i>White${elo(g.we)}</span><span class="nm${g.w === me ? ' me' : ''}">${esc(displayName(g.w))}</span></div>
          <div class="score">${score}</div>
          <div class="pl bk"><span class="sd">Black${elo(g.be)}<i class="side b"></i></span><span class="nm${g.b === me ? ' me' : ''}">${esc(displayName(g.b))}</span></div>
        </div>
        <div class="ginfo">
          ${g.op ? `<span class="op">${g.eco ? `<span class="eco">${esc(g.eco)}</span> ` : ''}${esc(g.op)}</span>` : g.v ? '<span class="op">Chess960 (random start position)</span>' : ''}
          <span>${esc(g.e)}</span>${g.s && g.s !== '?' ? `<span>${esc(g.s)}</span>` : ''}<span>${prettyDate(g.d) || g.y}</span>
          ${g.r && g.r !== '?' && g.r !== '-' ? `<span>Round ${esc(g.r)}</span>` : ''}<span>${TYPE_NAMES[g.t]}</span>
          <span>${g.x.moves} moves · ${g.x.out === 'W' ? 'won' : g.x.out === 'L' ? 'lost' : g.x.out === 'D' ? 'drawn' : 'unfinished'} as ${g.x.side === 'w' ? 'White' : 'Black'}</span>
        </div>
      </div>
      <div class="left">
        <div class="boardwrap"><div class="board" id="board"></div></div>
        <div class="ctrl">
          <button id="cFirst" aria-label="Start">${ICON.first}</button>
          <button id="cPrev" aria-label="Previous move">${ICON.prev}</button>
          <button id="cPlay" aria-label="Play">${ICON.play}</button>
          <button id="cNext" aria-label="Next move">${ICON.next}</button>
          <button id="cLast" aria-label="End">${ICON.last}</button>
          <button id="cFlip" aria-label="Flip board">${ICON.flip}</button>
        </div>
        <div class="plyinfo" id="plyInfo"></div>
      </div>
      <div class="right">
        <div class="moves" id="moves">${mv}</div>
        <div class="card">
          <div class="card-h"><b>PGN</b><button class="sm" id="pCopy">Copy</button><button class="sm" id="pShare">Share</button>${lichess}</div>
          <pre class="pgn" id="pgnText">${esc(pgn)}</pre>
          <button class="link pgnmore" id="pMore">Show full PGN</button>
        </div>
        <div class="card">
          <div class="card-h"><b>My notes</b></div>
          <textarea class="note" id="note" placeholder="What did you take from this game?">${esc(notesOf(P.player.id)[g.id] || '')}</textarea>
        </div>
      </div>
    </div></div>
    <footer class="gfoot">
      <button id="gPrevG" ${idx <= 0 ? 'disabled' : ''}>‹ Previous</button>
      <button id="gDoneNext" class="main">${done ? 'Next game ›' : 'Studied · next ›'}</button>
      <button id="gNextG" ${idx < 0 || idx >= G.order.length - 1 ? 'disabled' : ''}>Next ›</button>
    </footer>`;
  el.hidden = false;
  document.body.style.overflow = 'hidden';
  $('#toTop').hidden = true;

  const board = $('#board');
  G.cg = Chessground(board, {
    viewOnly: true, coordinates: true, orientation: G.orientation, fen: G.pos[0].fen, turnColor: G.pos[0].turn,
    animation: { enabled: true, duration: 170 }, highlight: { lastMove: true, check: true },
    drawable: { enabled: false, visible: false }, disableContextMenu: true,
  });
  // tap the right half of the board for the next move, the left half to go back; swipe works too
  let sx = 0, sy = 0, st0 = 0;
  board.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; st0 = Date.now(); });
  board.addEventListener('pointerup', (e) => {
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) { step(dx < 0 ? 1 : -1); return; }
    if (Math.abs(dx) < 10 && Math.abs(dy) < 10 && Date.now() - st0 < 500) {
      const r = board.getBoundingClientRect();
      step(e.clientX - r.left > r.width / 2 ? 1 : -1);
    }
  });
  $('#gBack').onclick = popLayer;
  $('#cFirst').onclick = () => goto(0);
  $('#cPrev').onclick = () => step(-1);
  $('#cNext').onclick = () => step(1);
  $('#cLast').onclick = () => goto(G.pos.length - 1);
  $('#cPlay').onclick = togglePlay;
  $('#cFlip').onclick = () => { G.orientation = G.orientation === 'white' ? 'black' : 'white'; G.cg.set({ orientation: G.orientation }); };
  $('#moves').onclick = (e) => { const b = e.target.closest('.mv'); if (b) { stopPlay(); goto(+b.dataset.i); } };
  $('#pCopy').onclick = async () => toast((await copyText(pgn)) ? 'PGN copied' : 'Could not copy. Long-press the PGN to select it.');
  $('#pShare').onclick = async () => { if (!(await shareText(`${g.w} vs ${g.b}, ${g.e} ${g.y}`, pgn))) toast('Sharing is not available here. Use Copy.'); };
  $('#pMore').onclick = (e) => { const p = $('#pgnText'); p.classList.toggle('open'); e.target.textContent = p.classList.contains('open') ? 'Show less' : 'Show full PGN'; };
  $('#note').addEventListener('input', (e) => {
    const notes = notesOf(P.player.id);
    if (e.target.value.trim()) notes[g.id] = e.target.value; else delete notes[g.id];
    save();
  });
  $('#gDone').onclick = () => { const on = !studiedOf(P.player.id)[g.id]; setStudied(g.id, on, { fromGame: true }); markGameButtons(on); toast(on ? 'Struck off' : 'Back on your list'); };
  $('#gDoneNext').onclick = () => {
    const nextG = neighbour(1);
    if (!studiedOf(P.player.id)[g.id]) setStudied(g.id, true, { fromGame: true });
    if (nextG) showGame(nextG.id);
    else { markGameButtons(true); toast('That was the last game in this list'); }
  };
  $('#gPrevG').onclick = () => { const p = neighbour(-1); if (p) showGame(p.id); };
  $('#gNextG').onclick = () => { const p = neighbour(1); if (p) showGame(p.id); };
  $('#gScroll').scrollTop = 0;
  goto(0);
}

function neighbour(d) {
  const i = G.order.indexOf(G.game);
  return i < 0 ? null : G.order[i + d] || null;
}

function markGameButtons(on) {
  const b = $('#gDone'); if (!b) return;
  b.classList.toggle('on', on);
  b.querySelector('span').textContent = on ? 'Studied' : 'Mark studied';
  $('#gDoneNext').textContent = on ? 'Next game ›' : 'Studied · next ›';
}

function goto(ply) {
  ply = Math.max(0, Math.min(G.pos.length - 1, ply));
  G.ply = ply;
  const p = G.pos[ply];
  G.cg.set({ fen: p.fen, lastMove: p.last, turnColor: p.turn, check: p.check ? p.turn : false });
  const prev = $('#moves .mv.cur'); if (prev) prev.classList.remove('cur');
  const cur = ply ? $(`#moves .mv[data-i="${ply}"]`) : null;
  if (cur) {
    cur.classList.add('cur');
    const box = $('#moves'), r = cur.getBoundingClientRect(), br = box.getBoundingClientRect();
    if (r.top < br.top || r.bottom > br.bottom) box.scrollTop += r.top - br.top - box.clientHeight / 2 + r.height;
  } else $('#moves').scrollTop = 0;
  const total = G.pos.length - 1;
  const moveNo = Math.ceil(ply / 2);
  $('#plyInfo').textContent = ply === 0 ? `Start position · ${G.game.x.moves} moves · tap the board's right half to step` : ply === total ? `Final position · ${G.game.res}` : `Move ${moveNo} of ${G.game.x.moves}`;
}

function step(d) { stopPlay(); goto(G.ply + d); }
function togglePlay() { if (G.timer) stopPlay(); else startPlay(); }
function startPlay() {
  if (G.ply >= G.pos.length - 1) goto(0);
  $('#cPlay').innerHTML = ICON.pause; $('#cPlay').classList.add('on');
  G.timer = setInterval(() => { if (G.ply >= G.pos.length - 1) stopPlay(); else goto(G.ply + 1); }, 900);
}
function stopPlay() {
  clearInterval(G.timer); G.timer = 0;
  const b = $('#cPlay'); if (b) { b.innerHTML = ICON.play; b.classList.remove('on'); }
}

window.addEventListener('resize', () => { if (G.cg) G.cg.redrawAll(); });
document.addEventListener('keydown', (e) => {
  if ($('#game').hidden || e.target.matches('input, textarea')) { if (e.key === 'Escape' && layers.length) popLayer(); return; }
  if (e.key === 'ArrowRight') step(1);
  else if (e.key === 'ArrowLeft') step(-1);
  else if (e.key === 'Home') goto(0);
  else if (e.key === 'End') goto(G.pos.length - 1);
  else if (e.key === ' ') { e.preventDefault(); togglePlay(); }
  else if (e.key === 'Escape') popLayer();
});

// handle for tests
window.__bisaat = { get P() { return P; }, get list() { return list; }, S, G, open: openGame };
