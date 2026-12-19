// Clean screenshots for the README (docs/*.png). Needs node test/serve.mjs 8781.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
const p = await b.newPage();
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await p.goto('http://localhost:8781/', { waitUntil: 'networkidle0' });
await p.evaluate(() => localStorage.clear());
await p.reload({ waitUntil: 'networkidle0' });
await p.waitForSelector('#games .g');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ticks = await p.$$('#games .g .tick');
for (const i of [0, 1, 3, 4, 6]) await ticks[i].click();
await wait(3800);
await p.screenshot({ path: 'docs/home.png' });
await p.evaluate(() => window.scrollTo(0, 560));
await wait(400);
await p.screenshot({ path: 'docs/list.png' });
await p.evaluate(() => window.__bisaat.open('1a834a9a59'));
await p.waitForSelector('#game:not([hidden]) cg-board piece');
for (let k = 0; k < 47; k++) await p.click('#cNext');   // 24.Rxd4!! in Kasparov - Topalov, Wijk aan Zee 1999
await wait(500);
await p.screenshot({ path: 'docs/game.png' });
await p.evaluate(() => document.querySelector('#gScroll').scrollTo(0, 2000));
await wait(300);
await p.screenshot({ path: 'docs/pgn.png' });
await b.close();
