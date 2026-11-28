// Inkboard scientific calculator: a small, safe expression parser (no eval).
// Supports + − × ÷ ^ ! %, brackets, implicit multiplication (2π, hc/λ, 3(4+5)),
// E-notation (6.6E-34), functions, physical constants and Ans.

export const CONSTS = {
  'π': [Math.PI, 'pi'], pi: [Math.PI, 'pi'], e: [Math.E, "Euler's number"],
  c: [299792458, 'speed of light (m/s)'],
  h: [6.62607015e-34, 'Planck constant (J s)'],
  'ħ': [6.62607015e-34 / (2 * Math.PI), 'reduced Planck constant (J s)'], hbar: [6.62607015e-34 / (2 * Math.PI), 'reduced Planck constant (J s)'],
  qe: [1.602176634e-19, 'elementary charge (C)'],
  me: [9.1093837015e-31, 'electron mass (kg)'],
  mp: [1.67262192369e-27, 'proton mass (kg)'],
  mn: [1.67492749804e-27, 'neutron mass (kg)'],
  NA: [6.02214076e23, 'Avogadro constant (1/mol)'],
  kB: [1.380649e-23, 'Boltzmann constant (J/K)'],
  R: [8.314462618, 'gas constant (J/mol K)'],
  G: [6.6743e-11, 'gravitational constant (N m²/kg²)'],
  g: [9.8, 'acceleration due to gravity (m/s²)'],
  'ε0': [8.8541878128e-12, 'permittivity of free space (F/m)'], eps0: [8.8541878128e-12, 'permittivity of free space (F/m)'],
  'μ0': [1.25663706212e-6, 'permeability of free space (H/m)'], mu0: [1.25663706212e-6, 'permeability of free space (H/m)'],
  k: [8.9875517923e9, 'Coulomb constant 1/4πε₀ (N m²/C²)'],
  sigma: [5.670374419e-8, 'Stefan–Boltzmann constant (W/m² K⁴)'],
  eV: [1.602176634e-19, 'electronvolt (J)'],
  u: [1.66053906660e-27, 'atomic mass unit (kg)'],
};

const r = (deg, x) => deg ? x * Math.PI / 180 : x;
const ir = (deg, x) => deg ? x * 180 / Math.PI : x;
const tidy = x => Math.abs(x) < 1e-15 ? 0 : x;
function fact(n) {
  if (n < 0 || !Number.isInteger(n)) throw new Error('x! needs a whole number');
  if (n > 170) return Infinity;
  let p = 1; for (let i = 2; i <= n; i++) p *= i; return p;
}
const FUNCS = {
  sin: (x, d) => tidy(Math.sin(r(d, x))), cos: (x, d) => tidy(Math.cos(r(d, x))),
  tan: (x, d) => { const c = Math.cos(r(d, x)); if (Math.abs(c) < 1e-15) throw new Error('tan is undefined here'); return tidy(Math.sin(r(d, x)) / c); },
  sec: (x, d) => 1 / Math.cos(r(d, x)), csc: (x, d) => 1 / Math.sin(r(d, x)), cot: (x, d) => Math.cos(r(d, x)) / Math.sin(r(d, x)),
  asin: (x, d) => ir(d, Math.asin(x)), acos: (x, d) => ir(d, Math.acos(x)), atan: (x, d) => ir(d, Math.atan(x)),
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  ln: Math.log, log: Math.log10, log2: Math.log2, exp: Math.exp,
  sqrt: Math.sqrt, '√': Math.sqrt, cbrt: Math.cbrt, abs: Math.abs,
  floor: Math.floor, ceil: Math.ceil, round: Math.round,
};
const NAMES = [...Object.keys(CONSTS), ...Object.keys(FUNCS), 'Ans', 'ans'].sort((a, b) => b.length - a.length);

function lex(src) {
  const s = src.replace(/\s+/g, '').replace(/\*\*/g, '^'), out = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/[0-9.]/.test(ch)) {
      const m = s.slice(i).match(/^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/);
      if (!m) throw new Error('Bad number');
      out.push({ t: 'num', v: parseFloat(m[0]) }); i += m[0].length; continue;
    }
    if ('+-*/^()!%,×÷−·'.includes(ch)) {
      const map = { '×': '*', '·': '*', '÷': '/', '−': '-' };
      out.push({ t: 'op', v: map[ch] || ch }); i++; continue;
    }
    const name = NAMES.find(n => s.startsWith(n, i));
    if (name) { out.push({ t: name in FUNCS ? 'fn' : 'id', v: name }); i += name.length; continue; }
    throw new Error(`Unknown "${s.slice(i).match(/^[^\d+\-*/^()!%,×÷−·.]+/)?.[0] || ch}"`);
  }
  return out;
}

export function evaluate(src, opt = {}) {
  const deg = opt.deg !== false, ans = opt.ans ?? 0;
  const T = lex(src); let p = 0;
  if (!T.length) throw new Error('Empty');
  const peek = () => T[p], isOp = v => T[p]?.t === 'op' && T[p].v === v;
  const startsOperand = tk => tk && (tk.t === 'num' || tk.t === 'id' || tk.t === 'fn' || (tk.t === 'op' && tk.v === '('));
  function expr() {
    let v = term();
    while (isOp('+') || isOp('-')) { const o = T[p++].v, w = term(); v = o === '+' ? v + w : v - w; }
    return v;
  }
  function term() {
    let v = unary();
    for (;;) {
      if (isOp('*') || isOp('/')) { const o = T[p++].v, w = unary(); v = o === '*' ? v * w : v / w; }
      else if (startsOperand(peek())) v *= unary();       // implicit multiplication: 2π, hc, 3(4)
      else return v;
    }
  }
  function unary() {
    if (isOp('-')) { p++; return -unary(); }
    if (isOp('+')) { p++; return unary(); }
    return power();
  }
  function power() {
    const b = postfix();
    if (isOp('^')) { p++; return Math.pow(b, unary()); }
    return b;
  }
  function postfix() {
    let v = primary();
    for (;;) {
      if (isOp('!')) { p++; v = fact(v); }
      else if (isOp('%')) { p++; v /= 100; }
      else return v;
    }
  }
  function primary() {
    const tk = T[p++];
    if (!tk) throw new Error('Incomplete');
    if (tk.t === 'num') return tk.v;
    if (tk.t === 'id') return tk.v === 'Ans' || tk.v === 'ans' ? ans : CONSTS[tk.v][0];
    if (tk.t === 'fn') {
      const f = FUNCS[tk.v];
      if (isOp('(')) { p++; const a = expr(); if (isOp(')')) p++; return f(a, deg); }   // closing bracket optional at the end
      return f(power(), deg);                                                            // sin 30, √2
    }
    if (tk.v === '(') { const v = expr(); if (isOp(')')) p++; return v; }
    throw new Error(`Unexpected "${tk.v}"`);
  }
  const v = expr();
  if (p < T.length) throw new Error(`Unexpected "${T[p].v}"`);
  if (Number.isNaN(v)) throw new Error('Not a real number');
  return v;
}

const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
// Pretty result: 6.62607 × 10⁻³⁴ for very large or small numbers, plain digits otherwise.
export function pretty(v, sig = 10) {
  if (!Number.isFinite(v)) return v > 0 ? '∞' : v < 0 ? '−∞' : 'Error';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e10 || a < 1e-4) {
    let [m, ex] = v.toExponential(sig - 1).split('e');
    m = m.replace(/\.?0+$/, '');
    return `${m} × 10${String(+ex).split('').map(ch => SUP[ch]).join('')}`;
  }
  return String(+v.toPrecision(sig));
}
// Plain form that can be typed back into the calculator.
export function plain(v) {
  if (!Number.isFinite(v)) return '';
  const a = Math.abs(v);
  if (a !== 0 && (a >= 1e10 || a < 1e-4)) { let [m, ex] = v.toExponential(11).split('e'); return m.replace(/\.?0+$/, '') + 'E' + ex.replace('+', ''); }
  return String(+v.toPrecision(12));
}
