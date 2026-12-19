// Render icons/icon.svg to the web icons and the @capacitor/assets sources (uses local Chrome).
// Then: npx capacitor-assets generate --android
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const svg = fs.readFileSync('icons/icon.svg', 'utf8');
const BG = '#14120f';
// foreground for Android adaptive icons: same art, no tile, scaled into the safe zone
const fg = svg.replace(/<rect width="512" height="512"[^>]*\/>/, '');
fs.mkdirSync('assets', { recursive: true });
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
const p = await b.newPage();
async function shot(markup, size, path, bg = 'transparent', scale = 1) {
  await p.setViewport({ width: size, height: size });
  const s = Math.round(size * scale), off = Math.round((size - s) / 2);
  await p.setContent(`<html><body style="margin:0;background:${bg}"><div style="position:absolute;left:${off}px;top:${off}px">${markup.replace('<svg ', `<svg width="${s}" height="${s}" `)}</div></body></html>`);
  await p.screenshot({ path, omitBackground: bg === 'transparent' });
}
for (const [name, size] of [['icon-192', 192], ['icon-512', 512]]) await shot(svg, size, `icons/${name}.png`);
await shot(svg.replace(/rx="112"/, 'rx="0"'), 1024, 'assets/icon-only.png', BG);
await shot(fg, 1024, 'assets/icon-foreground.png', 'transparent', 1.0);
await shot('<svg viewBox="0 0 1 1"><rect width="1" height="1" fill="#14120f"/></svg>', 1024, 'assets/icon-background.png', BG);
await shot(fg, 2732, 'assets/splash.png', BG, 0.22);
await shot(fg, 2732, 'assets/splash-dark.png', BG, 0.22);
await b.close(); console.log('icons done');
