// Pure helpers (no DOM), shared by the app and the tests.

// The champion's side, result from his point of view, and move count.
export function derive(g, canonical) {
  const side = g.w === canonical ? 'w' : 'b';
  const opp = side === 'w' ? g.b : g.w;
  const plies = g.uci ? g.uci.split(' ').length : 0;
  const startBlack = g.fen ? g.fen.split(' ')[1] === 'b' : false;
  const moves = Math.ceil((plies + (startBlack ? 1 : 0)) / 2);
  let out = '?';
  if (g.res === '1/2-1/2') out = 'D';
  else if (g.res === '1-0') out = side === 'w' ? 'W' : 'L';
  else if (g.res === '0-1') out = side === 'b' ? 'W' : 'L';
  const hay = [opp, g.e, g.s, g.op || '', g.eco || '', g.d, g.v ? 'chess960 960' : '', TYPE_NAMES[g.t] || ''].join(' | ').toLowerCase();
  return { side, opp, plies, moves, out, hay };
}

export const TYPE_NAMES = {
  classical: 'Classical', rapid: 'Rapid', blitz: 'Blitz', simul: 'Simul',
  computer: 'vs Computer', '960': 'Chess960', online: 'Online',
};

// Filters: { q, status: 'all'|'todo'|'done', out: Set('W','D','L'), side: Set('w','b'), type: Set(...), sort }
// Inside one group the chips are OR, across groups they are AND. An empty group does not filter.
export function filterGames(games, f, studied) {
  const words = (f.q || '').toLowerCase().split(/\s+/).filter(Boolean);
  const list = games.filter((g) => {
    const done = !!studied[g.id];
    if (f.status === 'todo' && done) return false;
    if (f.status === 'done' && !done) return false;
    if (f.out && f.out.size && !f.out.has(g.x.out)) return false;
    if (f.side && f.side.size && !f.side.has(g.x.side)) return false;
    if (f.type && f.type.size && !f.type.has(g.t)) return false;
    for (const w of words) if (!g.x.hay.includes(w)) return false;
    return true;
  });
  if (f.sort === 'new') list.reverse();
  else if (f.sort === 'short') list.sort((a, b) => a.x.plies - b.x.plies || a.i - b.i);
  else if (f.sort === 'long') list.sort((a, b) => b.x.plies - a.x.plies || a.i - b.i);
  return list;
}

export function tally(games) {
  const t = { W: 0, D: 0, L: 0, '?': 0 };
  for (const g of games) t[g.x.out]++;
  return t;
}

// A standard PGN for one game.
export function toPgn(g) {
  const tags = [
    ['Event', g.e], ['Site', g.s], ['Date', g.d], ['Round', g.r || '?'],
    ['White', g.w], ['Black', g.b], ['Result', g.res],
  ];
  if (g.we) tags.push(['WhiteElo', g.we]);
  if (g.be) tags.push(['BlackElo', g.be]);
  if (g.eco) tags.push(['ECO', g.eco]);
  if (g.op) tags.push(['Opening', g.op]);
  if (g.fen) { if (g.v === '960') tags.push(['Variant', 'Chess960']); tags.push(['SetUp', '1'], ['FEN', g.fen]); }
  const head = tags.map(([k, v]) => `[${k} "${String(v ?? '?').replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"]`).join('\n');
  return `${head}\n\n${wrap(movetext(g) + ' ' + g.res)}\n`;
}

export function movetext(g) {
  const san = g.san ? g.san.split(' ') : [];
  let n = 1, black = false;
  if (g.fen) { const p = g.fen.split(' '); black = p[1] === 'b'; n = +p[5] || 1; }
  const parts = [];
  san.forEach((m, i) => {
    if (!black) parts.push(`${n}. ${m}`);
    else { parts.push(i === 0 ? `${n}... ${m}` : m); n++; }
    black = !black;
  });
  return parts.join(' ');
}

function wrap(text, width = 80) {
  const out = []; let line = '';
  for (const w of text.split(' ')) {
    if (line && (line + ' ' + w).length > width) { out.push(line); line = w; } else line = line ? line + ' ' + w : w;
  }
  if (line) out.push(line);
  return out.join('\n');
}

// "Kasparov, Garry" -> "Garry Kasparov"; computers and teams stay as written.
export function displayName(n) {
  if (!n || n.includes(':') || n.includes('(')) return n;
  const i = n.indexOf(',');
  return i < 0 ? n : `${n.slice(i + 1).trim()} ${n.slice(0, i).trim()}`.trim();
}

// Backup format: one JSON object, merged on restore (a game stays struck if either side has it).
export function makeBackup(state) {
  return JSON.stringify({ app: 'bisaat', v: 1, at: new Date().toISOString(), studied: state.studied, notes: state.notes });
}

export function mergeBackup(state, text) {
  let d;
  try { d = JSON.parse(text.trim()); } catch { throw new Error('That is not a Bisaat backup (could not read it).'); }
  if (!d || d.app !== 'bisaat' || typeof d.studied !== 'object') throw new Error('That is not a Bisaat backup.');
  let added = 0;
  for (const [pid, ids] of Object.entries(d.studied || {})) {
    state.studied[pid] = state.studied[pid] || {};
    for (const [id, ts] of Object.entries(ids)) if (!state.studied[pid][id]) { state.studied[pid][id] = ts; added++; }
  }
  for (const [pid, notes] of Object.entries(d.notes || {})) {
    state.notes[pid] = state.notes[pid] || {};
    for (const [id, text] of Object.entries(notes)) if (text && !state.notes[pid][id]) state.notes[pid][id] = text;
  }
  return added;
}
