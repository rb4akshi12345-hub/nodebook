// Presets people add. Shared storage when the page has it, otherwise this browser.
const KEY = 'nb-presets-1', PIC = 'nb-pics-1';
const get = k => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } }, put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
let own = get(KEY), cloud = {}, db = null; const subs = new Set(), tell = () => subs.forEach(f => f());
// Presets can come from other people or from pasted text, so keep only the shape a graph should have.
export function clean(d) {
  if (!d || typeof d.tools !== 'object') throw new Error('That preset has no nodes in it.');
  const ok = v => typeof v === 'number' ? Number.isFinite(v) : typeof v === 'string' ? v.length < 5000 : Array.isArray(v) && v.length === 2 && v.every(Number.isFinite), tools = {};
  for (const [n, t] of Object.entries(d.tools).slice(0, 400)) {
    if (!t || typeof t.id !== 'string' || !/^[\w .+-]{1,80}$/.test(n)) continue; const inp = {};
    for (const [k, i] of Object.entries(t.in || {})) {
      if (!/^[\w .]{1,80}$/.test(k) || !i || typeof i !== 'object') continue; const o = {};
      if (typeof i.src === 'string') o.src = i.src; if (typeof i.x === 'string') o.x = i.x.slice(0, 5000); if (ok(i.v)) o.v = i.v;
      if (Array.isArray(i.k)) { const q = i.k.filter(z => Array.isArray(z) && Number.isFinite(z[0]) && ok(z[1]) && typeof z[1] !== 'string').map(z => [z[0], z[1], ...[z[2], z[3]].map(h => Array.isArray(h) && h.length === 2 && h.every(Number.isFinite) ? h : null)]); if (q.length) o.k = q; }
      if (Object.keys(o).length) inp[k] = o;
    }
    tools[n] = { id: t.id.slice(0, 80), pos: [0, 1].map(j => Number.isFinite(t.pos?.[j]) ? t.pos[j] : 0), in: inp };
  }
  if (!Object.keys(tools).length) throw new Error('That preset has no nodes in it.');
  return { dur: Math.max(12, Math.min(1200, Math.round(+d.dur) || 96)), tools };
}
export const list = () => { const pics = get(PIC); return Object.entries({ ...own, ...cloud }).map(([id, p]) => ({ ...p, id, kind: 'yours', pics: pics[id] })).sort((a, b) => (b.at || 0) - (a.at || 0)); };
export const onChange = f => subs.add(f);
export async function save(id, p, pics) {
  const rec = { name: String(p.name).slice(0, 80), cat: String(p.cat).slice(0, 40), say: String(p.say || '').slice(0, 600), focus: String(p.focus), doc: clean(p.doc), at: Date.now() };
  if (pics && Object.keys(pics).length) { const q = get(PIC); q[id] = pics; if (!put(PIC, q)) { delete q[id]; put(PIC, q); } }
  let up = false; if (db) try { await db.doc('presets/' + id).set({ ...rec, doc: JSON.stringify(rec.doc) }); up = true; } catch (e) { if (id in cloud) throw new Error('You may not be allowed to change shared presets here.'); }
  if (up) { cloud = { ...cloud, [id]: rec }; const n = { ...own }; delete n[id]; own = n; put(KEY, n); }
  else { const n = { ...own, [id]: rec }; if (!put(KEY, n)) throw new Error('This browser is out of space for presets.'); own = n; }
  tell(); return up ? 'Saved for everyone who can open this page.' : 'Saved in this browser.';
}
export async function remove(id) {
  if (id in cloud) { await db.doc('presets/' + id).delete(); const c = { ...cloud }; delete c[id]; cloud = c; }
  const n = { ...own }; delete n[id]; own = n; put(KEY, n); const q = get(PIC); delete q[id]; put(PIC, q); tell();
}
(async () => {
  try {
    db = await window.claude?.use?.('db') || null; if (!db) return;
    db.collection('presets').onSnapshot(s => { const n = {}; s.docs.forEach(d => { try { const v = d.data(); n[d.id] = { name: String(v.name || 'Untitled').slice(0, 80), cat: String(v.cat || 'Other').slice(0, 40), say: String(v.say || '').slice(0, 600), focus: String(v.focus), at: +v.at || 0, doc: clean(JSON.parse(v.doc)) }; } catch { } }); cloud = n; tell(); }, () => { });
  } catch { db = null; }
})();
