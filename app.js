import { EXPRESSIONS } from './expressions.js';
import { NODES } from './nodes.js';
import { PRESETS, MEDIA } from './presets.js';
import { TOOLS, LABEL, read, check, clone, toSetting, fromSetting, isMask, mainIn, graph } from './doc.js';
import { Renderer } from './gl.js';
import { SKETCH } from './sketch.js';
import * as store from './store.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, FPS = 24;
let R = null; try { R = new Renderer(); } catch (e) { console.warn('Live previews are off:', e.message); }
for (const p of PRESETS) p.media = MEDIA[p.id];
const TABS = {
  expressions: { items: () => EXPRESSIONS, lead: 'Every expression below is really running. Open one to change the numbers, watch the curve, and copy it into Fusion.' },
  nodes: { items: () => NODES, lead: 'What each node does, shown rather than described. Open one to move its settings and see where it sits in a graph.' },
  presets: { items: () => PRESETS, lead: 'Titles, logos, buttons, charts and backgrounds, each with its full node structure ready to copy into Fusion.' },
  yours: { items: () => store.list().map(p => ({ ...p, media: p.pics })), lead: 'Presets you have added. Paste nodes from Resolve or change one of ours, then save it here.' },
};
const every = () => Object.values(TABS).flatMap(t => t.items()), find = id => every().find(i => i.id === id);
const inLabel = k => ({ Input: 'Main input', Background: 'Background (orange)', Foreground: 'Foreground (green)', EffectMask: 'Mask (blue)', Image: 'Main input' })[k] || k;
const NICE = { XBlurSize: 'Blur Size', XGlowSize: 'Glow Size', StyledText: 'Text', CharacterSpacing: 'Character Spacing', WriteLength: 'Length', WritePosition: 'Position', WheelHue1: 'Hue', Saturation1: 'Saturation', Red1: 'Red', Green1: 'Green', Blue1: 'Blue', XSize: 'X Size', YSize: 'Y Size', LowThreshold: 'Threshold Low', HighThreshold: 'Threshold High' };
const nice = k => NICE[k] || k.replace(/^MasterRGB|^Master/, '').replace(/^TopLeft(Red|Green|Blue|Alpha)$/, '$1').replace(/([a-z])([A-Z])/g, '$1 $2');
const say = v => Array.isArray(v) ? `Point(${v.map(n => (+n).toFixed(3)).join(', ')})` : typeof v === 'number' ? String(+v.toFixed(3)) : `“${v}”`;
async function copy(t) { try { await navigator.clipboard.writeText(t); return true; } catch { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.append(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { } a.remove(); return ok; } }
const flash = async (b, t) => { const was = b.textContent; b.textContent = await copy(t) ? 'Copied' : 'Copying is blocked here'; setTimeout(() => b.textContent = was, 1600); };

/* ---------- grid ---------- */
let tab = 'expressions', cat = 'All', tiles = [], scroll = {};
const seen = new IntersectionObserver(es => es.forEach(e => { const t = tiles.find(t => t.cv === e.target); if (t) { t.on = e.isIntersecting; t.dirty = true; } }), { rootMargin: '80px' });
function grid() {
  const items = TABS[tab].items(), cats = ['All', ...new Set(items.map(i => i.cat))], q = $('#q').value.trim().toLowerCase(); if (!cats.includes(cat)) cat = 'All';
  const pool = q ? every() : items, words = q.split(/\s+/), hit = i => { const s = [i.name, i.cat, i.say, i.how, i.use, i.x, i.kind, i.key, ...(i.notes || [])].join(' ').toLowerCase(); return words.every(w => s.includes(w)); };
  const show = pool.filter(i => q ? hit(i) : cat === 'All' || i.cat === cat); if (q) show.sort((a, b) => b.name.toLowerCase().includes(q) - a.name.toLowerCase().includes(q));
  $('#lead').textContent = TABS[tab].lead; $('#chips').hidden = !!q || cats.length < 3; $('#chips').innerHTML = cats.map(c => `<button type="button" aria-pressed="${c === cat}">${esc(c)}</button>`).join('');
  $('#count').textContent = q ? `${show.length} found across the whole library` : show.length ? `${show.length} ${tab === 'yours' ? show.length === 1 ? 'preset' : 'presets' : tab}` : '';
  tiles.forEach(t => seen.unobserve(t.cv)); const g = $('#grid');
  g.innerHTML = show.map(i => `<a class="card" href="#${esc(i.id)}"><div><canvas width="480" height="270" aria-hidden="true"></canvas></div><b>${esc(i.name)}</b>${i.x ? `<code>${esc(i.x.replace(/\s+/g, ' '))}</code>` : `<span>${esc(i.say)}</span>`}</a>`).join('') || `<div class="none"><h2>${q ? 'Nothing matches that' : 'No presets yet'}</h2><p>${q ? 'Try a shorter word, such as loop, text or mask.' : 'Paste nodes from Resolve, or open any preset, change it and press Save.'}</p>${q ? '' : '<a class="btn dark" href="#make">Add a preset</a>'}</div>`;
  tiles = $$('canvas', g).map((cv, k) => ({ cv, i: show[k], on: false })); tiles.forEach(t => seen.observe(t.cv));
}
const still = i => i.still ?? Math.floor((i.doc?.dur || i.dur) * .4);
function paint(i, cv, f, w = 480) {
  const x = cv.getContext('2d');
  if (i.sketch) { x.setTransform(cv.width / 640, 0, 0, cv.height / 360, 0, 0); x.clearRect(0, 0, 640, 360); x.save(); SKETCH[i.sketch](x, f / FPS); x.restore(); x.setTransform(1, 0, 0, 1, 0, 0); return; }
  if (!R) { x.fillStyle = '#5c586b'; x.font = '20px sans-serif'; x.textAlign = 'center'; x.fillText('Preview needs WebGL', cv.width / 2, cv.height / 2); return; }
  R.size(w); const o = R.render(i.doc, f, i.media), n = Object.keys(i.doc.tools).find(k => i.doc.tools[k].id === 'MediaOut') || i.focus; R.draw(o[n], cv, isMask(i.doc.tools[n]));
}
let last = 0, turn = 0;
function loop(ts) {
  requestAnimationFrame(loop); if (document.hidden || ts - last < 1000 / FPS - 2) return; last = ts; turn++;
  if (lab) return lab.tick(ts); if ($('#home').hidden) return;
  const on = tiles.filter(t => t.on), skip = on.length > 14 ? 3 : on.length > 7 ? 2 : 1;
  on.forEach((t, k) => { if (!t.dirty && (calm || (turn + k) % skip)) return; if (calm && ts > 4000) t.dirty = false; else if (!calm) t.dirty = false; try { paint(t.i, t.cv, calm ? still(t.i) : (ts / 1000 * FPS) % (t.i.doc?.dur || 1e9)); } catch (e) { if (!t.bad) console.warn(t.i.id, e.message); t.bad = 1; } });
}

/* ---------- workbench ---------- */
const RANGE = { Size: [0, 3], Angle: [-180, 180], XBlurSize: [0, 100], XGlowSize: [0, 100], Copies: [0, 40], CharacterSpacing: [.5, 3], Type: [0, 3], Weight: [0, 8], Frequency: [0, 60], Softness: [0, .05], CapStyle: [0, 2], Gain: [0, 4], Edges: [0, 3], XSize: [0, 3], YSize: [0, 3], Detail: [0, 6], XScale: [0, 8], Contrast: [-1, 3], Brightness: [-1, 1], BorderWidth: [0, .3], SoftEdge: [0, .3], Copies_: [0, 40], WheelHue1: [0, 1], XOffset: [-1, 1], YOffset: [-1, 1], XRefraction: [-.5, .5], YRefraction: [-.5, .5], AngleZ: [-180, 180], Speed: [-2, 4], Delay: [0, 60], Amount: [0, 5], Phase: [0, 5], ToRed: [0, 8], ToGreen: [0, 8], ToBlue: [0, 8], ToAlpha: [0, 8], MatteCombine: [0, 6], Lift: [-.5, .5], MasterRGBLift: [-.5, .5], Length: [0, 1] };
const PICK = { Type: ['Solid', 'Horizontal', 'Vertical', 'Corner'], ApplyMode: ['Normal', 'Screen', 'Multiply', 'LinearDodge', 'Difference', 'Overlay'], SpillMethod: ['None', 'Rare', 'Medium', 'WellDone', 'Burnt'] };
const ADD = Object.keys(TOOLS).filter(k => k !== 'MediaOut').sort((a, b) => (LABEL[a] || a).localeCompare(LABEL[b] || b));
class Lab {
  constructor(item, el) {
    this.item = item; this.el = el; this.doc = item.doc ? clone(item.doc) : null; this.pics = { ...(item.media || {}) }; this.own = item.kind === 'yours'; this.sel = item.focus || (this.doc && Object.keys(this.doc.tools)[0]); this.key = item.key; this.f = calm ? still(item) : 0; this.play = !calm; this.past = []; this.err = new Map(); this.dirty = 1; this.html(); if (this.doc) { this.pickKey(); this.layout(); this.settings(); }
    this.ro = new ResizeObserver(() => { this.dirty = 1; }); this.ro.observe(el); if (toast && this.own) $('#msg', el).textContent = toast; toast = '';
  }
  get dur() { return this.doc?.dur || this.item.dur * 4; }
  end() { this.ro.disconnect(); lab = null; }
  html() {
    const i = this.item, all = TABS[{ expression: 'expressions', node: 'nodes', preset: 'presets', yours: 'yours' }[i.kind]].items(), n = all.findIndex(q => q.id === i.id), a = all[(n - 1 + all.length) % all.length], b = all[(n + 1) % all.length], tabId = { expression: 'expressions', node: 'nodes', preset: 'presets', yours: 'yours' }[i.kind], d = this.doc;
    this.el.innerHTML = `<div class="top"><div>
      <div class="stage"><canvas width="1280" height="720" role="img" aria-label="${esc(i.name)}, playing"></canvas></div>
      <div class="trans"><button class="btn" id="play" type="button">${this.play ? 'Pause' : 'Play'}</button><input type="range" id="scrub" min="0" max="${this.dur - 1}" value="0" aria-label="Frame"><output id="fr"></output></div>
      ${d ? `<div class="curve"><canvas aria-hidden="true"></canvas><p id="legend"></p></div>` : ''}</div>
      <div class="info"><p class="kind"><a href="#${tabId}">${{ expression: 'Expressions', node: 'Nodes', preset: 'Presets', yours: 'Your presets' }[i.kind]}</a>, ${esc(i.cat)}</p><h1>${esc(i.name)}</h1><p class="say">${esc(i.say)}</p>
      ${i.kind === 'expression' ? `<div class="expr"><label class="vh" for="code">Expression</label><textarea id="code" spellcheck="false" autocapitalize="off">${esc(i.x)}</textarea><p class="err" role="alert"></p><div><span>Goes on <b>${esc(nice(i.key))}</b> of a ${esc(LABEL[d.tools[i.focus].id] || d.tools[i.focus].id)} node</span><button class="btn" type="button" id="cpx">Copy expression</button></div></div><h2>How it works</h2><p>${esc(i.how)}</p><h2>Use it in Resolve</h2><p>Right-click the ${esc(nice(i.key))} control in the Fusion inspector, choose Expression, and paste.${d.tools.Main ? ' It reads a node called Main, so rename the node you want to follow, or change the name here.' : ''}${/24/.test(i.x) ? ' It assumes 24 frames per second.' : ''}</p>` : ''}
      ${i.kind === 'node' ? `<h2>Use it for</h2><p>${esc(i.use)}</p><h2>Watch out for</h2><p>${esc(i.tip)}</p>${i.sketch ? `<h2>About this preview</h2><p>${i.cat === 'Color page' ? 'A diagram of how the picture travels. Green carries the picture, blue carries a selection.' : 'An illustration. This tool needs Resolve itself to run.'}</p>` : ''}` : ''}
      ${i.notes ? `<h2>How it is built</h2><ul>${i.notes.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}</div></div>
      ${d ? `<div class="work"><h2>${i.kind === 'preset' || this.own ? 'Node structure' : 'In a node graph'}</h2><div class="bar"><label class="vh" for="addn">Add a node</label><select id="addn"><option value="">Add a node</option>${ADD.map(k => `<option value="${k}">${esc(LABEL[k] || k)}</option>`).join('')}</select><button class="btn" id="del" type="button">Delete node</button><button class="btn" id="undo" type="button" disabled>Undo</button><button class="btn soft" id="cpn" type="button">Copy nodes for Fusion</button></div>
      <div class="bench"><div class="flow" role="group" aria-label="Node graph"><div><svg></svg></div></div><div class="set"></div></div>
      <p class="msg" id="plug"></p>
      <form class="save"><label class="f">Name<input id="sn" name="nm" required maxlength="80" value="${esc(this.own ? i.name : i.name + ' copy')}"></label><label class="f">Group<input id="sc" name="grp" maxlength="40" list="cats" value="${esc(i.cat)}"></label><label class="f">Notes<input id="ss" name="nt" maxlength="600" value="${esc(i.say)}"></label><div class="bar"><button class="btn dark">${this.own && find(i.id) ? 'Save changes' : 'Save to Yours'}</button>${this.own && find(i.id) ? '<button class="btn no" type="button" id="rm">Delete</button>' : ''}</div></form><datalist id="cats">${[...new Set(every().filter(q => q.kind !== 'node').map(q => q.cat))].map(c => `<option value="${esc(c)}">`).join('')}</datalist><p class="msg" id="msg" role="status"></p></div>` : ''}
      ${all.length > 1 ? `<div class="near"><a href="#${esc(a.id)}"><small>Previous</small>${esc(a.name)}</a><a href="#${esc(b.id)}"><small>Next</small>${esc(b.name)}</a></div>` : ''}`;
    this.stage = $('.stage canvas', this.el); this.flow = $('.flow>div', this.el); this.th = {};
    $('#play', this.el).onclick = e => { this.play = !this.play; e.target.textContent = this.play ? 'Pause' : 'Play'; }; $('#scrub', this.el).oninput = e => { this.f = +e.target.value; this.play = false; $('#play', this.el).textContent = 'Play'; this.dirty = 1; };
    if (!d) return; const code = $('#code', this.el);
    if (code) { code.oninput = () => { this.mark('code'); this.doc.tools[i.focus].in[i.key] = { x: code.value }; this.sel = i.focus; this.key = i.key; this.changed(); if (!check(code.value)) { const t = $(`[data-x="${i.key}"]`, this.el); if (t) t.value = code.value; } }; $('#cpx', this.el).onclick = e => flash(e.target, code.value); }
    $('#addn', this.el).onchange = e => { if (e.target.value) this.add(e.target.value); e.target.value = ''; }; $('#del', this.el).onclick = () => this.del(); $('#undo', this.el).onclick = () => this.undo();
    $('#cpn', this.el).onclick = e => { flash(e.target, toSetting(this.doc)); $('#plug', this.el).textContent = Object.values(this.doc.tools).some(t => t.id === 'MediaIn') ? 'In Resolve, click an empty part of the node editor and paste. Drag each clip onto its “Plug in” node, then connect the last node to MediaOut.' : 'In Resolve, click an empty part of the node editor and paste. Then connect the last node to MediaOut.'; };
    $('.save', this.el).onsubmit = e => { e.preventDefault(); this.save(e.target.elements); }; const rm = $('#rm', this.el); if (rm) rm.onclick = async () => { if (rm.dataset.y) { try { await store.remove(i.id); location.hash = 'yours'; } catch (x) { $('#msg', this.el).textContent = 'Could not delete it: ' + x.message; } } else { rm.dataset.y = 1; rm.textContent = 'Really delete?'; } };
    this.flow.onpointerdown = e => { const b = e.target.closest('.node'); if (b) this.grab(e, b); };
    this.flow.onclick = e => { const b = e.target.closest('.node'); if (b && e.detail === 0) this.pick(b.dataset.n); };
  }
  mark(tag) { if (tag && this.tag === tag && performance.now() - this.when < 1200) { this.when = performance.now(); return; } this.tag = tag; this.when = performance.now(); this.past.push(JSON.stringify([this.doc, this.sel, this.pics])); if (this.past.length > 60) this.past.shift(); $('#undo', this.el).disabled = false; }
  undo() { const p = this.past.pop(); if (!p) return; [this.doc, this.sel, this.pics] = JSON.parse(p); this.tag = null; $('#undo', this.el).disabled = !this.past.length; const c = $('#code', this.el), v = this.doc.tools[this.item.focus]?.in[this.item.key]; if (c && v?.x) c.value = v.x; this.pickKey(); this.layout(); this.settings(); this.changed(); }
  changed() { this.dirty = 1; this.cv = null; }
  pickKey(k) { const t = this.doc.tools[this.sel]; if (!t) return; if (k) this.key = k; else if (!(t.in[this.key] && !t.in[this.key].src)) this.key = Object.keys(t.in).find(q => t.in[q].x !== undefined || t.in[q].k) || null; this.cv = null; }
  pick(n) { this.sel = n; this.key = null; this.pickKey(); this.wires(); this.settings(); this.dirty = 1; }
  spread() { // pasted graphs can be tightly packed; open them up so nodes never overlap
    const P = Object.values(this.doc.tools).map(t => t.pos); let sx = 1, sy = 1; for (const a of P) for (const b of P) { const c = Math.abs(a[0] - b[0]), r = Math.abs(a[1] - b[1]); if (c < .75 && r > .05) sy = Math.max(sy, 1 / r); else if (r < .75 && c > .05) sx = Math.max(sx, .9 / c); } return [Math.min(3, sx) * 186, Math.min(3, sy) * 124];
  }
  layout() {
    const T = this.doc.tools, [kx, ky] = this.k = this.spread(), xs = Object.values(T).map(t => t.pos[0]), ys = Object.values(T).map(t => t.pos[1]), x0 = Math.min(0, ...xs), y0 = Math.min(0, ...ys); this.o = [x0, y0];
    this.flow.style.width = (Math.max(...xs) - x0) * kx + 132 + 60 + 'px'; this.flow.style.height = (Math.max(...ys) - y0) * ky + 104 + 60 + 'px'; $$('.node', this.flow).forEach(b => b.remove()); this.th = {};
    for (const [n, t] of Object.entries(T)) { const b = document.createElement('button'); b.type = 'button'; b.className = 'node'; b.dataset.n = n; b.style.left = 30 + (t.pos[0] - x0) * kx + 'px'; b.style.top = 30 + (t.pos[1] - y0) * ky + 'px'; const c = document.createElement('canvas'); c.width = 248; c.height = 140; const s = document.createElement('span'); s.textContent = n; b.append(c, s); if (Object.values(t.in).some(i => i.x !== undefined || i.k)) { const f = document.createElement('i'); f.textContent = 'moves'; b.append(f); } this.flow.append(b); this.th[n] = c; }
    this.wires();
  }
  wires() {
    const T = this.doc.tools, at = n => { const b = $(`.node[data-n="${CSS.escape(n)}"]`, this.flow); return [parseFloat(b.style.left), parseFloat(b.style.top)]; }, up = new Set(), climb = n => { if (!T[n] || up.has(n)) return; up.add(n); Object.values(T[n].in).forEach(i => i.src && climb(i.src)); }; climb(this.sel); let s = '';
    for (const [n, t] of Object.entries(T)) for (const [k, i] of Object.entries(t.in)) {
      if (!i.src || !T[i.src]) continue; const [ax, ay] = at(i.src), [bx, by] = at(n), mk = k === 'EffectMask', c = mk ? 'var(--bl)' : k === 'Foreground' ? 'var(--gr)' : 'var(--or)'; let d, ex, ey;
      if (ay > by + 60 && Math.abs(ax - bx) < 90) { const off = mk ? 100 : k === 'Foreground' ? 66 : 32; ex = bx + off; ey = by + 98; d = `M${ax + off} ${ay}C${ax + off} ${ay - 18} ${ex} ${ey + 18} ${ex} ${ey}`; }
      else if (ay < by - 60 && Math.abs(ax - bx) < 90) { ex = bx + 32; ey = by; d = `M${ax + 32} ${ay + 98}C${ax + 32} ${ay + 116} ${ex} ${ey - 18} ${ex} ${ey}`; }
      else { const two = t.in.Foreground?.src; ex = bx; ey = by + (mk ? 82 : k === 'Foreground' ? 60 : two ? 26 : 42); const x1 = ax + 132, y1 = ay + 42, m = Math.max(28, Math.min(80, Math.abs(ex - x1) / 2)); const far = ex - x1 > 150 && ey < y1 - 60; d = far ? `M${x1} ${y1}H${ex - 60}C${ex - 26} ${y1} ${ex - 30} ${ey} ${ex} ${ey}` : `M${x1} ${y1}C${x1 + m} ${y1} ${ex - m} ${ey} ${ex} ${ey}`; }
      s += `<path d="${d}" style="stroke:${c}"${up.has(n) ? '' : ' class="i"'}/><circle cx="${ex}" cy="${ey}" r="5" style="fill:${c}"/>`;
    }
    $('svg', this.flow).innerHTML = s; $$('.node', this.flow).forEach(b => b.setAttribute('aria-pressed', b.dataset.n === this.sel));
  }
  grab(e, b) {
    const n = b.dataset.n, t = this.doc.tools[n], sx = e.clientX, sy = e.clientY, p = [...t.pos], l = parseFloat(b.style.left), q = parseFloat(b.style.top); let on = false; b.setPointerCapture(e.pointerId);
    b.onpointermove = m => { const dx = m.clientX - sx, dy = m.clientY - sy; if (!on && Math.hypot(dx, dy) < 6) return; if (!on) { on = true; this.mark(); } b.style.left = l + dx + 'px'; b.style.top = q + dy + 'px'; t.pos = [p[0] + dx / this.k[0], p[1] + dy / this.k[1]]; this.wires(); };
    b.onpointerup = b.onpointercancel = () => { b.onpointermove = b.onpointerup = b.onpointercancel = null; if (on) { this.layout(); this.dirty = 1; } this.pick(n); $(`.node[data-n="${CSS.escape(n)}"]`, this.flow)?.focus({ preventScroll: true }); };
  }
  add(id) {
    this.mark(); const T = this.doc.tools, base = (LABEL[id] || id).replace(/[^A-Za-z0-9]/g, ''); let k = 1; while (T[base + k]) k++; const n = base + k, s = T[this.sel], io = TOOLS[id][0], mask = /Mask$/.test(id), t = T[n] = { id, pos: [0, 0], in: {} };
    if (id === 'TextPlus') t.in = { StyledText: { v: 'Text' }, Size: { v: .2 } }; if (id === 'Background') t.in = { TopLeftRed: { v: .73 }, TopLeftGreen: { v: .65 }, TopLeftBlue: { v: .98 } };
    if (s && mask) { t.pos = [s.pos[0], s.pos[1] + 1]; if (TOOLS[s.id]?.[0].includes('EffectMask') && !s.in.EffectMask) s.in.EffectMask = { src: n }; }
    else if (s && io.length && !isMask(s) && s.id !== 'MediaOut') { t.pos = [s.pos[0] + 1, s.pos[1]]; for (const [m, q] of Object.entries(T)) if (m !== n && Math.abs(q.pos[1] - s.pos[1]) < .5 && q.pos[0] > s.pos[0] + .2) q.pos[0] += 1; for (const [m, q] of Object.entries(T)) if (m !== n) for (const i of Object.values(q.in)) if (i.src === this.sel) i.src = n; t.in[mainIn(id)] = { src: this.sel }; }
    else t.pos = [s ? s.pos[0] : 0, Math.max(...Object.values(T).map(q => q.pos[1])) + 1]; for (let g = 0; g < 9 && Object.entries(T).some(([m, q]) => m !== n && Math.abs(q.pos[0] - t.pos[0]) < .7 && Math.abs(q.pos[1] - t.pos[1]) < .7); g++) t.pos[1] += 1;
    this.sel = n; this.pickKey(); this.layout(); this.settings(); this.changed();
  }
  del() { const T = this.doc.tools, t = T[this.sel]; if (!t) return; if (t.id === 'MediaOut' || Object.keys(T).length < 2) { $('#msg', this.el).textContent = 'MediaOut has to stay, or there is nothing to show.'; return; } this.mark(); const up = t.in[mainIn(t.id)]?.src, dead = this.sel; delete T[dead]; for (const q of Object.values(T)) for (const [k, i] of Object.entries(q.in)) if (i.src === dead) { if (up && up !== dead && !isMask(t)) i.src = up; else delete q.in[k]; } this.sel = up || Object.keys(T)[0]; this.pickKey(); this.layout(); this.settings(); this.changed(); }
  settings() {
    const n = this.sel, t = this.doc.tools[n], box = $('.set', this.el); if (!t) { box.innerHTML = ''; return; } const io = TOOLS[t.id], T = this.doc.tools, below = (m, z = new Set()) => { if (z.has(m)) return z; z.add(m); for (const [k, q] of Object.entries(T)) if (Object.values(q.in).some(i => i.src === m)) below(k, z); return z; }, not = below(n);
    const wire = (io ? io[0] : Object.keys(t.in).filter(k => t.in[k].src)).map(k => `<label class="f">${esc(inLabel(k))}<select data-w="${esc(k)}"><option value="">Nothing</option>${Object.keys(T).filter(m => !not.has(m) && (k === 'EffectMask' || !isMask(T[m])) && T[m].id !== 'MediaOut').map(m => `<option${t.in[k]?.src === m ? ' selected' : ''}>${esc(m)}</option>`).join('')}</select></label>`).join('');
    const row = k => {
      const i = t.in[k], d = io[1][k], id = 'f-' + k; let v = i?.v ?? (i?.k ? i.k[0][1] : d); if (Array.isArray(d) !== Array.isArray(v)) v = d; const h = `<div class="h"><label for="${id}">${esc(nice(k))}</label>${i?.k ? '<span>keyframes</span>' : `<button type="button" data-t="${k}">${i?.x !== undefined ? 'Use a value' : 'Use an expression'}</button>`}</div>`;
      if (i?.k) return `<div class="f">${h}<p class="mono" id="${id}" tabindex="0">${i.k.map(q => esc(`${q[0]}: ${say(q[1])}`)).join('<br>')}</p></div>`;
      if (i?.x !== undefined) return `<div class="f">${h}<textarea id="${id}" data-x="${k}" spellcheck="false" autocapitalize="off">${esc(i.x)}</textarea><p class="err" data-e="${k}"></p></div>`;
      if (PICK[k] && typeof d === 'string') return `<div class="f">${h}<select id="${id}" data-v="${k}">${PICK[k].map(o => `<option${o === v ? ' selected' : ''}>${o}</option>`).join('')}</select></div>`;
      if (Array.isArray(d)) return `<div class="f">${h}<div class="two"><input id="${id}" type="number" step=".01" data-p="${k}" data-i="0" value="${+(+v[0]).toFixed(3)}" aria-label="${nice(k)} X"><input type="number" step=".01" data-p="${k}" data-i="1" value="${+(+v[1]).toFixed(3)}" aria-label="${nice(k)} Y"></div></div>`;
      if (typeof d === 'string') return `<div class="f">${h}<input id="${id}" data-v="${k}" value="${esc(v)}"></div>`;
      v = +v || 0; const [a, b] = RANGE[k] || [Math.min(0, v * 2), Math.max(1, v * 2)], st = b - a > 20 ? 1 : .01; return `<div class="f">${h}<div class="v"><input id="${id}" type="range" data-n="${k}" min="${Math.min(a, v)}" max="${Math.max(b, v)}" step="${st === 1 ? .5 : .001}" value="${v}"><input type="number" data-n="${k}" step="${st}" value="${+(+v).toFixed(4)}" aria-label="${nice(k)} number"></div></div>`;
    };
    const keys = io ? Object.keys(io[1]).filter(k => !['Font', 'Style'].includes(k)) : [], set = keys.filter(k => t.in[k] && !t.in[k].src), rest = keys.filter(k => !set.includes(k));
    box.innerHTML = `<h3>${esc(n)}<small>${esc(LABEL[t.id] || t.id)}</small></h3>${io ? '' : '<p>This node is shown in the flow, but it cannot be previewed here. The picture passes straight through it.</p>'}${t.id === 'MediaIn' ? '<label class="f">Use my picture<input type="file" id="pic" accept="image/*"></label>' : ''}${wire}${set.map(row).join('')}${rest.length ? `<details${set.length ? '' : ' open'}><summary>More settings</summary>${rest.map(row).join('')}</details>` : ''}`;
    const put = (k, v, tag) => { this.mark('s' + n + k); t.in[k] = v; this.pickKey(k); this.changed(); if (tag) { this.settings(); this.layout(); } };
    box.oninput = e => { const q = e.target.dataset; if (q.n) { const v = +e.target.value; if (Number.isFinite(v)) { put(q.n, { v }); $$(`[data-n="${q.n}"]`, box).forEach(o => { if (o !== e.target) o.value = v; }); } } else if (q.p) { const p = [...(t.in[q.p]?.v || io[1][q.p])]; p[+q.i] = +e.target.value || 0; put(q.p, { v: p }); } else if (q.v && e.target.tagName === 'INPUT') put(q.v, { v: e.target.value }); else if (q.x) { put(q.x, { ...t.in[q.x], x: e.target.value }); const c = $('#code', this.el); if (c && n === this.item.focus && q.x === this.item.key) c.value = e.target.value; } };
    box.onchange = e => { const q = e.target.dataset; if (q.w) { this.mark(); if (e.target.value) t.in[q.w] = { src: e.target.value }; else delete t.in[q.w]; this.wires(); this.changed(); } else if (q.v && e.target.tagName === 'SELECT') put(q.v, { v: e.target.value }); else if (e.target.id === 'pic' && e.target.files[0]) this.picture(n, e.target.files[0]); };
    box.onfocusin = e => { const k = e.target.dataset.x || e.target.dataset.n || e.target.dataset.p; if (k && k !== this.key && t.in[k]) { this.pickKey(k); this.dirty = 1; } };
    box.onclick = e => { const k = e.target.dataset?.t; if (!k) return; const i = t.in[k], d = io[1][k]; if (i?.x !== undefined) { const v = read(this.doc, n, k, this.f); put(k, { v }, 1); } else { const v = i?.v ?? d; put(k, { v, x: Array.isArray(d) ? `Point(${v.map(z => +(+z).toFixed(3)).join(', ')})` : typeof d === 'string' ? `Text("${v}")` : String(+(+v).toFixed(3)) }, 1); } $('#f-' + k, box)?.focus(); };
  }
  async picture(n, file) { try { const b = await createImageBitmap(file), s = Math.min(1, 1100 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = b.width * s; c.height = b.height * s; c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); this.mark(); this.pics[n] = c.toDataURL(file.type === 'image/png' || file.type === 'image/webp' ? 'image/webp' : 'image/jpeg', .82); await R?.load(this.pics[n]).p; this.dirty = 1; $('#msg', this.el).textContent = 'Picture added. It stays in this browser.'; } catch { $('#msg', this.el).textContent = 'That file could not be opened as a picture. Try a JPG, PNG or WebP.'; } }
  async save(f) {
    const msg = $('#msg', this.el), id = this.own ? this.item.id : 'u-' + Date.now().toString(36), rec = { name: f.nm.value.trim() || 'Untitled', cat: f.grp.value.trim() || 'Other', say: f.nt.value.trim(), focus: this.sel, doc: this.doc };
    try { const pics = Object.fromEntries(Object.entries(this.pics).filter(([k]) => this.doc.tools[k])); const done = await store.save(id, rec, pics); draft(null); toast = done; msg.textContent = done; if (this.own && this.item.id === id && find(id) && location.hash === '#' + id) { this.item = { ...find(id), media: this.pics }; } else location.hash = id; } catch (e) { msg.textContent = 'It did not save. ' + e.message; }
  }
  tick(ts) {
    const dt = this.at ? ts - this.at : 0; this.at = ts; if (this.play) this.f = (this.f + dt / 1000 * FPS) % this.dur; else if (!this.dirty && !this.wait) return; this.wait = this.dirty && this.boot === undefined ? (this.boot = 1, 30) : Math.max(0, (this.wait || 0) - 1); this.show();
  }
  show() {
    const i = this.item, f = Math.floor(this.f); this.n = (this.n || 0) + 1; $('#scrub', this.el).value = f; $('#fr', this.el).textContent = `Frame ${f}`;
    if (!this.doc) { paint(i, this.stage, this.f); this.dirty = 0; return; }
    if (R) {
      this.err.clear(); const outN = Object.keys(this.doc.tools).find(k => this.doc.tools[k].id === 'MediaOut'); R.size(1280); let o = R.render(this.doc, f, this.pics, this.err); R.draw(o[outN], this.stage);
      if (this.dirty || this.n % 3 === 0) { R.size(480); o = R.render(this.doc, f, this.pics); for (const n in this.th) R.draw(o[n], this.th[n], isMask(this.doc.tools[n])); }
    } else { paint(i, this.stage, f); this.doc.tools[this.sel] && read(this.doc, this.sel, this.key, f, 0, this.err); }
    const me = this.err.get(this.sel + '.' + this.key) || ''; $$('.set .err').forEach(e => e.textContent = this.err.get(this.sel + '.' + e.dataset.e) || ''); const ce = $('.expr .err', this.el); if (ce) ce.textContent = this.err.get(i.focus + '.' + i.key) || ''; this.curve(f, me); this.dirty = 0;
  }
  curve(f, bad) {
    const cv = $('.curve canvas', this.el), p = $('#legend', this.el), k = this.key, d = TOOLS[this.doc.tools[this.sel]?.id]?.[1]?.[k]; if (!k || d === undefined) { cv.hidden = true; p.textContent = ''; return; } const now = read(this.doc, this.sel, k, f), txt = typeof d === 'string'; cv.hidden = txt;
    p.innerHTML = `<span>${esc(this.sel)}, ${esc(nice(k))}: <b>${esc(say(now))}</b></span>${Array.isArray(d) ? '<span class="k1">X</span><span class="k2">Y</span>' : ''}${bad ? '<span class="err">Showing the plain value until the expression is fixed</span>' : ''}`; if (txt) return;
    const W = cv.clientWidth || 600, H = 112, r = Math.min(2, devicePixelRatio || 1); if (cv.width !== Math.round(W * r)) { cv.width = Math.round(W * r); cv.height = H * r; }
    if (!this.cv) { this.cv = []; const st = Math.max(1, Math.floor(this.dur / 240)); for (let q = 0; q < this.dur; q += st) { const v = read(this.doc, this.sel, k, q); this.cv.push([q, ...(Array.isArray(v) ? v : [v])]); } }
    const x = cv.getContext('2d'), P = this.cv; x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, W, H); let lo = Infinity, hi = -Infinity; for (const [, ...v] of P) for (const q of v) { lo = Math.min(lo, q); hi = Math.max(hi, q); } if (hi - lo < 1e-6) { lo -= .5; hi += .5; } const X = q => 5 + q / Math.max(1, this.dur - 1) * (W - 10), Y = v => H - 12 - (v - lo) / (hi - lo) * (H - 24);
    x.lineWidth = 2.5; x.lineJoin = 'round'; for (let j = 1; j < P[0].length; j++) { x.strokeStyle = j === 1 ? '#5b3fd6' : '#e98a17'; x.beginPath(); P.forEach((q, n) => n ? x.lineTo(X(q[0]), Y(q[j])) : x.moveTo(X(q[0]), Y(q[j]))); x.stroke(); } x.fillStyle = '#17151f'; x.fillRect(X(f) - .75, 0, 1.5, H); (Array.isArray(now) ? now : [now]).forEach((v, j) => { x.fillStyle = j ? '#e98a17' : '#5b3fd6'; x.beginPath(); x.arc(X(f), Y(Math.max(lo, Math.min(hi, v))), 5.5, 0, 7); x.fill(); });
  }
}
let lab = null, toast = '';

/* ---------- adding ---------- */
const START = { 'Picture that moves': { MediaIn1: ['MediaIn', 0, 0], Transform1: ['Transform', 1, 0, { Input: '@MediaIn1', Size: '=1 + 0.1 * math.sin(time / 12)' }], MediaOut1: ['MediaOut', 2, 0, { Input: '@Transform1' }] }, 'Title on a colour': { Background1: ['Background', 0, 0, { TopLeftRed: .73, TopLeftGreen: .65, TopLeftBlue: .98 }], Text1: ['TextPlus', 0, 1, { StyledText: 'Your title', Size: .2, Red1: .09, Green1: .08, Blue1: .13, End: '=math.min(1, time / 30)' }], Merge1: ['Merge', 1, 0, { Background: '@Background1', Foreground: '@Text1' }], MediaOut1: ['MediaOut', 2, 0, { Input: '@Merge1' }] }, 'Shape with a mask': { Background1: ['Background', 0, 0, { TopLeftRed: .36, TopLeftGreen: .25, TopLeftBlue: .84, EffectMask: '@Rectangle1' }], Rectangle1: ['RectangleMask', 0, 1, { Width: .4, Height: .3, CornerRadius: 1 }], MediaOut1: ['MediaOut', 1, 0, { Input: '@Background1' }] }, 'Two pictures, one Merge': { MediaIn1: ['MediaIn', 0, 0], MediaIn2: ['MediaIn', 0, 1], Merge1: ['Merge', 1, 0, { Background: '@MediaIn1', Foreground: '@MediaIn2', Size: .6 }], MediaOut1: ['MediaOut', 2, 0, { Input: '@Merge1' }] } };
let fresh = null; const draft = v => { fresh = v; };
const open = (doc, name) => { const ids = Object.keys(doc.tools), focus = ids.find(k => Object.values(doc.tools[k].in).some(i => i.x !== undefined || i.k)) || ids.find(k => TOOLS[doc.tools[k].id]) || ids[0]; draft({ kind: 'yours', id: 'u-' + Date.now().toString(36), name, cat: 'My presets', say: '', focus, doc }); location.hash = fresh.id; };
$('#starts').innerHTML = Object.keys(START).map(k => `<button class="btn" type="button">${k}</button>`).join(''); $('#starts').onclick = e => { const k = e.target.closest('button')?.textContent; if (k) open(graph(96, START[k]), k); };
$('#read').onclick = async () => {
  const t = $('#paste').value.trim(), er = $('#perr'); er.textContent = ''; if (!t) { er.textContent = 'Paste some nodes first.'; return; }
  try { if (t.startsWith('[')) { const a = JSON.parse(t).filter(p => p?.doc?.tools && p.name); if (!a.length) throw new Error('No presets found in that text.'); for (const [n, p] of a.entries()) await store.save('u-' + (Date.now() + n).toString(36), p); $('#paste').value = ''; location.hash = 'yours'; return; } const d = store.clean(fromSetting(t)); $('#paste').value = ''; open(d, 'Pasted nodes'); } catch (e) { er.textContent = e instanceof SyntaxError ? 'That text is incomplete. Copy it again and paste everything.' : e.message; }
};
$('#export').onclick = async () => { const l = store.list().map(({ name, cat, say, focus, doc }) => ({ name, cat, say, focus, doc })); $('#exmsg').textContent = !l.length ? 'You have no presets to copy yet.' : await copy(JSON.stringify(l)) ? `Copied ${l.length}.` : 'Copying is blocked here.'; };

/* ---------- routes ---------- */
function route() {
  const id = decodeURIComponent(location.hash.slice(1)), was = $('#home').hidden ? null : tab; if (was) scroll[was] = scrollY; if (id === 'main') return; lab?.end();
  const it = TABS[id] || id === 'make' ? null : find(id) || (fresh?.id === id ? fresh : null); $('#item').hidden = !it; $('#make').hidden = id !== 'make'; $('#home').hidden = !!it || id === 'make';
  if (it) { document.title = it.name + ' | Nodebook'; lab = new Lab(it, $('#item')); scrollTo(0, 0); }
  else if (id === 'make') { document.title = 'Add a preset | Nodebook'; scrollTo(0, 0); }
  else { const nt = TABS[id] ? id : 'expressions'; if (nt !== tab) { cat = 'All'; $('#q').value = ''; } tab = nt; document.title = 'Nodebook'; grid(); scrollTo(0, was ? 0 : scroll[tab] || 0); }
  if (!it) $('#item').innerHTML = ''; const cur = it ? { expression: 'expressions', node: 'nodes', preset: 'presets', yours: 'yours' }[it.kind] : id === 'make' ? '' : tab; $$('nav a').forEach(a => a.hash === '#' + cur ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
}
$('#q').oninput = () => grid(); $('#chips').onclick = e => { const b = e.target.closest('button'); if (b) { cat = b.textContent; grid(); $$('#chips button').find(q => q.textContent === cat)?.focus(); } };
$('#lucky').onclick = () => { const a = every(); location.hash = a[Math.floor(Math.random() * a.length)].id; };
store.onChange(() => { const id = location.hash.slice(1); if (!lab && id.startsWith('u-') && find(id)) return route(); if (!$('#home').hidden && tab === 'yours') grid(); });
$('#credits').textContent = 'Photographs from Unsplash by Thomas Lefebvre, Dietmar Becker, Victor Erixon, Orlova Maria, hieu le, Alexander Dimitrov, Jens Lelie, Brian Gonzalez, Mr. Marco, Alejandro Escamilla, Margaret Barley and Josh Felise.';
addEventListener('hashchange', route); route(); document.fonts?.load('700 40px "Open Sans"').then(() => { if (R) { R.txt.clear(); tiles.forEach(t => t.dirty = true); if (lab) lab.dirty = 1; } }); requestAnimationFrame(loop);
if (/[?&]test/.test(location.search)) window.__nb = { R, every, paint, still, store, read, toSetting, fromSetting, get lab() { return lab; } };
