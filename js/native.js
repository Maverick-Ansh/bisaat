// Thin bridge to the Android app (Capacitor). In a plain browser every call falls back to a web API.
export const isNative = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());

function plugin(name) {
  const C = window.Capacitor;
  if (!C || !isNative()) return null;
  if (C.Plugins && C.Plugins[name]) return C.Plugins[name];
  try { return C.registerPlugin ? C.registerPlugin(name) : null; } catch { return null; }
}

// ---------- durable key/value (Android SharedPreferences), survives WebView cache clears
export async function prefGet(key) {
  const P = plugin('Preferences');
  if (!P) return null;
  try { return (await P.get({ key })).value; } catch { return null; }
}
export async function prefSet(key, value) {
  const P = plugin('Preferences');
  if (!P) return;
  try { await P.set({ key, value }); } catch {}
}

// ---------- clipboard
export async function copyText(text) {
  const C = plugin('Clipboard');
  if (C) { try { await C.write({ string: text }); return true; } catch {} }
  try { await navigator.clipboard.writeText(text); return true; } catch {}
  const t = document.createElement('textarea');
  t.value = text; t.style.position = 'fixed'; t.style.opacity = '0';
  document.body.appendChild(t); t.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch {}
  t.remove();
  return ok;
}
export async function pasteText() {
  const C = plugin('Clipboard');
  if (C) { try { return (await C.read()).value || ''; } catch {} }
  try { return await navigator.clipboard.readText(); } catch { return ''; }
}

// ---------- share sheet
export async function shareText(title, text) {
  const S = plugin('Share');
  if (S) { try { await S.share({ title, text, dialogTitle: title }); return true; } catch { return false; } }
  if (navigator.share) { try { await navigator.share({ title, text }); return true; } catch { return false; } }
  return false;
}

// ---------- Android back button
export function onBack(fn) {
  const A = plugin('App');
  if (!A) return;
  A.addListener('backButton', () => { if (!fn()) A.exitApp(); });
}
