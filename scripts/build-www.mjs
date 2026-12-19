// Copy the web app (plain files, no bundler) into www/ for the Android build.
import fs from 'node:fs';
fs.rmSync('www', { recursive: true, force: true });
fs.mkdirSync('www');
for (const item of ['index.html', 'manifest.webmanifest', 'sw.js', 'css', 'js', 'icons', 'vendor', 'data']) if (fs.existsSync(item)) fs.cpSync(item, `www/${item}`, { recursive: true });
console.log('www/ ready');
