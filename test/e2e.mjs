// Drive the app in a phone-sized headless Chrome: list, strike off, filters, game view, backup.
// Needs: node test/serve.mjs 8781 (in another shell). Screenshots go to shots/.
import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
const URL = process.argv[2] || 'http://localhost:8781/';
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await p.setViewport({ width: 412, height: 880, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await p.goto(URL, { waitUntil: 'networkidle0' });
await p.waitForSelector('#games .g');
const n = await p.$$eval('#games .g', (els) => els.length);
assert.ok(n > 50, 'rows rendered');
console.log('rows rendered first batch:', n, await p.$eval('#count', (e) => e.textContent));
await p.screenshot({ path: 'shots/1-home.png' });

// strike off the first two games
const ticks = await p.$$('#games .g .tick');
await ticks[0].click();
await ticks[2].click();
const done = await p.$$eval('#games .g.done', (els) => els.length);
assert.ok(done >= 1, 'strike works');
console.log('struck:', done, await p.$eval('#ptext', (e) => e.textContent));
await p.evaluate(() => window.scrollTo(0, 700));
await new Promise((r) => setTimeout(r, 300));
await p.screenshot({ path: 'shots/2-list.png' });

// filter: To study + Lost + search karpov
await p.evaluate(() => window.scrollTo(0, 0));
await p.click('#status button[data-s="todo"]');
await p.click('#chips .chip[data-v="L"]');
await p.type('#q', 'karpov');
await new Promise((r) => setTimeout(r, 400));
const c = await p.$eval('#count', (e) => e.textContent);
console.log('filtered:', c);
assert.ok(/game/.test(c));
const allKarpov = await p.$$eval('#games .g', (els) => els.every((e) => /karpov/i.test(e.textContent)));
assert.ok(allKarpov, 'search filters by opponent');
const allLost = await p.$$eval('#games .g .res', (els) => els.every((e) => e.textContent === 'L'));
assert.ok(allLost, 'lost chip');
await p.screenshot({ path: 'shots/3-filtered.png' });
await p.click('#resetF');

// year jump
await p.click('#yearsTop');
await p.waitForSelector('.years .yr');
await p.screenshot({ path: 'shots/4-years.png' });
await p.click('.years .yr[data-y="1985"]');
await new Promise((r) => setTimeout(r, 400));
const cur = await p.$eval('#curYear', (e) => e.textContent);
console.log('after jump, top shows:', cur);
assert.ok(/1985/.test(cur), 'jumped to 1985');

// open a game, step through it
await p.evaluate(() => {
  const g = window.__bisaat.list.find((x) => x.w === 'Karpov, Anatoly' && x.e.includes('32th') && x.r === '16');
  document.querySelector(`#games .g[data-id="${g.id}"] .body`).click();
});
await p.waitForSelector('#game:not([hidden]) cg-board piece');
for (let i = 0; i < 30; i++) await p.click('#cNext');
await new Promise((r) => setTimeout(r, 300));
console.log('ply info:', await p.$eval('#plyInfo', (e) => e.textContent));
const fen = await p.evaluate(() => window.__bisaat.G.pos[window.__bisaat.G.ply].fen);
console.log('board fen after 30 plies:', fen);
await p.screenshot({ path: 'shots/5-game.png' });
await p.evaluate(() => document.querySelector('#gScroll').scrollTo(0, 2000));
await new Promise((r) => setTimeout(r, 200));
await p.screenshot({ path: 'shots/6-game-pgn.png' });
// studied and next
const before = await p.evaluate(() => window.__bisaat.G.game.id);
await p.click('#gDoneNext');
const after = await p.evaluate(() => window.__bisaat.G.game.id);
assert.notEqual(before, after, 'moved to next game');
assert.ok(await p.evaluate((id) => !!window.__bisaat.S.studied.kasparov[id], before), 'previous game struck');
// back closes the game view
await p.goBack().catch(() => {});
await new Promise((r) => setTimeout(r, 300));
assert.ok(await p.$eval('#game', (e) => e.hidden), 'back closes game view');

// a Chess960 game
await p.evaluate(() => { const g = window.__bisaat.P.games.find((x) => x.v === '960'); window.__open = g.id; });
await p.click('#q', { clickCount: 3 }); await p.type('#q', 'chess960');
await new Promise((r) => setTimeout(r, 400));
await p.click('#games .g .body');
await p.waitForSelector('#game:not([hidden]) cg-board piece');
await p.click('#cLast');
await new Promise((r) => setTimeout(r, 300));
await p.screenshot({ path: 'shots/7-960.png' });
await p.goBack();

// menu + backup
await p.click('#menuBtn');
await p.waitForSelector('.menu');
await p.screenshot({ path: 'shots/8-menu.png' });
await p.click('.menu button[data-a="backup"]');
await p.waitForSelector('textarea.code');
const code = await p.$eval('textarea.code', (e) => e.value);
assert.ok(JSON.parse(code).app === 'bisaat');

// persistence across reload
const struck = await p.evaluate(() => Object.keys(window.__bisaat.S.studied.kasparov).length);
await p.reload({ waitUntil: 'networkidle0' });
await p.waitForSelector('#games .g');
const struck2 = await p.evaluate(() => Object.keys(window.__bisaat.S.studied.kasparov).length);
assert.equal(struck2, struck, 'strikes survive reload');
console.log('strikes after reload:', struck2);

assert.deepEqual(errors, [], 'no page errors');
await b.close();
console.log('e2e ok');
