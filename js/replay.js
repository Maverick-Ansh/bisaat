// Board positions from the stored moves, without a chess engine.
// Moves are stored as from-square to-square ("e2e4", "e7e8q"). Castling is stored as the king
// taking its own rook ("e1h1"), which is how Chess960 writes it and also works for normal chess.
export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const FILES = 'abcdefgh';

export function parsePlacement(fen) {
  const b = {};
  fen.split(' ')[0].split('/').forEach((row, i) => {
    let f = 0;
    for (const ch of row) {
      if (ch >= '1' && ch <= '8') f += +ch;
      else { b[FILES[f] + (8 - i)] = ch; f++; }
    }
  });
  return b;
}

export function placement(b) {
  const rows = [];
  for (let r = 8; r >= 1; r--) {
    let s = '', empty = 0;
    for (let f = 0; f < 8; f++) {
      const p = b[FILES[f] + r];
      if (p) { if (empty) { s += empty; empty = 0; } s += p; } else empty++;
    }
    rows.push(empty ? s + empty : s);
  }
  return rows.join('/');
}

// Apply one move to the board map (mutates it). Returns the two squares to highlight.
export function applyUci(b, uci) {
  const from = uci.slice(0, 2), to = uci.slice(2, 4), promo = uci[4];
  const p = b[from];
  if (!p) throw new Error(`no piece on ${from} for ${uci}`);
  const white = p === p.toUpperCase();
  const t = b[to];
  if ((p === 'K' || p === 'k') && t === (white ? 'R' : 'r')) {
    const rank = from[1];
    const kingside = FILES.indexOf(to[0]) > FILES.indexOf(from[0]);
    delete b[from]; delete b[to];
    b[(kingside ? 'g' : 'c') + rank] = p;
    b[(kingside ? 'f' : 'd') + rank] = t;
    return [from, (kingside ? 'g' : 'c') + rank];
  }
  if ((p === 'P' || p === 'p') && from[0] !== to[0] && !t) delete b[to[0] + from[1]]; // en passant
  delete b[from];
  b[to] = promo ? (white ? promo.toUpperCase() : promo.toLowerCase()) : p;
  return [from, to];
}

// Every position of a game: index 0 is the start, index i is after move i.
export function positions(game) {
  const startFen = game.fen || START;
  const b = parsePlacement(startFen);
  let turn = startFen.split(' ')[1] === 'b' ? 'black' : 'white';
  const san = game.san ? game.san.split(' ') : [];
  const out = [{ fen: placement(b), last: undefined, turn, check: false }];
  (game.uci ? game.uci.split(' ') : []).forEach((u, i) => {
    const last = applyUci(b, u);
    turn = turn === 'white' ? 'black' : 'white';
    out.push({ fen: placement(b), last, turn, check: /[+#]$/.test(san[i] || '') });
  });
  return out;
}
