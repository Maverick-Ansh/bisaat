// What you have struck off, your notes and your filters. Kept in localStorage and mirrored to
// Capacitor Preferences on Android so it survives the WebView's storage being cleared.
import { prefGet, prefSet } from './native.js';

const KEY = 'bisaat:v1';
export const S = { studied: {}, notes: {}, ui: {}, player: 'kasparov' };

export async function loadState() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch {}
  const durable = await prefGet(KEY);
  // keep whichever copy knows about more struck-off games
  const pick = [raw, durable].filter(Boolean).map((t) => { try { return JSON.parse(t); } catch { return null; } }).filter(Boolean)
    .sort((a, b) => count(b) - count(a))[0];
  if (pick) Object.assign(S, pick);
  S.studied ||= {}; S.notes ||= {}; S.ui ||= {};
}

function count(s) { return Object.values(s.studied || {}).reduce((n, o) => n + Object.keys(o).length, 0); }

let timer = 0;
export function save() {
  clearTimeout(timer);
  timer = setTimeout(flush, 250);
}
export function flush() {
  clearTimeout(timer);
  const text = JSON.stringify(S);
  try { localStorage.setItem(KEY, text); } catch {}
  prefSet(KEY, text);
}
window.addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

export const studiedOf = (pid) => (S.studied[pid] ||= {});
export const notesOf = (pid) => (S.notes[pid] ||= {});
