import assert from 'node:assert/strict';
import { derive, filterGames, toPgn, movetext, displayName, makeBackup, mergeBackup } from '../js/logic.js';
import { positions, START } from '../js/replay.js';

const me = 'Kasparov, Garry';
const mk = (o) => { const g = { id: o.id, d: '1985.11.09', y: 1985, e: 'World Championship', s: 'Moscow', r: '16', w: me, b: 'Karpov, Anatoly', res: '1-0', t: 'classical', san: 'e4 e5', uci: 'e2e4 e7e5', ...o }; g.x = derive(g, me); return g; };

// results from the champion's side
assert.equal(mk({ id: 'a', res: '1-0' }).x.out, 'W');
assert.equal(mk({ id: 'a', res: '0-1' }).x.out, 'L');
assert.equal(mk({ id: 'a', res: '0-1', w: 'Karpov, Anatoly', b: me }).x.out, 'W');
assert.equal(mk({ id: 'a', res: '1/2-1/2' }).x.out, 'D');
assert.equal(mk({ id: 'a', san: 'e4 e5 Nf3', uci: 'e2e4 e7e5 g1f3' }).x.moves, 2);
assert.equal(mk({ id: 'a' }).x.opp, 'Karpov, Anatoly');

// filters: OR inside a group, AND across groups, words all must match
const games = [
  mk({ id: '1', res: '1-0' }), mk({ id: '2', res: '0-1', e: 'Linares', y: 1994 }), mk({ id: '3', res: '1/2-1/2', w: 'Karpov, Anatoly', b: me, t: 'blitz' }),
];
games.forEach((g, i) => { g.i = i; });
const ids = (f, st = {}) => filterGames(games, { status: 'all', out: new Set(), side: new Set(), type: new Set(), sort: 'old', ...f }, st).map((g) => g.id).join(',');
assert.equal(ids({}), '1,2,3');
assert.equal(ids({ out: new Set(['W', 'D']) }), '1,3');
assert.equal(ids({ out: new Set(['W', 'D']), side: new Set(['w']) }), '1');
assert.equal(ids({ type: new Set(['blitz']) }), '3');
assert.equal(ids({ q: 'karpov linares' }), '2');
assert.equal(ids({ status: 'todo' }, { 2: 1 }), '1,3');
assert.equal(ids({ status: 'done' }, { 2: 1 }), '2');
assert.equal(ids({ sort: 'new' }), '3,2,1');

// PGN text
const g = mk({ id: 'p', san: 'e4 c5 Nf3 d6', uci: 'e2e4 c7c5 g1f3 d7d6', res: '1/2-1/2', eco: 'B50' });
assert.equal(movetext(g), '1. e4 c5 2. Nf3 d6');
const pgn = toPgn(g);
assert.match(pgn, /^\[Event "World Championship"\]/);
assert.match(pgn, /\[ECO "B50"\]/);
assert.ok(pgn.trim().endsWith('1. e4 c5 2. Nf3 d6 1/2-1/2'));
assert.equal(movetext(mk({ id: 'q', fen: '8/8/8/8/8/8/8/K6k b - - 0 40', san: 'Kg2 Kb2', uci: 'h1g2 a1b2' })), '40... Kg2 41. Kb2');
assert.match(toPgn(mk({ id: 'r', e: 'He said "hi"' })), /\[Event "He said \\"hi\\""\]/);

// names
assert.equal(displayName('Karpov, Anatoly'), 'Anatoly Karpov');
assert.equal(displayName('Deep Blue (computer)'), 'Deep Blue (computer)');
assert.equal(displayName('Short, Nigel:Vujatovic, Rajko'), 'Short, Nigel:Vujatovic, Rajko');

// replay: castling both ways, en passant, promotion, Chess960 castling
const fenAfter = (uci, fen) => positions({ uci, san: uci.split(' ').map(() => 'x').join(' '), fen }).at(-1).fen;
assert.equal(fenAfter('e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 e1h1'), 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQ1RK1');
assert.equal(fenAfter('d2d4 d7d5 b1c3 b8c6 c1f4 c8f5 d1d2 d8d7 e1a1'), 'r3kbnr/pppqpppp/2n5/3p1b2/3P1B2/2N5/PPPQPPPP/2KR1BNR');
assert.equal(fenAfter('e2e4 a7a6 e4e5 d7d5 e5d6'), 'rnbqkbnr/1pp1pppp/p2P4/8/8/8/PPPP1PPP/RNBQKBNR');
assert.equal(fenAfter('a7a8q', '8/P7/8/8/8/8/8/K6k w - - 0 1'), 'Q7/8/8/8/8/8/8/K6k');
// 960: king b1, rook a1 queenside, rook h1 kingside; castle king side = b1h1 -> king g1 rook f1
assert.equal(fenAfter('b1h1', 'rk5r/8/8/8/8/8/8/RK5R w KQkq - 0 1'), 'rk5r/8/8/8/8/8/8/R4RK1');
assert.equal(fenAfter('b1a1', 'rk5r/8/8/8/8/8/8/RK5R w KQkq - 0 1'), 'rk5r/8/8/8/8/8/8/2KR3R');
assert.equal(positions({ uci: '', san: '' })[0].fen, START.split(' ')[0]);

// backup merge adds, never removes
const st = { studied: { kasparov: { a: 1 } }, notes: { kasparov: { a: 'mine' } } };
const code = makeBackup({ studied: { kasparov: { a: 5, b: 6 } }, notes: { kasparov: { a: 'theirs', b: 'new' } } });
assert.equal(mergeBackup(st, code), 1);
assert.deepEqual(Object.keys(st.studied.kasparov).sort(), ['a', 'b']);
assert.equal(st.notes.kasparov.a, 'mine');
assert.equal(st.notes.kasparov.b, 'new');
assert.throws(() => mergeBackup(st, 'hello'));
assert.throws(() => mergeBackup(st, '{"app":"other"}'));
console.log('logic ok');
