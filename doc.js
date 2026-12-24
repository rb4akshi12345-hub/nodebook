// A document is a Fusion graph: { dur, tools: { Name: { id, pos:[c,r], in: { Key: {v}|{x}|{src}|{k} } } } }
// v = value, x = expression, src = connected node, k = keyframes [[frame, value], ...]
import { compile, GLOBALS } from './lua.js';

const P = [.5, .5];
// id: [inputs that take a wire, settings and their defaults]
export const TOOLS = {
  MediaIn: [[], {}], MediaOut: [['Input'], {}],
  Background: [['EffectMask'], { Type: 'Solid', TopLeftRed: 0, TopLeftGreen: 0, TopLeftBlue: 0, TopLeftAlpha: 1, TopRightRed: 0, TopRightGreen: 0, TopRightBlue: 0, TopRightAlpha: 1, BottomLeftRed: 0, BottomLeftGreen: 0, BottomLeftBlue: 0, BottomLeftAlpha: 1, BottomRightRed: 0, BottomRightGreen: 0, BottomRightBlue: 0, BottomRightAlpha: 1 }],
  TextPlus: [['EffectMask'], { StyledText: '', Font: 'Open Sans', Style: 'Bold', Size: .08, Center: P, CharacterSpacing: 1, LineSpacing: 1, Start: 0, End: 1, AngleZ: 0, Red1: 1, Green1: 1, Blue1: 1 }],
  FastNoise: [['EffectMask'], { Center: P, Detail: 2, Contrast: 1, Brightness: 0, XScale: 2, Angle: 0, Seethe: 0, SeetheRate: 0, Color1Red: 0, Color1Green: 0, Color1Blue: 0, Color1Alpha: 0, Color2Red: 1, Color2Green: 1, Color2Blue: 1, Color2Alpha: 1 }],
  RectangleMask: [['EffectMask'], { Center: P, Width: .5, Height: .5, CornerRadius: 0, Angle: 0, SoftEdge: 0, BorderWidth: 0, Solid: 1, Invert: 0, Level: 1 }],
  EllipseMask: [['EffectMask'], { Center: P, Width: .5, Height: .5, Angle: 0, SoftEdge: 0, BorderWidth: 0, Solid: 1, Invert: 0, Level: 1, WritePosition: 0, WriteLength: 1, CapStyle: 1 }],
  Merge: [['Background', 'Foreground', 'EffectMask'], { Center: P, Size: 1, Angle: 0, ApplyMode: 'Normal', Blend: 1 }],
  Dissolve: [['Background', 'Foreground', 'EffectMask'], { Mix: .5 }],
  Transform: [['Input', 'EffectMask'], { Center: P, Pivot: P, Size: 1, Aspect: 1, Angle: 0, UseSizeAndAspect: 1, XSize: 1, YSize: 1, Edges: 0, Blend: 1 }],
  Crop: [['Input'], { XOffset: 0, YOffset: 0, XSize: 1280, YSize: 720 }],
  CameraShake: [['Input'], { XDeviation: .2, YDeviation: .2, RotationDeviation: .2, Randomness: .5, OverallStrength: 1, Speed: .8 }],
  CornerPositioner: [['Input'], { TopLeft: [.1, .9], TopRight: [.9, 1], BottomLeft: [0, .3], BottomRight: [1, .1] }],
  Blur: [['Input', 'EffectMask'], { XBlurSize: 1, Blend: 1 }],
  DirectionalBlur: [['Input', 'EffectMask'], { Type: 0, Center: P, Length: 0, Angle: 0, Blend: 1 }],
  SoftGlow: [['Input', 'EffectMask'], { Threshold: 0, Gain: 2, XGlowSize: 10, Blend: 1 }],
  Glow: [['Input', 'EffectMask'], { XGlowSize: 10, Glow: .5, Blend: 1 }],
  Sharpen: [['Input', 'EffectMask'], { Amount: 1, Blend: 1 }],
  BrightnessContrast: [['Input', 'EffectMask'], { Gain: 1, Lift: 0, Gamma: 1, Contrast: 0, Brightness: 0, Saturation: 1, Blend: 1 }],
  ColorCorrector: [['Input', 'EffectMask'], { WheelHue1: 0, Saturation1: 1, MasterRGBContrast: 1, MasterRGBGain: 1, MasterRGBLift: 0, MasterRGBGamma: 1, MasterRedGain: 1, MasterGreenGain: 1, MasterBlueGain: 1, Blend: 1 }],
  ChannelBoolean: [['Background', 'Foreground', 'EffectMask'], { Operation: 0, ToRed: 0, ToGreen: 1, ToBlue: 2, ToAlpha: 3 }],
  DeltaKeyer: [['Input', 'EffectMask'], { BackgroundRed: .5, BackgroundGreen: .5, BackgroundBlue: .5, Gain: 1, LowThreshold: 0, HighThreshold: 1, SpillMethod: 'None', SpillSuppression: 1 }],
  LumaKeyer: [['Input', 'EffectMask'], { Low: 0, High: 1, Invert: 0 }],
  MatteControl: [['Background', 'Foreground', 'EffectMask'], { MatteCombine: 0, PostMultiplyImage: 0, MatteBlur: 0, MatteGamma: 1 }],
  Displace: [['Input', 'Foreground', 'EffectMask'], { Type: 0, Center: P, RefractionStrength: 0, XRefraction: 0, YRefraction: 0, XOffset: 0, YOffset: 0 }],
  Drip: [['Input', 'EffectMask'], { Center: P, Amplitude: .1, Dampening: .1, Frequency: 10, Phase: 0 }],
  Vortex: [['Input', 'EffectMask'], { Center: P, Size: .5, Angle: 0, Power: 1 }],
  Shadow: [['Input'], { ShadowOffset: [.52, .48], Softness: .01, Red: 0, Green: 0, Blue: 0, Alpha: 1 }],
  Trails: [['Input'], { Gain: .9 }], TimeSpeed: [['Input'], { Speed: 1, Delay: 0 }], TimeStretcher: [['Input'], { SourceTime: 0 }],
  'Fuse.Duplicate': [['Background', 'EffectMask'], { Copies: 1, Center: P, Pivot: P, XSize: 1, Angle: 0, TimeOffset: 0, Blend: 1 }],
  'Fuse.OCLRays': [['Image', 'EffectMask'], { Center: P, Decay: .01, Weight: 3, Exposure: 1, Threshold: .8, MergeOver: 1 }],
};
export const LABEL = { TextPlus: 'Text+', RectangleMask: 'Rectangle', EllipseMask: 'Ellipse', ChannelBoolean: 'Channel Booleans', BrightnessContrast: 'Brightness Contrast', ColorCorrector: 'Color Corrector', DirectionalBlur: 'Directional Blur', SoftGlow: 'Soft Glow', DeltaKeyer: 'Delta Keyer', LumaKeyer: 'Luma Keyer', MatteControl: 'Matte Control', CornerPositioner: 'Corner Positioner', CameraShake: 'Camera Shake', FastNoise: 'Fast Noise', TimeSpeed: 'Time Speed', TimeStretcher: 'Time Stretcher', 'Fuse.Duplicate': 'Duplicate', 'Fuse.OCLRays': 'Rays' };
const ALIAS = {};
const REAL = Object.fromEntries(Object.entries(ALIAS).map(([a, b]) => [b, a]));
const MASKS = /Mask$/;
export const isMask = t => !!t && (MASKS.test(t.id) || t.id === 'PolylineMask');
export const mainIn = id => (TOOLS[id]?.[0] || ['Input'])[0];

/* ---- short form used by the data files ---- */
// ['Transform', col, row, { Size: '=1 + time / 24', Input: '@MediaIn1', Angle: 20, Center: [.5,.5], StyledText: 'Hi', Size: {k:[[0,1],[20,2]]} }]
export function graph(dur, spec) {
  const tools = {};
  for (const [n, [id, c, r, inp = {}]] of Object.entries(spec)) tools[n] = { id, pos: [c, r], in: Object.fromEntries(Object.entries(inp).map(([k, v]) => [k, typeof v === 'string' && v[0] === '@' ? { src: v.slice(1) } : typeof v === 'string' && v[0] === '=' ? { x: v.slice(1) } : v?.k ? { k: v.k } : { v }])) };
  return { dur, tools };
}
export const clone = d => JSON.parse(JSON.stringify(d));

/* ---- reading a setting at a frame ---- */
const cache = new Map();
const comp = src => { if (!cache.has(src)) { let r; try { r = { f: compile(src) }; } catch (e) { r = { e: e.message }; } cache.set(src, r); if (cache.size > 900) cache.delete(cache.keys().next().value); } return cache.get(src); };
export const check = src => comp(src).e || null;
const mix = (a, b, p) => Array.isArray(a) ? a.map((q, i) => q + (b[i] - q) * p) : a + (b - a) * p;
function keyed(k, f) { // smooth keyframes; two handles [x,y] per key when they came from Fusion
  if (f <= k[0][0]) return k[0][1]; const z = k.at(-1); if (f >= z[0]) return z[1];
  let i = 0; while (k[i + 1][0] < f) i++; const [x0, y0, , r] = k[i], [x3, y3, l] = k[i + 1];
  if (r && l && typeof y0 === 'number') { let a = 0, b = 1; const B = (p, q, s, t, u) => { const v = 1 - u; return v * v * v * p + 3 * v * v * u * q + 3 * v * u * u * s + u * u * u * t; }; for (let j = 0; j < 24; j++) { const m = (a + b) / 2; B(x0, r[0], l[0], x3, m) < f ? a = m : b = m; } return B(y0, r[1], l[1], y3, a); }
  return mix(y0, y3, (f - x0) / (x3 - x0));
}
export function read(doc, name, key, f, depth = 0, errs) {
  const t = doc.tools[name], d = TOOLS[t?.id]?.[1]?.[key], i = t?.in[key]; if (!i || i.src) return d; if (i.k) return keyed(i.k, f); if (i.x === undefined) return i.v;
  if (depth > 12) throw new Error('These expressions point at each other');
  const proxy = n => ({ read: k => read(doc, n, k, f, depth + 1), GetValue: (k, q = f) => read(doc, n, k, q, depth + 1), GetInput: (k, q = f) => read(doc, n, k, q, depth + 1) });
  const g = n => n === 'time' ? f : n === 'self' ? { ...proxy(name), read: k => k === key ? i.v ?? d : read(doc, name, k, f, depth + 1) } : n === 'comp' ? { read: k => ({ RenderStart: 0, GlobalStart: 0, RenderEnd: doc.dur - 1, GlobalEnd: doc.dur - 1, CurrentTime: f })[k] ?? null, GetPrefs: k => /Rate/.test(k) ? 24 : /Width/.test(k) ? 1280 : /Height/.test(k) ? 720 : null } : n in GLOBALS ? GLOBALS[n] : n in doc.tools ? proxy(n) : undefined;
  try {
    const c = comp(i.x); if (c.e) throw new Error(c.e); const v = c.f(g);
    if (Array.isArray(d)) { if (!Array.isArray(v) || v.some(Number.isNaN)) throw new Error('This control needs Point(x, y)'); return v; }
    if (typeof d === 'number') { const n = v === true ? 1 : v === false ? 0 : v; if (typeof n !== 'number') throw new Error('This control needs a number'); if (!Number.isFinite(n)) throw new Error('The result is not a finite number'); return n; }
    return v === null ? '' : typeof v === 'number' ? String(v) : v;
  } catch (e) { errs?.set(name + '.' + key, e.message); if (depth) throw e; return i.v ?? d; }
}

/* ---- Fusion's own text format, both ways ---- */
const n4 = v => String(+(+v).toFixed(5)), q = s => '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n') + '"';
// without this, pasted shapes and text arrive at 320 x 240 instead of the timeline size
const FRAME = new Set(['Background', 'TextPlus', 'FastNoise', 'RectangleMask', 'EllipseMask']);
const FUID = new Set(['Type:Background', 'ApplyMode', 'SpillMethod']);
const val = (id, k, v) => Array.isArray(v) ? `{ ${v.map(n4).join(', ')}, }` : typeof v === 'string' ? (FUID.has(k) || FUID.has(k + ':' + id) ? `FuID { ${q(v)}, }` : q(v)) : n4(v);
export function toSetting(doc, { plugs = true } = {}) {
  let s = '{\n\tTools = ordered() {\n', extra = '';
  const plug = n => plugs && doc.tools[n]?.id === 'MediaIn' ? 'Plug_in_' + n : n, pos = t => `Pos = { ${n4(t.pos[0] * 165)}, ${n4(t.pos[1] * 82.5)} }`;
  for (const [n, t] of Object.entries(doc.tools)) {
    if (plugs && t.id === 'MediaOut') continue;
    if (plugs && t.id === 'MediaIn') { s += `\t\t${plug(n)} = PipeRouter {\n\t\t\tCtrlWZoom = false,\n\t\t\tInputs = {\n\t\t\t},\n\t\t\tViewInfo = PipeRouterInfo { ${pos(t)} },\n\t\t},\n`; continue; }
    let b = FRAME.has(t.id) ? '\t\t\t\tUseFrameFormatSettings = Input { Value = 1, },\n' : ''; const inp = { ...t.in }; if (t.id === 'TextPlus') { inp.Font ||= { v: 'Open Sans' }; inp.Style ||= { v: 'Bold' }; }
    for (const [k, i] of Object.entries(inp)) {
      if (i.src) { if (!doc.tools[i.src]) continue; b += `\t\t\t\t${k} = Input { SourceOp = "${plug(i.src)}", Source = "${isMask(doc.tools[i.src]) ? 'Mask' : 'Output'}", },\n`; continue; }
      if (i.k && typeof i.k[0][1] === 'number') { const sp = n + k; b += `\t\t\t\t${k} = Input { SourceOp = "${sp}", Source = "Value", },\n`; extra += `\t\t${sp} = BezierSpline {\n\t\t\tSplineColor = { Red = 180, Green = 150, Blue = 240 },\n\t\t\tKeyFrames = {\n${i.k.map(([f, v, l, r], j) => { const pv = i.k[j - 1], nx = i.k[j + 1]; const lh = l || (pv && [f - (f - pv[0]) / 3, v - (v - pv[1]) / 3]), rh = r || (nx && [f + (nx[0] - f) / 3, v + (nx[1] - v) / 3]); return `\t\t\t\t[${n4(f)}] = { ${n4(v)}, ${lh ? `LH = { ${n4(lh[0])}, ${n4(lh[1])} }, ` : ''}${rh ? `RH = { ${n4(rh[0])}, ${n4(rh[1])} }, ` : ''}},\n`; }).join('')}\t\t\t}\n\t\t},\n`; continue; }
      const d = TOOLS[t.id]?.[1]?.[k], base = i.v ?? (i.k ? i.k[0][1] : d);
      b += `\t\t\t\t${/^[A-Za-z_]\w*$/.test(k) ? k : `["${k}"]`} = Input { ${base !== undefined ? `Value = ${val(t.id, k, base)}, ` : ''}${i.x !== undefined ? `Expression = ${q(i.x)}, ` : ''}},\n`;
    }
    s += `\t\t${n} = ${ALIAS[t.id] || t.id} {\n\t\t\tCtrlWZoom = false,\n\t\t\tInputs = {\n${b}\t\t\t},\n\t\t\tViewInfo = OperatorInfo { ${pos(t)} },\n\t\t},\n`;
  }
  return s + extra + '\t}\n}\n';
}
function parseTable(src) {
  let i = src.indexOf('{'), steps = 0; if (i < 0) throw new Error('This does not look like Fusion nodes. In Resolve, select your nodes and copy them, then paste here.');
  const ws = () => { const m = /^(?:\s+|--[^\n]*)*/.exec(src.slice(i, i + 4000)); i += m[0].length; };
  const word = () => { const m = /^[A-Za-z_][\w.]*/.exec(src.slice(i, i + 200)); if (m) i += m[0].length; return m?.[0]; };
  const string = () => { let o = ''; i++; while (i < src.length && src[i] !== '"') { if (src[i] === '\\') { i++; o += src[i] === 'n' ? '\n' : src[i]; i++; } else o += src[i++]; } i++; return o; };
  function value() {
    if (++steps > 200000) throw new Error('That is too much to read at once'); ws(); const c = src[i];
    if (c === '{') return table(); if (c === '"') return string(); const m = /^[-+]?(?:\d+\.?\d*(?:[eE][-+]?\d+)?|\.\d+)/.exec(src.slice(i, i + 40)); if (m) { i += m[0].length; return +m[0]; }
    const w = word(); if (!w) throw new Error('The nodes seem to be cut off. Copy them again and paste everything.'); if (w === 'true') return true; if (w === 'false') return false; ws(); if (src[i] === '(') { i = src.indexOf(')', i) + 1; ws(); } if (src[i] === '{') { const t = table(); t._ = w; return t; } return w;
  }
  function table() {
    const o = { _a: [] }; i++;
    for (;;) { ws(); if (i >= src.length) throw new Error('The nodes seem to be cut off. Copy them again and paste everything.'); if (src[i] === '}') { i++; return o; } if (src[i] === ',' || src[i] === ';') { i++; continue; }
      const save = i; let k; if (src[i] === '[') { i++; k = value(); ws(); i++; ws(); } else { k = word(); ws(); } if (k !== undefined && src[i] === '=' && src[i + 1] !== '=') { i++; o[k] = value(); } else { i = save; o._a.push(value()); } }
  }
  return table();
}
export function fromSetting(src) {
  const root = parseTable(src), flat = {}, out = {}, group = {};
  const walk = T => { for (const [n, t] of Object.entries(T)) { if (n[0] === '_' || !t || typeof t !== 'object') continue; if (t.Tools) { group[n] = Object.values(t.Outputs || {}).find(o => o?.SourceOp)?.SourceOp; walk(t.Tools); } else flat[n] = t; } };
  walk(root.Tools || root); if (!Object.keys(flat).length) throw new Error('No nodes found in that text.');
  const plain = v => v && typeof v === 'object' ? (v._ === 'FuID' ? v._a[0] : v._a.every(x => typeof x === 'number') && v._a.length >= 2 ? v._a.slice(0, 2) : v.Value !== undefined ? plain(v.Value) : undefined) : v;
  const spline = n => { const t = flat[n]; if (!t || !t.KeyFrames) return null; const k = Object.entries(t.KeyFrames).filter(([f]) => f[0] !== '_').map(([f, d]) => [+f, d._a[0], d.LH?._a, d.RH?._a]).sort((a, b) => a[0] - b[0]); return k.length ? k : null; };
  let last = 0; const ps = [];
  for (const [n, t] of Object.entries(flat)) {
    if (/Spline$|Path$|^StyledText/.test(t._ || '') && !t.ViewInfo?.Pos) continue;
    const id = t._ === 'PipeRouter' ? (n.startsWith('Plug_in_') ? 'MediaIn' : 'PipeRouter') : t._ === 'Loader' ? 'MediaIn' : t._ === 'Saver' ? 'MediaOut' : REAL[t._] || t._;
    const p = t.ViewInfo?.Pos?._a || [last += 165, 0]; ps.push(p); const inp = {};
    for (const [k, i] of Object.entries(t.Inputs || {})) {
      if (k[0] === '_' || !i || typeof i !== 'object') continue; const so = i.SourceOp && (group[i.SourceOp] || i.SourceOp);
      if (so) { const k2 = spline(so); if (k2) { inp[k] = { k: k2 }; continue; } const pth = flat[so]; if (pth?._ === 'XYPath') { const X = spline(pth.Inputs?.X?.SourceOp), Y = spline(pth.Inputs?.Y?.SourceOp); inp[k] = { v: [X ? X[0][1] : .5, Y ? Y[0][1] : .5] }; if (X || Y) { const fs = [...new Set([...(X || []), ...(Y || [])].map(z => z[0]))].sort((a, b) => a - b); inp[k] = { k: fs.map(f => [f, [X ? keyed(X, f) : .5, Y ? keyed(Y, f) : .5]]) }; } continue; } if (flat[so] && !/Path$/.test(flat[so]._)) inp[k] = { src: so }; continue; }
      const v = plain(i.Value); if (i.Expression) inp[k] = { x: i.Expression, ...(v !== undefined ? { v } : {}) }; else if (v !== undefined && typeof v !== 'object' || Array.isArray(v)) inp[k] = { v };
    }
    out[n] = { id, pos: [p[0] / 165, p[1] / 82.5], in: inp };
  }
  const x0 = Math.min(...ps.map(p => p[0])) / 165, y0 = Math.min(...ps.map(p => p[1])) / 82.5; for (const t of Object.values(out)) { t.pos[0] -= x0; t.pos[1] -= y0; }
  const rename = {}; for (const n of Object.keys(out)) if (n.startsWith('Plug_in_')) rename[n] = n.slice(8);
  const tools = {}; for (const [n, t] of Object.entries(out)) { for (const i of Object.values(t.in)) if (rename[i.src]) i.src = rename[i.src]; tools[rename[n] || n] = t; }
  if (!Object.values(tools).some(t => t.id === 'MediaOut')) { const used = new Set(Object.values(tools).flatMap(t => Object.values(t.in).map(i => i.src))); const end = Object.entries(tools).filter(([n, t]) => !used.has(n) && !isMask(t)).sort((a, b) => b[1].pos[0] - a[1].pos[0])[0]; if (end) tools.MediaOut1 = { id: 'MediaOut', pos: [end[1].pos[0] + 1, end[1].pos[1]], in: { Input: { src: end[0] } } }; }
  const kf = Object.values(tools).flatMap(t => Object.values(t.in).flatMap(i => i.k ? [i.k.at(-1)[0]] : []));
  return { dur: Math.max(72, Math.min(480, Math.ceil((Math.max(0, ...kf) + 24) / 24) * 24)), tools };
}
