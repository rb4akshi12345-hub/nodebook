// The slice of Lua that Fusion expressions use, run by a small interpreter (never eval).
import NOISE from './noise.js';

const KW = new Set(['and', 'or', 'not', 'if', 'then', 'else', 'elseif', 'end', 'return', 'local', 'true', 'false', 'nil', 'for', 'do', 'while']);
function lex(s) {
  const out = []; let i = 0;
  const re = /\s+|--[^\n]*|(\d+\.?\d*(?:[eE][-+]?\d+)?|\.\d+)|([A-Za-z_]\w*)|"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|(\.\.|==|~=|<=|>=|[-+*\/%^#<>=(){}\[\];:,.])/y;
  while (i < s.length) {
    re.lastIndex = i; const m = re.exec(s); if (!m) throw new Error(`Unexpected “${s[i]}”`); i = re.lastIndex;
    if (m[1] !== undefined) out.push({ t: 'num', v: +m[1] }); else if (m[2]) out.push({ t: KW.has(m[2]) ? m[2] : 'id', v: m[2] });
    else if (m[3] !== undefined || m[4] !== undefined) out.push({ t: 'str', v: (m[3] ?? m[4]).replace(/\\n/g, '\n').replace(/\\(.)/g, '$1') }); else if (m[5]) out.push({ t: m[5], v: m[5] });
  }
  out.push({ t: 'eof', v: 'the end' }); return out;
}
const BIN = { or: 1, and: 2, '<': 3, '>': 3, '<=': 3, '>=': 3, '~=': 3, '==': 3, '..': 4, '+': 5, '-': 5, '*': 6, '/': 6, '%': 6, '^': 8 };
const truthy = v => v !== null && v !== undefined && v !== false;
const num = v => { const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? +v : NaN; if (Number.isNaN(n) && typeof v !== 'number') throw new Error(`Expected a number, got ${v === null || v === undefined ? 'nothing' : typeof v === 'object' ? 'a point or table' : `“${v}”`}`); return n; };
export const str = v => v === null || v === undefined ? 'nil' : typeof v === 'number' ? (Number.isInteger(v) ? String(v) : String(+v.toPrecision(14))) : String(v);
const RET = Symbol();

export function compile(src) {
  const block = src.trimStart().startsWith(':'), T = lex(block ? src.trimStart().slice(1) : src); let k = 0;
  const at = t => T[k].t === t, take = t => at(t) && T[k++], need = t => take(t) || (() => { throw new Error(`Expected “${t}” before “${T[k].v}”`); })();
  const list = () => { const a = [expr()]; while (take(',')) a.push(expr()); return a; };
  function prim() {
    let e, tk = T[k++];
    if (tk.t === 'num' || tk.t === 'str') e = () => tk.v; else if (tk.t === 'true') e = () => true; else if (tk.t === 'false') e = () => false; else if (tk.t === 'nil') e = () => null;
    else if (tk.t === 'id') e = c => { for (let s = c; s; s = s.up) if (tk.v in s.v) return s.v[tk.v]; const g = c.global(tk.v); if (g === undefined) throw new Error(`Nothing is called “${tk.v}”`); return g; };
    else if (tk.t === '(') { e = expr(); need(')'); }
    else if (tk.t === '{') { const a = []; while (!at('}')) { a.push(expr()); if (!take(',') && !take(';')) break; } need('}'); e = c => ({ list: a.map(f => f(c)) }); }
    else throw new Error(`Unexpected “${tk.v}”`);
    for (;;) {
      if (take('.')) { const n = need('id').v, o = e; e = c => get(o(c), n); }
      else if (take('[')) { const i = expr(); need(']'); const o = e; e = c => get(o(c), i(c)); }
      else if (at(':') && T[k + 1].t === 'id') { k++; const n = need('id').v; need('('); const a = at(')') ? [] : list(); need(')'); const o = e; e = c => { const s = o(c), f = typeof s === 'string' ? STR[n] : s?.[n]; if (typeof f !== 'function') throw new Error(`“${n}” is not available here`); return typeof s === 'string' ? f(s, ...a.map(x => x(c))) : f(...a.map(x => x(c))); }; }
      else if (take('(')) { const a = at(')') ? [] : list(); need(')'); const o = e; e = c => { const f = o(c); if (typeof f !== 'function') throw new Error('That is not a function'); return f(...a.map(x => x(c))); }; }
      else return e;
    }
  }
  function unary() {
    if (take('-')) { const e = expr(7); return c => -num(e(c)); } if (take('not')) { const e = expr(7); return c => !truthy(e(c)); }
    if (take('#')) { const e = expr(7); return c => { const v = e(c); return typeof v === 'string' ? v.length : v.list.length; }; } return prim();
  }
  function expr(min = 0) {
    let l = unary();
    for (;;) {
      const op = T[k].t, p = BIN[op]; if (!p || p < min || (p === min && min && op !== '^' && op !== '..')) return l;
      if (min && p <= min && op !== '^' && op !== '..') return l; k++;
      const a = l, b = expr(op === '^' ? 7.5 : op === '..' ? 3.5 : p);
      l = op === 'and' ? c => { const x = a(c); return truthy(x) ? b(c) : x; } : op === 'or' ? c => { const x = a(c); return truthy(x) ? x : b(c); } : OPS[op](a, b);
    }
  }
  function body(...ends) {
    const st = [];
    while (!ends.some(at) && !at('eof')) {
      if (take(';')) continue;
      if (take('return')) { const e = expr(); take(';'); st.push(c => { c.out.v = e(c); return RET; }); break; }
      if (take('local')) { const n = [need('id').v]; while (take(',')) n.push(need('id').v); const v = take('=') ? list() : []; st.push(c => { const r = v.map(f => f(c)); n.forEach((x, i) => c.v[x] = r[i] ?? null); }); continue; }
      if (take('if')) {
        const arms = []; let el = null; let q = expr(); need('then'); arms.push([q, body('elseif', 'else', 'end')]);
        while (take('elseif')) { q = expr(); need('then'); arms.push([q, body('elseif', 'else', 'end')]); } if (take('else')) el = body('end'); need('end');
        st.push(c => { for (const [t, b] of arms) if (truthy(t(c))) return b(kid(c)); return el?.(kid(c)); }); continue;
      }
      if (take('for')) { const n = need('id').v; need('='); const a = expr(); need(','); const b = expr(), s = take(',') ? expr() : () => 1; need('do'); const bd = body('end'); need('end'); st.push(c => { const e = b(c), d = s(c); for (let i = a(c), g = 0; d > 0 ? i <= e : i >= e; i += d) { if (++g > 5000) throw new Error('Loop is too long'); const q = kid(c); q.v[n] = i; if (bd(q) === RET) return RET; } }); continue; }
      if (at('id') && T[k + 1].t === '=') { const n = need('id').v; k++; const e = expr(); st.push(c => { let s = c; while (s && !(n in s.v)) s = s.up; (s || c).v[n] = e(c); }); continue; }
      const e = expr(); st.push(c => { e(c); });
    }
    return c => { for (const s of st) if (s(c) === RET) return RET; };
  }
  const run = block ? body() : (e => c => { c.out.v = e(c); })(expr());
  if (!at('eof')) throw new Error(`Did not expect “${T[k].v}”`);
  return global => { const c = { v: {}, up: null, out: { v: null }, global }; run(c); return c.out.v; };
}
const kid = c => ({ v: {}, up: c, out: c.out, global: c.global });
const get = (o, n) => {
  if (o === null || o === undefined) throw new Error(`Cannot read “${n}” from nothing`);
  if (Array.isArray(o)) { if (n === 'X') return o[0]; if (n === 'Y') return o[1]; throw new Error('Read a point with .X or .Y'); } if (o.list) return o.list[n - 1] ?? null; if (o.read) return o.read(n);
  const v = o[n]; if (v === undefined) throw new Error(`“${n}” is not available`); return v;
};
const mod = (a, b) => { const r = a % b; return r !== 0 && (r < 0) !== (b < 0) ? r + b : r; };
const eq = (a, b) => a === b || (a == null && b == null);
const two = f => (a, b) => c => f(num(a(c)), num(b(c)));
const OPS = {
  '+': two((x, y) => x + y), '-': two((x, y) => x - y), '*': two((x, y) => x * y), '/': two((x, y) => x / y), '%': two(mod), '^': two((x, y) => x ** y), '<': two((x, y) => x < y), '>': two((x, y) => x > y), '<=': two((x, y) => x <= y), '>=': two((x, y) => x >= y),
  '==': (a, b) => c => eq(a(c), b(c)), '~=': (a, b) => c => !eq(a(c), b(c)), '..': (a, b) => c => str(a(c)) + str(b(c)),
};
const fmt = (f, ...a) => { let i = 0; return f.replace(/%(-?0?)(\d*)(?:\.(\d+))?([dfgsixX%])/g, (_, z, w, p, t) => { if (t === '%') return '%'; const v = a[i++]; let s = t === 's' ? str(v) : t === 'f' ? num(v).toFixed(p ?? 6) : t === 'g' ? String(+num(v).toPrecision(6)) : t === 'x' ? Math.trunc(v).toString(16) : t === 'X' ? Math.trunc(v).toString(16).toUpperCase() : String(Math.trunc(num(v))); w = +w || 0; return z === '-' ? s.padEnd(w) : z === '0' && s[0] === '-' ? '-' + s.slice(1).padStart(w - 1, '0') : s.padStart(w, z === '0' ? '0' : ' '); }); };
const cut = (s, a, b = -1) => { const n = s.length; a = Math.trunc(a); b = Math.trunc(b); if (a < 0) a = Math.max(n + a + 1, 1); if (a === 0) a = 1; if (b < 0) b = n + b + 1; return s.slice(a - 1, b); };
const STR = { sub: cut, format: fmt, upper: s => s.toUpperCase(), lower: s => s.toLowerCase(), len: s => s.length, rep: (s, n) => s.repeat(Math.max(0, Math.min(500, Math.trunc(n)))), reverse: s => [...s].reverse().join(''), char: (...n) => String.fromCharCode(...n), byte: (s, i = 1) => s.charCodeAt(i - 1) };
let seed = 1; const rnd = () => { seed = (seed * 16807 + 11) % 2147483647; return seed / 2147483647; };
export const noise = x => { const n = NOISE.length - 1; let i = mod(x / .05, n); const k = Math.floor(i); return (NOISE[k] + (NOISE[k + 1] - NOISE[k]) * (i - k)) / 1000; };
const M = { sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, atan2: Math.atan2, abs: Math.abs, floor: Math.floor, ceil: Math.ceil, sqrt: Math.sqrt, exp: Math.exp, log: Math.log, pow: Math.pow, min: Math.min, max: Math.max, fmod: (a, b) => a % b, mod, deg: r => r * 180 / Math.PI, rad: d => d * Math.PI / 180, pi: Math.PI, huge: Infinity,
  random: (a, b) => a === undefined ? rnd() : b === undefined ? 1 + Math.floor(rnd() * a) : a + Math.floor(rnd() * (b - a + 1)), randomseed: s => { seed = (Math.abs(Math.floor(s)) * 48271 + 12345) % 2147483647 || 1; rnd(); rnd(); } };
export const GLOBALS = { ...Object.fromEntries(['sin', 'cos', 'tan', 'abs', 'floor', 'ceil', 'sqrt', 'exp', 'min', 'max'].map(k => [k, M[k]])), math: M, string: STR, bmd: { noise: x => noise(num(x)) }, iif: (c, a, b) => truthy(c) ? a : b, Point: (x, y) => [num(x), num(y)], Text: v => str(v), tostring: str, tonumber: v => { const n = parseFloat(v); return Number.isNaN(n) ? null : n; } };
