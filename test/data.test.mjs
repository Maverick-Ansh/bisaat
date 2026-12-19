// Every game in every player file: fields present, ids unique, and the app's own move replay
// (js/replay.js, no chess engine) ends on the same position python-chess reached at build time.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { positions } from '../js/replay.js';
import { derive, toPgn } from '../js/logic.js';

const index = JSON.parse(fs.readFileSync('data/players.json', 'utf8'));
let total = 0;
for (const p of index) {
  const { player, games } = JSON.parse(fs.readFileSync(`data/players/${p.id}.json`, 'utf8'));
  const finals = JSON.parse(fs.readFileSync(`test/fixtures/${p.id}-final.json`, 'utf8'));
  assert.equal(games.length, p.games, `${p.id}: index count`);
  const ids = new Set();
  let prevY = 0;
  for (const g of games) {
    for (const k of ['id', 'd', 'w', 'b', 'res', 'san', 'uci', 'e', 't']) assert.ok(g[k] !== undefined, `${p.id} ${g.id}: missing ${k}`);
    assert.ok(!ids.has(g.id), `duplicate id ${g.id}`); ids.add(g.id);
    assert.ok([g.w, g.b].includes(player.canonical), `${g.id}: ${player.canonical} not playing`);
    assert.ok(['1-0', '0-1', '1/2-1/2', '*'].includes(g.res), `${g.id}: result ${g.res}`);
    const san = g.san.split(' '), uci = g.uci.split(' ');
    assert.equal(san.length, uci.length, `${g.id}: san/uci length`);
    const pos = positions(g);
    assert.equal(pos.length, uci.length + 1);
    assert.equal(pos.at(-1).fen, finals[g.id], `${g.id}: final position differs (${g.w} - ${g.b} ${g.d})`);
    assert.ok(g.y >= prevY || g.y === 0, `${g.id}: not in date order`); prevY = g.y || prevY;
    const x = derive(g, player.canonical);
    assert.ok(['W', 'D', 'L', '?'].includes(x.out));
    const pgn = toPgn(g);
    assert.ok(pgn.includes(`[Result "${g.res}"]`) && pgn.trim().endsWith(g.res), `${g.id}: pgn result`);
    if (g.fen) assert.ok(pgn.includes('[FEN "'), `${g.id}: 960 pgn needs FEN`);
  }
  total += games.length;
  console.log(`${p.id}: ${games.length} games ok, replay matches python-chess on every one`);
}
console.log(`data ok (${total} games)`);
