// Copy the board library from node_modules into vendor/ (served as plain files, no bundler).
import fs from 'node:fs';
const nm = 'node_modules', v = 'vendor/chessground';
fs.rmSync('vendor', { recursive: true, force: true });
fs.mkdirSync(v, { recursive: true });
for (const f of fs.readdirSync(`${nm}/chessground/dist`)) if (f.endsWith('.js')) fs.copyFileSync(`${nm}/chessground/dist/${f}`, `${v}/${f}`);
for (const f of ['chessground.base.css', 'chessground.brown.css', 'chessground.cburnett.css']) fs.copyFileSync(`${nm}/chessground/assets/${f}`, `${v}/${f}`);
fs.copyFileSync(`${nm}/chessground/LICENSE`, `${v}/LICENSE`);
console.log('vendor/ ready');
