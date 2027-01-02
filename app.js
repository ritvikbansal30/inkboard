// Inkboard — personal whiteboard + PDF annotator
import { getStroke } from './vendor/perfect-freehand.mjs';
import * as pdfjsLib from './vendor/pdf.min.mjs';
import { SYMS, CHAPTERS, symOps, builder } from './physics.js';
import { SOLID_KINDS, DIMS, defaultD3, solidOps, solidDrawing } from './solids.js';
import { initPoll, openPoll, openDashboard } from './poll.js';
import { initCloud } from './cloud.js';
import * as SH from './studyhub.js';
import { FIREBASE_CONFIG } from './cloud-config.js';
const CLOUD_KEY = FIREBASE_CONFIG?.apiKey || '';
import { evaluate as calcEval, pretty as calcPretty, plain as calcPlain, CONSTS } from './calc.js';
pdfjsLib.GlobalWorkerOptions.workerSrc = './vendor/pdf.worker.min.mjs';
const PDF_OPTS = { cMapUrl: './vendor/cmaps/', cMapPacked: true, standardFontDataUrl: './vendor/standard_fonts/' };

/* ================= utilities ================= */
const MAG = { centres: null, els: null };   // dock magnification state
const $ = s => document.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
let DPR_CAP = 0;   // big screens in fast mode: fewer canvas pixels to push
const DPR = () => { const d = window.devicePixelRatio || 1; return DPR_CAP ? Math.min(d, DPR_CAP) : d; };
const r2 = n => Math.round(n * 100) / 100;
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
function hexToRgb(h) { h = h.replace('#', ''); if (h.length === 3) h = [...h].map(c => c + c).join(''); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
const lum = hex => { const [r, g, b] = hexToRgb(hex); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
let toastT;
// Show startup / loading errors on screen (tablets have no console): one line, tap to dismiss
let errShown = 0; const showErr = m => { if (errShown++ > 2) return; const d = document.createElement('div'); d.className = 'errbar'; d.textContent = 'Inkboard error: ' + String(m).slice(0, 220) + ' (tap to close)'; d.onclick = () => d.remove(); document.body.appendChild(d); };
addEventListener('error', e => showErr(e.message + (e.filename ? ' @' + e.filename.split('/').pop() + ':' + e.lineno : '')));
addEventListener('unhandledrejection', e => showErr(e.reason?.message || e.reason));
function toast(msg, ms = 1800) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms); }
const FONT = '-apple-system, "Helvetica Neue", Helvetica, Arial, sans-serif';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ================= icons ================= */
const IC = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  list: '<path d="M9 6h12M9 12h12M9 18h12"/><circle cx="4.5" cy="6" r="1.1"/><circle cx="4.5" cy="12" r="1.1"/><circle cx="4.5" cy="18" r="1.1"/>',
  board: '<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="10" rx="1.5"/><rect x="17" y="4" width="4" height="13" rx="1.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  sidebar: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
  left: '<path d="M15 18l-6-6 6-6"/>', right: '<path d="M9 18l6-6-6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
  dots: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/>',
  plusbox: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M12 8v8M8 12h8"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  maximize: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01"/>',
  select: '<path d="M5 3l14 7-6 2-2 6z"/>',
  lasso: '<path d="M7 17.5C4 16.4 2 14.3 2 12c0-4 4.5-7 10-7s10 3 10 7-4.5 7-10 7c-1 0-2-.1-3-.3"/><circle cx="7" cy="18" r="2"/><path d="M7 20c0 1.5-1 2-2 2"/>',
  hand: '<path d="M18 11V6a2 2 0 0 0-4 0M14 10V4a2 2 0 0 0-4 0v6M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-6-2.3l-3.6-3.6a2 2 0 0 1 2.8-2.8L7 15"/>',
  eraser: '<path d="M7 21l-4.3-4.3a2.4 2.4 0 0 1 0-3.4l9.6-9.6a2.4 2.4 0 0 1 3.4 0l5.6 5.6a2.4 2.4 0 0 1 0 3.4L13 21"/><path d="M22 21H7M5 11l9 9"/>',
  text: '<path d="M4 7V4h16v3M9 20h6M12 4v16"/>',
  laser: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-5-5L5 21"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
  page: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
  drop: '<path d="M12 3s6 6.4 6 11a6 6 0 0 1-12 0c0-4.6 6-11 6-11z"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  clip: '<rect x="8" y="3" width="8" height="4" rx="1"/><path d="M16 5h2a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  crop: '<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>',
  paint: '<circle cx="12" cy="12" r="9"/><circle cx="8" cy="10" r="1.3" fill="currentColor"/><circle cx="12" cy="7.5" r="1.3" fill="currentColor"/><circle cx="16" cy="10" r="1.3" fill="currentColor"/><path d="M12 21a2.5 2.5 0 0 1 0-5h1.5a2 2 0 0 0 2-2"/>',
  front: '<rect x="8" y="8" width="12" height="12" rx="2" fill="currentColor" fill-opacity=".25"/><path d="M4 16V5a1 1 0 0 1 1-1h11"/>',
  back: '<rect x="4" y="4" width="12" height="12" rx="2"/><path d="M20 8v11a1 1 0 0 1-1 1H8"/>',
  save: '<path d="M5 3h11l5 5v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M7 3v5h8M7 21v-7h10v7"/>',
  upload: '<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>',
  extend: '<path d="M12 5v14M6 13l6 6 6-6M4 3h16"/>',
  pen: '<path d="M4 20l4-1 11-11-3-3L5 16l-1 4z"/><path d="M14 6l3 3"/>',
  atom: '<circle cx="12" cy="12" r="1.6"/><ellipse cx="12" cy="12" rx="10" ry="4"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(120 12 12)"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  rotl: '<path d="M4.5 13a7.5 7.5 0 1 0 2.2-6.3"/><path d="M4 3.5v4.2h4.2"/>', rotr: '<path d="M19.5 13a7.5 7.5 0 1 1-2.2-6.3"/><path d="M20 3.5v4.2h-4.2"/>',
  flip: '<path d="M12 3v18M8 7l-4 5 4 5zM16 7l4 5-4 5z"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16M15 4v16"/>',
  rowplus: '<rect x="3" y="3" width="18" height="11" rx="2"/><path d="M12 16.5v5M9.5 19h5"/>', rowminus: '<rect x="3" y="3" width="18" height="11" rx="2"/><path d="M9.5 19h5"/>',
  colplus: '<rect x="3" y="3" width="11" height="18" rx="2"/><path d="M16.5 12h5M19 9.5v5"/>', colminus: '<rect x="3" y="3" width="11" height="18" rx="2"/><path d="M16.5 12h5"/>',
  header: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18" stroke-width="3"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  cover: '<rect x="3.5" y="6" width="17" height="12" rx="2" fill="currentColor" fill-opacity=".18"/><path d="M7 10h6M7 14h9" stroke-dasharray="2 2"/>',
  fillon: '<rect x="4" y="5" width="16" height="14" rx="2.5" style="fill:var(--fc,currentColor)" fill-opacity=".6"/>',
  filloff: '<rect x="4" y="5" width="16" height="14" rx="2.5"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8 7h8M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 15.5h.01M12 15.5h.01M15.5 15.5h.01M8.5 18.5h.01M12 18.5h.01M15.5 18.5h.01"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  unlock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>',
  selrect: '<rect x="4" y="5" width="16" height="13" rx="1.5" stroke-dasharray="3 2.5"/><path d="M15 15l5 5"/>',
  m_dot: '<circle cx="12" cy="12" r="3.2" fill="currentColor"/><circle cx="12" cy="12" r="7" opacity=".35"/>',
  m_trail: '<path d="M3 17c4-1 5-9 9-9s4 5 7 4"/><circle cx="19.5" cy="12" r="1.8" fill="currentColor"/>',
  m_ink: '<path d="M4 16c3-6 6 2 9-4s4-2 7-3" stroke-dasharray="2.5 2.5"/><path d="M15 19l5-5"/>',
  m_spot: '<rect x="3" y="4" width="18" height="16" rx="2" opacity=".45"/><circle cx="12" cy="12" r="4.5"/>',
  m_tap: '<path d="M9 11V6.5a1.5 1.5 0 0 1 3 0V11m0-1.5a1.5 1.5 0 0 1 3 0V12m0-1a1.5 1.5 0 0 1 3 0v3.5A5.5 5.5 0 0 1 12.5 20H12a5 5 0 0 1-4-2l-2.6-3.5a1.4 1.4 0 0 1 2.2-1.8L9 14"/>',
  m_hl: '<path d="M14 4l6 6-8 8H6v-6z"/><path d="M4 21h9" opacity=".6"/>',
  share: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17.5" cy="9" r="2.4"/><path d="M16 14.2a5 5 0 0 1 6 4.8"/>',
  doubt: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><path d="M10.2 8.4a1.9 1.9 0 1 1 2.6 1.8c-.6.3-.8.6-.8 1.3"/><path d="M12 14h.01"/>',
  live: '<circle cx="12" cy="12" r="3" fill="currentColor"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 16.2a6 6 0 0 0 0-8.4M5 5a10 10 0 0 0 0 14M19 19a10 10 0 0 0 0-14"/>',
  brain: '<path d="M9.5 4A2.5 2.5 0 0 0 7 6.5v.2A3 3 0 0 0 4.5 10a3 3 0 0 0 .8 2A3 3 0 0 0 7 17.3 2.7 2.7 0 0 0 9.7 20 2.3 2.3 0 0 0 12 17.7V6.5A2.5 2.5 0 0 0 9.5 4zM14.5 4A2.5 2.5 0 0 1 17 6.5v.2a3 3 0 0 1 2.5 3.3 3 3 0 0 1-.8 2 3 3 0 0 1-1.7 5.3 2.7 2.7 0 0 1-2.7 2.7A2.3 2.3 0 0 1 12 17.7"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
  textsel: '<path d="M9 4h6M9 20h6M12 4v16"/><path d="M4 9l-2 3 2 3M20 9l2 3-2 3" opacity=".5"/>',
  rotate: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
  toc: '<path d="M4 6h2M9 6h11M4 12h2M9 12h11M4 18h2M9 18h11"/>',
  ocr: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M8 9h8M8 12h8M8 15h5"/>',
  rec: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4" fill="currentColor"/>', stopsq: '<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/>',
  film: '<rect x="3" y="5" width="13" height="14" rx="2.5"/><path d="M16 10l5-3v10l-5-3"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9.5 2.5h5"/>',
  play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>', pause: '<path d="M7 5v14M17 5v14" stroke-width="3"/>',
  eraserp: '<path d="M7 18l-4.3-4.3a2.4 2.4 0 0 1 0-3.4l6.6-6.6a2.4 2.4 0 0 1 3.4 0l5.6 5.6a2.4 2.4 0 0 1 0 3.4L13 18"/><path d="M3 22h2.5M8.5 22H11M14 22h2.5M19.5 22H21"/>',
  ruler: '<path d="M3 17L17 3l4 4L7 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/>',
  protractor: '<path d="M3 18a9 9 0 0 1 18 0z"/><path d="M12 18l4-6M12 14v4"/>',
  bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  s_tick: '<path d="M4 12.5l5 5L20 6"/>', s_cross: '<path d="M6 6l12 12M18 6L6 18"/>',
  s_star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  folder: '<path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  // shapes
  s_line: '<path d="M5 19L19 5"/>',
  s_darrowd: '<path d="M5 19l2.4-2.4M9.8 14.2l2.4-2.4M14.6 9.4L17 7"/><path d="M11 5h8v8"/>',
  s_arrow: '<path d="M5 19L19 5M10 5h9v9"/>',
  s_darrow: '<path d="M5 19L19 5M10 5h9v9M14 19H5v-9"/>',
  s_rect: '<rect x="4" y="6" width="16" height="12" rx="1"/>',
  s_ellipse: '<ellipse cx="12" cy="12" rx="9" ry="7"/>',
  s_triangle: '<path d="M12 4l9 16H3z"/>',
  s_diamond: '<path d="M12 3l9 9-9 9-9-9z"/>',
  s_axes: '<path d="M5 3v16h16M3 5l2-2 2 2M19 17l2 2-2 2"/>',
};
const icon = (n, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24">${IC[n] || ''}</svg>`;
document.querySelectorAll('[data-icon]').forEach(el => el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon)));

/* ================= IndexedDB ================= */
const DB = {
  db: null,
  open() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('inkboard', 2);
      r.onupgradeneeded = () => { const d = r.result, has = n => d.objectStoreNames.contains(n);
        if (!has('notebooks')) d.createObjectStore('notebooks', { keyPath: 'id' }); if (!has('meta')) d.createObjectStore('meta', { keyPath: 'id' }); if (!has('blobs')) d.createObjectStore('blobs');
        if (!has('pages')) d.createObjectStore('pages'); };   // v2: each page stored on its own, so saving after a stroke writes one page, not the whole notebook
      r.onsuccess = () => { this.db = r.result; res(); }; r.onerror = () => rej(r.error);
    });
  },
  req(store, mode, fn) {
    return new Promise((res, rej) => {
      const t = this.db.transaction(store, mode); const q = fn(t.objectStore(store));
      t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    });
  },
  get(s, k) { return s === 'notebooks' ? this.getNb(k) : this.req(s, 'readonly', o => o.get(k)); },
  put(s, v, k) { return s === 'notebooks' ? this.putNb(v) : this.req(s, 'readwrite', o => k === undefined ? o.put(v) : o.put(v, k)); },
  del(s, k) {
    if (s !== 'notebooks') return this.req(s, 'readwrite', o => o.delete(k));
    return new Promise((res, rej) => { const t = this.db.transaction(['notebooks', 'pages'], 'readwrite'); t.objectStore('notebooks').delete(k); t.objectStore('pages').delete(IDBKeyRange.bound(k + ':', k + ':\uffff')); t.oncomplete = res; t.onerror = () => rej(t.error); });
  },
  // notebooks are kept as a small shell plus one record per page; only pages that changed since the last save are written
  saved: new WeakMap(),
  pageSigOf(p) { const { items, base, others, ...rest } = p; return JSON.stringify(rest); },
  putNb(nb) {
    return new Promise((res, rej) => {
      const t = this.db.transaction(['notebooks', 'pages'], 'readwrite'), ps = t.objectStore('pages');
      const stubs = nb.pages.map(p => {
        const sig = this.pageSigOf(p), was = this.saved.get(p);
        if (!was || was.items !== p.items || was.sig !== sig) { ps.put(p, nb.id + ':' + p.id); this.saved.set(p, { items: p.items, sig }); }
        return { id: p.id, _stub: 1 };
      });
      t.objectStore('notebooks').put({ ...nb, pages: stubs });
      t.oncomplete = () => res(); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    });
  },
  getNb(id) {
    return new Promise((res, rej) => {
      const t = this.db.transaction(['notebooks', 'pages'], 'readonly'), q = t.objectStore('notebooks').get(id); let out;
      q.onsuccess = () => {
        const nb = q.result; if (!nb || !nb.pages?.some(p => p._stub)) { out = nb; return; }
        const ps = t.objectStore('pages'), pages = new Array(nb.pages.length);
        nb.pages.forEach((s, i) => { if (!s._stub) { pages[i] = s; return; } const r = ps.get(id + ':' + s.id); r.onsuccess = () => { pages[i] = r.result; if (r.result) this.saved.set(r.result, { items: r.result.items, sig: this.pageSigOf(r.result) }); }; });
        out = nb; t.oncomplete = () => { nb.pages = pages.filter(Boolean); res(nb); }; return;
      };
      t.oncomplete = () => res(out); t.onerror = () => rej(t.error);
    });
  },
  has(s, k) { return this.req(s, 'readonly', o => o.getKey(k)); },
  all(s) { return this.req(s, 'readonly', o => o.getAll()); },
};

/* ================= pens & palettes ================= */
const STYLES = {
  ballpoint: { label: 'Ballpoint', thinning: 0.22, smoothing: 0.62, streamline: 0.45, taper: 0 },
  fountain: { label: 'Fountain', thinning: 0.68, smoothing: 0.62, streamline: 0.5, taper: 0 },
  brush: { label: 'Brush', thinning: 0.82, smoothing: 0.72, streamline: 0.55, taper: 35 },
  marker: { label: 'Marker', thinning: 0, smoothing: 0.6, streamline: 0.5, taper: 0 },
  highlighter: { label: 'Highlighter', thinning: 0, smoothing: 0.75, streamline: 0.62, taper: 0 },
};
const DEFAULT_PRESETS = [
  ...[['p1', '#111111'], ['p2', '#1e5eff'], ['p3', '#e5302f'], ['p4', '#12a150'], ['p5', '#ff8c00'], ['p6', '#8e44ff'], ['p7', '#ff4fa3'], ['p8', '#00b8d9'], ['p9', '#ffd400']]
    .map(([id, color]) => ({ id, kind: 'pen', style: 'ballpoint', color, size: 4, opacity: 1, pressure: false })),
  { id: 'h1', kind: 'highlighter', style: 'highlighter', color: '#ffe14d', size: 22, opacity: 0.55, pressure: false },
  { id: 'h2', kind: 'highlighter', style: 'highlighter', color: '#7cf29b', size: 22, opacity: 0.55, pressure: false },
  { id: 'l1', kind: 'laser', style: 'laser', color: '#ff2d2d', size: 1, opacity: 1, pressure: false },
];
const PALETTE = ['#000000', '#3c3c3c', '#7a7a7a', '#bdbdbd', '#ffffff', '#e5302f', '#ff6b35', '#ffb000', '#ffe14d', '#c6f432',
  '#12a150', '#1fd1a5', '#00b8d9', '#1e5eff', '#3b2ccf', '#8e44ff', '#d63ad6', '#ff4fa3', '#8b5a2b', '#0b3d2e'];
const QUICK = ['#111111', '#ffffff', '#e5302f', '#1e5eff', '#12a150', '#ff8c00', '#8e44ff', '#ffe14d'];
const BG_COLORS = [['#ffffff', 'White'], ['#f7f3e8', 'Paper'], ['#eef1f4', 'Mist'], ['#eaf6ee', 'Mint'], ['#e8f1fb', 'Sky'], ['#fdeef2', 'Blush'],
  ['#111316', 'Black'], ['#1f3b2d', 'Chalkboard'], ['#14213d', 'Navy'], ['#2b2f36', 'Slate'], ['#3a2a20', 'Cocoa'], ['#2a1f3d', 'Plum']];
const PATTERNS = [['none', 'Plain'], ['grid', 'Boxes'], ['graph', 'Graph'], ['dots', 'Dots'], ['iso', 'Iso dots'], ['rule', 'Lined'], ['lines', 'Ruled + margin'], ['cornell', 'Cornell'], ['staff', 'Columns']];
const GAPS = [[24, 'Small'], [40, 'Medium'], [64, 'Large']];
const DEFAULT_TKEYS = [{ combo: 'KeyP', action: 'pen' }, { combo: 'KeyE', action: 'eraser' }, { combo: 'KeyH', action: 'hl' }, { combo: 'KeyV', action: 'select' },
  { combo: 'Cmd+KeyZ', action: 'undo' }, { combo: 'Space', action: 'panHold' }, { combo: 'ArrowRight', action: 'nextPage' }, { combo: 'KeyF', action: 'focus' }];
const LASER_COLORS = ['#ff2d2d', '#22e06b', '#2d8cff', '#ffd400', '#ff3df2', '#ffffff'];
const SIZES = { wide: [1600, 900, '16:9'], tablet: [1600, 1000, '16:10'], std: [1600, 1200, '4:3'], a4: [1240, 1754, 'A4'], square: [1400, 1400, 'Square'], inf: [3200, 2000, '∞ Infinite'] };
const SHAPES = ['line', 'arrow', 'darrow', 'rect', 'ellipse', 'triangle', 'diamond', 'axes', 'tick', 'cross', 'star'];
const SHAPE_NAMES = { line: 'Line', arrow: 'Arrow', darrow: 'Double arrow', rect: 'Rectangle', ellipse: 'Ellipse', triangle: 'Triangle', diamond: 'Diamond', axes: 'Axes', tick: 'Tick stamp', cross: 'Cross stamp', star: 'Star stamp' };

const LS = {
  get(k, d) { try { const v = localStorage.getItem('inkboard.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { localStorage.setItem('inkboard.' + k, JSON.stringify(v)); },
};

/* ================= state ================= */
const S = {
  nb: null, pageIdx: 0,
  tool: 'ink',
  presets: LS.get('presetsVer', 0) >= 3 ? LS.get('presets', DEFAULT_PRESETS) : DEFAULT_PRESETS.map(p => ({ ...p })),
  activePreset: LS.get('presetsVer', 0) >= 3 ? LS.get('activePreset', 'p1') : 'p1',
  lastPen: LS.get('lastPen', 'p1'), lastHl: LS.get('lastHl', 'h1'),
  shape: Object.assign({ fm: 'page', fo: 1 }, LS.get('shape', { kind: 'arrow', color: '#e5302f', size: 4, dash: false, fill: false })),
  text: LS.get('text', { color: '#111111', fs: 36 }),
  eraser: LS.get('eraser', { mode: 'stroke', size: 24 }),
  recent: LS.get('recent', []),
  defaultBg: LS.get('defaultBg', { color: '#ffffff', pattern: 'none', gap: 40, image: null }),
  pageSize: LS.get('pageSize', 'wide'),
  tablet: Object.assign({ curve: 'normal', min: 0.12, btn2: 'eraser', btn1: 'pan', snap: true, sizeRing: false, fingerDraw: false, scribble: true, steady: window.InkboardNative ? 0 : 1 }, LS.get('tablet', {})),
  laserCfg: Object.assign({ mode: 'trail', color: '#ff2d2d', size: 1, fade: 3 }, LS.get('laser', {})),
  penBar: LS.get('penBar', 'pens'),
  dockLocked: LS.get('dockLocked', true), qsOpen: LS.get('qsOpen', true), tlOpen: LS.get('tlOpen', false), tlLast: LS.get('tlLast', 'text'), qsLast: LS.get('qsLast', 'line'),
  selMode: LS.get('selMode', 'lasso'), selPart: LS.get('selPart', LS.get('selTouch', false) ? 'touch' : 'cut'),
  tabletKeys: LS.get('tabletKeys', null) || DEFAULT_TKEYS.map(r => ({ ...r })),
  guide: null, laserStroke: 0, panCode: null,
  quick: LS.get('quick', null) || QUICK.slice(),
  sym: Object.assign({ kind: 'proton', chapter: 'modern', color: '#111111', nat: true, size: 2.5 }, LS.get('sym', {})),
  view: { scale: 1, x: 0, y: 0 },
  sel: new Set(),
  undo: [], redo: [],
  hover: null, laser: [], editingText: null, hiddenId: null, present: false,
};
const activePreset = () => S.presets.find(p => p.id === S.activePreset) || S.presets[0];
const savePrefs = () => { LS.set('presets', S.presets); LS.set('activePreset', S.activePreset); LS.set('lastPen', S.lastPen); LS.set('lastHl', S.lastHl); LS.set('shape', S.shape); LS.set('text', S.text); LS.set('eraser', S.eraser); LS.set('recent', S.recent); LS.set('defaultBg', S.defaultBg); LS.set('pageSize', S.pageSize); LS.set('tablet', S.tablet); LS.set('laser', S.laserCfg); LS.set('penBar', S.penBar); LS.set('tabletKeys', S.tabletKeys); LS.set('sym', S.sym); LS.set('presetsVer', 3); LS.set('quick', S.quick); };
const curPage = () => S.nb.pages[S.pageIdx];
// pens keep the same on-screen thickness at any zoom / page size: size N = N screen pixels
const penK = () => S.tablet.screenPens === false ? 1 : 1 / S.view.scale;

/* ================= geometry: items → drawable ops ================= */
function svgFromOutline(pts) {
  if (!pts.length) return '';
  const r2 = n => Math.round(n * 1000) / 1000;   // finer than elsewhere: on small PDF pages a letter is only a unit or two tall
  const d = ['M', r2(pts[0][0]), r2(pts[0][1]), 'Q'];
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length];
    d.push(r2(x0), r2(y0), r2((x0 + x1) / 2), r2((y0 + y1) / 2));
  }
  d.push('Z'); return d.join(' ');
}
const STEADY_L = ['Off', 'Light', 'Medium', 'Strong'];
const STEADY_DEF = window.InkboardNative ? 0 : 1;   // the Android app already gets every pen point unbuffered: no smoothing unless you ask
if (window.InkboardNative && !LS.get('steadyMig1')) { S.tablet.steady = 0; LS.set('steadyMig1', 1); LS.set('tablet', S.tablet); }   // once: the app's old default smoothing distorted fast letters
// steady hand = a "one euro" filter: it works by time, not by how many points the pen sends, so it behaves the same on a
// 240 Hz tablet pen as on a mouse. Slow movement (where shake shows) is smoothed; fast strokes pass through untouched.
const STEADY_CUT = [0, 6, 3, 1.6];   // Hz: lower = steadier
function oneEuro(st, x, y, t, level) {
  if (!st.t) { Object.assign(st, { x, y, dx: 0, dy: 0, t }); return [x, y]; }
  const dt = Math.max(0.001, Math.min(0.05, (t - st.t) / 1000)); st.t = t;
  const a = c => 1 / (1 + 1 / (2 * Math.PI * c * dt));
  const ad = a(1.2); st.dx += ad * ((x - st.x) / dt - st.dx); st.dy += ad * ((y - st.y) / dt - st.dy);
  const speed = Math.hypot(st.dx, st.dy) * S.view.scale;            // screen px per second
  const k = a(STEADY_CUT[level] + 0.04 * speed);
  st.x += k * (x - st.x); st.y += k * (y - st.y); return [st.x, st.y];
}
// The stroke-outline library has fixed small distances built in, so it eats the corners and tips of writing whose
// numbers are tiny: on a PDF with small pages (lots of zoom), a letter is only a unit or two tall. Work on a scaled-up
// copy (pen size at least 8) and scale the outline back: every page and zoom now gets the same, full shape.
function inkOutline(it, last = true) {
  const k = Math.max(1, 8 / Math.max(it.size || 1, 1e-3));
  if (k === 1) return getStroke(it.pts, inkOptions(it, last));
  const o = getStroke(it.pts.map(([x, y, p]) => [x * k, y * k, p]), { ...inkOptions(it, last), size: it.size * k });
  return o.map(([x, y]) => [x / k, y / k]);
}
function inkOptions(it, last = true) {
  const st = STYLES[it.style] || STYLES.ballpoint;
  return { size: it.size, thinning: st.thinning, smoothing: st.smoothing, streamline: st.streamline, simulatePressure: !!it.sim, last,
    start: { taper: st.taper, cap: true }, end: { taper: st.taper, cap: true } };
}
function ellipsePath(cx, cy, rx, ry) {
  const k = 0.5522848, ox = rx * k, oy = ry * k;
  return `M${cx - rx} ${cy}C${cx - rx} ${cy - oy} ${cx - ox} ${cy - ry} ${cx} ${cy - ry}C${cx + ox} ${cy - ry} ${cx + rx} ${cy - oy} ${cx + rx} ${cy}C${cx + rx} ${cy + oy} ${cx + ox} ${cy + ry} ${cx} ${cy + ry}C${cx - ox} ${cy + ry} ${cx - rx} ${cy + oy} ${cx - rx} ${cy}Z`;
}
function arrowOps(ops, st, x1, y1, x2, y2, both) {
  const w = st.width, len = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / len, uy = (y2 - y1) / len;
  const h = Math.min(len * (both ? 0.4 : 0.6), w * 5 + 3), hw = h * 0.52;   // head sized by the line's thickness (a fixed minimum made it huge on thin arrows when zoomed in)
  const head = (tx, ty, dx, dy) => {
    const bx = tx - dx * h, by = ty - dy * h, px = -dy * hw, py = dx * hw, mx = tx - dx * h * 0.72, my = ty - dy * h * 0.72;
    return `M${r2(tx)} ${r2(ty)}L${r2(bx + px)} ${r2(by + py)}Q${r2(mx)} ${r2(my)} ${r2(bx - px)} ${r2(by - py)}Z`;
  };
  const sx = both ? x1 + ux * h * 0.7 : x1, sy = both ? y1 + uy * h * 0.7 : y1;
  ops.push({ d: `M${r2(sx)} ${r2(sy)}L${r2(x2 - ux * h * 0.7)} ${r2(y2 - uy * h * 0.7)}`, ...st });
  const hs = { fill: st.stroke, fillAlpha: st.alpha, stroke: st.stroke, width: Math.min(w, 3), alpha: st.alpha };
  ops.push({ d: head(x2, y2, ux, uy), ...hs });
  if (both) ops.push({ d: head(x1, y1, -ux, -uy), ...hs });
}
function shapeOps(s) {
  if (s.cover) {   // cover box: solid, in the page colour; tapped open it shows only a faint dashed outline
    const L = Math.min(s.x1, s.x2), R = Math.max(s.x1, s.x2), T = Math.min(s.y1, s.y2), B = Math.max(s.y1, s.y2), d = `M${r2(L)} ${r2(T)}H${r2(R)}V${r2(B)}H${r2(L)}Z`;
    return s.open ? [{ d, stroke: '#8a86a0', width: 1.2, alpha: 0.7, dash: [5, 4] }] : [{ d, fill: s.color, fillAlpha: 1, stroke: s.color, width: 1, alpha: 1, raw: 1 }];
  }
  const { x1, y1, x2, y2, size: w, color, opacity: a, dash, fill, kind } = s;
  const st = { stroke: color, width: w, alpha: a ?? 1, dash: dash ? [w * 2.6, w * 2.2] : null };
  const fx = fill ? { fill: s.fc || color, rawFill: !!s.fc, fillAlpha: (s.fo ?? 0.22) * (a ?? 1), ...(s.ns ? { stroke: null } : {}) } : {};
  const ops = [];
  const L = Math.min(x1, x2), R = Math.max(x1, x2), T = Math.min(y1, y2), B = Math.max(y1, y2);
  switch (kind) {
    case 'line': ops.push({ d: `M${r2(x1)} ${r2(y1)}L${r2(x2)} ${r2(y2)}`, ...st }); break;
    case 'arrow': arrowOps(ops, st, x1, y1, x2, y2, false); break;
    case 'darrow': arrowOps(ops, st, x1, y1, x2, y2, true); break;
    case 'rect': ops.push({ d: `M${r2(L)} ${r2(T)}H${r2(R)}V${r2(B)}H${r2(L)}Z`, ...st, ...fx }); break;
    case 'ellipse': ops.push({ d: ellipsePath((L + R) / 2, (T + B) / 2, (R - L) / 2, (B - T) / 2), ...st, ...fx }); break;
    case 'triangle': ops.push({ d: `M${r2((x1 + x2) / 2)} ${r2(y1)}L${r2(x2)} ${r2(y2)}L${r2(x1)} ${r2(y2)}Z`, ...st, ...fx }); break;
    case 'diamond': { const cx = (L + R) / 2, cy = (T + B) / 2; ops.push({ d: `M${r2(cx)} ${r2(T)}L${r2(R)} ${r2(cy)}L${r2(cx)} ${r2(B)}L${r2(L)} ${r2(cy)}Z`, ...st, ...fx }); break; }
    case 'axes': arrowOps(ops, st, L, B, R, B, false); arrowOps(ops, st, L, B, L, T, false); break;
    case 'tick': ops.push({ d: `M${r2(L + (R - L) * 0.08)} ${r2(T + (B - T) * 0.55)}L${r2(L + (R - L) * 0.38)} ${r2(B - (B - T) * 0.1)}L${r2(R - (R - L) * 0.06)} ${r2(T + (B - T) * 0.08)}`, ...st, dash: null }); break;
    case 'cross': { const ix = (R - L) * 0.12, iy = (B - T) * 0.12; ops.push({ d: `M${r2(L + ix)} ${r2(T + iy)}L${r2(R - ix)} ${r2(B - iy)}M${r2(R - ix)} ${r2(T + iy)}L${r2(L + ix)} ${r2(B - iy)}`, ...st, dash: null }); break; }
    case 'star': { const cx = (L + R) / 2, cy = (T + B) / 2, rx = (R - L) / 2, ry = (B - T) / 2; let d = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, k = i % 2 ? 0.42 : 1; d += (i ? 'L' : 'M') + r2(cx + Math.cos(a) * rx * k) + ' ' + r2(cy + Math.sin(a) * ry * k); } ops.push({ d: d + 'Z', ...st, ...fx }); break; }
  }
  return ops;
}
// On dark boards, near-black / grey ink is drawn light so it stays visible (stored colours never change).
let DARK = false;
const fixCache = new Map();
function fixC(c) {
  if (c === '#fffffe') return DARK ? '#1b1e24' : '#ffffff';
  if (!DARK || typeof c !== 'string' || c[0] !== '#') return c;
  let r = fixCache.get(c); if (r) return r;
  const [R, G, B] = hexToRgb(c), mx = Math.max(R, G, B), mn = Math.min(R, G, B), L = (0.299 * R + 0.587 * G + 0.114 * B) / 255, sat = mx ? (mx - mn) / mx : 0, hx = v => Math.round(v).toString(16).padStart(2, '0');
  if (L < 0.5 && sat < 0.3) { const v = 255 * (0.95 - L * 0.55); r = '#' + hx(v) + hx(v) + hx(Math.min(255, v + 4)); }
  else if (L < 0.25) r = '#' + [R, G, B].map(v => hx(v + (255 - v) * 0.5)).join('');
  else r = c;
  fixCache.set(c, r); return r;
}
const opsCache = new WeakMap();
function computeOps(it, live = false) {
  if (it.t === 'ink') return [{ d: svgFromOutline(inkOutline(it, !live)), fill: it.color, fillAlpha: it.opacity }];
  if (it.t === 'shape') return shapeOps(it);
  if (it.t === 'sym') return it.d3 ? solidOps(it, builder) : symOps(it);
  if (it.t === 'table') return tableOps(it);
  if (it.t === 'note') return noteIconOps(it);
  return [];
}
function itemOps(it) { let o = opsCache.get(it); if (!o) { o = computeOps(it); opsCache.set(it, o); } return o; }
function drawOps(ctx, ops, mul = 1) {
  for (const op of ops) {
    if (op.text != null) {
      ctx.globalAlpha = (op.alpha ?? 1) * mul; ctx.fillStyle = fixC(op.fill); ctx.font = `${op.bold ? '600 ' : ''}${op.fs}px ${FONT}`;
      ctx.textAlign = op.align || 'center'; ctx.textBaseline = 'middle'; ctx.fillText(op.text, op.x, op.y); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; continue;
    }
    const p = op._p || (op._p = new Path2D(op.d));
    if (op.fill) { ctx.globalAlpha = (op.fillAlpha ?? 1) * mul; ctx.fillStyle = op.raw || op.rawFill ? op.fill : fixC(op.fill); ctx.fill(p); }
    if (op.stroke) { ctx.globalAlpha = (op.alpha ?? 1) * mul; ctx.strokeStyle = op.raw ? op.stroke : fixC(op.stroke); ctx.lineWidth = op.width; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.setLineDash(op.dash || []); ctx.stroke(p); }
  }
  ctx.globalAlpha = 1; ctx.setLineDash([]);
}
function symCorners(it) {
  const a = (it.rot || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), cx = it.x + it.w / 2, cy = it.y + it.h / 2;
  return [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([p, q]) => { const dx = p * it.w / 2, dy = q * it.h / 2; return [cx + dx * c - dy * s, cy + dx * s + dy * c]; });
}
const spansOf = it => it.spans || [{ t: it.text }];
// fonts arrive after the first paint: lay text out again once they are in
let FONTGEN = 0;
if (document.fonts) { document.fonts.addEventListener('loadingdone', () => { FONTGEN++; invalidate('ink'); }); for (const f of ['"Lora"', '"JetBrains Mono"', '"Caveat"', '"Outfit"']) for (const w of ['', '700 ', 'italic ', 'italic 700 ']) document.fonts.load(`${w}16px ${f}`).catch(() => {}); }
// lines of styled pieces for a text item: runs with their own bold/italic/underline/colour/font/super-subscript, wrapped to the box width (bw) when it has one
const layCache = new WeakMap();
function textLayout(it) {
  let L = layCache.get(it); if (L && L.gen === FONTGEN) return L;
  const c = measureText.c || (measureText.c = document.createElement('canvas').getContext('2d')), fs = it.fs, lines = []; let cur = { w: 0, frags: [] };
  const flush = () => { lines.push(cur); cur = { w: 0, frags: [] }; };
  const add = (text, st, font, w) => { const l = cur.frags.at(-1); if (l && l.st === st) { l.text += text; l.w += w; } else cur.frags.push({ x: cur.w, text, st, font, w }); cur.w += w; };
  for (const sp of spansOf(it)) {
    const st = { b: sp.b ?? it.b, i: sp.i ?? it.i, u: sp.u ?? it.u, color: sp.c || it.color, font: sp.f ?? it.font, v: sp.v }, font = textFont(st, fs * (st.v ? 0.62 : 1));
    c.font = font;
    String(sp.t).split('\n').forEach((part, pi) => {
      if (pi) flush();
      if (!it.bw) { if (part) add(part, st, font, c.measureText(part).width); return; }
      for (let tok of part.match(/\s+|\S+/g) || []) {
        let w = c.measureText(tok).width;
        if (!tok.trim()) { if (cur.w + w > it.bw) flush(); else add(tok, st, font, w); continue; }
        if (cur.w + w > it.bw && cur.w > 0) flush();
        while (w > it.bw && tok.length > 1) { let n = 1; while (n < tok.length && c.measureText(tok.slice(0, n + 1)).width <= it.bw) n++; add(tok.slice(0, n), st, font, c.measureText(tok.slice(0, n)).width); flush(); tok = tok.slice(n); w = c.measureText(tok).width; }
        add(tok, st, font, w);
      }
    });
  }
  lines.push(cur);
  L = { lines, w: it.bw || Math.max(4, ...lines.map(l => l.w)), h: lines.length * fs * 1.25, gen: FONTGEN }; layCache.set(it, L); return L;
}
// text style: font family, bold, italic, underline, alignment (stored on the item only when set)
const FONTS = { sans: ['Sans', FONT], outfit: ['Outfit', '"Outfit", ' + FONT], serif: ['Serif', '"Lora", Georgia, "Times New Roman", serif'], mono: ['Mono', '"JetBrains Mono", Menlo, Consolas, monospace'], hand: ['Handwriting', '"Caveat", "Bradley Hand", cursive'] };   // Lora, JetBrains Mono and Caveat are bundled (vendor/fonts): the same look on every device
const TSTYLE = ['font', 'b', 'i', 'u', 'al'];
const styleOf = o => { const s = {}; for (const k of TSTYLE) if (o?.[k]) s[k] = o[k]; return s; };
const textFont = (st, fs) => `${st?.i ? 'italic ' : ''}${st?.b ? '700 ' : ''}${fs}px ${(FONTS[st?.font] || FONTS.sans)[1]}`;
function measureText(text, fs, st) {
  const c = measureText.c || (measureText.c = document.createElement('canvas').getContext('2d'));
  c.font = textFont(st, fs); const lines = text.split('\n');
  return { w: Math.max(4, ...lines.map(l => c.measureText(l).width)), h: lines.length * fs * 1.25 };
}
const TWO_PT = /^(line|arrow|darrow|darrowd)$/;
const usesRot = it => it.rot && it.t !== 'sym' && it.t !== 'ink';
function rotCentre(it) {
  if (it.t === 'shape') return [(it.x1 + it.x2) / 2, (it.y1 + it.y2) / 2];
  return [it.x + it.w / 2, it.y + it.h / 2];
}
const rotPt = (x, y, cx, cy, a) => { const c = Math.cos(a), s = Math.sin(a), dx = x - cx, dy = y - cy; return [cx + dx * c - dy * s, cy + dx * s + dy * c]; };
// rotate one item by deg around (cx, cy)
function rotateItem(it, deg, cx, cy) {
  const a = deg * Math.PI / 180, n = { ...it };
  if (it.t === 'ink') { n.pts = it.pts.map(p => { const [x, y] = rotPt(p[0], p[1], cx, cy, a); return [r2(x), r2(y), p[2]]; }); return n; }
  if (it.t === 'shape' && TWO_PT.test(it.kind)) { [n.x1, n.y1] = rotPt(it.x1, it.y1, cx, cy, a); [n.x2, n.y2] = rotPt(it.x2, it.y2, cx, cy, a); return n; }
  const [ox, oy] = rotCentre(it), [nx, ny] = rotPt(ox, oy, cx, cy, a), dx = nx - ox, dy = ny - oy;
  if (it.t === 'shape') { n.x1 += dx; n.x2 += dx; n.y1 += dy; n.y2 += dy; } else { n.x += dx; n.y += dy; }
  n.rot = (((it.rot || 0) + deg) % 360 + 360) % 360; if (Math.abs(n.rot) < 1e-6) delete n.rot;
  return n;
}
function drawItem(ctx, it) {
  if (usesRot(it)) { const [cx, cy] = rotCentre(it); ctx.save(); ctx.translate(cx, cy); ctx.rotate(it.rot * Math.PI / 180); ctx.translate(-cx, -cy); drawItemRaw(ctx, it); ctx.restore(); }
  else drawItemRaw(ctx, it);
}
function drawItemRaw(ctx, it) {
  if (it.t === 'text') {
    const L = textLayout(it), fs = it.fs; ctx.textBaseline = 'top';
    L.lines.forEach((ln, i) => {
      const y0 = it.y + i * fs * 1.25 + fs * 0.1, ox = it.x + (it.al === 'c' ? (L.w - ln.w) / 2 : it.al === 'r' ? L.w - ln.w : 0);
      for (const f of ln.frags) {
        ctx.font = f.font; ctx.fillStyle = fixC(f.st.color);
        ctx.fillText(f.text, ox + f.x, y0 + (f.st.v === 'sup' ? -fs * 0.12 : f.st.v === 'sub' ? fs * 0.45 : 0));
        if (f.st.u) ctx.fillRect(ox + f.x, y0 + fs * 1.02, f.w, Math.max(1 / S.view.scale, fs * 0.06));
      }
    });
  } else if (it.t === 'img') {
    const im = getImage(it.key); if (im) ctx.drawImage(im, it.x, it.y, it.w, it.h);
    else { ctx.fillStyle = 'rgba(128,128,128,.2)'; ctx.fillRect(it.x, it.y, it.w, it.h); }
  } else drawOps(ctx, itemOps(it));
}

/* bounding boxes / hit tests */
const bbCache = new WeakMap();
function itemBBox(it) {
  let b = bbCache.get(it); if (b) return b;
  if (it.t === 'ink') {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of it.pts) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
    const p = it.size / 2; b = { x: x0 - p, y: y0 - p, w: x1 - x0 + 2 * p, h: y1 - y0 + 2 * p };
  } else if (it.t === 'shape') {
    const p = it.size / 2 + (/arrow|axes/.test(it.kind) ? Math.max(12, it.size * 3.4 + 8) * 0.55 : 0);
    const L = Math.min(it.x1, it.x2), T = Math.min(it.y1, it.y2);
    b = { x: L - p, y: T - p, w: Math.abs(it.x2 - it.x1) + 2 * p, h: Math.abs(it.y2 - it.y1) + 2 * p };
  } else if (it.t === 'sym' && it.rot) { const P = symCorners(it), xs = P.map(p => p[0]), ys = P.map(p => p[1]); b = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }; }
  else b = { x: it.x, y: it.y, w: it.w, h: it.h };
  if (usesRot(it)) {
    const [cx, cy] = rotCentre(it), a = it.rot * Math.PI / 180;
    const P = [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]].map(([x, y]) => rotPt(x, y, cx, cy, a)), xs = P.map(p => p[0]), ys = P.map(p => p[1]);
    b = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  }
  bbCache.set(it, b); return b;
}
const polyCache = new WeakMap();
function itemPolys(it) {
  let P = polyCache.get(it); if (P) return P;
  if (it.t === 'ink') P = [it.pts];
  else if (it.t === 'shape') {
    const { x1, y1, x2, y2 } = it, L = Math.min(x1, x2), R = Math.max(x1, x2), T = Math.min(y1, y2), B = Math.max(y1, y2);
    const cx = (L + R) / 2, cy = (T + B) / 2;
    switch (it.kind) {
      case 'rect': P = [[[L, T], [R, T], [R, B], [L, B], [L, T]]]; break;
      case 'ellipse': P = [Array.from({ length: 49 }, (_, i) => [cx + Math.cos(i / 48 * Math.PI * 2) * (R - L) / 2, cy + Math.sin(i / 48 * Math.PI * 2) * (B - T) / 2])]; break;
      case 'triangle': P = [[[(x1 + x2) / 2, y1], [x2, y2], [x1, y2], [(x1 + x2) / 2, y1]]]; break;
      case 'diamond': P = [[[cx, T], [R, cy], [cx, B], [L, cy], [cx, T]]]; break;
      case 'axes': P = [[[L, T], [L, B], [R, B]]]; break;
      case 'tick': case 'cross': case 'star': P = [[[L, T], [R, T], [R, B], [L, B], [L, T]]]; break;
      default: P = [[[x1, y1], [x2, y2]]];
    }
  } else if (it.t === 'sym' && it.rot) P = [symCorners(it)];
  else { const { x, y, w, h } = it; P = [[[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]]; }
  if (usesRot(it)) { const [cx, cy] = rotCentre(it), a = it.rot * Math.PI / 180; P = P.map(poly => poly.map(([x, y]) => rotPt(x, y, cx, cy, a))); }
  polyCache.set(it, P); return P;
}
function distSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
  let t = l ? ((px - ax) * dx + (py - ay) * dy) / l : 0; t = clamp(t, 0, 1);
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
function inPoly(x, y, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function itemHit(it, x, y, r) {
  if (usesRot(it)) { const [cx, cy] = rotCentre(it); [x, y] = rotPt(x, y, cx, cy, -it.rot * Math.PI / 180); const u = { ...it }; delete u.rot; return itemHit(u, x, y, r); }
  const b = itemBBox(it);
  if (x < b.x - r || x > b.x + b.w + r || y < b.y - r || y > b.y + b.h + r) return false;
  if (it.t === 'text' || it.t === 'img' || it.t === 'note' || (it.t === 'shape' && /tick|cross|star/.test(it.kind)) || it.t === 'table' || (it.t === 'sym' && inPoly(x, y, itemPolys(it)[0]))) return true;
  if (it.t === 'sym') return false;
  const tol = r + it.size / 2;
  for (const poly of itemPolys(it)) {
    if (poly.length === 1 && Math.hypot(poly[0][0] - x, poly[0][1] - y) < tol) return true;
    for (let i = 1; i < poly.length; i++) if (distSeg(x, y, poly[i - 1][0], poly[i - 1][1], poly[i][0], poly[i][1]) < tol) return true;
  }
  if (it.t === 'shape' && (it.fill || it.cover) && !/line|arrow|axes/.test(it.kind) && inPoly(x, y, itemPolys(it)[0])) return true;
  return false;
}
// sx / sy: stretch only one way (side handles). Then strokes keep their thickness and text its size; boxes, images and tables change shape.
function transformItem(it, f, s = 1, sx = s, sy = s) {
  const n = { ...it }, uni = sx === sy, lw = uni ? s : 1;
  if (it.t === 'ink') { n.pts = it.pts.map(p => { const [x, y] = f(p[0], p[1]); return [r2(x), r2(y), p[2]]; }); n.size = it.size * lw; }
  else if (it.t === 'shape') { [n.x1, n.y1] = f(it.x1, it.y1); [n.x2, n.y2] = f(it.x2, it.y2); n.size = it.size * lw; }
  else {
    [n.x, n.y] = f(it.x, it.y); n.w = it.w * sx; n.h = it.h * sy;
    if (uni) { if (it.t === 'text' || it.t === 'table') n.fs = it.fs * s; if (it.bw) n.bw = it.bw * s; }
    else if (it.t === 'text') { n.bw = r2(Math.max(20, (it.bw || it.w) * sx)); }   // text: the side handle sets the wrap width
  }
  return n;
}
// which side handle (if any) is under P: the middle of each edge of the selection box
function sideAt(P, b, hr) {
  const pad = 6 / S.view.scale, L = b.x - pad, R = b.x + b.w + pad, T = b.y - pad, B = b.y + b.h + pad, mx = (L + R) / 2, my = (T + B) / 2;
  for (const [k, x, y] of [['e', R, my], ['w', L, my], ['s', mx, B], ['n', mx, T]]) if (Math.hypot(P.x - x, P.y - y) < hr) return k;
  return null;
}

/* ================= images & pdf ================= */
const imgCache = new Map();
function getImage(key) {
  let e = imgCache.get(key);
  if (e) return e.img || null;
  e = {}; imgCache.set(key, e);
  DB.get('blobs', key).then(blob => {
    if (!blob) return;
    const im = new Image(); im.onload = () => { e.img = im; invalidate('bg', 'ink'); thumbDirtyAll(); }; im.src = URL.createObjectURL(blob);
  });
  return null;
}
function loadImage(key) { const e = imgCache.get(key); if (e?.img) return Promise.resolve(e.img); return DB.get('blobs', key).then(blob => blob && new Promise(r => { const im = new Image(); im.onload = () => { imgCache.set(key, { img: im }); r(im); }; im.onerror = () => r(null); im.src = URL.createObjectURL(blob); })); }
const pdfDocs = new Map();
// Pages whose PDF record went missing (an old sync bug dropped it): look through the PDF files stored on this device for
// one that isn't any notebook's and has the right number of pages, and link it back.
async function recoverSource(nb, src) {
  const need = nb.pages.filter(p => p.kind === 'pdf' && p.src === src), maxIdx = Math.max(0, ...need.map(p => p.idx));
  const keys = await DB.req('blobs', 'readonly', o => o.getAllKeys()).catch(() => []);
  const metas = await DB.req('notebooks', 'readonly', o => o.getAll()).catch(() => []);   // every notebook's PDFs
  const taken = new Set(Object.values(nb.sources || {}).map(x => x.blob));
  for (const m of metas) for (const x of Object.values(m.sources || {})) taken.add(x.blob);
  let best = null;
  for (const k of keys) {
    if (taken.has(k)) continue;
    const b = await DB.get('blobs', k).catch(() => null); if (!b || !/pdf/.test(b.type || '')) continue;
    const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await b.arrayBuffer()), ...PDF_OPTS }).promise.catch(() => null); if (!doc) continue;
    if (doc.numPages === need.length) { best = k; break; }
    if (!best && doc.numPages > maxIdx) best = k;
  }
  if (!best) return null;
  nb.sources[src] = { name: 'PDF', blob: best }; saveSoon(); cloudSoon();
  toast('Found the PDF for these pages on this device and linked it back — it will sync to your other devices now', 5000);
  return nb.sources[src];
}
function getPdfDoc(src) {
  if (!pdfDocs.has(src)) {
    const nb0 = S.nb;
    const pr = (async () => {
      let s = nb0.sources[src];
      if (!s) s = await recoverSource(nb0, src);   // the link to this PDF was lost by an old sync bug: find the file on this device
      let blob = await DB.get('blobs', s?.blob);
      if (!blob) blob = await fetchMissingBlob(s?.blob);
      if (!blob) throw new Error(`the PDF file "${s?.name || 'PDF'}" is not on this device yet — open this notebook on the device you added it from (signed in) so it can upload, or add the PDF again`);
      return pdfjsLib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), ...PDF_OPTS }).promise;
    })();
    pr.catch(() => setTimeout(() => { if (pdfDocs.get(src) === pr) pdfDocs.delete(src); }, 5000));   // don't remember a failure forever: try again later
    pdfDocs.set(src, pr);
  }
  return pdfDocs.get(src);
}
const pdfCache = new Map(); const pdfPending = new Map();
const pdfKey = p => p.src + ':' + p.idx;
// big boards have little graphics memory: keep each rendered PDF page smaller there (canvases that don't fit come out blank)
function maxScale(p) { return Math.sqrt((fastMode() ? 4.5e6 : 14e6) / (p.w * p.h)); }
let pdfErrShown = 0;
function pdfFailed(where, err) { console.error('PDF render', where, err); if (Date.now() - pdfErrShown > 20000) { pdfErrShown = Date.now(); toast('A PDF page could not be drawn (' + where + '): ' + (err?.message || err), 8000); } }
async function renderPdfToCanvas(p, scale) {
  const doc = await getPdfDoc(p.src);
  const pg = await doc.getPage(p.idx + 1), rot = (pg.rotate + (p.rot || 0)) % 360;
  const vp1 = pg.getViewport({ scale: 1, rotation: rot });
  if (Math.abs(vp1.width - p.w) > 0.5 || Math.abs(vp1.height - p.h) > 0.5) {
    p.w = vp1.width; p.h = vp1.height; markSave();
    if (curPage() === p) fitPage();
  }
  const vp = pg.getViewport({ scale, rotation: rot });
  const cv = document.createElement('canvas'); cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
  const ctx = cv.getContext('2d'); if (!ctx) throw new Error('no memory for a ' + cv.width + '×' + cv.height + ' canvas');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
  await pg.render({ canvasContext: ctx, viewport: vp }).promise;
  return cv;
}
/* Rendered PDF pages are also kept on the device (browser page cache): opening the same PDF again, or coming back to a
   page, shows it at once instead of drawing it again (PDF drawing is the slow part on tablets). */
const PGC = 'inkboard-pages-v1', pgcUrl = (p) => location.origin + '/__inkpage/' + encodeURIComponent(p.src) + '/' + p.idx + '/' + (p.rot || 0);
async function pageFromStore(p, scale) {
  try {
    const r = await (await caches.open(PGC)).match(pgcUrl(p)); if (!r) return null;
    const sc = +r.headers.get('x-scale'); if (!(sc >= scale * 0.9)) return null;
    const bm = await createImageBitmap(await r.blob()), cv = document.createElement('canvas'); cv.width = bm.width; cv.height = bm.height;
    cv.getContext('2d').drawImage(bm, 0, 0); bm.close?.(); return { canvas: cv, scale: sc };
  } catch { return null; }
}
function pageToStore(p, cv, scale) {
  if (!window.caches) return;
  setTimeout(() => cv.width && cv.toBlob(b => { if (b) caches.open(PGC).then(c => c.put(pgcUrl(p), new Response(b, { headers: { 'x-scale': String(scale), 'content-type': b.type } }))).catch(() => {}); }, 'image/webp', 0.92), 400);
}
/* One PDF page is drawn at a time, most important first: the page on screen, then the ones next to it, then thumbnails.
   Before, the current page, its neighbours and every thumbnail were drawn at once and all waited on each other. */
const RQ = []; let rqBusy = false;
function queueRender(p, scale, kind = 'page') {
  return new Promise((res, rej) => { RQ.push({ p, scale, kind, res, rej, t: performance.now() }); pumpRender(); });
}
function rqPrio(j) {
  const d = Math.abs(S.nb?.pages.indexOf(j.p) - S.pageIdx); if (!(d >= 0)) return 1e9;
  return (j.kind === 'thumb' ? 100 : j.kind === 'quick' ? -0.5 : 0) + d;
}
async function pumpRender() {
  if (rqBusy) return; rqBusy = true;
  try {
    while (RQ.length) {
      RQ.sort((x, y) => rqPrio(x) - rqPrio(y)); const j = RQ.shift();
      if (j.kind !== 'thumb' && rqPrio(j) > 8) { j.rej(Object.assign(new Error('skipped'), { skip: true })); continue; }   // you've moved on: don't draw it now
      try { j.res(await renderPdfToCanvas(j.p, j.scale)); } catch (e) { j.rej(e); }
      await new Promise(r => setTimeout(r, 0));   // let the screen update between pages
    }
  } finally { rqBusy = false; }
}
function ensurePdf(p, scale) {
  const k = pdfKey(p), c = pdfCache.get(k);
  scale = Math.min(scale, maxScale(p));
  if (c && c.scale >= scale * 0.9) return;
  if (pdfPending.has(k)) return;
  pdfPending.set(k, true);
  const keep = (canvas, sc) => {
    pdfCache.delete(k); pdfCache.set(k, { canvas, scale: sc });
    while (pdfCache.size > (fastMode() ? 6 : 12)) { const old = pdfCache.keys().next().value; const c = pdfCache.get(old).canvas; pdfCache.delete(old); c.width = c.height = 0; }   // free the memory now, not at the next clean-up
    if (Math.abs(S.nb.pages.indexOf(p) - S.pageIdx) <= 8) invalidate('bg');
  };
  (async () => {
    const stored = !c && await pageFromStore(p, scale);
    if (stored) return keep(stored.canvas, stored.scale);
    const quick = !c && scale > 0.9 ? Math.max(0.5, scale * 0.35) : 0;   // nothing on screen yet: show a soft copy at once, then sharpen
    if (quick) await queueRender(p, quick, 'quick').then(cv => { if (!pdfCache.has(k)) { pdfCache.set(k, { canvas: cv, scale: quick }); if (curPage() === p || Math.abs(S.nb.pages.indexOf(p) - S.pageIdx) <= 2) invalidate('bg'); } }).catch(() => {});
    const canvas = await queueRender(p, scale); keep(canvas, scale); pageToStore(p, canvas, scale);
  })().catch(err => { if (err?.skip) return; pdfFailed('page ' + (p.idx + 1), err); if (scale > 0.6) setTimeout(() => ensurePdf(p, scale / 2), 300); }).finally(() => pdfPending.delete(k));
}
const ensurePdfDebounced = debounce((p, s) => ensurePdf(p, s), 160);

/* ================= stage & rendering ================= */
const stage = $('#stage');
const C = { bg: $('#bgC'), obj: $('#objC'), hl: $('#hlC'), ink: $('#inkC'), live: $('#liveC'), tip: $('#tipC') };
const X = Object.fromEntries(Object.entries(C).map(([k, c]) => [k, c.getContext('2d')]));
// speed level for big boards: 0 = full sharpness, 1 = fast (~4 MP canvases), 2 = fastest (~2.2 MP). Auto: fast on any big touch screen
const BIG_TOUCH = () => navigator.maxTouchPoints > 0 && screen.width * screen.height * (devicePixelRatio || 1) ** 2 > 5e6;
const fastLevel = () => { const f = S.tablet.fast; return f === true ? 1 : f === false ? 0 : typeof f === 'number' ? f : (S.tablet.fingerDraw || BIG_TOUCH()) ? 1 : 0; };
const fastMode = () => fastLevel() > 0;
let stRect = null, tipBox = null;
addEventListener('scroll', () => { stRect = null; }, true); addEventListener('resize', () => { stRect = null; });
function resizeCanvases() {
  const w = stage.clientWidth, h = stage.clientHeight, raw = window.devicePixelRatio || 1;
  // fast mode (on by default with Touch writes): cap the canvases near 4 million pixels so a 4K board stays quick
  const budget = fastLevel() === 2 ? 2.2e6 : 4.2e6;
  DPR_CAP = fastMode() && w * h * raw * raw > budget * 1.2 ? Math.max(fastLevel() === 2 ? 0.75 : 1, Math.sqrt(budget / (w * h))) : 0;
  const d = DPR(); stRect = null; tipBox = null;
  for (const [k, c] of Object.entries(C)) if (k !== 'tip') { c.width = Math.round(w * d); c.height = Math.round(h * d); }
  sizeTip(TIP_CSS);
  invalidate('bg', 'ink', 'live');
}
// resize the drawing layers once the size has settled, not on every frame of a panel sliding in / out (that froze tablets)
{ let rzT = 0, first = true; const rz = () => { resizeCanvases(); if (S.nb) { if (S.autoFit) fitPage(); updateSelBar(); } };
  new ResizeObserver(() => { if (first) { first = false; return rz(); } clearTimeout(rzT); rzT = setTimeout(rz, 140); }).observe(stage); }
const setView = ctx => { const d = DPR(), v = S.view; ctx.setTransform(d * v.scale, 0, 0, d * v.scale, d * v.x, d * v.y); };
const clearCtx = ctx => { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height); };

let raf = 0; const dirty = { bg: 0, ink: 0, live: 0 };
function invalidate(...layers) { for (const l of layers) dirty[l] = 1; if (!raf) raf = requestAnimationFrame(frame); }
function frame() {
  raf = 0;
  if (!S.nb) return;
  const d = { ...dirty }; dirty.bg = dirty.ink = dirty.live = 0;
  const t0 = performance.now();
  if (d.bg) { drawBg(); RV.bg = { ...S.view }; $('#bgC').style.transform = ''; }
  if (d.ink) { drawInk(); RV.ink = { ...S.view }; for (const id of ['objC', 'hlC', 'inkC']) $('#' + id).style.transform = ''; }
  if (d.bg && d.ink) drawMs = drawMs * 0.6 + (performance.now() - t0) * 0.4;   // how long a full redraw takes on this device / page
  if (d.live) drawLive();
  if (S.laser.length) invalidate('live');
}
/* Fast scrolling: while a finger or the wheel moves the page, the already-drawn layers are just slid / scaled by the
   graphics chip (no redrawing every stroke 60 times a second). A sharp redraw follows when the movement pauses,
   and every ~1/4 s during a long scroll so the edges fill in. */
const RV = { bg: null, ink: null }; let panT = 0, panLast = 0, drawMs = 0;
function slideLayers() {
  const v = S.view;
  const tf = r => { const k = v.scale / r.scale; return `translate(${v.x - r.x * k}px,${v.y - r.y * k}px) scale(${k})`; };
  if (RV.bg) $('#bgC').style.transform = tf(RV.bg);
  if (RV.ink) { const t = tf(RV.ink); for (const id of ['objC', 'hlC', 'inkC']) $('#' + id).style.transform = t; }
}
function panView() {
  // quick to redraw (computer, light page): just redraw every frame, always sharp. Slow (tablet, busy page / big PDF): slide
  if (!S.nb || !RV.bg || !RV.ink || CROP || S.editingText || drag?.mode === 'ink' || (drawMs < 12 && !window.InkboardNative && !TOUCH_SCREEN())) return viewChanged();
  followScroll();   // the page in the middle of the screen becomes the current one while you scroll, so it (and its neighbours) load first
  if (!SCROLLING) { SCROLLING = true; for (const k of ['obj', 'hl', 'ink']) C[k].style.visibility = 'hidden'; }
  slideLayers(); placePins(); updateSelBar(); $('#zoomPct').textContent = Math.round(S.view.scale * 100) + '%';
  const now = performance.now();
  // long scroll: refresh only the page layer (cheap: pages are cached pictures, and pages coming into view show with their
  // writing); the costly writing layer of the current page is redrawn once, when the movement stops
  growInf(); invalidate('bg');   // the page layer is only cached pictures: redraw it every frame so pages coming into view never show empty
  clearTimeout(panT); panT = setTimeout(() => { panLast = performance.now(); SCROLLING = false; viewChanged(); requestAnimationFrame(() => { for (const k of ['obj', 'hl', 'ink']) C[k].style.visibility = ''; }); }, 110);
}
let SCROLLING = false;
function pageBg(p) { return p.bg || S.defaultBg; }
function isDarkPage(p) { return p.kind !== 'pdf' && lum(pageBg(p).color) < 0.45; }
function drawBoardBg(ctx, p, unit) {
  const bg = pageBg(p);
  ctx.fillStyle = bg.color; ctx.fillRect(0, 0, p.w, p.h);
  if (bg.image) {
    const im = getImage(bg.image);
    if (im) { const s = Math.max(p.w / im.width, p.h / im.height), w = im.width * s, h = im.height * s; ctx.save(); ctx.beginPath(); ctx.rect(0, 0, p.w, p.h); ctx.clip(); ctx.drawImage(im, (p.w - w) / 2, (p.h - h) / 2, w, h); ctx.restore(); }
  }
  drawPattern(ctx, p, unit, bg);
}
function drawPattern(ctx, p, unit, bg) {
  const pat = bg.pattern; if (!pat || pat === 'none') return;
  const dark = lum(bg.color) < 0.45, g = bg.gap || 40, W = p.w, H = p.h;
  const ink = dark ? '255,255,255' : '30,80,140', A = dark ? 0.13 : 0.18;
  const col = a => `rgba(${ink},${a})`;
  ctx.lineWidth = Math.max(unit, 0.6);
  const hl = (y0, step, x0 = 0, x1 = W, y1 = H) => { ctx.beginPath(); for (let y = y0; y < y1; y += step) { ctx.moveTo(x0, y); ctx.lineTo(x1, y); } ctx.stroke(); };
  const vl = step => { ctx.beginPath(); for (let x = step; x < W; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, H); } ctx.stroke(); };
  const dot = (x, y, r) => { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 7); };
  const red = dark ? 'rgba(255,120,120,.3)' : 'rgba(230,60,60,.35)';
  ctx.strokeStyle = ctx.fillStyle = col(A);
  switch (pat) {
    case 'grid': hl(g, g); vl(g); break;
    case 'graph': { const m = g / 4; ctx.strokeStyle = col(A * 0.5); hl(m, m); vl(m); ctx.strokeStyle = col(A * 1.4); ctx.lineWidth = Math.max(unit * 1.4, 1); hl(g * 1.25, g * 1.25); vl(g * 1.25); break; }
    case 'dots': { const r = Math.max(1.6, unit * 1.2) * (g / 40) ** 0.3; ctx.beginPath(); for (let y = g; y < H; y += g) for (let x = g; x < W; x += g) dot(x, y, r); ctx.fill(); break; }
    case 'iso': { const r = Math.max(1.5, unit * 1.1), dy = g * 0.866; ctx.beginPath(); let row = 0; for (let y = dy; y < H; y += dy, row++) for (let x = row % 2 ? g : g / 2; x < W; x += g) dot(x, y, r); ctx.fill(); break; }
    case 'rule': hl(g * 1.5, g); break;
    case 'lines': hl(g * 1.5, g); ctx.strokeStyle = red; ctx.beginPath(); ctx.moveTo(g * 2.2, 0); ctx.lineTo(g * 2.2, H); ctx.stroke(); break;
    case 'cornell': { const cx = W * 0.28, sy = H * 0.78; hl(g * 2.5, g, 0, W, sy); ctx.strokeStyle = red; ctx.lineWidth = Math.max(unit * 2, 1.5); ctx.beginPath(); ctx.moveTo(0, g * 1.5); ctx.lineTo(W, g * 1.5); ctx.moveTo(cx, g * 1.5); ctx.lineTo(cx, sy); ctx.moveTo(0, sy); ctx.lineTo(W, sy); ctx.stroke(); break; }
    case 'staff': { const n = 2, cw = W / n; ctx.strokeStyle = col(A * 1.6); ctx.lineWidth = Math.max(unit * 1.5, 1); ctx.beginPath(); for (let i = 1; i < n; i++) { ctx.moveTo(cw * i, g); ctx.lineTo(cw * i, H - g); } ctx.stroke(); ctx.strokeStyle = col(A * 0.6); ctx.lineWidth = Math.max(unit, 0.6); hl(g * 1.5, g); break; }
  }
}
// soft page shadow: real blur on computers; on tablets / boards three see-through layers (looks alike, costs ~nothing)
function pageShadow(ctx, p, ox = 0, oy = 0, w = p.w, h = p.h) {
  if (!fastMode() && !window.InkboardNative) { ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 28 * DPR(); ctx.shadowOffsetY = 6 * DPR(); return; }
  const u = 1 / S.view.scale, f = ctx.fillStyle;
  for (const [d, a] of [[7, 0.04], [4, 0.06], [2, 0.08]]) { ctx.fillStyle = `rgba(30,25,60,${a})`; ctx.fillRect(ox - d * u, oy - d * u * 0.4, w + 2 * d * u, h + d * u * 1.8); }
  ctx.fillStyle = f;
}
const DESK = { c: '' }; new MutationObserver(() => { DESK.c = ''; }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
function drawBg() {
  const ctx = X.bg, p = curPage();
  clearCtx(ctx); ctx.fillStyle = DESK.c || (DESK.c = getComputedStyle(document.documentElement).getPropertyValue('--desk') || '#1d2026'); ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  setView(ctx);
  if (SCROLLING) {   // one layer, all pages as pictures: everything moves together, nothing appears late
    drawNeighbour(ctx, { j: S.pageIdx, p, f: 1, ox: 0, oy: 0 });
    for (const n of visibleNeighbours()) drawNeighbour(ctx, n);
    return;
  }
  ctx.save(); pageShadow(ctx, p);
  ctx.fillStyle = p.kind === 'pdf' ? '#fff' : pageBg(p).color; ctx.fillRect(0, 0, p.w, p.h); ctx.restore();
  if (p.kind === 'pdf') {
    const want = S.view.scale * DPR(), c = pdfCache.get(pdfKey(p));
    if (c) ctx.drawImage(c.canvas, 0, 0, p.w, p.h);
    else { ctx.fillStyle = '#9aa1ad'; ctx.font = `${16 / S.view.scale}px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('Rendering…', p.w / 2, p.h / 2); ctx.textAlign = 'left'; }
    if (!c) ensurePdf(p, want); else if (c.scale < Math.min(want, maxScale(p)) * 0.9) ensurePdfDebounced(p, want);
  } else drawBoardBg(ctx, p, 1 / S.view.scale);
  const vis = visibleNeighbours(); for (const n of vis) drawNeighbour(ctx, n);
  if (nbCache.size > vis.length + 2) for (const key of nbCache.keys()) if (!vis.some(n => n.p === key)) nbCache.delete(key);
  C.hl.style.mixBlendMode = isDarkPage(p) ? 'screen' : 'multiply';
}
/* continuous scroll: pages above/below the current one, drawn read-only on the bg layer */
// Every page is shown at the same on-screen width as the current page (f = its zoom relative to the current page),
// so boards and PDF pages of different sizes scroll as one evenly sized document.
const PGAP_PX = 28;
function pageOffset(j) {
  const P = S.nb.pages, cur = P[S.pageIdx], gap = PGAP_PX / S.view.scale, F = k => cur.w / P[k].w; let y = 0;
  if (j > S.pageIdx) { y = cur.h + gap; for (let k = S.pageIdx + 1; k < j; k++) y += P[k].h * F(k) + gap; }
  else for (let k = S.pageIdx - 1; k >= j; k--) y -= P[k].h * F(k) + gap;
  return { j, p: P[j], f: F(j), ox: 0, oy: y };
}
function visibleNeighbours() {
  const v = S.view, top = -v.y / v.scale, bot = top + stage.clientHeight / v.scale, out = [], P = S.nb.pages;
  for (let j = S.pageIdx + 1; j < P.length && j <= S.pageIdx + 8; j++) { const n = pageOffset(j); if (n.oy > bot) break; out.push(n); }
  for (let j = S.pageIdx - 1; j >= 0 && j >= S.pageIdx - 8; j--) { const n = pageOffset(j); if (n.oy + n.p.h * n.f < top) break; out.push(n); }
  return out;
}
// Neighbouring pages are drawn once into a cached bitmap and then just blitted while you scroll and pan,
// instead of re-drawing every stroke of every visible page on each frame.
const nbCache = new Map();
function neighbourBitmap(p, k) {          // k = device pixels per page unit
  k = Math.min(k, 4096 / p.w, 4096 / p.h);
  const pdf = p.kind === 'pdf' ? pdfCache.get(pdfKey(p)) || null : null, c = nbCache.get(p);
  if (c && c.items === p.items && c.base === p.base && c.others === p.others && c.pdf === pdf && c.bg === p.bg && c.dbg === S.defaultBg && Math.abs(c.k - k) / k < 0.12) return c.cv;
  const cv = c?.cv || document.createElement('canvas'), W = Math.max(1, Math.ceil(p.w * k)), H = Math.max(1, Math.ceil(p.h * k));
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const x = cv.getContext('2d'); x.setTransform(k, 0, 0, k, 0, 0);
  x.fillStyle = p.kind === 'pdf' ? '#fff' : pageBg(p).color; x.fillRect(0, 0, p.w, p.h);
  if (pdf) x.drawImage(pdf.canvas, 0, 0, p.w, p.h); else if (p.kind !== 'pdf') drawBoardBg(x, p, DPR() / k);
  const dark = DARK; DARK = isDarkPage(p);
  paintItems(x, allItems(p), DARK);
  DARK = dark;
  nbCache.set(p, { cv, k, items: p.items, base: p.base, others: p.others, pdf, bg: p.bg, dbg: S.defaultBg });
  return cv;
}
function drawNeighbour(ctx, n) {
  const p = n.p, sc = S.view.scale * n.f;
  ctx.save(); ctx.translate(n.ox, n.oy); ctx.scale(n.f, n.f);
  ctx.save(); pageShadow(ctx, p);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, p.w, p.h); ctx.restore();
  if (p.kind === 'pdf') { const c = pdfCache.get(pdfKey(p)); if (!c || c.scale < Math.min(sc * DPR(), maxScale(p)) * 0.9) setTimeout(() => ensurePdf(p, sc * DPR()), 120); }
  ctx.drawImage(neighbourBitmap(p, sc * DPR()), 0, 0, p.w, p.h);
  ctx.restore();
}
function neighbourAt(x, y) {
  const p = curPage(); if (x >= 0 && y >= 0 && x <= p.w && y <= p.h) return null;
  return visibleNeighbours().find(n => x >= n.ox && x <= n.ox + n.p.w * n.f && y >= n.oy && y <= n.oy + n.p.h * n.f) || null;
}
// make a neighbouring page the current one without moving anything on screen
function switchToNeighbour(n) {
  const s = S.view.scale;
  S.view.x += n.ox * s; S.view.y += n.oy * s; S.view.scale = s * n.f;
  // layers drawn before the switch are still being slid on screen: express where they were drawn in the new page's terms
  for (const k of ['bg', 'ink']) { const r = RV[k]; if (r) RV[k] = { x: r.x + n.ox * r.scale, y: r.y + n.oy * r.scale, scale: r.scale * n.f }; }
  if (drag && (drag.mode === 'pan' || drag.mode === 'tpan')) { drag.vx += n.ox * s; drag.vy += n.oy * s; }
  if (drag && drag.mode === 'tpinch') { drag.vx += n.ox * drag.s0; drag.vy += n.oy * drag.s0; drag.s0 *= n.f; }
  selectPage(n.j);
}
// keep scrolling from running far past the first or last page
function limitScroll() {
  if (!S.nb) return;
  const v = S.view, s = v.scale, H = stage.clientHeight, P = S.nb.pages;
  const first = pageOffset(0), last = pageOffset(P.length - 1);
  const top = v.y + first.oy * s, bot = v.y + (last.oy + last.p.h * last.f) * s;
  if (bot < H * 0.55) v.y += H * 0.55 - bot;
  if (top > H * 0.35) v.y -= top - H * 0.35;
}
// while scrolling, whichever page crosses the middle of the screen becomes the current page
function followScroll() {
  if (!S.nb || S.editingText || cellEd) return;
  if (drag && !/^(pan|tpan|tpinch)$/.test(drag.mode)) return;
  for (let guard = 0; guard < 12; guard++) {
    const p = curPage(), s = S.view.scale, mid = stage.clientHeight / 2, g = PGAP_PX / 2;
    const top = S.view.y, bot = top + p.h * s;
    if (bot + g < mid && S.pageIdx < S.nb.pages.length - 1) switchToNeighbour(pageOffset(S.pageIdx + 1));
    else if (top - g > mid && S.pageIdx > 0) switchToNeighbour(pageOffset(S.pageIdx - 1));
    else break;
  }
}

// Layers, bottom to top: page background → objects (images, shapes, symbols, tables) → highlighter (blended) → pen ink.
// So a highlight drawn over a box or a picture shows on top of it, while handwriting stays crisp above highlights.
const allItems = p => (p.base || p.others) ? [...(p.base || []), ...(p.others || []), ...p.items] : p.items;
// Layers: pictures, diagrams and tables sit under the writing. Shapes and writing stack in the order you drew them,
// so a filled shape hides what was written before it, and what you write afterwards sits on top.
// A filled box (not a blank-out cover) is a background you write on: it always sits under the writing.
// Before, ink that ended up earlier in the page's order than the box was hidden under it: strokes looked cut where they met the box.
const UNDER = it => it.t === 'img' || it.t === 'sym' || it.t === 'table' || (it.t === 'shape' && it.fill && !it.cover);
// highlights normally go on their own layer (blended into the page); one drawn over an earlier filled shape joins the stack so it shows on top of the shape
function lateHighlights(items) {
  const late = new Set(), boxes = [];
  for (const it of items) {
    if (it.t === 'shape' && (it.fill || it.cover)) boxes.push(itemBBox(it));
    else if ((it.hl || UNDER(it)) && boxes.length) { const b = itemBBox(it); if (boxes.some(q => b.x < q.x + q.w && b.x + b.w > q.x && b.y < q.y + q.h && b.y + b.h > q.y)) late.add(it); }
  }
  return late;
}
// draw order for a whole page into one canvas: pictures first, then everything else as drawn (pictures pasted onto a filled box stay on top of it)
function paintItems(ctx, items, dark) {
  const late = lateHighlights(items);
  for (const it of items) if (it.t === 'img' && !late.has(it)) drawItem(ctx, it);
  for (const it of items) if (it.t !== 'img' && UNDER(it) && !late.has(it)) drawItem(ctx, it);
  for (const it of items) if ((it.t !== 'img' && !UNDER(it)) || late.has(it)) { if (it.hl) ctx.globalCompositeOperation = dark ? 'screen' : 'multiply'; drawItem(ctx, it); ctx.globalCompositeOperation = 'source-over'; }
}
function drawInk() {
  const p = curPage(), hl = X.hl, ink = X.ink, obj = X.obj; DARK = isDarkPage(p);
  for (const c of [obj, hl, ink]) { clearCtx(c); setView(c); c.save(); c.beginPath(); c.rect(0, 0, p.w, p.h); c.clip(); }
  const v = S.view, st = stage, vx0 = -v.x / v.scale, vy0 = -v.y / v.scale, vx1 = vx0 + st.clientWidth / v.scale, vy1 = vy0 + st.clientHeight / v.scale;
  const items = allItems(p);
  const vis = it => { const b = itemBBox(it); return !(b.x > vx1 || b.y > vy1 || b.x + b.w < vx0 || b.y + b.h < vy0) && it.id !== S.hiddenId; };
  let usedHl = false, usedObj = false;
  const late = lateHighlights(items);   // highlights / pictures added after a filled box that they overlap: drawn on top of it
  for (const it of items) if (it.t === 'img' && !late.has(it) && vis(it)) { drawItem(obj, it); usedObj = true; }
  for (const it of items) if ((it.t !== 'img' || late.has(it)) && vis(it)) {
    if (late.has(it) && !it.hl) drawItem(ink, it);
    else if (late.has(it)) { ink.globalCompositeOperation = DARK ? 'screen' : 'multiply'; drawItem(ink, it); ink.globalCompositeOperation = 'source-over'; }
    else { const L = it.hl ? hl : UNDER(it) ? obj : ink; drawItem(L, it); if (L === hl) usedHl = true; else if (L === obj) usedObj = true; }
  }
  obj.restore(); hl.restore(); ink.restore();
  showLayer('hl', usedHl); showLayer('obj', usedObj);
}
// A layer with nothing on it is hidden: every visible full-screen canvas is blended again on each pen move,
// which is what makes big boards (Maxhub, 4K) lag. The highlighter layer's blend mode is the most expensive of all.
function showLayer(k, on) { const c = C[k], v = on ? '' : 'none'; if (c.style.display !== v) c.style.display = v; }
function drawLive() {
  DARK = isDarkPage(curPage());
  if (drag?.mode === 'ink' && canDrawIncrementally(drag)) return drawInkIncrement(X.live, drag);
  clearTip();
  const ctx = X.live; clearCtx(ctx); setView(ctx);
  const sc = S.view.scale;
  drawGuide(ctx, sc);
  drawTextSel(ctx);
  if (drag?.mode === 'ink') drawLiveInk(ctx, drag.item, drag.pred);
  if (drag?.mode === 'shape') drawOps(ctx, computeOps(drag.s));
  if (drag?.mode === 'sym') { if (drag.s.w > 2) drawOps(ctx, symOps(drag.s)); }
  else if (!drag && S.hover && S.tool === 'sym' && SYMS[S.sym.kind]) { const g0 = newSym(S.sym.kind, 0, 0); g0.x = S.hover.x - g0.w / 2; g0.y = S.hover.y - g0.h / 2; drawOps(ctx, symOps(g0), 0.4); }
  if (drag?.mode === 'lasso' && drag.pts.length > 1) {
    ctx.beginPath(); drag.pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath();
    ctx.fillStyle = 'rgba(143,132,232,.08)'; ctx.fill(); ctx.setLineDash([6 / sc, 5 / sc]); ctx.lineWidth = 1.5 / sc; ctx.strokeStyle = '#8f84e8'; ctx.stroke(); ctx.setLineDash([]);
  }
  if (S.sel.size && drag?.mode !== 'lasso') {
    const b = drag?.mode === 'rotate' ? null : selBBox();
    if (drag?.mode === 'rotate') {   // show the angle while rotating
      ctx.fillStyle = 'rgba(143,132,232,.95)'; const t = Math.round(drag.deg) + '°', fz = 13 / sc;
      ctx.font = `600 ${fz}px ${FONT}`; const w = ctx.measureText(t).width + 12 / sc;
      ctx.beginPath(); ctx.roundRect(drag.cx - w / 2, drag.cy - 11 / sc, w, 22 / sc, 6 / sc); ctx.fill();
      ctx.fillStyle = '#06281c'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, drag.cx, drag.cy); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    }
    if (b) {
      const rh = rotHandle(b), pd = 6 / sc;
      ctx.beginPath(); ctx.moveTo(rh.x, b.y - pd); ctx.lineTo(rh.x, rh.y); ctx.lineWidth = 1.3 / sc; ctx.strokeStyle = '#8f84e8'; ctx.stroke();
      ctx.beginPath(); ctx.arc(rh.x, rh.y, 7 / sc, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 2 / sc; ctx.stroke();
      ctx.beginPath(); ctx.arc(rh.x, rh.y, 3.2 / sc, -2.2, 1.4); ctx.lineWidth = 1.4 / sc; ctx.stroke();
      const pad = 6 / sc;
      ctx.setLineDash([5 / sc, 4 / sc]); ctx.lineWidth = 1.3 / sc; ctx.strokeStyle = '#8f84e8';
      ctx.strokeRect(b.x - pad, b.y - pad, b.w + pad * 2, b.h + pad * 2); ctx.setLineDash([]);
      const hs = 9 / sc; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#8f84e8'; ctx.lineWidth = 2 / sc;
      ctx.beginPath(); ctx.arc(b.x + b.w + pad, b.y + b.h + pad, hs / 1.6, 0, 7); ctx.fill(); ctx.stroke();
      const L = b.x - pad, R = b.x + b.w + pad, T = b.y - pad, B = b.y + b.h + pad, bw = 4.5 / sc, bl = 14 / sc;   // side handles: stretch one way
      for (const [x, y, v] of [[R, (T + B) / 2, 1], [L, (T + B) / 2, 1], [(L + R) / 2, B, 0], [(L + R) / 2, T, 0]]) {
        ctx.beginPath(); v ? ctx.roundRect(x - bw, y - bl, bw * 2, bl * 2, bw) : ctx.roundRect(x - bl, y - bw, bl * 2, bw * 2, bw); ctx.fill(); ctx.stroke();
      }
    }
  }
  const h = S.hover;
  if (h && (S.tool === 'eraser' || drag?.mode === 'erase')) {
    const r = S.eraser.size / 2 / sc;
    ctx.beginPath(); ctx.arc(h.x, h.y, r, 0, 7); ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fill();
    ctx.lineWidth = 1.5 / sc; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.stroke();
    ctx.beginPath(); ctx.arc(h.x, h.y, r + 1.5 / sc, 0, 7); ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1 / sc; ctx.stroke();
  }
  // laser
  const LC = S.laserCfg, now = performance.now(), [lr, lg, lb] = hexToRgb(LC.color), k = LC.size;
  const col = a => `rgba(${lr},${lg},${lb},${a})`, inkMode = LC.mode === 'ink', LIFE = inkMode ? LC.fade * 1000 : 900, FADE = 700;
  if (S.laser.length) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // batched glow: a wide soft stroke + a bright core per fade level (no per-segment shadow blur, so it stays smooth)
    // soft outer glow + coloured body + hot white core; w tapers the tail
    const glow = (path, a, w = 1) => {
      ctx.strokeStyle = col(a * 0.16); ctx.lineWidth = 16 * k * w / sc; ctx.stroke(path);
      ctx.strokeStyle = col(a * 0.38); ctx.lineWidth = 8 * k * w / sc; ctx.stroke(path);
      ctx.strokeStyle = col(a); ctx.lineWidth = 3.6 * k * w / sc; ctx.stroke(path);
      ctx.strokeStyle = `rgba(255,255,255,${0.75 * a})`; ctx.lineWidth = 1.3 * k * w / sc; ctx.stroke(path);
    };
    // smooth curve through the points (quadratic pieces between midpoints)
    const smooth = (path, pts) => {
      if (pts.length < 3) { pts.forEach((q, i) => i ? path.lineTo(q.x, q.y) : path.moveTo(q.x, q.y)); if (pts.length === 1) path.lineTo(pts[0].x + 0.01, pts[0].y); return path; }
      path.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length - 1; i++) path.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + pts[i + 1].x) / 2, (pts[i].y + pts[i + 1].y) / 2);
      const z = pts[pts.length - 1]; path.lineTo(z.x, z.y); return path;
    };
    if (inkMode) {
      const live = drag?.mode === 'laser' ? S.laserStroke : -1, groups = new Map(), keep = [];
      for (const q of S.laser) { let g = groups.get(q.s); if (!g) groups.set(q.s, g = []); g.push(q); }
      for (const [s2, pts] of groups) {
        const age = s2 === live ? 0 : now - pts[pts.length - 1].t, a = 1 - clamp((age - LIFE) / FADE, 0, 1);
        if (a <= 0) continue; keep.push(...pts);
        glow(smooth(new Path2D(), pts), a);
      }
      S.laser = keep;
    } else {
      S.laser = S.laser.filter(q => now - q.t < LIFE);
      // smooth pieces, bucketed by age: older = fainter and thinner (a comet-like tapered tail)
      const B = 8, paths = Array.from({ length: B }, () => new Path2D()), L2 = S.laser, mid = (p, q) => [(p.x + q.x) / 2, (p.y + q.y) / 2];
      for (let i = 1; i < L2.length; i++) {
        const a = L2[i - 1], b2 = L2[i]; if (a.s !== b2.s) continue;
        const j = clamp(Math.floor((1 - (now - b2.t) / LIFE) * B), 0, B - 1), c = L2[i + 1] && L2[i + 1].s === b2.s ? L2[i + 1] : null;
        const [m1x, m1y] = i > 1 && L2[i - 2].s === a.s ? mid(a, b2) : [a.x, a.y];
        const s0 = i > 1 && L2[i - 2].s === a.s ? mid(L2[i - 2], a) : [a.x, a.y];
        paths[j].moveTo(s0[0], s0[1]); paths[j].quadraticCurveTo(a.x, a.y, m1x, m1y);
        if (!c) paths[j].lineTo(b2.x, b2.y);
      }
      paths.forEach((path, j) => { const f = (j + 1) / B; glow(path, f * f, 0.35 + 0.65 * f); });
    }
  }
  if (h && S.tool === 'laser') {
    if (LC.mode === 'spot') {
      const v = S.view, d = DPR(), cx = (v.x + h.x * v.scale) * d, cy = (v.y + h.y * v.scale) * d, R = 130 * k * d;
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = 'rgba(0,0,0,.64)'; ctx.beginPath(); ctx.rect(0, 0, ctx.canvas.width, ctx.canvas.height); ctx.arc(cx, cy, R, 0, 7); ctx.fill('evenodd');
      const gr = ctx.createRadialGradient(cx, cy, R * 0.8, cx, cy, R); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.64)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill(); ctx.restore();
    } else {
      const R = 22 * k / sc, g = ctx.createRadialGradient(h.x, h.y, 0, h.x, h.y, R);
      g.addColorStop(0, col(0.55)); g.addColorStop(0.35, col(0.22)); g.addColorStop(1, col(0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(h.x, h.y, R, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(h.x, h.y, 5.5 * k / sc, 0, 7); ctx.fillStyle = col(1); ctx.fill();
      ctx.beginPath(); ctx.arc(h.x, h.y, 2.4 * k / sc, 0, 7); ctx.fillStyle = '#fff'; ctx.fill();
    }
  }
}

/* ================= view ================= */

/* ---- infinite boards: the page grows to cover whatever you can see, in any direction ---- */
const INF_CHUNK = 1600, INF_MAX = 80000;
function contentBox(p) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const it of allItems(p)) { const b = itemBBox(it); if (!b) continue; x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); }
  return x0 === Infinity ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
function shiftInf(p, dx, dy) {
  const mv = arr => arr.map(it => transformItem(it, (x, y) => [x + dx, y + dy]));
  p.items = mv(p.items);
  for (const h of [...S.undo, ...S.redo]) if (h.pid === p.id) { h.before = mv(h.before); h.after = h.after === h.before ? h.before : mv(h.after); }
  if (p.la) p.la = p.la.slice();
  p.w += dx; p.h += dy; S.view.x -= dx * S.view.scale; S.view.y -= dy * S.view.scale;
  p.v = (p.v || 0) + 1; nbCache.delete(p); S.sel.clear(); $('#selBar').hidden = true;
}
let growing = false;
function growInf() {
  const p = S.nb && curPage(); if (!p?.inf || growing || S.editingText) return;
  if (drag && !/^(pan|tpan|tpinch)$/.test(drag.mode)) return;
  growing = true;
  const v = S.view, x0 = -v.x / v.scale, y0 = -v.y / v.scale, x1 = x0 + stage.clientWidth / v.scale, y1 = y0 + stage.clientHeight / v.scale;
  const up = n => Math.ceil(n / INF_CHUNK) * INF_CHUNK; let changed = false;
  if (x0 < 0 && p.w < INF_MAX) { shiftInf(p, up(-x0), 0); changed = true; }
  if (y0 < 0 && p.h < INF_MAX) { shiftInf(p, 0, up(-y0)); changed = true; }
  const nx1 = -v.x / v.scale + stage.clientWidth / v.scale, ny1 = -v.y / v.scale + stage.clientHeight / v.scale;
  if (nx1 > p.w && p.w < INF_MAX) { p.w = Math.min(INF_MAX, p.w + up(nx1 - p.w)); changed = true; }
  if (ny1 > p.h && p.h < INF_MAX) { p.h = Math.min(INF_MAX, p.h + up(ny1 - p.h)); changed = true; }
  growing = false;
  if (changed) { markSave(); thumbDirty(p); }
}
function fitInf(p) {
  const W = stage.clientWidth, H = stage.clientHeight, b = contentBox(p) || { x: p.w / 2 - 800, y: p.h / 2 - 450, w: 1600, h: 900 };
  const m = 60, s = clamp(Math.min((W - m * 2) / Math.max(b.w, 400), (H - m * 2 - 60) / Math.max(b.h, 300)), 0.05, 2);
  S.view.scale = s; S.view.x = W / 2 - (b.x + b.w / 2) * s; S.view.y = (H - 60) / 2 - (b.y + b.h / 2) * s;
  S.autoFit = false; viewChanged();
}
// For export: an infinite board becomes one page cut to its drawing, or several pages of a fixed size.
function infExportPages(p, mode) {
  const b = contentBox(p); if (!b) return [];
  const pad = 60, X = b.x - pad, Y = b.y - pad, W = b.w + pad * 2, H = b.h + pad * 2;
  const cut = (x, y, w, h) => ({ ...p, inf: false, base: null, others: null, id: p.id + ':' + x + ':' + y, w, h, items: allItems(p).filter(it => { const q = itemBBox(it); return q && q.x < x + w && q.x + q.w > x && q.y < y + h && q.y + q.h > y; }).map(it => transformItem(it, (a, c) => [a - x, c - y])) });
  if (mode === 'one') return [cut(X, Y, W, H)];
  const [tw, th] = mode === 'a4' ? (W > H ? [1754, 1240] : [1240, 1754]) : [1600, 900], out = [];
  const nx = Math.ceil(W / tw), ny = Math.ceil(H / th), ox = X - (nx * tw - W) / 2, oy = Y - (ny * th - H) / 2;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const t = cut(ox + i * tw, oy + j * th, tw, th); if (t.items.length) out.push(t); }
  return out;
}
function askInfExport() {
  return new Promise(res => {
    card.innerHTML = `<h2>Infinite board</h2><div class="sub">How should the board go into the PDF?</div>
      <div class="btnrow" style="flex-wrap:wrap"><button class="pbtn primary" data-m="one">One big page</button><button class="pbtn" data-m="a4">Split into A4 pages</button><button class="pbtn" data-m="wide">Split into 16:9 pages</button><button class="pbtn" data-x>Cancel</button></div>
      <div class="note">One big page keeps everything together and zooms nicely. Split pages print well; empty parts are skipped.</div>`;
    modal.hidden = false;
    card.querySelector('[data-x]').onclick = () => { closeModal(); res(null); };
    card.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { closeModal(); res(b.dataset.m); });
  });
}
function fitPage() {
  const p = curPage(); if (!p) return;
  if (p.inf) return fitInf(p);
  const W = stage.clientWidth, H = stage.clientHeight;
  const pad = S.present ? 8 : 28, bottom = 76;
  const availW = W - pad * 2, availH = H - pad - bottom;
  let s = Math.min(availW / p.w, availH / p.h);
  if (p.h / p.w > 1.25 && p.kind !== 'pdf') s = availW / p.w; // tall boards: fit width
  // a wide page on a tall screen (slides on a tablet held upright): start it at the top, not floating in the middle with an empty band above
  const wide = availW / p.w <= availH / p.h && (S.nb?.pages.length || 0) > 1;
  S.view.scale = s; S.view.x = (W - p.w * s) / 2; S.view.y = wide ? pad : pad + Math.max(0, (availH - p.h * s) / 2);
  S.autoFit = true; viewChanged();
}
function zoomAt(f, sx, sy) {
  const v = S.view, ns = clamp(v.scale * f, 0.05, 24), k = ns / v.scale;
  v.x = sx - (sx - v.x) * k; v.y = sy - (sy - v.y) * k; v.scale = ns; S.autoFit = false; viewChanged();
}
function viewChanged() { if (CROP) placeCrop(); growInf(); placePins(); followScroll(); updateCursor(); if (cellEd) finishCell(); invalidate('bg', 'ink', 'live'); updateSelBar(); $('#zoomPct').textContent = Math.round(S.view.scale * 100) + '%'; if (S.editingText) positionTextEditor(); }

/* ================= history ================= */
// writing added on this device since the page was last uploaded: kept if a newer copy of the page arrives from another device first
function trackAdded(page, before) {
  if (!S.nb || S.nb.shared) return;
  const old = new Set(before.map(it => it.id));
  for (const it of page.items) if (it.id && !old.has(it.id)) (page.la ||= []).push(it.id);
}
function commit(page, before) {
  if (before === page.items) return;
  trackAdded(page, before);
  markPub(page, before); S.undo.push({ pid: page.id, before, after: page.items }); if (S.undo.length > 400) S.undo.shift(); page.v = (page.v || 0) + 1;
  S.redo = []; markSave(); thumbDirty(page);
}
function commitPages(before) { S.undo.push({ type: 'pages', before, after: S.nb.pages.slice(), idx: S.pageIdx }); S.redo = []; markSave(); }
function applyHist(h, which) {
  if (h.type === 'pages') {
    S.nb.pages = h[which].slice(); buildThumbs(); gotoPage(clamp(h.idx, 0, S.nb.pages.length - 1)); markSave(); return;
  }
  const i = S.nb.pages.findIndex(p => p.id === h.pid); if (i < 0) return;
  S.nb.pages[i].items = h[which]; S.nb.pages[i].v = (S.nb.pages[i].v || 0) + 1; S.sel.clear();
  if (i !== S.pageIdx) gotoPage(i); else { invalidate('ink', 'live'); updateSelBar(); }
  markSave(); thumbDirty(S.nb.pages[i]);
}
function undo() { if (S.editingText) finishText(); const h = S.undo.pop(); if (!h) return toast('Nothing to undo'); haptic('undo'); applyHist(h, 'before'); S.redo.push(h); }
function redo() { const h = S.redo.pop(); if (!h) return; applyHist(h, 'after'); S.undo.push(h); }

/* ================= persistence ================= */
let saving = false;
const saveNow = async () => {
  if (!S.nb) return;
  if (S.nb.shared) return saveMineNow();          // a student's own notes go to the cloud, the teacher's notebook is never saved locally
  try {
    saving = true; $('#saveState').textContent = 'Saving…';
    await DB.put('notebooks', S.nb);
    const meta = { id: S.nb.id, name: S.nb.name, updated: S.nb.updated, savedAt: S.nb.savedAt || 0, file: S.nb.file || null, pages: S.nb.pages.length, kind: S.nb.pages.some(p => p.kind === 'pdf') ? 'pdf' : 'board', cover: coverImage(), folder: S.nb.folder || '' };
    await DB.put('meta', meta);
    $('#saveState').textContent = 'Autosaved';
    folderSoon();
  } catch (e) { console.error(e); $('#saveState').textContent = 'Save failed!'; toast('Could not save: ' + e.message, 4000); }
  saving = false;
};
// Save when the pen is resting, never in the middle of a stroke (avoids hitches on big notebooks).
let saveT = 0;
function saveSoon() { clearTimeout(saveT); saveT = setTimeout(function go() { if (drag) { saveT = setTimeout(go, 600); return; } (window.requestIdleCallback || (f => setTimeout(f, 0)))(() => saveNow(), { timeout: 2000 }); }, 1200); }
function markSave() { if (S.nb) S.nb.updated = Date.now(); $('#saveState').textContent = S.nb?.shared ? 'Your notes…' : 'Editing…'; saveSoon(); updateSaveUI(); cloudSoon(); }
function coverImage() {
  const c = document.querySelector('.thumb[data-i="0"] canvas');
  try { return c && c.dataset.drawn ? c.toDataURL('image/jpeg', 0.7) : (S.nb._cover || null); } catch { return null; }
}

/* ================= pointer interaction ================= */
let drag = null, spaceDown = false;
const capture = e => { try { stage.setPointerCapture(e.pointerId); } catch {} };
const HOLD_MS = 550;
function evPt(e) { const r = stRect || (stRect = stage.getBoundingClientRect()), sx = e.clientX - r.left, sy = e.clientY - r.top; return { sx, sy, x: (sx - S.view.x) / S.view.scale, y: (sy - S.view.y) / S.view.scale }; }
const CURVES = { soft: 0.55, normal: 1, firm: 1.7 };
function curvePressure(raw) { const m = S.tablet.min, g = CURVES[S.tablet.curve] || 1; return clamp(m + (1 - m) * Math.pow(clamp(raw, 0.001, 1), g), 0.03, 1); }
function pressureOf(e, preset) { return (e.pointerType === 'pen' && preset.pressure) ? curvePressure(e.pressure || 0.5) : 0.5; }
function buttonAction(e) {
  if (e.button === 5 || (e.buttons & 32)) return 'eraser';
  if (e.button === 2) return S.tablet.btn2;
  if (e.pointerType === 'pen' && (e.buttons & 2)) return S.tablet.btn2;   // side button already held when the tip lands (e.g. Stylo 2 double tap via the root module)
  if (e.button === 1) return e.pointerType === 'pen' ? S.tablet.btn1 : 'pan';
  return null;
}

// palm rejection: the pen is "near" while it hovers, touches, or was lifted less than 0.7 s ago — touches then are a resting hand
const PEN = { t: 0, down: false };
for (const ev of ['pointermove', 'pointerdown', 'pointerup', 'pointerrawupdate']) addEventListener(ev, e => { if (e.pointerType === 'pen') { PEN.t = performance.now(); PEN.down = ev === 'pointerdown' ? true : ev === 'pointerup' ? false : PEN.down; } }, { capture: true, passive: true });
const penNear = () => PEN.down || performance.now() - PEN.t < 700;
function setViewLock(on) {
  S.tablet.lockView = on; savePrefs(); $('#btnLockView')?.classList.toggle('on', on);
  toast(on ? 'Scroll lock: one finger scrolls up and down only (no sideways, no zoom) · flick to glide' : 'Free move: fingers move in any direction and zoom', 2400);
}
stage.addEventListener('pointerdown', e => {
  stRect = null;
  if (e.target.closest?.('#selBar, #zoomCtl, .text-editor, .cell-editor, .crop-ui, .crop-bar')) return;
  if (!S.editingText && S.tool !== 'select' && S.tool !== 'eraser' && e.button !== 2) { const q = evPt(e), n = noteAt(q.x, q.y); if (n) { e.preventDefault(); openNote(n); return; } }   // tap a sticky note: open it
  if (e.pointerType === 'pen') LS.set('seenPen', 1);
  // the pen touched down while a hand was dragging the page: that was the palm — put the page back where it was
  if (e.pointerType === 'pen' && (drag?.mode === 'tpan' || drag?.mode === 'tpinch') && performance.now() - drag.t0 < 900) {
    S.view.x = drag.vx; S.view.y = drag.vy; if (drag.s0) S.view.scale = drag.s0; clearTimeout(drag.holdT); drag = null; touches.clear(); viewChanged(); invalidate('ink');
  }
  if (e.pointerType === 'touch' && !S.tablet.fingerDraw) { closePopover(); maybeAskSmartboard(); touchDown(e); return; }
  if (e.pointerType === 'touch' && S.tablet.fingerDraw) {   // smartboard / touch-writes mode
    SB.pos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const others = [...SB.pos].filter(([id]) => id !== e.pointerId).map(([, p]) => p);
    const farFinger = others.some(p => Math.hypot(p.x - e.clientX, p.y - e.clientY) > 80);   // some boards report a second, ghost contact right next to the pen: ignore it
    if (!farFinger && others.length) { SB.pos.delete(e.pointerId); return; }
    if (farFinger || touches.size) {   // a second finger: it's a move/zoom, not writing — drop the stroke just started
      if (drag && drag.touch) { drag = null; invalidate('live'); }
      if (SB.tmp) { setTool(SB.tmp); SB.tmp = null; }
      for (const [id, p] of SB.pos) touches.set(id, p);
      capture(e); startTouchGesture(); return;
    }
    // palm or the side of the hand (big contact) rubs out, like a real board duster
    // off unless switched on: many boards report the pen itself as a wide contact
    if (S.tablet.palmErase && Math.min(e.width || 0, e.height || 0) > 90 && S.tool !== 'eraser') { SB.tmp = S.tool; setTool('eraser'); }
  }
  if (drag && (drag.mode === 'tpan' || drag.mode === 'tpinch')) drag = null;
  closePopover();
  if (S.editingText) { const was = S.editingText; finishText(); if (S.tool === 'text' && !was.fresh) return; if (S.tool === 'text') return; }
  let P = evPt(e); S.hover = P;
  const act = buttonAction(e);
  if (act === 'none') return;
  if (act === 'undo') { e.preventDefault(); undo(); return; }
  if (act === 'radial') { e.preventDefault(); openRadial(e.clientX, e.clientY); return; }
  if (!act && (S.tool === 'hand' || S.tool === 'textsel' || e.metaKey || e.ctrlKey)) { const L = linkAt(P); if (L) { followLink(L); return; } }
  if (act === 'pan' || spaceDown || S.tool === 'hand') {
    drag = { mode: 'pan', sx: e.clientX, sy: e.clientY, vx: S.view.x, vy: S.view.y };
    capture(e); stage.classList.add('panning'); return;
  }
  let tool = S.tool;
  if (act) tool = act;
  else if (e.button !== 0) return;
  const nb = neighbourAt(P.x, P.y); if (nb) { switchToNeighbour(nb); invalidate('bg', 'ink', 'live'); P = evPt(e); S.hover = P; }
  if (tool === 'comment') { newThread(P); return; }
  if (tool === 'textsel') { capture(e); textDown(P, e); return; }
  if (S.nb?.shared && CS.role === 'viewer' && tool !== 'laser' && !act) { drag = { mode: 'pan', sx: e.clientX, sy: e.clientY, vx: S.view.x, vy: S.view.y }; capture(e); return; }
  capture(e);
  const page = curPage();
  const gh = guideHit(P.x, P.y);
  if (gh && (gh !== 'edge' || tool !== 'ink')) {
    const g = S.guide, W = RULER_W / S.view.scale;
    drag = gh === 'rotate' ? { mode: 'grot', off: g.kind === 'ruler' ? Math.atan2(W * 0.5, g.len / 2 - W * 0.5) : 0 } : { mode: 'gmove', sx: P.x, sy: P.y, gx: g.x, gy: g.y };
    invalidate('live'); return;
  }
  if (tool === 'ink') {
    const pr = activePreset();
    drag = {
      mode: 'ink', pid: e.pointerId, touch: e.pointerType === 'touch', anchor: { sx: P.sx, sy: P.sy }, holdT: S.tablet.snap ? setTimeout(holdSnap, HOLD_MS) : 0,
      item: { t: 'ink', hl: pr.kind === 'highlighter', color: pr.color, size: r2(pr.size * penK()), opacity: pr.opacity, style: pr.style,
        sim: e.pointerType !== 'pen' && pr.pressure && pr.kind === 'pen', pts: [[r2(P.x), r2(P.y), pressureOf(e, pr)]] },
    };
    if (gh === 'edge') { drag.snap = true; clearTimeout(drag.holdT); drag.holdT = 0; const [gx, gy] = guideSnap(P.x, P.y, pr.size); drag.item.pts[0][0] = r2(gx); drag.item.pts[0][1] = r2(gy); }
    drag.straight = drag.item.hl && !!pr.straight;
    C.live.style.mixBlendMode = drag.item.hl ? C.hl.style.mixBlendMode : 'normal';
    if (S.sel.size) { S.sel.clear(); updateSelBar(); }
  } else if (tool === 'cover') {
    const pc = page.kind === 'pdf' ? '#ffffff' : pageBg(page).color;
    drag = { mode: 'shape', follow: true, s: { t: 'shape', kind: 'rect', cover: true, x1: P.x, y1: P.y, x2: P.x, y2: P.y, color: pc, size: 1, opacity: 1 } };
    if (S.sel.size) { S.sel.clear(); updateSelBar(); }
  } else if (tool === 'shape') {
    drag = { mode: 'shape', follow: true, s: { t: 'shape', kind: S.shape.kind, x1: P.x, y1: P.y, x2: P.x, y2: P.y, color: S.shape.color, size: r2(S.shape.size * penK()), opacity: 1, dash: S.shape.dash, fill: S.shape.fill, fo: S.shape.fo ?? 1, fc: S.shape.fill ? fillColorFor(page) : undefined, ns: S.shape.fill && S.shape.ns ? 1 : undefined } };
    if (S.sel.size) { S.sel.clear(); updateSelBar(); }
  } else if (tool === 'eraser') {
    drag = { mode: 'erase', before: page.items, last: P };
    eraseAt(P.x, P.y);
  } else if (tool === 'select' && S.selMode === 'snip') {
    // snip ignores what's under the pen (pictures, earlier snips, selections): it always drags a snip box
    if (S.sel.size) { S.sel.clear(); updateSelBar(); }
    drag = { mode: 'lasso', rect: true, snip: true, a: [P.x, P.y], pts: [[P.x, P.y]] };
  } else if (tool === 'select') {
    if (selGrab(P, page)) { $('#selBar').hidden = true; return; }
    const b = S.sel.size && selBBox();
    const pad = 6 / S.view.scale, rh = rotHandle(b);
    if (b && Math.hypot(P.x - rh.x, P.y - rh.y) < 14 / S.view.scale) {
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      drag = { mode: 'rotate', cx, cy, a0: Math.atan2(P.y - cy, P.x - cx), before: page.items, deg: 0 };
    } else if (b && Math.hypot(P.x - (b.x + b.w + pad), P.y - (b.y + b.h + pad)) < 14 / S.view.scale) {
      drag = { mode: 'scale', b, before: page.items };
    } else if (b && sideAt(P, b, 14 / S.view.scale)) {
      drag = { mode: 'side', side: sideAt(P, b, 14 / S.view.scale), b, before: page.items };
    } else if (b && !e.shiftKey && P.x > b.x - pad && P.x < b.x + b.w + pad && P.y > b.y - pad && P.y < b.y + b.h + pad) {
      drag = { mode: 'move', start: P, before: page.items };
    } else {
      const hit = topItemAt(P.x, P.y);
      if (hit && e.shiftKey) { S.sel.has(hit.id) ? S.sel.delete(hit.id) : S.sel.add(hit.id); updateSelBar(); drag = { mode: 'noop' }; }
      else if (hit) { S.sel = new Set([hit.id]); drag = { mode: 'move', start: P, before: page.items }; updateSelBar(); }
      else if (S.selMode === 'tap') { if (!e.shiftKey) { S.sel.clear(); updateSelBar(); } drag = { mode: 'noop' }; const lk = topItemAt(P.x, P.y, true); if (lk) offerUnlock(lk, P); }
      else drag = { mode: 'lasso', rect: S.selMode === 'rect' || S.selMode === 'snip', snip: S.selMode === 'snip', a: [P.x, P.y], pts: [[P.x, P.y]], add: e.shiftKey };
      // hold the pen (or mouse) still on empty paper for half a second: paste what you copied right there
      if (drag?.mode === 'lasso' && clip.length && !drag.snip) { const d0 = drag, at = { x: P.x, y: P.y }; setTimeout(() => {
        if (drag !== d0 || d0.pts.some(q => Math.hypot(q[0] - at.x, q[1] - at.y) > 6 / S.view.scale)) return;
        drag = null; invalidate('live'); haptic('tick'); pasteItems(at); }, 550); }
    }
    $('#selBar').hidden = true;
  } else if (tool === 'sym') {
    drag = { mode: 'sym', ax: P.x, ay: P.y, s: { ...newSym(S.sym.kind, P.x, P.y), w: 0, h: 0 } };
    if (S.sel.size) { S.sel.clear(); updateSelBar(); }
  } else if (tool === 'text') {
    const tb = tableAt(P.x, P.y); if (tb) { e.preventDefault(); const [r, c] = cellAt(tb, P.x, P.y); editCell(tb, r, c); return; }
    const hit = [...page.items].reverse().find(it => it.t === 'text' && itemHit(it, P.x, P.y, 4 / S.view.scale));
    e.preventDefault();
    startText(hit ? hit.x : P.x, hit ? hit.y : P.y - S.text.fs * penK() * 0.6, hit);
    return;
  } else if (tool === 'laser') {
    drag = { mode: 'laser' }; S.laserStroke++;
    if (S.laserCfg.mode === 'trail' || S.laserCfg.mode === 'ink') S.laser.push({ x: P.x, y: P.y, t: performance.now(), s: S.laserStroke });
  }
  invalidate('live');
});
// Chrome lines pointermove up with screen refreshes (a frame of delay). pointerrawupdate arrives as soon as the
// pen/board reports a position, so while writing we take ink points from it and ignore the late copies.
const RAW_INPUT = 'onpointerrawupdate' in window;
const onStageMove = e => {
  // pen points can arrive twice (raw updates and normal moves, and some tablets stop the raw ones mid-stroke):
  // take every point once, newest first wins, whichever event brings it
  if (e.type === 'pointerrawupdate' && (drag?.mode !== 'ink' || e.pointerId !== drag.pid)) return;
  if (e.pointerType === 'touch' && touches.has(e.pointerId)) { touchMove(e); return; }
  const P = evPt(e); S.hover = P;
  if (!drag) { if (S.guide) { const gh = guideHit(P.x, P.y); stage.style.cursor = gh === 'rotate' ? 'alias' : gh === 'move' || (gh === 'edge' && S.tool !== 'ink') ? 'move' : baseCursor; invalidate('live'); } if (S.tool === 'eraser' || S.tool === 'laser' || S.tool === 'sym') invalidate('live'); return; }
  const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
  switch (drag.mode) {
    case 'pan': S.view.x = drag.vx + e.clientX - drag.sx; S.view.y = drag.vy + e.clientY - drag.sy; limitScroll(); S.autoFit = false; viewChanged(); return;
    case 'ink': {
      const pr = activePreset();
      for (const ev of evs.length ? evs : [e]) {
        const ts = ev.timeStamp || 0; if (ts && ts <= (drag.lastTs || 0)) continue; drag.lastTs = ts;
        const q = evPt(ev); let [qx, qy] = drag.snap ? guideSnap(q.x, q.y, drag.item.size) : [q.x, q.y];
        // board / finger input is jittery and coarse: smooth it a little so lines come out clean instead of choppy
        const L = drag.item.pts[drag.item.pts.length - 1], lvl = S.tablet.steady ?? STEADY_DEF;
        if (L && Math.abs(q.x - (drag.lq?.[0] ?? NaN)) < 1e-3 && Math.abs(q.y - drag.lq[1]) < 1e-3) continue;   // the same point reported twice
        drag.lq = [q.x, q.y];
        if (L && drag.touch) { qx = L[0] + (qx - L[0]) * 0.6; qy = L[1] + (qy - L[1]) * 0.6; }
        else if (lvl > 0 && !drag.snap) [qx, qy] = oneEuro(drag.oe ||= {}, qx, qy, ev.timeStamp || performance.now(), lvl);
        drag.item.pts.push([r2(qx), r2(qy), pressureOf(ev, pr)]);
        drag.raw = (drag.touch || lvl > 0) && !drag.snap ? [q.x, q.y] : null;
      }
      if (canDrawIncrementally(drag) && !raf) { drawInkIncrement(X.live, drag); }   // draw now, not at the next screen refresh
      if (HAP.feel) { const n = drag.item.pts.length; if (n > 1) { const A = drag.item.pts[n - 2], B = drag.item.pts[n - 1]; hapticFeel(e, Math.hypot(B[0] - A[0], B[1] - A[1]) * S.view.scale); } }
      drag.pred = null;
      if (drag.snap) drag.pred = [];
      if (drag.straight) { const a = drag.item.pts[0], y = Math.abs(P.y - a[1]) < Math.abs(P.x - a[0]) * 0.3 ? a[1] : P.y; drag.item.pts = [a, [r2(P.x), r2(y), a[2]]]; drag.pred = []; }
      if (Math.hypot(P.sx - drag.anchor.sx, P.sy - drag.anchor.sy) > 5) drag.lastMoveT = performance.now();
      if (S.tablet.snap && !drag.snap && !drag.straight && Math.hypot(P.sx - drag.anchor.sx, P.sy - drag.anchor.sy) > 5) { drag.anchor = { sx: P.sx, sy: P.sy }; clearTimeout(drag.holdT); drag.holdT = setTimeout(holdSnap, HOLD_MS); }
      break;
    }
    case 'shape': {
      const s = drag.s, R = drag.resize;
      if (drag.lastP && (spaceDown || drag.moveMode)) {      // Space held (or hold-still toggle): move the whole shape
        const dx = P.x - drag.lastP.x, dy = P.y - drag.lastP.y; s.x1 += dx; s.x2 += dx; s.y1 += dy; s.y2 += dy;
        if (R) { R.ox = P.x - s[R.fx]; R.oy = P.y - s[R.fy]; }
      }
      else if (R) { s[R.fx] = P.x - R.ox; s[R.fy] = P.y - R.oy; }
      else if (drag.follow) setShapeEnd(s, P.x, P.y, e.shiftKey);
      drag.lastP = { x: P.x, y: P.y };
      if (drag.snapped && (!drag.anc || Math.hypot(P.sx - drag.anc.sx, P.sy - drag.anc.sy) > 5)) { drag.anc = { sx: P.sx, sy: P.sy }; clearTimeout(drag.mt); drag.mt = setTimeout(toggleShapeMove, 700); }
      break;
    }
    case 'erase': {
      const r = S.eraser.size / 4 / S.view.scale, a = drag.last, n = Math.ceil(Math.hypot(P.x - a.x, P.y - a.y) / r);
      for (let i = 1; i <= n; i++) eraseAt(a.x + (P.x - a.x) * i / n, a.y + (P.y - a.y) * i / n);
      drag.last = P; break;
    }
    case 'sym': {
      const d = SYMS[drag.s.kind]; let w = P.x - drag.ax, h = P.y - drag.ay;
      if (!drag.s.size) drag.s.size = r2(S.sym.size * penK());
      if (!!d.lock !== e.shiftKey) { const k = Math.max(Math.abs(w) / d.w, Math.abs(h) / d.h); w = Math.sign(w || 1) * d.w * k; h = Math.sign(h || 1) * d.h * k; }
      Object.assign(drag.s, { x: Math.min(drag.ax, drag.ax + w), y: Math.min(drag.ay, drag.ay + h), w: Math.abs(w), h: Math.abs(h) }); break;
    }
    case 'gmove': S.guide.x = drag.gx + P.x - drag.sx; S.guide.y = drag.gy + P.y - drag.sy; break;
    case 'grot': {
      const g = S.guide; let deg = (Math.atan2(P.y - g.y, P.x - g.x) - drag.off) * 180 / Math.PI;
      deg = e.shiftKey ? Math.round(deg / 15) * 15 : Math.round(deg);
      for (const s of [0, 45, 90, 135, 180, -45, -90, -135, -180]) if (Math.abs(deg - s) < 2) deg = s;
      g.a = deg * Math.PI / 180; break;
    }
    case 'tsel': textMove(P); break;
    case 'lasso': if (drag.rect) { const [ax, ay] = drag.a; drag.pts = [[ax, ay], [P.x, ay], [P.x, P.y], [ax, P.y]]; } else drag.pts.push([P.x, P.y]); break;
    case 'rotate': {
      let deg = (Math.atan2(P.y - drag.cy, P.x - drag.cx) - drag.a0) * 180 / Math.PI;
      deg = e.shiftKey ? Math.round(deg / 15) * 15 : deg;
      for (const sn of [-180, -135, -90, -45, 0, 45, 90, 135, 180]) if (Math.abs(deg - sn) < 3) deg = sn;   // gentle snap to 45°
      drag.deg = deg; drag.moved = Math.abs(deg) > 0.1;
      curPage().items = drag.before.map(it => S.sel.has(it.id) ? rotateItem(it, deg, drag.cx, drag.cy) : it);
      invalidate('ink'); break;
    }
    case 'move': {
      const dx = P.x - drag.start.x, dy = P.y - drag.start.y;
      curPage().items = drag.before.map(it => S.sel.has(it.id) ? transformItem(it, (x, y) => [x + dx, y + dy]) : it);
      drag.moved = Math.hypot(dx, dy) > 0.5; invalidate('ink'); break;
    }
    case 'scale': {
      const b = drag.b, ax = b.x, ay = b.y;
      const s = Math.max(0.05, ((P.x - ax) / b.w + (P.y - ay) / b.h) / 2);
      curPage().items = drag.before.map(it => S.sel.has(it.id) ? transformItem(it, (x, y) => [ax + (x - ax) * s, ay + (y - ay) * s], s) : it);
      drag.moved = true; invalidate('ink'); break;
    }
    case 'tdiv': {   // move one inner line of a table; the cells on both sides of it share the change
      const t = drag.before.find(i => i.id === drag.id); if (!t) break;
      const isC = drag.ax === 'c', n0 = isC ? t.cols : t.rows, tot = isC ? t.w : t.h, f = tFr(isC ? t.cf : t.rf, n0).map(v => v * tot), k = drag.k;
      const start = (isC ? t.x : t.y) + f.slice(0, k - 1).reduce((a, b) => a + b, 0), pair = f[k - 1] + f[k], min = Math.max(12, (t.fs || 24) * 0.9);
      const a = clamp((isC ? P.x : P.y) - start, min, pair - min); f[k - 1] = a; f[k] = pair - a;
      curPage().items = drag.before.map(i => i.id === t.id ? { ...t, [isC ? 'cf' : 'rf']: f.map(v => v / tot) } : i);
      drag.moved = true; invalidate('ink'); break;
    }
    case 'side': {   // stretch from one side; the opposite side stays put
      const b = drag.b, sd = drag.side, min = 8;
      let sx = 1, sy = 1, ax = b.x, ay = b.y;
      if (sd === 'e') sx = Math.max(min, P.x - b.x) / Math.max(1, b.w);
      if (sd === 'w') { ax = b.x + b.w; sx = Math.max(min, ax - P.x) / Math.max(1, b.w); }
      if (sd === 's') sy = Math.max(min, P.y - b.y) / Math.max(1, b.h);
      if (sd === 'n') { ay = b.y + b.h; sy = Math.max(min, ay - P.y) / Math.max(1, b.h); }
      curPage().items = drag.before.map(it => { if (!S.sel.has(it.id)) return it; const n = transformItem(it, (x, y) => [ax + (x - ax) * sx, ay + (y - ay) * sy], 1, sx, sy); if (n.t === 'text') { const L = textLayout(n); n.w = L.w; n.h = L.h; } return n; });
      drag.moved = true; invalidate('ink'); break;
    }
    case 'laser': if (S.laserCfg.mode === 'trail' || S.laserCfg.mode === 'ink') for (const ev of evs.length ? evs : [e]) { const q = evPt(ev), L = S.laser[S.laser.length - 1]; if (!L || L.s !== S.laserStroke || Math.hypot(q.x - L.x, q.y - L.y) > 1.5 / S.view.scale) S.laser.push({ x: q.x, y: q.y, t: performance.now(), s: S.laserStroke }); } break;
  }
  invalidate('live');
};
stage.addEventListener('pointermove', onStageMove);
if (RAW_INPUT) stage.addEventListener('pointerrawupdate', onStageMove);
const endDrag = e => {
  if (e?.pointerType === 'touch' && touches.has(e.pointerId)) { touchUp(e); return; }
  if (!drag) return;
  const d = drag; drag = null; const page = curPage();
  stage.classList.remove('panning');
  switch (d.mode) {
    case 'pan': if (e && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 4) { const r = stage.getBoundingClientRect(), x = (e.clientX - r.left - S.view.x) / S.view.scale, y = (e.clientY - r.top - S.view.y) / S.view.scale; toggleCoverAt(page, x, y); } break;
    case 'tsel': textUp(); break;
    case 'ink': {
      clearTimeout(d.holdT);
      if (d.raw && !d.straight) { const L = d.item.pts[d.item.pts.length - 1]; if (Math.hypot(L[0] - d.raw[0], L[1] - d.raw[1]) > 0.5 / S.view.scale) d.item.pts.push([r2(d.raw[0]), r2(d.raw[1]), L[2]]); }   // touch strokes are smoothed and trail the finger: finish exactly where it lifted
      const it = { ...d.item, id: uid() };
      if (S.tablet.scribble && !it.hl && !d.snap && !d.straight && scribbleErase(page, it, !!d.touch)) { invalidate('ink'); break; }
      const before = page.items; page.items = [...before, it]; commit(page, before);
      if (it.hl) { S.lastHl = activePreset().id; } else S.lastPen = activePreset().id;
      // plain ink goes straight on top of the ink layer: no need to redraw every stroke on the page after each one
      if (!it.hl && (it.opacity ?? 1) >= 1 && !dirty.ink) { const c = X.ink; DARK = isDarkPage(page); setView(c); c.save(); c.beginPath(); c.rect(0, 0, page.w, page.h); c.clip(); drawItem(c, it); c.restore(); }
      else invalidate('ink');
      break;
    }
    case 'shape': { clearTimeout(d.mt);
      const s = d.s, tiny = Math.abs(s.x2 - s.x1) < 3 / S.view.scale && Math.abs(s.y2 - s.y1) < 3 / S.view.scale, stamp = /tick|cross|star/.test(s.kind);
      if (tiny && stamp) { const z = 64 / S.view.scale; s.x1 -= z / 2; s.y1 -= z / 2; s.x2 = s.x1 + z; s.y2 = s.y1 + z; }
      if (tiny && s.cover) { toggleCoverAt(page, s.x1, s.y1); break; }
      if (!tiny || stamp) { const before = page.items; page.items = [...before, { ...s, id: uid() }]; commit(page, before); invalidate('ink'); }
      break;
    }
    case 'erase': commit(page, d.before); break;
    case 'sym': {
      const s = d.s, def = SYMS[s.kind];
      if (s.w < 8 / S.view.scale || s.h < 8 / S.view.scale) { const k = placeScale(def.w, def.h); Object.assign(s, { w: def.w * k, h: def.h * k, x: d.ax - def.w * k / 2, y: d.ay - def.h * k / 2 }); }
      const before = page.items; page.items = [...before, { ...s, id: uid() }]; commit(page, before); invalidate('ink'); break;
    }
    case 'lasso': {
      if (d.snip) { const xs = d.pts.map(q => q[0]), ys = d.pts.map(q => q[1]); snipArea(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)); break; }
      if (d.rect ? Math.hypot(d.pts[2]?.[0] - d.a[0], d.pts[2]?.[1] - d.a[1]) < 4 / S.view.scale || d.pts.length < 4 : d.pts.length < 4) { if (!d.add) S.sel.clear(); const lk = topItemAt(d.a[0], d.a[1], true); if (lk) offerUnlock(lk, { x: d.a[0], y: d.a[1] }); }
      else lassoSelect(d.pts, d.add);
      updateSelBar(); break;
    }
    case 'move': case 'scale': case 'side': case 'rotate': case 'tdiv': if (d.moved) commit(page, d.before); updateSelBar(); break;
  }
  C.live.style.mixBlendMode = 'normal';
  invalidate('live');
};
const SB = { pos: new Map(), tmp: null };   // smartboard touches
const sbUp = e => { if (e.pointerType !== 'touch') return; SB.pos.delete(e.pointerId); if (!SB.pos.size && SB.tmp) { const t = SB.tmp; SB.tmp = null; setTimeout(() => setTool(t), 0); } };
stage.addEventListener('pointerup', sbUp, true); stage.addEventListener('pointercancel', sbUp, true);
stage.addEventListener('pointermove', e => { if (e.pointerType === 'touch' && SB.pos.has(e.pointerId)) SB.pos.set(e.pointerId, { x: e.clientX, y: e.clientY }); }, true);
// first touch on a big touch screen where no pen has ever been seen: probably a smartboard — offer touch-writes once
function maybeAskSmartboard() {
  if (LS.get('sbAsked', false) || LS.get('seenPen', false) || PHONE || Math.max(screen.width, screen.height) < 1500) return;
  LS.set('sbAsked', true);
  card.innerHTML = `<h2>Writing on a smartboard?</h2><div class="sub">Turn on <b>Touch writes</b>: the board pen (or a finger) writes, <b>two fingers</b> move and zoom the page, and your <b>palm</b> can rub out (turn on in ⚙ → Pen & tablet settings). You can switch it any time with the ✍️ button in the top bar.</div>
    <div class="btnrow"><button class="pbtn primary" data-y>Turn on Touch writes</button><button class="pbtn" data-n>No, touch moves the page</button></div>`;
  modal.hidden = false;
  card.querySelector('[data-y]').onclick = () => { setTouchWrites(true); closeModal(); };
  card.querySelector('[data-n]').onclick = closeModal;
}
function setTouchWrites(on) {
  S.tablet.fingerDraw = on; savePrefs(); drag = null; touches.clear(); SB.pos.clear(); resizeCanvases();
  $('#btnTouch')?.classList.toggle('on', on); toast(on ? 'Touch writes: one finger/board pen writes · two fingers move & zoom' : 'Touch moves the page (pen writes)', 2600);
}
stage.addEventListener('pointerup', endDrag);
stage.addEventListener('pointercancel', endDrag);
stage.addEventListener('pointerleave', () => { if (!drag) { S.hover = null; invalidate('live'); } });
stage.addEventListener('contextmenu', e => e.preventDefault());
stage.addEventListener('dblclick', e => {
  const Pt = evPt(e), tb = tableAt(Pt.x, Pt.y);
  if (S.tool !== 'ink') { const so = solidAt(Pt); if (so) { openSolid(so.id); return; } }
  if (tb && S.tool !== 'ink') { const [r, c] = cellAt(tb, Pt.x, Pt.y); S.sel.clear(); updateSelBar(); editCell(tb, r, c); return; }
  if (S.tool !== 'select') return;
  const P = evPt(e), hit = curPage().items.slice().reverse().find(it => it.t === 'text' && itemHit(it, P.x, P.y, 4 / S.view.scale));
  if (hit) { S.sel.clear(); updateSelBar(); startText(hit.x, hit.y, hit); }
});
stage.addEventListener('wheel', e => {
  e.preventDefault();
  const P = evPt(e);
  if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-e.deltaY * (e.ctrlKey && !e.metaKey ? 0.012 : 0.004)), P.sx, P.sy);
  else { S.view.x -= e.deltaX; S.view.y -= e.deltaY; limitScroll(); S.autoFit = false; panView(); }
}, { passive: false });

function setShapeEnd(s, x, y, shift) {
  if (shift) {
    const dx = x - s.x1, dy = y - s.y1;
    if (/line|arrow/.test(s.kind)) { const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * (Math.PI / 12), l = Math.hypot(dx, dy); x = s.x1 + Math.cos(a) * l; y = s.y1 + Math.sin(a) * l; }
    else { const m = Math.max(Math.abs(dx), Math.abs(dy)); x = s.x1 + Math.sign(dx || 1) * m; y = s.y1 + Math.sign(dy || 1) * m; }
  }
  else if (/line|arrow/.test(s.kind)) { const dx = x - s.x1, dy = y - s.y1, a = Math.atan2(dy, dx), q = Math.round(a / (Math.PI / 2)) * (Math.PI / 2); if (Math.abs(a - q) < 0.09) { const l = Math.hypot(dx, dy); x = s.x1 + Math.cos(q) * l; y = s.y1 + Math.sin(q) * l; } }
  s.x2 = x; s.y2 = y;
}
// hold still at the end of a stroke → convert to a clean shape (Drawboard-style)
function arrowHeadFor(pts) {
  const page = curPage(), prev = page.items[page.items.length - 1]; if (!prev) return null;
  let line = null;
  if (prev.t === 'shape' && prev.kind === 'line') line = prev;
  else if (prev.t === 'ink' && !prev.hl) { const r = recognize(prev.pts); if (r?.kind === 'line') line = { ...r }; }
  if (!line) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const size = Math.hypot(x1 - x0, y1 - y0), L = Math.hypot(line.x2 - line.x1, line.y2 - line.y1); if (size > L * 0.7) return null;
  const near = (ex, ey) => pts.some(([x, y]) => Math.hypot(x - ex, y - ey) < Math.max(size * 0.35, 10 / S.view.scale));
  const atEnd = near(line.x2, line.y2), atStart = near(line.x1, line.y1); if (!atEnd && !atStart) return null;
  const ar = atEnd ? { kind: 'arrow', x1: line.x1, y1: line.y1, x2: line.x2, y2: line.y2 } : { kind: 'arrow', x1: line.x2, y1: line.y2, x2: line.x1, y2: line.y1 };
  return { prev, ar };
}
function holdSnap() {
  if (!drag || drag.mode !== 'ink' || drag.item.pts.length < 4) return;
  // handwriting is never turned into a shape: the stroke must be bigger than a letter on screen, and the pen really still
  { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of drag.item.pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    if (Math.max(x1 - x0, y1 - y0) * S.view.scale < 40) return;
    if (performance.now() - (drag.lastMoveT || 0) < HOLD_MS * 0.8) { clearTimeout(drag.holdT); drag.holdT = setTimeout(holdSnap, HOLD_MS); return; } }
  const head = arrowHeadFor(drag.item.pts);
  if (head) {   // arrowhead drawn as its own stroke: finish the arrow and drop the V
    const page = curPage(), before = page.items, p = head.prev;
    page.items = before.map(o => o === p ? { id: p.id, t: 'shape', ...head.ar, color: p.color, size: p.size, opacity: p.opacity ?? 1, dash: false, fill: false } : o);
    commit(page, before); drag = null; haptic('snap'); invalidate('ink', 'live'); return;
  }
  const rec = recognize(drag.item.pts); if (!rec) return;
  const it = drag.item, L = it.pts[it.pts.length - 1];
  drag = { mode: 'shape', follow: rec.kind === 'line', s: { t: 'shape', ...rec, color: it.color, size: it.size, opacity: it.opacity, dash: false, fill: false, hl: it.hl } };
  // keep holding and move to resize: the corner nearest the pen follows it
  if (rec.kind === 'arrow') drag.resize = { fx: 'x2', fy: 'y2', ox: L[0] - rec.x2, oy: L[1] - rec.y2 };   // the tip keeps following the pen
  else if (rec.kind !== 'line') { const s = drag.s, c = [['x1', 'y1'], ['x2', 'y1'], ['x1', 'y2'], ['x2', 'y2']].map(([fx, fy]) => [fx, fy, Math.hypot(s[fx] - L[0], s[fy] - L[1])]).sort((a, b) => a[2] - b[2])[0]; drag.resize = { fx: c[0], fy: c[1], ox: L[0] - s[c[0]], oy: L[1] - s[c[1]] }; }
  drag.snapped = true; drag.lastP = { x: L[0], y: L[1] }; drag.anc = null;
  haptic('snap'); invalidate('live');
}
// while still holding a snapped shape: hold still again to switch between resizing and moving it
function toggleShapeMove() {
  if (drag?.mode !== 'shape') return;
  drag.moveMode = !drag.moveMode; navigator.vibrate?.(12);
  toast(drag.moveMode ? 'Moving — hold still again to resize' : 'Resizing', 1100);
}
function recognize(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, len = 0;
  pts.forEach(([x, y], i) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); if (i) len += Math.hypot(x - pts[i - 1][0], y - pts[i - 1][1]); });
  const w = x1 - x0, h = y1 - y0, diag = Math.hypot(w, h);
  if (diag < 10 / S.view.scale) return null;
  const a = pts[0], b = pts[pts.length - 1];
  const closed = Math.hypot(a[0] - b[0], a[1] - b[1]) < Math.max(18 / S.view.scale, diag * 0.22) && len > diag * 1.6;
  const sq = r => { const w2 = r.x2 - r.x1, h2 = r.y2 - r.y1, m = Math.max(w2, h2); if (Math.abs(w2 - h2) < 0.15 * m) { const cx = (r.x1 + r.x2) / 2, cy = (r.y1 + r.y2) / 2; Object.assign(r, { x1: cx - m / 2, x2: cx + m / 2, y1: cy - m / 2, y2: cy + m / 2 }); } return r; };
  if (!closed) {
    // only a genuinely straight stroke becomes a line: path length close to the chord and no point far from it
    const straight = (P, p0, p1, loose) => {   // is polyline P a (roughly) straight run from p0 to p1?
      const c = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]); if (c < 10 / S.view.scale) return false;
      let L = 0, dv = 0; P.forEach(([x, y], i) => { if (i) L += Math.hypot(x - P[i - 1][0], y - P[i - 1][1]); if (!loose || i < P.length * 0.9) dv = Math.max(dv, Math.abs((p1[0] - p0[0]) * (p0[1] - y) - (p0[0] - x) * (p1[1] - p0[1])) / c); });
      return loose ? L <= c * 1.18 && dv <= Math.max(c * 0.09, 7 / S.view.scale) : L <= c * 1.08 && dv <= Math.max(c * 0.045, 5 / S.view.scale);
    };
    // hand-drawn arrow: a straight shaft out to the farthest point, then a small head drawn around the tip
    // the tip is where the pen FIRST reaches the far end: a head drawn tip→barb→tip→barb comes back to the tip later
    let ti = 0, far = 0; pts.forEach(p => { far = Math.max(far, Math.hypot(p[0] - a[0], p[1] - a[1])); });
    { const tol = Math.max(far * 0.03, 4 / S.view.scale); ti = pts.findIndex(p => Math.hypot(p[0] - a[0], p[1] - a[1]) >= far - tol); }
    if (ti < pts.length - 3 && far > 24 / S.view.scale) {
      const tip = pts[ti], tail = pts.slice(ti); let tl = 0, near = true;
      tail.forEach(([x, y], i) => { if (i) tl += Math.hypot(x - tail[i - 1][0], y - tail[i - 1][1]); if (Math.hypot(x - tip[0], y - tip[1]) > far * 0.65) near = false; });
      const reach = Math.max(...tail.map(([x, y]) => Math.hypot(x - tip[0], y - tip[1])));   // the head really leaves the tip (not just jitter while holding)
      if (near && tl > Math.max(far * 0.05, 8 / S.view.scale) && reach > Math.max(far * 0.06, 10 / S.view.scale) && straight(pts.slice(0, ti + 1), a, tip, true)) { const ar = { kind: 'arrow', x1: a[0], y1: a[1], x2: tip[0], y2: tip[1] }; setShapeEnd(ar, tip[0], tip[1], false); return ar; }
    }
    const cl = Math.hypot(b[0] - a[0], b[1] - a[1]); if (cl < 10 / S.view.scale) return null;
    let dev = 0; for (const [x, y] of pts) dev = Math.max(dev, Math.abs((b[0] - a[0]) * (a[1] - y) - (a[0] - x) * (b[1] - a[1])) / cl);
    if (len > cl * 1.08 || dev > Math.max(cl * 0.045, 5 / S.view.scale)) return null;   // a curve: leave it as drawn
    const ln = { kind: 'line', x1: a[0], y1: a[1], x2: b[0], y2: b[1] }; setShapeEnd(ln, b[0], b[1], false); return ln;
  }
  let area = 0; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) area += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1]);
  const ratio = Math.abs(area / 2) / (w * h || 1);
  // rectangle or oval? A rectangle's stroke reaches into all four corners of its box; an oval stays well away from them
  const cornerGap = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([cx, cy]) => Math.min(...pts.map(([x, y]) => Math.hypot(x - cx, y - cy)))).sort((p, q) => q - p);
  const rectish = cornerGap[1] < diag * 0.12 && cornerGap[0] < diag * 0.2;   // three corners close, the fourth (where the pen starts/ends) a bit looser
  if (ratio > 0.62 && rectish) return sq({ kind: 'rect', x1: x0, y1: y0, x2: x1, y2: y1 });
  if (ratio > 0.62) return sq({ kind: 'ellipse', x1: x0, y1: y0, x2: x1, y2: y1 });
  if (ratio > 0.36 && ratio < 0.62) {
    const topBand = pts.filter(p => p[1] < y0 + h * 0.2), botBand = pts.filter(p => p[1] > y1 - h * 0.2);
    const span = arr => arr.length ? Math.max(...arr.map(p => p[0])) - Math.min(...arr.map(p => p[0])) : 0;
    return span(topBand) < span(botBand) ? { kind: 'triangle', x1: x0, y1: y0, x2: x1, y2: y1 } : { kind: 'triangle', x1: x0, y1: y1, x2: x1, y2: y0 };
  }
  return null;
}
function eraseAt(x, y) {
  const page = curPage(), r = S.eraser.size / 2 / S.view.scale;
  let changed = false; const out = [];
  for (const it of page.items) {
    // filled boxes (cover boxes, filled shapes) are backgrounds you write on: the eraser leaves them alone unless asked
    if (it.lock || (S.eraser.mode === 'hl' && !it.hl) || (it.t === 'shape' && (it.fill || it.cover) && !S.eraser.boxes) || !itemHit(it, x, y, r)) { out.push(it); continue; }
    changed = true;
    const src = S.eraser.mode === 'partial' && it.t === 'shape' && !it.cover && SPLITTABLE.test(it.kind) ? shapeToInk(it) : it;
    if (S.eraser.mode === 'partial' && src.t === 'ink') {
      const dense = [];
      src.pts.forEach((p, i) => {
        if (i) { const q = src.pts[i - 1], n = Math.floor(Math.hypot(p[0] - q[0], p[1] - q[1]) / (r / 2)); for (let k = 1; k < n; k++) dense.push([q[0] + (p[0] - q[0]) * k / n, q[1] + (p[1] - q[1]) * k / n, q[2] + (p[2] - q[2]) * k / n]); }
        dense.push(p);
      });
      const lim = r + src.size * 0.35; let run = [];
      const flush = () => { if (run.length > 1) out.push({ ...src, id: uid(), pts: run }); run = []; };
      for (const p of dense) { if (Math.hypot(p[0] - x, p[1] - y) < lim) flush(); else run.push(p); }
      flush();
    }
  }
  if (changed) { page.items = out; invalidate('ink'); }
}
// Precise eraser on shapes: turn the outline into an erasable stroke (a circle can become a semicircle).
const SPLITTABLE = /^(line|rect|ellipse|triangle|diamond)$/;
function shapeToInk(s) {
  const P = itemPolys(s)[0], step = Math.max(2, s.size), pts = [];
  for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 0; k < n; k++) pts.push([r2(a[0] + (b[0] - a[0]) * k / n), r2(a[1] + (b[1] - a[1]) * k / n), 0.5]); }
  const L = P[P.length - 1]; pts.push([r2(L[0]), r2(L[1]), 0.5]);
  return { id: uid(), t: 'ink', hl: !!s.hl, color: s.color, size: s.size, opacity: s.opacity ?? 1, style: 'marker', sim: false, pts };
}
function topItemAt(x, y, locked = false) { const r = 5 / S.view.scale; const its = curPage().items; for (let i = its.length - 1; i >= 0; i--) if (!its[i].lock === !locked && itemHit(its[i], x, y, r)) return its[i]; return null; }
// locked things (lock button on the selection bar) can't be selected, moved or erased; tapping one offers to unlock it
function lockSel() {
  const page = curPage(), before = page.items, n = S.sel.size; if (!n) return;
  page.items = before.map(i => S.sel.has(i.id) ? { ...i, lock: true } : i); commit(page, before);
  S.sel.clear(); updateSelBar(); invalidate('ink'); toast(`Locked ${n > 1 ? n + ' items' : ''} · select tool can't pick ${n > 1 ? 'them' : 'it'} now · tap ${n > 1 ? 'one' : 'it'} with the select tool to unlock`, 2600);
}
let lockChip = null;
function offerUnlock(it, P) {
  lockChip?.remove(); const v = S.view;
  lockChip = document.createElement('div'); lockChip.className = 'lock-chip';
  lockChip.innerHTML = `${icon('lock')}<span>Locked</span><button>Unlock</button><button data-all title="Unlock everything on this page">All</button>`;
  lockChip.style.left = v.x + P.x * v.scale + 'px'; lockChip.style.top = v.y + P.y * v.scale + 'px';
  lockChip.addEventListener('pointerdown', e => e.stopPropagation());
  lockChip.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const page = curPage(), before = page.items, all = 'all' in b.dataset;
    page.items = before.map(i => i.lock && (all || i.id === it.id) ? (({ lock, ...r }) => r)(i) : i); commit(page, before);
    if (!all) { S.sel = new Set([it.id]); setTool('select'); updateSelBar(); } invalidate('ink'); lockChip.remove(); lockChip = null; toast(all ? 'Unlocked everything on this page' : 'Unlocked', 1000);
  };
  stage.appendChild(lockChip); const me = lockChip; setTimeout(() => { if (lockChip === me) { me.remove(); lockChip = null; } }, 3500);
}
// Lasso / rectangle selection. Items partly inside are handled by S.selPart:
//   'cut'    — strokes are cut at the lasso edge and only the part inside is selected (default)
//   'touch'  — anything the lasso touches is selected whole
//   'mostly' — only items at least 60% inside are selected
function lassoSelect(poly, add) {
  if (!add) S.sel.clear();
  const page = curPage(), before = page.items, out = []; let cut = false;
  for (const it of before) {
    if (it.lock) { out.push(it); continue; }
    const splittable = S.selPart === 'cut' && (it.t === 'ink' || (it.t === 'shape' && !it.cover && SPLITTABLE.test(it.kind)));
    if (splittable) {
      const src = it.t === 'shape' ? shapeToInk(it) : it, step = Math.max(1.5 / S.view.scale, src.size * 0.6), dense = [];
      src.pts.forEach((p, k) => { if (k) { const q = src.pts[k - 1], n = Math.floor(Math.hypot(p[0] - q[0], p[1] - q[1]) / step); for (let m = 1; m < n; m++) dense.push([r2(q[0] + (p[0] - q[0]) * m / n), r2(q[1] + (p[1] - q[1]) * m / n), q[2] + (p[2] - q[2]) * m / n]); } dense.push(p); });
      const ins = dense.map(([x, y]) => inPoly(x, y, poly)), n = ins.filter(Boolean).length;
      if (!n) { out.push(it); continue; }
      if (n / dense.length >= 0.9) { out.push(it); S.sel.add(it.id); continue; }
      // split into runs of inside / outside points; keep each run as its own stroke
      let run = [dense[0]], state = ins[0]; cut = true;
      const flush = () => { if (run.length > 1) { const piece = { ...src, id: uid(), pts: run }; out.push(piece); if (state) S.sel.add(piece.id); } };
      for (let k = 1; k < dense.length; k++) { if (ins[k] !== state) { run.push(dense[k]); flush(); run = [dense[k]]; state = ins[k]; } else run.push(dense[k]); }
      flush(); continue;
    }
    out.push(it);
    let pts = itemPolys(it).flat();
    if (pts.length > 60) pts = pts.filter((_, k) => k % Math.ceil(pts.length / 60) === 0);
    const inside = pts.filter(([x, y]) => inPoly(x, y, poly)).length;
    const b = itemBBox(it), touches = inside > 0 || poly.some(([x, y]) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    if (S.selPart === 'touch' ? touches : inside / pts.length >= 0.6) S.sel.add(it.id);
  }
  if (cut) { page.items = out; commit(page, before); invalidate('ink'); }
}
function rotHandle(b) { if (!b) return { x: NaN, y: NaN }; const pad = 6 / S.view.scale; return { x: b.x + b.w / 2, y: b.y - pad - 28 / S.view.scale }; }
function selItems() { return curPage().items.filter(it => S.sel.has(it.id)); }
function selBBox() {
  const its = selItems(); if (!its.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const it of its) { const b = itemBBox(it); x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
function updateSelBar() {
  { const bar = $('#selBar'); if (bar && !bar.querySelector('[data-act=solid]')) { const b = document.createElement('button'); b.dataset.act = 'solid'; b.className = 'solb'; b.title = 'Open in 3D: turn, unfold, cut open, resize'; b.innerHTML = '<span style="font:600 12px/1 inherit;padding:0 4px">3D</span>'; bar.prepend(b); } }
  const bar = $('#selBar'); const b = S.sel.size && !drag && selBBox();
  renderTextBar();
  if (!b) { bar.hidden = true; invalidate('live'); return; }
  const v = S.view, its = selItems(); bar.hidden = false;
  bar.querySelectorAll('.symb').forEach(x => x.hidden = !its.some(i => i.t === 'sym'));
  bar.querySelectorAll('.solb').forEach(x => x.hidden = !(its.length === 1 && its[0].d3));
  bar.querySelectorAll('.tbl').forEach(x => x.hidden = !(its.length === 1 && its[0].t === 'table'));
  bar.querySelectorAll('.imgb').forEach(x => x.hidden = !(its.length === 1 && its[0].t === 'img'));
  bar.querySelectorAll('.colb').forEach(x => x.hidden = its.every(i => i.t === 'img'));
  bar.querySelectorAll('.inkb').forEach(x => x.hidden = !its.some(i => i.t === 'ink' && !i.hl));
  const fillable = its.filter(i => i.t === 'shape' && !i.cover && !/line|arrow|axes/.test(i.kind)), fb = bar.querySelector('[data-act=fill]');
  if (fb) { fb.hidden = !fillable.length; fb.classList.toggle('on', fillable.length > 0 && fillable.every(i => i.fill)); }
  bar.style.left = clamp(v.x + (b.x + b.w / 2) * v.scale, 90, stage.clientWidth - 90) + 'px';
  bar.style.top = Math.max(50, v.y + b.y * v.scale - 50) + 'px';   // above the rotate handle
  invalidate('live');
}
$('#selBar').addEventListener('click', e => {
  const act = e.target.closest('button')?.dataset.act; if (!act) return;
  const fn = ({ lock: lockSel, copy: () => copySel(), crop: startCrop, color: () => openSelColor(e.target.closest('button')), dup: duplicateSel, del: deleteSel, front: () => reorderSel(true), back: () => reorderSel(false), ocr: () => { const it = selItems()[0]; if (it?.t === 'img') imageToText(it); }, hw: inkToText })[act]; if (fn) fn();
});
// press on the current selection (its handles or inside its box): start rotating, scaling or moving it
function selGrab(P, page) {
  const b = S.sel.size && selBBox(); if (!b) return false;
  const pad = 6 / S.view.scale, rh = rotHandle(b), hr = (drag?.touchSel ? 26 : 14) / S.view.scale;
  if (S.sel.size === 1) {   // a table on its own: drag any inner line to make that column / row wider or narrower
    const t = page.items.find(i => S.sel.has(i.id)), tol = 7 / S.view.scale;
    if (t?.t === 'table' && P.x > t.x && P.x < t.x + t.w && P.y > t.y && P.y < t.y + t.h) {
      for (let c = 1; c < t.cols; c++) if (Math.abs(P.x - tColX(t, c)) < tol) { drag = { mode: 'tdiv', id: t.id, ax: 'c', k: c, before: page.items }; return true; }
      for (let r = 1; r < t.rows; r++) if (Math.abs(P.y - tRowY(t, r)) < tol) { drag = { mode: 'tdiv', id: t.id, ax: 'r', k: r, before: page.items }; return true; }
    }
  }
  if (Math.hypot(P.x - rh.x, P.y - rh.y) < hr) { const cx = b.x + b.w / 2, cy = b.y + b.h / 2; drag = { mode: 'rotate', cx, cy, a0: Math.atan2(P.y - cy, P.x - cx), before: page.items, deg: 0 }; return true; }
  if (Math.hypot(P.x - (b.x + b.w + pad), P.y - (b.y + b.h + pad)) < hr) { drag = { mode: 'scale', b, before: page.items }; return true; }
  const sd = sideAt(P, b, hr); if (sd) { drag = { mode: 'side', side: sd, b, before: page.items }; return true; }
  if (P.x > b.x - pad && P.x < b.x + b.w + pad && P.y > b.y - pad && P.y < b.y + b.h + pad) { drag = { mode: 'move', start: P, before: page.items }; return true; }
  return false;
}
function openSelColor(anchor) {
  const its = selItems(), cur = its.find(i => i.color)?.color, filled = its.some(i => i.t === 'shape' && i.fill && !i.cover);
  openPopover(anchor, `<div class="penpop">${ppHead(filled ? 'Outline / ink colour' : 'Colour', cur)}${paletteHTML(cur)}
    ${filled ? `<div class="btnrow"><button class="pbtn" data-fillc>${icon('fillon')}Fill colour &amp; opacity…</button></div>` : ''}</div>`, el => {
    el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { recolorSel(b.dataset.c); closePopover(); });
    el.querySelector('[data-custom]').oninput = e => { pushRecent(e.target.value); recolorSel(e.target.value); };
    el.querySelector('[data-fillc]')?.addEventListener('click', () => openFillPopover(anchor));
  });
}
/* ================= crop an image ================= */
let CROP = null;
async function startCrop() {
  const it = selItems()[0]; if (!it || it.t !== 'img') return;
  let key = it.key, c = [0, 0, 1, 1], im = null;
  if (it.ok) { im = await loadImage(it.ok).catch(() => null); if (im) { key = it.ok; c = it.crop || c; } }
  if (!im) im = await loadImage(it.key); if (!im) return toast('Image not loaded yet');
  const fw = it.w / c[2], fh = it.h / c[3];
  CROP = { it, key, im, full: { x: it.x - c[0] * fw, y: it.y - c[1] * fh, w: fw, h: fh }, r: { x0: c[0], y0: c[1], x1: c[0] + c[2], y1: c[1] + c[3] } };
  S.sel.clear(); updateSelBar(); S.hiddenId = it.id; invalidate('ink');
  const w = document.createElement('div'); w.className = 'crop-ui';
  w.innerHTML = `<div class="crop-clip"><img src="${im.src}" draggable="false"><div class="crop-shade"></div></div><div class="crop-box">${['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map(h => `<i data-h="${h}"></i>`).join('')}</div>`;
  const bar = document.createElement('div'); bar.className = 'crop-bar';
  bar.innerHTML = `<button data-c="cancel">Cancel</button><button data-c="reset">Reset</button><button class="primary" data-c="done">${icon('check')}Crop</button>`;
  stage.appendChild(w); stage.appendChild(bar); CROP.w = w; CROP.bar = bar; placeCrop();
  bar.onclick = e => { const a = e.target.closest('button')?.dataset.c; if (a === 'cancel') endCrop(); else if (a === 'reset') { CROP.r = { x0: 0, y0: 0, x1: 1, y1: 1 }; placeCrop(); } else if (a === 'done') finishCrop(); };
  bar.addEventListener('pointerdown', e => e.stopPropagation());
  w.addEventListener('pointerdown', e => {
    e.stopPropagation(); e.preventDefault();
    const h = e.target.dataset.h || (e.target.closest('.crop-box') ? 'move' : null); if (!h) return;
    w.setPointerCapture(e.pointerId);
    const r0 = { ...CROP.r }, sx = e.clientX, sy = e.clientY, k = S.view.scale, F = CROP.full, minF = 12 / (k * Math.min(F.w, F.h));
    const mv = ev => {
      const dx = (ev.clientX - sx) / (F.w * k), dy = (ev.clientY - sy) / (F.h * k), r = { ...r0 };
      if (h === 'move') { const ww = r0.x1 - r0.x0, hh = r0.y1 - r0.y0; r.x0 = clamp(r0.x0 + dx, 0, 1 - ww); r.y0 = clamp(r0.y0 + dy, 0, 1 - hh); r.x1 = r.x0 + ww; r.y1 = r.y0 + hh; }
      else {
        if (h.includes('w')) r.x0 = clamp(r0.x0 + dx, 0, r0.x1 - minF); if (h.includes('e')) r.x1 = clamp(r0.x1 + dx, r0.x0 + minF, 1);
        if (h.includes('n')) r.y0 = clamp(r0.y0 + dy, 0, r0.y1 - minF); if (h.includes('s')) r.y1 = clamp(r0.y1 + dy, r0.y0 + minF, 1);
      }
      CROP.r = r; placeCrop();
    };
    const up = () => { w.removeEventListener('pointermove', mv); w.removeEventListener('pointerup', up); w.removeEventListener('pointercancel', up); };
    w.addEventListener('pointermove', mv); w.addEventListener('pointerup', up); w.addEventListener('pointercancel', up);
  });
}
function placeCrop() {
  if (!CROP) return; const v = S.view, F = CROP.full, r = CROP.r, W = F.w * v.scale, H = F.h * v.scale;
  Object.assign(CROP.w.style, { left: v.x + F.x * v.scale + 'px', top: v.y + F.y * v.scale + 'px', width: W + 'px', height: H + 'px' });
  const bs = { left: r.x0 * W + 'px', top: r.y0 * H + 'px', width: (r.x1 - r.x0) * W + 'px', height: (r.y1 - r.y0) * H + 'px' };
  Object.assign(CROP.w.querySelector('.crop-box').style, bs);
  const L = r.x0 * W, T = r.y0 * H, R = r.x1 * W, B = r.y1 * H;   // dim everything outside the crop box
  CROP.w.querySelector('.crop-shade').style.clipPath = `polygon(evenodd, 0 0, ${W}px 0, ${W}px ${H}px, 0 ${H}px, 0 0, ${L}px ${T}px, ${L}px ${B}px, ${R}px ${B}px, ${R}px ${T}px, ${L}px ${T}px)`;
  Object.assign(CROP.bar.style, { left: clamp(v.x + (F.x + F.w / 2) * v.scale, 120, stage.clientWidth - 120) + 'px', top: Math.min(stage.clientHeight - 56, v.y + (F.y + F.h) * v.scale + 14) + 'px' });
}
function endCrop() { if (!CROP) return; const id = CROP.it.id; CROP.w.remove(); CROP.bar.remove(); CROP = null; S.hiddenId = null; S.sel = new Set([id]); invalidate('ink'); updateSelBar(); }
async function finishCrop() {
  const { it, key, im, full: F, r } = CROP, page = curPage();
  const whole = r.x0 <= 0.001 && r.y0 <= 0.001 && r.x1 >= 0.999 && r.y1 >= 0.999;
  let n;
  if (whole) n = { ...it, key, x: F.x, y: F.y, w: F.w, h: F.h }, delete n.ok, delete n.crop;
  else {
    const nw = im.naturalWidth, nh = im.naturalHeight, sx = Math.round(r.x0 * nw), sy = Math.round(r.y0 * nh), sw = Math.max(1, Math.round((r.x1 - r.x0) * nw)), sh = Math.max(1, Math.round((r.y1 - r.y0) * nh));
    const cv = document.createElement('canvas'); cv.width = sw; cv.height = sh; cv.getContext('2d').drawImage(im, sx, sy, sw, sh, 0, 0, sw, sh);
    const orig = await DB.get('blobs', key), jpg = /jpe?g|webp|heic/.test(orig?.type || '');
    const blob = await new Promise(res => cv.toBlob(res, jpg ? 'image/jpeg' : 'image/png', 0.92)); if (!blob) return toast('Could not crop this image');
    const nk = uid(); await DB.put('blobs', blob, nk);
    const ni = await new Promise(res => { const i = new Image(); i.onload = () => res(i); i.src = URL.createObjectURL(blob); }); imgCache.set(nk, { img: ni });
    n = { ...it, key: nk, ok: key, crop: [r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0], x: F.x + r.x0 * F.w, y: F.y + r.y0 * F.h, w: (r.x1 - r.x0) * F.w, h: (r.y1 - r.y0) * F.h };
  }
  const before = page.items; page.items = before.map(o => o.id === it.id ? n : o); commit(page, before);
  endCrop(); toast('Cropped · Crop again to undo or widen', 1600);
}
function deleteSel() { const p = curPage(), before = p.items; p.items = before.filter(it => !S.sel.has(it.id)); S.sel.clear(); commit(p, before); invalidate('ink'); updateSelBar(); }
function duplicateSel() {
  const p = curPage(), before = p.items, off = 24, nsel = new Set();
  const copies = selItems().map(it => { const c = transformItem(it, (x, y) => [x + off, y + off]); c.id = uid(); nsel.add(c.id); return c; });
  p.items = [...before, ...copies]; S.sel = nsel; commit(p, before); invalidate('ink'); updateSelBar();
}
function reorderSel(front) { const p = curPage(), before = p.items, a = before.filter(it => S.sel.has(it.id)), b = before.filter(it => !S.sel.has(it.id)); p.items = front ? [...b, ...a] : [...a, ...b]; commit(p, before); invalidate('ink'); }
function recolorSel(color) {
  const p = curPage(), before = p.items;
  p.items = before.map(it => S.sel.has(it.id) && it.t !== 'img' ? (it.t === 'sym' ? { ...it, color, nat: false } : { ...it, color }) : it); commit(p, before); invalidate('ink');
}

/* ================= text ================= */
function startText(x, y, existing) {
  const ta = document.createElement('div'); ta.className = 'text-editor'; ta.contentEditable = 'true'; ta.spellcheck = false;
  const hd = document.createElement('i'); hd.className = 'te-h'; hd.title = 'Drag to set the width: the text wraps. Double-click for no wrapping';
  const fs = existing ? existing.fs : r2(S.text.fs * penK()), color = existing ? existing.color : S.text.color;
  DARK = isDarkPage(curPage());
  const t = S.editingText = { ta, hd, x, y, fs, color, existing, fresh: !existing, st: styleOf(existing || S.text), bw: existing?.bw || 0, raw: new Map() };
  if (existing) { edFill(t, existing); delete t.st.u; S.hiddenId = existing.id; invalidate('ink'); }
  stage.appendChild(ta); stage.appendChild(hd); positionTextEditor();
  ta.addEventListener('pointerdown', e => e.stopPropagation());
  ta.addEventListener('input', () => { t.dirty = true; autoWrap(t); positionTextEditor(); });
  ta.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); finishText(); }
    else if (e.key === 'Enter') { e.preventDefault(); document.execCommand('insertLineBreak'); }
  });
  ta.addEventListener('paste', e => {   // plain text only: the box keeps its own styles
    e.preventDefault(); e.stopPropagation();
    (e.clipboardData?.getData('text/plain') || '').replace(/\r/g, '').split('\n').forEach((l, i) => { if (i) document.execCommand('insertLineBreak'); if (l) document.execCommand('insertText', false, l); });
  });
  ta.addEventListener('blur', () => setTimeout(() => { if (S.editingText?.ta === ta && !document.activeElement?.closest?.('#fmtBar')) finishText(); }, 0));
  hd.addEventListener('mousedown', e => e.preventDefault());
  hd.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation(); hd.setPointerCapture(e.pointerId);
    const move = ev => { const r = stage.getBoundingClientRect(), v = S.view; t.bw = Math.max(t.fs * 2, (ev.clientX - r.left - v.x) / v.scale - t.x); t.dirty = true; positionTextEditor(); };
    const up = () => { hd.removeEventListener('pointermove', move); hd.removeEventListener('pointerup', up); ta.focus(); };
    hd.addEventListener('pointermove', move); hd.addEventListener('pointerup', up);
  });
  hd.addEventListener('dblclick', e => { e.preventDefault(); e.stopPropagation(); t.bw = 0; t.noAuto = true; t.dirty = true; positionTextEditor(); });
  try { ta.focus({ preventScroll: true }); } catch {}   // focus inside the tap itself so the on-screen keyboard opens on touch screens
  setTimeout(() => { ta.focus(); if (existing) { const r = document.createRange(); r.selectNodeContents(ta); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); } }, 0);
  renderTextBar();
}
// text that would run off the page wraps at the page edge by itself
function autoWrap(t) {
  if (t.bw || t.noAuto) return; const p = curPage(), w = t.ta.offsetWidth / S.view.scale;
  if (t.x < p.w - t.fs * 3 && t.x + w > p.w - t.fs * 0.3) t.bw = r2(p.w - t.x - t.fs * 0.3);
}
const hexOf = c => { const x = measureText.c || (measureText.c = document.createElement('canvas').getContext('2d')); x.fillStyle = '#000'; x.fillStyle = c; return x.fillStyle; };
const fontKey = fam => { const f = String(fam || '').toLowerCase(); return f.includes('lora') ? 'serif' : f.includes('jetbrains') ? 'mono' : f.includes('caveat') ? 'hand' : f.includes('outfit') ? 'outfit' : ''; };
// put an existing text item into the editor: one element per styled run
function edFill(t, it) {
  for (const sp of spansOf(it)) {
    const el = document.createElement('span'), s = el.style;
    if (sp.b != null) s.fontWeight = sp.b ? 700 : 400;
    if (sp.i != null) s.fontStyle = sp.i ? 'italic' : 'normal';
    if (sp.u ?? it.u) s.textDecoration = 'underline';
    if (sp.c) { const d = fixC(sp.c); s.color = d; t.raw.set(hexOf(d), sp.c); }
    if (sp.f != null) s.fontFamily = (FONTS[sp.f] || FONTS.sans)[1];
    el.textContent = sp.t;
    if (sp.v) { const w = document.createElement(sp.v === 'sup' ? 'sup' : 'sub'); w.appendChild(el); t.ta.appendChild(w); } else t.ta.appendChild(el);
  }
}
// read the editor back as runs of text, each with its full style
function edRead(t) {
  const out = [], same = (a, b) => a.b === b.b && a.i === b.i && a.u === b.u && a.c === b.c && a.f === b.f && a.v === b.v;
  const push = (s, st) => { const l = out.at(-1); if (l && same(l, st)) l.t += s; else out.push({ t: s, ...st }); };
  const ends = () => !out.length || out.at(-1).t.endsWith('\n');
  const walk = (n, st) => {
    for (const c of n.childNodes) {
      if (c.nodeType === 3) { const s = c.data.replace(/[​﻿]/g, ''); if (s) push(s, st); continue; }
      if (c.nodeType !== 1) continue;
      if (c.tagName === 'BR') { push('\n', st); continue; }
      const cs = getComputedStyle(c), block = /^(DIV|P|LI|H\d)$/.test(c.tagName), hx = hexOf(cs.color);
      if (block && !ends()) push('\n', st);
      walk(c, { b: +cs.fontWeight >= 600, i: cs.fontStyle === 'italic', u: st.u || c.tagName === 'U' || /underline/.test(cs.textDecorationLine), c: t.raw.get(hx) || hx, f: fontKey(cs.fontFamily),
        v: c.tagName === 'SUP' || cs.verticalAlign === 'super' ? 'sup' : c.tagName === 'SUB' || cs.verticalAlign === 'sub' ? 'sub' : st.v });
      if (block && c.nextSibling && !ends()) push('\n', st);
    }
  };
  walk(t.ta, { b: !!t.st.b, i: !!t.st.i, u: !!t.st.u, c: t.color, f: t.st.font || '', v: undefined });
  return out;
}
const mergeSpans = spans => { const out = []; for (const s of spans) { if (!s.t) continue; const l = out.at(-1), { t: _a, ...x } = s, { t: _b, ...y } = l || {}; if (l && JSON.stringify(x) === JSON.stringify(y)) l.t += s.t; else out.push({ ...s }); } return out; };
// runs -> item: a style shared by all the text sits on the item; only real differences stay on the runs
function spansToItem(it, spans, base) {
  for (const [k, ik] of [['b', 'b'], ['i', 'i'], ['u', 'u'], ['f', 'font']]) {
    if (spans.every(s => (s[k] || '') === (spans[0][k] || ''))) { if (spans[0][k]) it[ik] = spans[0][k]; spans.forEach(s => delete s[k]); }
    else spans.forEach(s => { if (!s[k]) delete s[k]; });
  }
  if (spans.every(s => s.c === spans[0].c)) { it.color = spans[0].c; spans.forEach(s => delete s.c); }
  else { it.color = base; spans.forEach(s => { if (s.c === base) delete s.c; }); }
  spans.forEach(s => { if (!s.v) delete s.v; });
  spans = mergeSpans(spans); it.text = spans.map(s => s.t).join('');
  if (spans.length > 1 || Object.keys(spans[0] || {}).length > 1) it.spans = spans;
  return it;
}
const SPAN_KEY = { b: 'b', i: 'i', u: 'u', font: 'f', color: 'c' };
function stripSpanKeys(it, keys) {
  if (!it.spans) return it;
  const spans = mergeSpans(it.spans.map(s => { const n = { ...s }; for (const k of keys) if (SPAN_KEY[k]) delete n[SPAN_KEY[k]]; return n; }));
  if (spans.length > 1 || Object.keys(spans[0] || {}).length > 1) it.spans = spans; else delete it.spans;
  return it;
}
function positionTextEditor() {
  const t = S.editingText; if (!t) return; const v = S.view, ta = t.ta, st = t.st || {};
  DARK = isDarkPage(curPage()); const col = fixC(t.color); t.raw.set(hexOf(col), t.color);
  Object.assign(ta.style, { left: v.x + t.x * v.scale + 'px', top: v.y + t.y * v.scale + 'px', fontSize: t.fs * v.scale + 'px', color: col, fontFamily: (FONTS[st.font] || FONTS.sans)[1],
    fontWeight: st.b ? 700 : 400, fontStyle: st.i ? 'italic' : 'normal', textDecoration: st.u ? 'underline' : 'none', textAlign: st.al === 'c' ? 'center' : st.al === 'r' ? 'right' : 'left',
    whiteSpace: t.bw ? 'pre-wrap' : 'pre', width: t.bw ? t.bw * v.scale + 'px' : 'auto' });
  Object.assign(t.hd.style, { left: ta.offsetLeft + ta.offsetWidth - 3 + 'px', top: ta.offsetTop + 'px', height: ta.offsetHeight + 'px' });
}
function finishText() {
  const t = S.editingText; if (!t) return; S.editingText = null; S.hiddenId = null;
  const spans = edRead(t); t.ta.remove(); t.hd.remove();
  while (spans.length && !(spans.at(-1).t = spans.at(-1).t.replace(/\s+$/, ''))) spans.pop();
  const page = curPage(), before = page.items;
  let items = t.existing ? before.filter(i => i.id !== t.existing.id) : before.slice(), it = null;
  if (spans.some(s => s.t.trim())) {
    it = { id: t.existing?.id || uid(), t: 'text', x: t.x, y: t.y, text: '', color: t.color, fs: t.fs };
    if (t.st.al) it.al = t.st.al; if (t.bw) it.bw = r2(t.bw); if (t.existing?.rot) it.rot = t.existing.rot;
    spansToItem(it, spans, t.color); const L = textLayout(it); it.w = L.w; it.h = L.h;
    if (t.existing) items.splice(before.findIndex(i => i.id === t.existing.id), 0, it); else items.push(it);
  }
  const same = it && t.existing && JSON.stringify(it) === JSON.stringify(t.existing);
  if (!same && (it || t.existing)) { page.items = items; commit(page, before); }
  invalidate('ink'); renderTextBar();
}
/* ---- text bar: font, size, bold / italic / underline, super/subscript, alignment, colour, image.
   While typing it styles the selected words (or the whole box when nothing is selected); it also restyles selected text boxes and sets the style of the next text ---- */
const $fbar = document.createElement('div'); $fbar.id = 'fmtBar'; $fbar.hidden = true; document.body.appendChild($fbar);
const TB_COLORS = ['#000000', '#ffffff', '#e5302f', '#ff6b35', '#ffb000', '#1e9e55', '#2a6df4', '#8576e6'];
const alIcon = a => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">${[[4, 20], a === 'c' ? [7, 17] : a === 'r' ? [10, 20] : [4, 14], [4, 20], a === 'c' ? [8, 16] : a === 'r' ? [12, 20] : [4, 12]].map(([x0, x1], i) => `<path d="M${x0} ${6 + i * 4}H${x1}"/>`).join('')}</svg>`;
const edSel = t => { const s = getSelection(); return s.rangeCount && t.ta.contains(s.anchorNode) && t.ta.contains(s.focusNode) ? s : null; };
function renderTextBar() {
  const t = S.editingText, sel = !t && S.nb && S.sel.size ? selItems().filter(it => it.t === 'text') : [];
  const ok = S.nb && !document.body.classList.contains('phone') && !document.body.classList.contains('viewer') && !S.present && (t || sel.length || S.tool === 'text');
  if (!ok) { $fbar.hidden = true; return; }
  if ($fbar.contains(document.activeElement) && document.activeElement.matches('input')) return;   // colour picker is open
  let cur;
  if (t) {
    cur = { ...t.st, fs: t.fs, color: t.color };
    if (edSel(t)) try { const q = c => document.queryCommandState(c); cur.b = q('bold'); cur.i = q('italic'); cur.u = q('underline') || !!t.st.u; cur.sup = q('superscript'); cur.sub = q('subscript'); cur.font = fontKey(document.queryCommandValue('fontName')) || (document.queryCommandValue('fontName') ? '' : cur.font); const hx = hexOf(document.queryCommandValue('foreColor')); cur.color = t.raw.get(hx) || hx; } catch {}
  } else cur = sel.length ? sel[0] : { ...styleOf(S.text), fs: S.text.fs * penK(), color: S.text.color };
  const on = v => v ? ' class="on"' : '', col = String(cur.color || '').toLowerCase();
  $fbar.innerHTML = Object.entries(FONTS).map(([k, [name, fam]]) => `<button data-font="${k}" title="${name}" style="font-family:${esc(fam)}"${on((cur.font || 'sans') === k)}>Aa</button>`).join('') +
    `<i class="sep"></i><button data-sz="-1" title="Smaller">−</button><span class="sz" title="Text size">${Math.round(cur.fs / penK())}</span><button data-sz="1" title="Larger">+</button><i class="sep"></i>` +
    `<button data-tg="b" title="Bold" style="font-weight:700"${on(cur.b)}>B</button><button data-tg="i" title="Italic" style="font-style:italic;font-family:Georgia,serif"${on(cur.i)}>I</button><button data-tg="u" title="Underline" style="text-decoration:underline"${on(cur.u)}>U</button>` +
    (t ? `<button data-ex="sup" title="Superscript (select the characters first, or press and type)"${on(cur.sup)}>x<sup>2</sup></button><button data-ex="sub" title="Subscript"${on(cur.sub)}>x<sub>2</sub></button>` : '') + '<i class="sep"></i>' +
    ['', 'c', 'r'].map(a => `<button data-al="${a}" title="${a === 'c' ? 'Centre' : a === 'r' ? 'Align right' : 'Align left'}"${on((cur.al || '') === a)}>${alIcon(a)}</button>`).join('') + '<i class="sep"></i>' +
    TB_COLORS.map(c => `<button class="dot${c === col ? ' on' : ''}" data-c="${c}" style="background:${c}" title="Colour"></button>`).join('') + `<input type="color" data-custom value="${/^#[0-9a-f]{6}$/.test(col) ? col : '#000000'}" title="Any colour">` +
    `<i class="sep"></i><button data-img title="Add an image">${icon('image')}</button>`;
  const r = stage.getBoundingClientRect(); $fbar.style.left = r.left + 10 + 'px'; $fbar.style.top = r.top + 8 + 'px'; $fbar.style.maxWidth = Math.max(200, r.width - 20) + 'px'; $fbar.hidden = false;
}
let fbarRaf = 0;
document.addEventListener('selectionchange', () => { const t = S.editingText; if (!t) return; const s = edSel(t); if (s) t.range = s.getRangeAt(0).cloneRange(); if (!fbarRaf) fbarRaf = requestAnimationFrame(() => { fbarRaf = 0; renderTextBar(); }); });
// remove one kind of styling from everything inside the editor (the box-wide style then shows through)
function edStrip(ta, k) {
  const tags = { b: 'B,STRONG', i: 'I,EM', u: 'U' }[k];
  if (tags) ta.querySelectorAll(tags).forEach(el => el.replaceWith(...el.childNodes));
  ta.querySelectorAll('*').forEach(el => {
    if (k === 'b') el.style.fontWeight = ''; else if (k === 'i') el.style.fontStyle = ''; else if (k === 'u') { el.style.textDecoration = ''; el.style.textDecorationLine = ''; }
    else if (k === 'font') { el.style.fontFamily = ''; el.removeAttribute('face'); } else if (k === 'color') { el.style.color = ''; el.removeAttribute('color'); }
  });
}
function edApply(k, val) {
  const t = S.editingText, ta = t.ta;
  if (document.activeElement !== ta) { ta.focus(); if (t.range) { const s = getSelection(); s.removeAllRanges(); s.addRange(t.range); } }
  const sel = edSel(t), part = sel && (!sel.isCollapsed || ('biu'.includes(k) && k.length === 1 && ta.textContent.length > 0));   // B / I / U with just a cursor: applies to what you type next
  if (k === 'sup' || k === 'sub') document.execCommand(k === 'sup' ? 'superscript' : 'subscript');
  else if (part) {
    if (k === 'u' && t.st.u) {   // the box-wide underline moves onto the words, so part of it can be taken off
      const r = sel.getRangeAt(0), sc = r.startContainer, so = r.startOffset, ec = r.endContainer, eo = r.endOffset, w = document.createTreeWalker(ta, NodeFilter.SHOW_TEXT), ns = [];
      while (w.nextNode()) ns.push(w.currentNode);
      for (const n of ns) { const s = document.createElement('span'); s.style.textDecoration = 'underline'; n.replaceWith(s); s.appendChild(n); }
      delete t.st.u; ta.style.textDecoration = 'none'; const nr = document.createRange(); nr.setStart(sc, so); nr.setEnd(ec, eo); sel.removeAllRanges(); sel.addRange(nr);
    }
    document.execCommand('styleWithCSS', false, true);
    if (k === 'font') document.execCommand('fontName', false, (FONTS[val] || FONTS.sans)[1]);
    else if (k === 'color') { const d = fixC(val); t.raw.set(hexOf(d), val); document.execCommand('foreColor', false, d); }
    else document.execCommand({ b: 'bold', i: 'italic', u: 'underline' }[k]);
  } else {
    if (k === 'font') { if (val) t.st.font = val; else delete t.st.font; S.text.font = val; }
    else if (k === 'color') t.color = S.text.color = val;
    else { const sp = edRead(t).filter(s => s.t.trim()); const v = !(sp.length ? sp.every(s => s[k]) : t.st[k]); if (v) t.st[k] = true; else delete t.st[k]; S.text[k] = v; }
    edStrip(ta, k); savePrefs(); if (k === 'color' && S.tool === 'text') renderDock();
  }
  t.dirty = true; positionTextEditor(); renderTextBar();
}
function restyleSel(fn) {
  if (!S.nb || !S.sel.size) return false; const p = curPage(), before = p.items; let n = 0;
  p.items = before.map(it => { if (!S.sel.has(it.id) || it.t !== 'text') return it; n++; const c = fn(it); for (const k of TSTYLE) if (!c[k]) delete c[k]; const L = textLayout(c); return { ...c, w: L.w, h: L.h }; });
  if (!n) { p.items = before; return false; }
  commit(p, before); invalidate('ink'); updateSelBar(); return true;
}
function textStyle(patch) {
  const t = S.editingText, { color, ...st } = patch;
  Object.assign(S.text, st); if (color) S.text.color = color; savePrefs();
  if (t) { Object.assign(t.st, st); for (const k of TSTYLE) if (!t.st[k]) delete t.st[k]; t.dirty = true; positionTextEditor(); }
  else restyleSel(it => stripSpanKeys({ ...it, ...patch, ...(it.spans ? { spans: it.spans } : {}) }, Object.keys(patch)));
  if (color && S.tool === 'text') renderDock();
  renderTextBar();
}
function textSize(dir) {
  const f = dir > 0 ? 1.15 : 1 / 1.15, t = S.editingText;
  if (t) { t.fs = r2(clamp(t.fs * f, 4, 800)); t.dirty = true; S.text.fs = clamp(Math.round(t.fs / penK()), 10, 160); positionTextEditor(); }
  else if (!restyleSel(it => ({ ...it, fs: r2(clamp(it.fs * f, 4, 800)) }))) S.text.fs = clamp(Math.round(S.text.fs * f + dir * 0.5), 10, 160);
  savePrefs(); renderTextBar();
}
for (const ev of ['pointerdown', 'mousedown']) $fbar.addEventListener(ev, e => { e.stopPropagation(); if (!e.target.closest('input')) e.preventDefault(); });   // keep the cursor in the text
$fbar.addEventListener('click', e => {
  const d = e.target.closest('button')?.dataset; if (!d) return; const t = S.editingText;
  if (d.font) { const f = d.font === 'sans' ? '' : d.font; t ? edApply('font', f) : textStyle({ font: f }); }
  else if (d.tg) { if (t) edApply(d.tg); else { const s = S.sel.size ? selItems().find(it => it.t === 'text') : null; textStyle({ [d.tg]: !(s || S.text)[d.tg] }); } }
  else if (d.ex) { if (t) edApply(d.ex); }
  else if (d.al != null) textStyle({ al: d.al });
  else if (d.sz) textSize(+d.sz);
  else if (d.c) t ? edApply('color', d.c) : textStyle({ color: d.c });
  else if (d.img != null) { if (t) finishText(); pickFile('#fileImg', f => insertImage(f)); return; }
  S.editingText?.ta.focus();
});
$fbar.addEventListener('input', e => { if (e.target.matches('[data-custom]')) S.editingText ? edApply('color', e.target.value) : textStyle({ color: e.target.value }); });
$fbar.addEventListener('change', () => S.editingText?.ta.focus());
addEventListener('resize', () => { if (!$fbar.hidden) renderTextBar(); });
// handwriting -> typed text. Uses the device's handwriting recogniser where the browser has one (Chrome on Android / ChromeOS); otherwise OCR on a clean copy of the strokes
async function inkToText() {
  const p = curPage(), inks = selItems().filter(it => it.t === 'ink' && !it.hl && it.pts?.length); if (!inks.length) return toast('Select some handwriting first', 1800);
  toast('Reading your handwriting…', 60000);
  try {
    const bb = inks.map(it => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const q of it.pts) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); } return { it, x0, x1, y0, y1, n: p.items.indexOf(it) }; });
    const X0 = Math.min(...bb.map(b => b.x0)), X1 = Math.max(...bb.map(b => b.x1)), Y0 = Math.min(...bb.map(b => b.y0)), Y1 = Math.max(...bb.map(b => b.y1));
    const hs = bb.map(b => b.y1 - b.y0).sort((a, b) => a - b), H = Math.max(4, hs[Math.floor(hs.length * 0.7)]), lines = [];   // H: a typical letter height
    for (const b of [...bb].sort((a, c) => (a.y0 + a.y1) - (c.y0 + c.y1))) {
      const L = lines.at(-1), c = (b.y0 + b.y1) / 2;
      if (L && c < L.y1 + H * 0.15 && c > L.y0 - H * 0.5 && b.y0 < L.y0 + H * 1.1) { L.s.push(b); L.y0 = Math.min(L.y0, b.y0); L.y1 = Math.max(L.y1, b.y1); } else lines.push({ s: [b], y0: b.y0, y1: b.y1 });
    }
    let text = '', how = '';
    if (navigator.createHandwritingRecognizer && window.HandwritingStroke) try {
      const rec = await navigator.createHandwritingRecognizer({ languages: ['en'] }), out = [];
      for (const L of lines) {
        const dr = rec.startDrawing({ recognitionType: 'text', inputType: 'stylus', alternatives: 1 }); let tm = 0;
        for (const b of L.s.sort((a, c) => a.n - c.n)) { const st = new HandwritingStroke(); for (const q of b.it.pts) st.addPoint({ x: q[0], y: q[1], t: tm += 8 }); dr.addStroke(st); tm += 120; }
        const pr = await dr.getPrediction(); if (pr?.[0]?.text) out.push(pr[0].text); dr.clear?.();
      }
      rec.finish?.(); text = out.join('\n').trim(); how = 'hw';
    } catch (e) { console.warn('handwriting recogniser', e); }
    if (!text) {
      const sc = clamp(56 / H, 0.4, 6) * Math.min(1, 3600 / ((X1 - X0) * clamp(56 / H, 0.4, 6) + 80)), pad = 30, cv = document.createElement('canvas'); cv.width = Math.ceil((X1 - X0) * sc + pad * 2); cv.height = Math.ceil((Y1 - Y0) * sc + pad * 2);
      const ctx = cv.getContext('2d'), was = DARK; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height); ctx.setTransform(sc, 0, 0, sc, pad - X0 * sc, pad - Y0 * sc);
      DARK = false; for (const it of inks) drawItem(ctx, { ...it, color: '#000000', opacity: 1 }); DARK = was;
      const w = await getOCR(), { data } = await w.recognize(cv); text = (data.text || '').replace(/[ \t]+\n/g, '\n').replace(/\n{2,}/g, '\n').trim(); how = 'ocr';
    }
    if (!text) return toast('Could not read this handwriting', 2500);
    const lh = (Y1 - Y0) / Math.max(1, lines.length), st = styleOf(S.text); delete st.al;
    const ti = { id: uid(), t: 'text', x: r2(X0), y: r2(how === 'hw' ? Y0 : Y1 + H * 0.4), text, color: inks[0].color, fs: r2(clamp(lh * 0.72, 8, 240)), ...st }, L = textLayout(ti); ti.w = L.w; ti.h = L.h;
    const before = p.items, ids = new Set(inks.map(it => it.id));
    p.items = how === 'hw' ? [...before.filter(it => !ids.has(it.id)), ti] : [...before, ti]; commit(p, before);
    setTool('select'); S.sel = new Set([ti.id]); invalidate('ink'); updateSelBar();
    toast(how === 'hw' ? 'Converted to text · Undo brings your writing back' : 'Text added under your writing · check it, then delete the writing', 3500);
  } catch (e) { console.error(e); toast('Could not read the handwriting: ' + e.message, 3000); }
}
// the text in a picture (a photo of a question, a screenshot): recognised and added as real, editable text under the image
async function imageToText(it) {
  toast('Reading the text in this image…', 60000);
  try {
    const blob = await DB.get('blobs', it.key); if (!blob) throw new Error('image not found');
    const w = await getOCR(), { data } = await w.recognize(blob);
    const text = (data.text || '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    if (!text) return toast('No text found in this image', 2200);
    const p = curPage(), before = p.items, lines = text.split('\n').length, fs = r2(clamp(it.h / lines * 0.7, 10, 40)), st = styleOf(S.text), m = measureText(text, fs, st);
    const ti = { id: uid(), t: 'text', x: it.x, y: it.y + it.h + fs * 0.5, text, color: S.text.color, fs, w: m.w, h: m.h, ...st };
    p.items = [...before, ti]; commit(p, before); S.sel = new Set([ti.id]); invalidate('ink'); updateSelBar();
    navigator.clipboard?.writeText(text).catch(() => {});
    toast('Text added under the image and copied', 2500);
  } catch (e) { console.error(e); toast('Could not read the text: ' + e.message, 3000); }
}

/* ================= pages ================= */
function blankPage(bg = S.defaultBg, w = 1600, h = 900) { return { id: uid(), kind: 'blank', w, h, bg: { ...bg }, items: [] }; }
function newInfBoard() { const p = blankPage(S.defaultBg, 3200, 2000); p.inf = true; return newNotebook('Untitled infinite board', [p]); }
function newNotebook(name, pages) { return { id: uid(), name, created: Date.now(), updated: Date.now(), sources: {}, pages: pages || [blankPage()], lastPage: 0 }; }
function gotoPage(i) { closeNote();
  if (S.editingText) finishText(); if (cellEd) finishCell();
  i = clamp(i, 0, S.nb.pages.length - 1); if (i !== S.pageIdx) haptic('page');
  selectPage(i); fitPage();
}
function selectPage(i) {
  if (S.editingText) finishText(); if (cellEd) finishCell();
  S.sel.clear(); $('#selBar').hidden = true; S.laser = [];
  S.pageIdx = i; S.nb.lastPage = i; updatePageUI(); placePins(); placeChip(); if (S.tool === 'textsel') loadChars(curPage());
  const cc = S.nb.cloud; if (!S.nb.shared && cc?.students?.length && cc.pages === 'upto' && cc.auto && i + 1 > (cc.upto || 1)) { cc.upto = i + 1; markSave(); decorateThumbs(); } if (CS.panel && !CS.panelAll) renderPanel();
  const cur = document.querySelector('.thumb.cur'); cur?.classList.remove('cur');
  const th = document.querySelector(`.thumb[data-i="${i}"]`); if (th) { th.classList.add('cur'); th.scrollIntoView({ block: 'nearest' }); }
  // prefetch neighbours
  [i + 1, i - 1, i + 2].forEach((j, n) => { const p = S.nb.pages[j]; if (p?.kind === 'pdf') setTimeout(() => ensurePdf(p, S.view.scale * DPR()), 60 + n * 60); });
  LS.set('lp:' + S.nb.id, i);   // remember the page cheaply (saving the whole notebook on every page turn made flipping stutter)
}
function updatePageUI() {
  $('#pageInput').value = S.pageIdx + 1; $('#pageCount').textContent = '/ ' + S.nb.pages.length;
  const ps = $('#pgSlide'), n = S.nb.pages.length, r = ps.querySelector('input'); r.max = n; if (!ps.dragging) r.value = S.pageIdx + 1;
  ps.querySelector('.ps-n').textContent = `${S.pageIdx + 1} / ${n}`; r.style.setProperty('--p', n > 1 ? (S.pageIdx / (n - 1) * 100) + '%' : '0%');
}
function addBlankPage(after = S.pageIdx, opt) {
  if (S.nb?.shared) return toast('Only your teacher can change pages', 1500);
  const before = S.nb.pages.slice(), cp = curPage();
  const bg = opt?.bg || (cp && cp.kind === 'blank' && cp.bg ? cp.bg : S.defaultBg);
  const [w, h] = SIZES[opt?.size || S.pageSize] || SIZES.wide;
  const inf = (opt?.size || S.pageSize) === 'inf', nps = Array.from({ length: inf ? 1 : opt?.count || 1 }, () => { const np = blankPage(bg, w, h); if (inf) np.inf = true; return np; });
  S.nb.pages.splice(after + 1, 0, ...nps); if (nps.length > 1) toast(nps.length + ' pages added', 1200); commitPages(before); buildThumbs(); gotoPage(after + 1);
}
function deletePage() {
  if (S.nb?.shared) return toast('Only your teacher can change pages', 1500);
  if (S.nb.pages.length === 1) { const p = curPage(), b = p.items; p.items = []; commit(p, b); invalidate('ink'); return toast('Cleared the only page'); }
  const before = S.nb.pages.slice(); S.nb.pages.splice(S.pageIdx, 1); commitPages(before); buildThumbs(); gotoPage(Math.min(S.pageIdx, S.nb.pages.length - 1)); toast('Page deleted — Cmd+Z to undo');
}
function duplicatePage() {
  if (S.nb?.shared) return toast('Only your teacher can change pages', 1500);
  const before = S.nb.pages.slice(), p = curPage();
  const np = { ...p, id: uid(), items: p.items.map(it => ({ ...it, id: uid() })), bg: p.bg ? { ...p.bg } : p.bg };
  S.nb.pages.splice(S.pageIdx + 1, 0, np); commitPages(before); buildThumbs(); gotoPage(S.pageIdx + 1);
}
function movePage(dir) {
  if (S.nb?.shared) return toast('Only your teacher can change pages', 1500);
  const i = S.pageIdx, j = i + dir; if (j < 0 || j >= S.nb.pages.length) return;
  const before = S.nb.pages.slice(); const a = S.nb.pages; [a[i], a[j]] = [a[j], a[i]]; commitPages(before); buildThumbs(); gotoPage(j);
}
function clearPage() { const p = curPage(), b = p.items; if (!b.length) return; p.items = []; commit(p, b); S.sel.clear(); updateSelBar(); invalidate('ink'); toast('Page cleared — Cmd+Z to undo'); }
function extendPage() {
  const p = curPage(); if (p.kind === 'pdf') return toast('PDF pages have a fixed size — insert a blank page instead');
  p.h += 900; markSave(); thumbDirty(p); invalidate('bg', 'ink'); toast('Page extended'); viewChanged();
}

/* ================= thumbnails ================= */
const thumbsEl = $('#thumbs');
const io = new IntersectionObserver(entries => { for (const en of entries) if (en.isIntersecting) queueThumb(+en.target.dataset.i); }, { root: $('#sidebar'), rootMargin: '300px' });
function buildThumbs() {
  io.disconnect(); thumbsEl.innerHTML = '';
  const frag = document.createDocumentFragment();
  S.nb.pages.forEach((p, i) => {
    const d = document.createElement('div'); d.className = 'thumb' + (i === S.pageIdx ? ' cur' : '') + (p.items.length ? ' inked' : '') + (p.mark ? ' marked' : ''); d.dataset.i = i;
    d.innerHTML = `<canvas style="aspect-ratio:${p.w}/${p.h}"></canvas><span class="num">${i + 1}</span><span class="dot"></span>`;
    frag.appendChild(d);
  });
  thumbsEl.appendChild(frag);
  thumbsEl.querySelectorAll('.thumb').forEach(d => io.observe(d));
  decorateThumbs(); if (PSEL) paintPageSel();
}
// Finger: scrolling the panel must never jump to a page, so a finger opens a page with a long press (pen and mouse: a tap).
let thumbPtr = 'mouse', thumbHold = null, thumbHeld = false;
thumbsEl.addEventListener('pointerdown', e => {
  thumbPtr = e.pointerType; thumbHeld = false; clearTimeout(thumbHold?.t); thumbHold = null;
  const t = e.target.closest('.thumb'); if (!t || e.pointerType !== 'touch' || PSEL) return;
  thumbHold = { x: e.clientX, y: e.clientY, t: setTimeout(() => { thumbHeld = true; t.classList.add('held'); navigator.vibrate?.(12); gotoPage(+t.dataset.i); setTimeout(() => t.classList.remove('held'), 250); }, 380) };
});
thumbsEl.addEventListener('pointermove', e => { if (thumbHold && Math.hypot(e.clientX - thumbHold.x, e.clientY - thumbHold.y) > 9) { clearTimeout(thumbHold.t); thumbHold = null; } });
for (const ev of ['pointerup', 'pointercancel']) thumbsEl.addEventListener(ev, () => { clearTimeout(thumbHold?.t); thumbHold = null; });
thumbsEl.addEventListener('scroll', () => { clearTimeout(thumbHold?.t); thumbHold = null; }, { passive: true });
thumbsEl.addEventListener('click', e => { const t = e.target.closest('.thumb'); if (!t) return; if (PSEL) return togglePageSel(+t.dataset.i, e.shiftKey); if (thumbPtr === 'touch') return; gotoPage(+t.dataset.i); });
/* ---- full-screen page grid: see every page, pick many, delete / duplicate / bookmark / move to them ---- */
let GRID = null;
function openPageGrid() {
  if (!S.nb) return;
  if (GRID) return closePageGrid();
  const ov = document.createElement('div'); ov.id = 'pgGrid';
  ov.innerHTML = `<div class="pg-head"><b data-n></b><span class="pg-hint" data-h></span>
      <div class="pg-act"><button data-a="sel" class="pg-seltog">${icon('check')}Select</button><button data-a="all">All</button><button data-a="none">None</button>
      <span class="pg-rng">Pages <input data-f type="number" min="1"> to <input data-t type="number" min="1"><button data-a="rng">Pick</button></span>
      <button data-a="mark">${icon('bookmark')}Bookmark</button><button data-a="dup">${icon('copy')}Duplicate</button><button data-a="del" class="danger">${icon('trash')}Delete</button><button data-a="x" class="primary">Done</button></div></div>
    <div class="pg-cells"></div>`;
  document.body.appendChild(ov);
  GRID = { ov, sel: new Set(), last: -1, io: new IntersectionObserver(es => { for (const en of es) if (en.isIntersecting && !en.target.dataset.q) { en.target.dataset.q = 1; gridQ.push(en.target); pumpGrid(); } }, { root: ov.querySelector('.pg-cells'), rootMargin: '400px' }) };
  buildGrid();
  ov.querySelector('.pg-head').onclick = e => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; const P = S.nb.pages;
    if (a === 'x') return closePageGrid();
    if (a === 'sel') { GRID.pick = !GRID.pick; if (!GRID.pick) GRID.sel.clear(); }
    if (a === 'all' || a === 'rng') GRID.pick = true;
    if (a === 'all') P.forEach(p => GRID.sel.add(p.id));
    if (a === 'none') GRID.sel.clear();
    if (a === 'rng') { const f = +ov.querySelector('[data-f]').value, t = +ov.querySelector('[data-t]').value || f; if (!f) return toast('Type the first page number', 1400);
      for (let i = Math.max(1, Math.min(f, t)); i <= Math.min(P.length, Math.max(f, t)); i++) GRID.sel.add(P[i - 1].id); }
    if (a === 'del' || a === 'dup') { if (S.nb.shared) return toast('Only your teacher can change pages', 1500); PSEL = GRID.sel; a === 'del' ? deletePages() : dupPages(); GRID.sel = PSEL; PSEL = null; return buildGrid(); }
    if (a === 'mark') { const ps = P.filter(p => GRID.sel.has(p.id)), on = !ps.every(p => p.mark); ps.forEach(p => { p.mark = on; }); markSave(); buildThumbs(); toast(on ? 'Bookmarked' : 'Bookmarks removed', 1000); return buildGrid(); }
    paintGrid();
  };
  ov.querySelector('.pg-head').addEventListener('keydown', e => { if (e.key === 'Enter') ov.querySelector('[data-a=rng]').click(); });
  const cells = ov.querySelector('.pg-cells'); let dragSel = null, lastTap = { i: -1, t: 0 };
  cells.addEventListener('pointerdown', e => {
    const c = e.target.closest('.pg-cell'); if (!c) return; const i = +c.dataset.i, id = S.nb.pages[i].id;
    // A tap opens the page. Picking pages happens in Select mode (or Shift / Ctrl / Cmd-click).
    if (!GRID.pick && !e.shiftKey && !e.ctrlKey && !e.metaKey) { closePageGrid(); return gotoPage(i); }
    GRID.pick = true; lastTap = { i, t: Date.now() };
    if (e.shiftKey && GRID.last >= 0) { for (let k = Math.min(i, GRID.last); k <= Math.max(i, GRID.last); k++) GRID.sel.add(S.nb.pages[k].id); }
    else { const on = !GRID.sel.has(id); on ? GRID.sel.add(id) : GRID.sel.delete(id); if (e.pointerType !== 'touch') { dragSel = on; cells.setPointerCapture(e.pointerId); } }
    GRID.last = i; paintGrid();
  });
  cells.addEventListener('pointermove', e => {
    if (dragSel == null) return; const c = document.elementFromPoint(e.clientX, e.clientY)?.closest('.pg-cell'); if (!c) return;
    const id = S.nb.pages[+c.dataset.i].id; if (GRID.sel.has(id) !== dragSel) { dragSel ? GRID.sel.add(id) : GRID.sel.delete(id); paintGrid(); }
  });
  const stop = () => { dragSel = null; }; cells.addEventListener('pointerup', stop); cells.addEventListener('pointercancel', stop);
  ov.addEventListener('keydown', e => { if (e.key === 'Escape') closePageGrid(); });
  requestAnimationFrame(() => ov.querySelector(`.pg-cell[data-i="${S.pageIdx}"]`)?.scrollIntoView({ block: 'center' }));
}
const gridQ = []; let gridBusy = false;
async function pumpGrid() { if (gridBusy) return; gridBusy = true; while (gridQ.length && GRID) { const el = gridQ.shift(); if (el.isConnected) { try { await renderThumb(+el.dataset.i, el); } catch (e) { console.warn(e); } } } gridBusy = false; }
function buildGrid() {
  if (!GRID) return; const cells = GRID.ov.querySelector('.pg-cells'); GRID.io.disconnect(); gridQ.length = 0; cells.innerHTML = '';
  for (const id of [...GRID.sel]) if (!S.nb.pages.some(p => p.id === id)) GRID.sel.delete(id);
  S.nb.pages.forEach((p, i) => {
    const d = document.createElement('div'); d.className = 'pg-cell' + (i === S.pageIdx ? ' cur' : '') + (p.mark ? ' marked' : ''); d.dataset.i = i;
    d.innerHTML = `<canvas style="aspect-ratio:${p.w}/${p.h}"></canvas><span class="num">${i + 1}</span><span class="chk"></span>`;
    cells.appendChild(d); GRID.io.observe(d);
  });
  paintGrid();
}
function paintGrid() {
  if (!GRID) return; const P = S.nb.pages, n = GRID.sel.size;
  GRID.ov.querySelectorAll('.pg-cell').forEach(c => c.classList.toggle('picked', GRID.sel.has(P[+c.dataset.i]?.id)));
  GRID.ov.querySelector('[data-n]').textContent = n ? `${n} of ${P.length} pages selected` : `${P.length} pages`;
  GRID.ov.classList.toggle('picking', !!GRID.pick); GRID.ov.querySelector('.pg-seltog')?.classList.toggle('on', !!GRID.pick);
  GRID.ov.querySelector('[data-h]').textContent = GRID.pick ? 'Tap pages to pick them · drag across with the pen or mouse' : 'Tap a page to open it · Select picks several';
  GRID.ov.querySelectorAll('[data-a=del],[data-a=dup],[data-a=mark],[data-a=none]').forEach(b => b.disabled = !n);
}
function closePageGrid() { if (!GRID) return; GRID.io.disconnect(); GRID.ov.remove(); GRID = null; gridQ.length = 0; }
/* ---- select several pages (delete / duplicate / bookmark many at once) ---- */
let PSEL = null, pselLast = -1;
function startPageSelect(pre) {
  if (S.nb?.shared) return toast('Only your teacher can change pages', 1500);
  if ($('#sidebar').classList.contains('hidden')) $('#btnSidebar').click();   // open the pages panel
  PSEL = new Set(pre ?? []); pselLast = -1;
  let bar = $('#pselBar'); if (!bar) { bar = document.createElement('div'); bar.id = 'pselBar'; $('#thumbHead').after(bar); }
  bar.innerHTML = `<div class="ps-top"><b data-n></b><button data-a="x" title="Done">✕</button></div>
    <div class="ps-row"><button data-a="all">All</button><button data-a="none">None</button><span class="ps-rng">Pages <input data-f type="number" min="1"> to <input data-t type="number" min="1"><button data-a="rng">Pick</button></span></div>
    <div class="ps-row"><button data-a="del" class="danger">${icon('trash')}Delete</button><button data-a="dup">${icon('copy')}Duplicate</button><button data-a="mark">${icon('bookmark')}Bookmark</button></div>
    <div class="ps-hint">Tap pages to pick them · Shift-click picks a run</div>`;
  bar.onclick = e => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; const P = S.nb.pages;
    if (a === 'x') return endPageSelect();
    if (a === 'all') P.forEach(p => PSEL.add(p.id)); if (a === 'none') PSEL.clear();
    if (a === 'rng') { const f = +bar.querySelector('[data-f]').value, t = +bar.querySelector('[data-t]').value || f; if (!f) return toast('Type the first page number', 1400);
      for (let i = Math.max(1, Math.min(f, t)); i <= Math.min(P.length, Math.max(f, t)); i++) PSEL.add(P[i - 1].id); }
    if (a === 'del') return deletePages();
    if (a === 'dup') return dupPages();
    if (a === 'mark') { const ps = P.filter(p => PSEL.has(p.id)), on = !ps.every(p => p.mark); ps.forEach(p => { p.mark = on; }); markSave(); buildThumbs(); toast(on ? 'Bookmarked' : 'Bookmarks removed', 1000); }
    paintPageSel(); };
  bar.addEventListener('keydown', e => { if (e.key === 'Enter') bar.querySelector('[data-a=rng]').click(); });
  thumbsEl.classList.add('psel'); paintPageSel();
}
function endPageSelect() { PSEL = null; $('#pselBar')?.remove(); thumbsEl.classList.remove('psel'); thumbsEl.querySelectorAll('.thumb.picked').forEach(t => t.classList.remove('picked')); }
function togglePageSel(i, range) {
  const P = S.nb.pages;
  if (range && pselLast >= 0) { for (let k = Math.min(i, pselLast); k <= Math.max(i, pselLast); k++) PSEL.add(P[k].id); }
  else PSEL.has(P[i].id) ? PSEL.delete(P[i].id) : PSEL.add(P[i].id);
  pselLast = i; paintPageSel();
}
function paintPageSel() {
  if (!PSEL) return; const P = S.nb.pages;
  for (const id of [...PSEL]) if (!P.some(p => p.id === id)) PSEL.delete(id);
  thumbsEl.querySelectorAll('.thumb').forEach(t => t.classList.toggle('picked', PSEL.has(P[+t.dataset.i]?.id)));
  const n = PSEL.size, bar = $('#pselBar'); if (!bar) return;
  bar.querySelector('[data-n]').textContent = n ? `${n} page${n > 1 ? 's' : ''} selected` : 'Pick pages';
  bar.querySelectorAll('[data-a=del],[data-a=dup],[data-a=mark]').forEach(b => b.disabled = !n);
}
function deletePages() {
  const P = S.nb.pages, n = PSEL.size; if (!n) return;
  if (n >= P.length) return toast('You can\'t delete every page · keep at least one', 2000);
  const before = P.slice(), cur = P[S.pageIdx];
  S.nb.pages = P.filter(p => !PSEL.has(p.id)); commitPages(before);
  let idx = S.nb.pages.indexOf(cur); if (idx < 0) idx = Math.min(before.findIndex(p => PSEL.has(p.id)), S.nb.pages.length - 1);
  PSEL.clear(); buildThumbs(); gotoPage(Math.max(0, idx)); paintPageSel(); toast(`Deleted ${n} page${n > 1 ? 's' : ''} · Cmd/Ctrl Z (or Undo) brings them back`, 2600);
}
function dupPages() {
  const P = S.nb.pages, before = P.slice(), out = [], made = []; let last = -1;
  P.forEach((p, i) => { out.push(p); if (PSEL.has(p.id)) last = i; });
  const copies = P.filter(p => PSEL.has(p.id)).map(p => ({ ...p, id: uid(), items: p.items.map(it => ({ ...it, id: uid() })), bg: p.bg ? { ...p.bg } : p.bg }));
  out.splice(last + 1, 0, ...copies); S.nb.pages = out; commitPages(before);
  PSEL = new Set(copies.map(c => c.id)); buildThumbs(); gotoPage(last + 1); paintPageSel(); toast(`Duplicated ${copies.length} page${copies.length > 1 ? 's' : ''} (placed after the last one)`, 2000);
}
// New look, with a mouse or pen hovering: quick actions on the page under the pointer (one shared bar, moved between thumbnails)
const thumbHov = document.createElement('div'); thumbHov.className = 'th-hov';
thumbHov.innerHTML = `<button data-hm title="Bookmark this page (M)">${icon('bookmark')}</button><button data-hp title="Page options">${icon('dots')}</button>`;
thumbsEl.addEventListener('pointerover', e => {
  if (e.pointerType === 'touch' || !document.body.classList.contains('newlook')) return;
  const t = e.target.closest('.thumb'); if (!t || thumbHov.parentElement === t) return;
  const p = S.nb?.pages[+t.dataset.i]; thumbHov.classList.toggle('on', !!p?.mark); t.appendChild(thumbHov);
});
thumbHov.addEventListener('click', e => {
  e.stopPropagation(); const t = thumbHov.parentElement, i = +t?.dataset.i; if (!t || !S.nb?.pages[i]) return;
  if (e.target.closest('[data-hm]')) { const p = S.nb.pages[i]; p.mark = !p.mark; markSave(); t.classList.toggle('marked', !!p.mark); thumbHov.classList.toggle('on', !!p.mark); toast(p.mark ? 'Page ' + (i + 1) + ' bookmarked' : 'Bookmark removed', 1200); }
  else if (e.target.closest('[data-hp]')) { gotoPage(i); openPageMenu(e.target.closest('button')); }
});
thumbsEl.addEventListener('contextmenu', e => { const t = e.target.closest('.thumb'); if (!t) return; e.preventDefault(); if (thumbPtr === 'touch') return; gotoPage(+t.dataset.i); openPageMenu(t); });   // a finger's long press opens the page instead
const thumbQ = []; let thumbBusy = false;
function queueThumb(i) { if (!thumbQ.includes(i)) thumbQ.push(i); pumpThumbs(); }
async function pumpThumbs() {
  if (thumbBusy) return; thumbBusy = true;
  while (thumbQ.length) { while (drag) await new Promise(r => setTimeout(r, 300)); const i = thumbQ.shift(); try { await renderThumb(i); } catch (e) { console.warn(e); } }
  thumbBusy = false;
}
const thumbPdf = new Map();
async function renderThumb(i, into) {
  const el = into || thumbsEl.querySelector(`.thumb[data-i="${i}"]`), p = S.nb.pages[i]; if (!el || !p) return;
  const cv = el.querySelector('canvas'), W = 168 * DPR(), s = W / p.w;
  cv.width = W; cv.height = Math.round(p.h * s); cv.style.aspectRatio = `${p.w}/${p.h}`;
  const ctx = cv.getContext('2d'); ctx.setTransform(s, 0, 0, s, 0, 0);
  if (p.kind === 'pdf') {
    let t = thumbPdf.get(pdfKey(p));
    if (!t) t = pdfCache.get(pdfKey(p))?.canvas || (await pageFromStore(p, 0))?.canvas;   // already drawn: just shrink it
    if (!t) { try { t = await queueRender(p, Math.min(s * (el.dataset.retry ? 0.8 : 1.5), 1), 'thumb'); } catch (err) { console.warn('thumbnail', i + 1, err); if (!el.dataset.retry) { el.dataset.retry = 1; setTimeout(() => into ? renderThumb(i, into) : queueThumb(i), 4000); } return; } thumbPdf.set(pdfKey(p), t); if (thumbPdf.size > (fastMode() ? 60 : 400)) thumbPdf.delete(thumbPdf.keys().next().value); }
    ctx.drawImage(t, 0, 0, p.w, p.h);
  } else drawBoardBg(ctx, p, 1 / s);
  DARK = isDarkPage(p); ctx.save(); ctx.beginPath(); ctx.rect(0, 0, p.w, p.h); ctx.clip();
  paintItems(ctx, allItems(p), isDarkPage(p));
  ctx.restore();
  cv.dataset.drawn = 1; if (!into) el.classList.toggle('inked', p.items.length > 0);
}
const thumbTimers = new Map();
function thumbDirty(p) {
  clearTimeout(thumbTimers.get(p.id));
  thumbTimers.set(p.id, setTimeout(() => { const i = S.nb.pages.indexOf(p); if (i >= 0) queueThumb(i); }, 600));
}
const thumbDirtyAll = debounce(() => { thumbsEl.querySelectorAll('.thumb').forEach(d => { const r = d.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) queueThumb(+d.dataset.i); }); }, 300);

/* ================= dock (toolbar) ================= */
const dock = $('#dock');
// Phones (iPhone): a viewer. Read your notes, flip pages, pinch to zoom; no writing tools.
const PHONE = /iPhone|iPod/.test(navigator.userAgent) || matchMedia('(max-width: 640px) and (pointer: coarse)').matches;
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
if (PHONE) { document.body.classList.add('phone'); S.tool = 'hand'; S.tablet.fingerDraw = false; }
// iPhone: open the notebook as a PDF in iOS's own viewer (smooth zoom, search, Share → Files/Books/Print)
const STANDALONE = !!navigator.standalone || matchMedia('(display-mode: standalone)').matches;
const pdfMade = new Map();   // notebook id -> { key, file, url }: opening the same notes again is instant
const PV = LS.get('pdfview', {}), pdfBusy = new Map();   // finished PDFs are also kept on the phone (the newest six), so they open at once next time
let pdfQuiet = false, PHONE_OPEN = LS.get('phoneOpen', 'pdf');   // phone: a tap on a notebook opens it in the system PDF viewer ('pdf') or in Inkboard ('app')
// Safari on iOS only opens a new tab during the tap itself, so the tab is opened first and gets the PDF when it's ready
function previewWin() {
  if (!IOS || STANDALONE) return null;
  const w = window.open('', '_blank');
  try { w?.document.write('<meta name="viewport" content="width=device-width,initial-scale=1"><title>Inkboard</title><body style="margin:0;background:#f1eef9"><p style="font:17px -apple-system,system-ui;color:#5d5878;padding:28px 22px">Opening your notes…</p>'); } catch {}
  return w;
}
async function pdfCached(id, key) {
  let h = pdfMade.get(id); if (h?.key === key) return h;
  const e = PV[id]; if (e?.key !== key) return null;
  const f = await DB.get('blobs', 'pdfview:' + id).catch(() => null); if (!f) return null;
  const file = new File([f], e.name, { type: 'application/pdf' }); h = { key, file, url: URL.createObjectURL(file) }; pdfMade.set(id, h); return h;
}
const pdfKeyOf = nb => `${nb.pages.length}|${nb.name}|${nb.pages.reduce((a, p) => a + (p.v || 0) + p.items.length * 7 + (p.mt || 0) % 1e7, 0)}`;   // changes only when the notes do
// The iPhone PDF viewer re-reads the file when you zoom: freeing it right away made zooming fail with an error. Keep it 20 minutes.
const lateRevoke = u => setTimeout(() => URL.revokeObjectURL(u), 20 * 60e3);
// build (or reuse) the PDF of the open notebook
function makePdf(quiet) {
  const nb = S.nb; if (!nb) return Promise.resolve(null); const key = pdfKeyOf(nb), bk = nb.id + '|' + key;
  if (pdfBusy.has(bk)) return pdfBusy.get(bk);
  const job = (async () => {
    let hit = await pdfCached(nb.id, key); if (hit) return hit;
    if (S.nb !== nb) return null;
    const file = await exportPdf(false, null, (b, n) => new File([b], n.replace(' (annotated)', ''), { type: 'application/pdf' }), { lite: PHONE }).catch(() => null);   // phone: lighter pictures, so the iPhone viewer can zoom without running out of memory
    if (!file) return null;
    const old = pdfMade.get(nb.id); if (old) lateRevoke(old.url);
    hit = { key, file, url: URL.createObjectURL(file) }; pdfMade.delete(nb.id); pdfMade.set(nb.id, hit);
    if (pdfMade.size > 3) { const [id, o] = pdfMade.entries().next().value; lateRevoke(o.url); pdfMade.delete(id); }
    if (file.size < 40e6) DB.put('blobs', file, 'pdfview:' + nb.id).then(() => {
      PV[nb.id] = { key, name: file.name, at: Date.now() };
      for (const x of Object.keys(PV).sort((p, q) => PV[q].at - PV[p].at).slice(6)) { delete PV[x]; DB.del('blobs', 'pdfview:' + x).catch(() => {}); }
      LS.set('pdfview', PV);
    }).catch(() => {});
    return hit;
  })();
  pdfBusy.set(bk, job); job.finally(() => pdfBusy.delete(bk)); return job;
}
// show a finished PDF in the system viewer: the waiting tab, a new tab or Quick Look when a tap allows it, otherwise a sheet with an Open button
function showPdf(hit, win) {
  if (win && !win.closed) { try { win.location.replace(hit.url); return; } catch {} }
  const tap = navigator.userActivation ? navigator.userActivation.isActive : false;
  if (tap && IOS && !STANDALONE && window.open(hit.url, '_blank')) return;
  if (tap && (STANDALONE || !IOS)) { const a = document.createElement('a'); a.href = hit.url; a.download = hit.file.name; document.body.appendChild(a); a.click(); a.remove(); return; }
  pdfSheet(hit);
}
async function openInPreview(win) {
  if (!S.nb) { win?.close(); return; }
  const hit = await makePdf(false); if (!hit) { win?.close(); return; }
  toast('PDF ready', 900); showPdf(hit, win);
}
// Home Screen app (and when a new tab wasn't allowed): one tap opens the finished PDF in the system viewer
function pdfSheet({ file, url }) {
  const tab = IOS && !STANDALONE, share = (() => { try { return !!navigator.canShare?.({ files: [file] }); } catch { return false; } })();
  card.innerHTML = `<h2>${esc(file.name)}</h2><div class="sub">Your notes are ready as a PDF.</div>
    <div class="btnrow"><a class="pbtn primary" data-o href="${url}" ${tab ? 'target="_blank"' : `download="${esc(file.name)}"`}>${icon('file')}Open</a>${share ? `<button class="pbtn" data-sh>${icon('share')}Share or save</button>` : ''}<button class="pbtn" data-x>Close</button></div>`;
  modal.hidden = false;
  card.querySelector('[data-x]').onclick = closeModal;
  card.querySelector('[data-o]').onclick = () => setTimeout(closeModal, 400);
  card.querySelector('[data-sh]')?.addEventListener('click', async () => { try { await navigator.share({ files: [file], title: file.name }); } catch {} });
}
if (PHONE) { const b = document.createElement('button'); b.className = 'tbtn'; b.id = 'btnPreview'; b.innerHTML = icon('file') + '<span>PDF</span>'; b.title = 'Open in the iPhone PDF viewer'; b.onclick = () => openInPreview(previewWin()); $('.tb-right').prepend(b); }
function nibSVG(p) {
  const c = p.color, edge = lum(c) > 0.82 ? 'rgba(0,0,0,.38)' : 'rgba(0,0,0,.18)';
  if (p.kind === 'laser') return `<svg viewBox="0 0 26 52"><circle cx="13" cy="7" r="6" fill="${c}" opacity=".28"/><circle cx="13" cy="7" r="3" fill="${c}"/><rect x="8" y="14" width="10" height="38" rx="3" fill="#3a3f48"/><rect x="8" y="14" width="3.5" height="38" rx="2" fill="rgba(255,255,255,.12)"/><rect x="8" y="14" width="10" height="4" fill="#9aa1ad"/><circle cx="13" cy="28" r="2.2" fill="${c}"/></svg>`;
  if (p.kind === 'highlighter') return `<svg viewBox="0 0 26 52"><rect x="5" y="20" width="16" height="32" rx="3" fill="#2f343c"/><rect x="5" y="20" width="5" height="32" rx="2" fill="rgba(255,255,255,.09)"/><rect x="5" y="20" width="16" height="7" fill="${c}"/><path d="M7 20 L8 9 L19 5.5 L19 20Z" fill="${c}" stroke="${edge}" stroke-width=".7"/><path d="M8 9 L19 5.5 L19 8 L8.3 11.4Z" fill="rgba(255,255,255,.38)"/></svg>`;
  const tips = {
    ballpoint: `<path d="M7 20 L13 5 L19 20Z" fill="#d7dae0"/><path d="M7 20 L13 5 L13 20Z" fill="rgba(255,255,255,.55)"/><path d="M11.4 9 L13 5 L14.6 9Z" fill="${c}"/>`,
    fountain: `<path d="M7.5 20 C7.5 13 10 8 13 3 C16 8 18.5 13 18.5 20Z" fill="${c}" stroke="${edge}" stroke-width=".6"/><path d="M13 6 V14" stroke="rgba(255,255,255,.75)" stroke-width=".8"/><circle cx="13" cy="15" r="1.2" fill="rgba(255,255,255,.75)"/>`,
    brush: `<rect x="8" y="17" width="10" height="3" fill="#b9bdc6"/><path d="M8.5 17 C8.5 11 10.5 7 13 2 C15.5 7 17.5 11 17.5 17Z" fill="${c}" stroke="${edge}" stroke-width=".6"/>`,
    marker: `<path d="M7 20 L8 9 L18 6 L19 20Z" fill="${c}" stroke="${edge}" stroke-width=".6"/><path d="M8 9 L18 6 L18 8.4 L8.3 11.2Z" fill="rgba(255,255,255,.3)"/>`,
  };
  return `<svg viewBox="0 0 26 52"><rect x="7" y="20" width="12" height="32" rx="2.5" fill="#eceef2"/><rect x="7" y="20" width="4" height="32" rx="2" fill="rgba(255,255,255,.75)"/><rect x="16" y="20" width="3" height="32" rx="1.5" fill="rgba(0,0,0,.1)"/><rect x="7" y="20" width="12" height="6" fill="${c}" stroke="${edge}" stroke-width=".5"/><rect x="7" y="36" width="12" height="1.5" fill="rgba(0,0,0,.12)"/>${tips[p.style] || tips.ballpoint}</svg>`;
}
function penButtons(t) {
  return S.presets.map((p, i) => {
    const on = (t === 'ink' && p.id === S.activePreset) || (t === 'laser' && p.kind === 'laser'), title = esc((p.kind === 'laser' ? 'Laser pointer' : p.kind === 'highlighter' ? 'Highlighter' : (STYLES[p.style]?.label || 'Pen')) + ' · ' + p.size + 'px' + (i < 9 ? ' (' + (i + 1) + ')' : '')) + ' — click again to edit';
    if (S.penBar === 'dots') { const hl = p.kind === 'highlighter', d = clamp(7 + p.size * 1.6, 8, 24); return `<button class="pslot${on ? ' on' : ''}" data-preset="${p.id}" title="${title}"><i style="background:${p.color};width:${hl ? 24 : d}px;height:${hl ? Math.min(10, d) : d}px;border-radius:${hl ? 3 : 99}px;opacity:${hl ? Math.max(0.55, p.opacity) : p.opacity}"></i></button>`; }
    return `<button class="nib${on ? ' on' : ''}" data-preset="${p.id}" title="${title}">${nibSVG(p)}</button>`;
  }).join('');
}
function currentColor() { if (S.sel.size) return null; if (S.tool === 'sym') return S.sym.nat ? null : S.sym.color; if (S.tool === 'shape') return S.shape.color; if (S.tool === 'text') return S.text.color; return activePreset().color; }
function sizeChoices() {
  if (S.tool === 'shape') return { vals: [2, 4, 8], cur: S.shape.size };
  if (S.tool === 'sym') return { vals: [1.5, 2.5, 4], cur: S.sym.size };
  if (S.tool === 'text') return { vals: [24, 36, 56], cur: S.text.fs };
  if (S.tool === 'eraser') return { vals: [12, 28, 60], cur: S.eraser.size };
  const p = activePreset(); return { vals: p.kind === 'highlighter' ? [14, 24, 40] : [2, 4, 8], cur: p.size };
}
const TOUCH_SCREEN = () => navigator.maxTouchPoints > 0 && (matchMedia('(any-pointer: coarse)').matches || !!S.tablet.fingerDraw);
const fitDockGap = () => { const d = document.getElementById('dock'); if (d && document.body.classList.contains('app-android')) document.documentElement.style.setProperty('--dockH', d.offsetHeight + 'px'); };
addEventListener('resize', () => setTimeout(fitDockGap, 50));
function renderDock() {
  queueMicrotask(updateCursor);   // the dot follows the pen colour
  const t = S.tool, cc = currentColor(), sz = sizeChoices();
  const b = (id, ic, title, extra = '') => `<button class="tool${t === id ? ' on' : ''}" data-tool="${id}" title="${title}">${icon(ic)}${extra}</button>`;
  dock.innerHTML = (window.InkboardNative ? '<div class="dock-grip" title="Drag to move the toolbar anywhere · double-tap to put it back"><i></i><i></i></div>' : '') +
    b('select', S.selMode === 'snip' ? 'crop' : S.selMode === 'rect' ? 'selrect' : S.selMode === 'tap' ? 'select' : 'lasso', 'Select (V) — click again for lasso / rectangle / tap') + b('textsel', 'textsel', 'Select text in PDFs: copy, highlight, underline (X)') + b('hand', 'hand', 'Pan (hold Space)') + (canCommentUI() ? b('comment', 'doubt', 'Comment / ask a doubt: tap a spot on the page') : '') +
    '<div class="sep"></div>' +
    penButtons(t) +
    `<button class="addpen" data-act="addpen" title="Save a new pen">${icon('plus')}</button>` +
    '<div class="sep"></div>' +
    (() => {
      const all = [['line', 's_line', 'Straight line in your pen colour', false], ['arrow', 's_arrow', 'Arrow in your pen colour', false], ['darrowd', 's_darrowd', 'Dashed arrow in your pen colour', true], ['rect', 's_rect', 'Rectangle in your pen colour (Shift = square)', false], ['ellipse', 's_ellipse', 'Circle / ellipse in your pen colour (Shift = circle)', false], ['triangle', 's_triangle', 'Triangle in your pen colour', false]];
      const on = ([q, , , dash]) => t === 'shape' && S.shape.kind === (q === 'darrowd' ? 'arrow' : q) && !!S.shape.dash === dash;
      const open = (document.body.classList.contains('newlook') && window.InkboardNative) ? !!LS.get('qsOpenTop', false) : S.qsOpen !== false, last = all.find(on) || all.find(x => x[0] === S.qsLast) || all[0];
      const col = lum(penColor()) > 0.85 ? '#8a86a0' : penColor();
      const btn = x => `<button class="tool qs${on(x) ? ' on' : ''}" data-qs="${x[0]}" title="${x[2]}" style="color:${col}">${icon(x[1])}</button>`;
      const fillBtn = `<button class="tool qs-fill${S.shape.fill ? ' on' : ''}" data-act="qsfill" title="${S.shape.fill ? 'Shapes are filled: tap for fill colour, opacity or no fill' : 'Shapes are outlines: tap to fill them'}"${S.shape.fill ? ` style="--fc:${S.shape.fm === 'pen' ? S.shape.color : S.shape.fm === 'custom' ? (S.shape.fcc || '#fff') : '#ffffff'}"` : ''}>${icon(S.shape.fill ? 'fillon' : 'filloff')}</button>`;
      const more = `<button class="tool qs-more${t === 'shape' && !all.some(on) ? ' on' : ''}" data-tool="shape" title="More shapes, arrows and shape options (A/R/O/I)">${icon('dots')}</button>`;
      return (open ? all.map(btn).join('') : btn(last)) + fillBtn + more + `<button class="qs-tog" data-act="qstog" title="${open ? 'Fold the quick shapes' : 'Show all quick shapes'}">${icon(open ? 'left' : 'right')}</button>`;
    })() +
    // 3D and drawing shapes from the library, one tap each (tap again for thickness)
    `<div class="sep"></div>${SYM_QUICK.filter(k => SYMS[k]).map(k => `<button class="tool qsym${t === 'sym' && S.sym.kind === k ? ' on' : ''}" data-qsym="${k}" title="${esc(SYMS[k].name)} · tap again for thickness">${symIcon(k)}</button>`).join('')}` +
    '<div class="sep"></div>' +
    `<button class="tool er-btn${t === 'eraser' ? ' on' : ''}" data-er="any" title="Eraser (E) — click again for whole-stroke / precise (Shift+E)">${icon(S.eraser.mode === 'partial' ? 'eraserp' : 'eraser')}<span class="caret"></span></button>` +
    '<div class="sep"></div>' +
    (() => {   // extra tools: fold away to one button (the one you used last) + an arrow to open them all
      const all = [
        ['sym', `<button class="tool${t === 'sym' ? ' on' : ''}" data-act="phys" title="Shapes & physics library (K)">${icon('atom')}</button>`, t === 'sym'],
        ['text', b('text', 'text', 'Text (T)'), t === 'text'],
        ['cover', b('cover', 'cover', 'Cover box (J): hide an answer under a box in the page colour. Tap a box to reveal it, tap again to hide'), t === 'cover'],
        ['guide', `<button class="tool${S.guide ? ' on' : ''}" data-act="guide" title="Ruler & protractor (G)">${icon('ruler')}<span class="caret"></span></button>`, !!S.guide],
        ['timer', `<button class="tool${typeof timerEl !== 'undefined' && !timerEl.hidden ? ' on' : ''}" data-act="timer" title="Class timer">${icon('timer')}</button>`, typeof timerEl !== 'undefined' && !timerEl.hidden],
        ['calc', `<button class="tool${typeof calcEl !== 'undefined' && !calcEl.hidden ? ' on' : ''}" data-act="calc" title="Scientific calculator (C)">${icon('calc')}</button>`, typeof calcEl !== 'undefined' && !calcEl.hidden]];
      const open = !!S.tlOpen, shown = open ? all : (all.filter(x => x[2]).length ? all.filter(x => x[2]) : [all.find(x => x[0] === S.tlLast) || all[1]]);
      return shown.map(x => x[1]).join('') + `<button class="qs-tog" data-act="tltog" title="${open ? 'Fold the extra tools' : 'More tools: text, cover box, ruler, timer, calculator, physics'}">${icon(open ? 'left' : 'right')}</button>`;
    })() +
    '<div class="sep"></div>' +
    `<button class="tool" data-act="undo" title="Undo (Cmd+Z)">${icon('undo')}</button><button class="tool" data-act="redo" title="Redo (Cmd+Shift+Z)">${icon('redo')}</button>` +
    `<button class="tool lockbtn${S.dockLocked ? ' on' : ''}" data-act="lock" title="${S.dockLocked ? 'Dock locked: always visible. Hold a pen or colour for a moment, then drag to rearrange. Click to unlock' : 'Dock unlocked: drag pens/colours straight away; hides in full screen. Click to lock'}">${icon(S.dockLocked ? 'lock' : 'unlock')}</button>`;
  MAG.centres = null; MAG.els = null; fitDock(); dock.classList.toggle('locked', S.dockLocked); document.body.classList.toggle('dock-free', !S.dockLocked && !TOUCH_SCREEN()); document.body.classList.toggle('touchy', TOUCH_SCREEN());   /* touch screens (smartboards) can't hover to reveal a hidden dock, so it stays visible */
  stage.className = 't-' + t; updateCursor(); requestAnimationFrame(fitDockGap);
}
/* macOS-style magnification: icons near the pointer grow and push their neighbours apart */
// like the macOS dock: shrink the whole dock to fit the window instead of scrolling (touch screens keep scrolling)
let fitDockKey = '';
function fitDock() {
  if (dockPlaced()) return placeDock();
  // same toolbar contents and window size as last time: the fit is already right (measuring forces a slow re-layout)
  const key = innerWidth + 'x' + innerHeight + ':' + dock.childElementCount + ':' + dock.textContent.length + ':' + document.body.classList.contains('cpanel-open');
  if (key === fitDockKey && dock.style.maxWidth !== '') return; fitDockKey = key;
  dock.style.transform = ''; dock.style.maxWidth = ''; dock.classList.remove('fit');
  if (matchMedia('(pointer: coarse)').matches) {   // tablets / boards: no shrinking, but magnify under a hovering pen when the dock fits
    dock.style.maxWidth = 'none'; const w = dock.offsetWidth, k = Math.min(1, (innerWidth - 60) / w);
    if (k < 0.85) { dock.style.maxWidth = ''; return; }   // too narrow: keep the scrolling dock
    dock.classList.add('fit'); if (k < 1) dock.style.transform = `translateX(-50%) scale(${k})`;
    return;
  }
  dock.style.maxWidth = 'none';
  const avail = innerWidth - (document.body.classList.contains('cpanel-open') ? 330 : 0), w = dock.offsetWidth, k = Math.min(1, (avail - 120) / w);   // leave room for the zoom to spread icons
  if (k < 0.5) { dock.style.maxWidth = ''; return; }
  dock.classList.add('fit'); if (k < 1) dock.style.transform = `translateX(-50%) scale(${k})`;
}
window.addEventListener('resize', () => fitDock());
/* Android app: drag the toolbar by its grip to anywhere on screen; near the left or right edge it stands upright.
   The spot is kept per device (fractions of the screen, so rotating the tablet keeps it in the same place). */
const dockPlaced = () => !!(window.InkboardNative && LS.get('dockPos', null) && !document.body.classList.contains('newlook'));   // New look in the app: the toolbar sits under the top bar instead
function placeDock() {
  const pos = LS.get('dockPos', null); if (!pos) return;
  dock.classList.toggle('vert', !!pos.vert); dock.classList.add('placed'); dock.classList.remove('fit', 'mag');
  const z = LS.get('dockZoom', 1); dock.style.zoom = z;
  dock.style.transform = 'none'; dock.style.right = 'auto'; dock.style.bottom = 'auto';
  dock.style.maxWidth = pos.vert ? 'none' : `calc((100vw - 16px) / ${z})`; dock.style.maxHeight = pos.vert ? `calc((100vh - 70px) / ${z})` : '';
  const r = dock.getBoundingClientRect(), w = r.width, h = r.height;   // on-screen size (after the zoom)
  if (pos.edge === 'r') dock.style.left = (innerWidth - w - 6) / z + 'px';          // stuck to the right edge whatever its size
  else if (pos.edge === 'l') dock.style.left = 6 / z + 'px';
  else dock.style.left = clamp(pos.fx * innerWidth - w / 2, 6, innerWidth - w - 6) / z + 'px';
  dock.style.top = clamp(pos.fy * innerHeight - h / 2, 56, innerHeight - h - 6) / z + 'px';
}
function resetDock() { LS.set('dockPos', null); dock.classList.remove('vert', 'placed'); Object.assign(dock.style, { left: '', top: '', bottom: '', right: '', transform: '', maxWidth: '', maxHeight: '', zoom: LS.get('dockZoom', 1) }); fitDock(); toast('Toolbar back at the bottom', 1200); }
function setDockZoom(z) { LS.set('dockZoom', z); dock.style.zoom = z; dockPlaced() ? placeDock() : fitDock(); }
if (window.InkboardNative) dock.style.zoom = LS.get('dockZoom', 1);
if (LS.get('newLook', true)) document.body.classList.add('newlook');
if (LS.get('look', 'vivid') === 'vivid') document.body.classList.add('newlook', 'vivid');   // Vivid: the default look   // New look (beta): styling only, see styles.css 'New look'
dock.addEventListener('pointerdown', e => {
  const g = e.target.closest('.dock-grip'); if (!g) return;
  e.preventDefault(); e.stopPropagation(); dock.setPointerCapture(e.pointerId);
  const now = performance.now(); if (now - (dock._gt || 0) < 350) { dock._gt = 0; return resetDock(); } dock._gt = now;
  dockMagReset(); dock.classList.add('moving');
  // Smooth drag: measure once (and again only when it turns upright/flat), move by left/top once per frame, save on release.
  const z = LS.get('dockZoom', 1); let vert = dock.classList.contains('vert'), edge = '', W, H, gx, gy, px = e.clientX, py = e.clientY, raf = 0;
  const measure = () => { const dr = dock.getBoundingClientRect(), gr = dock.querySelector('.dock-grip').getBoundingClientRect(); W = dr.width; H = dr.height; gx = gr.left + gr.width / 2 - dr.left; gy = gr.top + gr.height / 2 - dr.top; };
  dock.classList.add('placed'); Object.assign(dock.style, { transform: 'none', right: 'auto', bottom: 'auto' }); measure();
  const place = () => {
    raf = 0; const ed = px < 90 ? 'l' : px > innerWidth - 90 ? 'r' : '', v = !!ed; edge = ed;
    if (v !== vert) { vert = v; dock.classList.toggle('vert', v); dock.style.maxWidth = v ? 'none' : `calc((100vw - 16px) / ${z})`; dock.style.maxHeight = v ? `calc((100vh - 70px) / ${z})` : ''; measure(); }
    dock.style.left = clamp(px - gx, 6, innerWidth - W - 6) / z + 'px'; dock.style.top = clamp(py - gy, 56, innerHeight - H - 6) / z + 'px';
  };
  const mv = ev => { px = ev.clientX; py = ev.clientY; if (!raf) raf = requestAnimationFrame(place); };
  const up = () => {
    dock.removeEventListener('pointermove', mv); dock.removeEventListener('pointerup', up); dock.removeEventListener('pointercancel', up);
    if (raf) { cancelAnimationFrame(raf); place(); } dock.classList.remove('moving');
    const L = clamp(px - gx, 6, innerWidth - W - 6), T = clamp(py - gy, 56, innerHeight - H - 6);
    LS.set('dockPos', { fx: (L + W / 2) / innerWidth, fy: (T + H / 2) / innerHeight, vert, edge }); placeDock();
  };
  dock.addEventListener('pointermove', mv); dock.addEventListener('pointerup', up); dock.addEventListener('pointercancel', up);
}, true);
function dockMagItems() { return [...dock.querySelectorAll(':scope > button, .sizes > .size')]; }
function dockMagReset() { if (!MAG.els) return; for (const el of MAG.els) { el.style.transform = ''; el.style.marginLeft = el.style.marginRight = ''; } MAG.els = null; MAG.centres = null; dock.classList.remove('mag'); }
let magRAF = 0, magX = 0;
dock.addEventListener('pointermove', e => {
  if (e.pointerType === 'touch' || dockDrag?.started || dockDrag?.lifted) return;
  magX = e.clientX; if (!magRAF) magRAF = requestAnimationFrame(() => { magRAF = 0; dockMagnify(magX); });
});
function dockMagnify(x) {
  if (!LS.get('dockMag', false)) return;   // off unless switched on in Settings: growing icons re-lay out the whole toolbar on every mouse move (felt laggy)
  if (dock.classList.contains('vert') || (window.InkboardNative && document.body.classList.contains('newlook'))) return;   // no growing pens in the app's top toolbar: they'd stick out of it
  if (!MAG.centres) {
    dockMagReset(); MAG.els = dockMagItems();
    if (!dock.classList.contains('fit')) { MAG.els = null; return; }     // dock is scrolling (touch / tiny screen): no zoom
    MAG.centres = MAG.els.map(el => { const r = el.getBoundingClientRect(); return r.left + r.width / 2; });
    MAG.w = MAG.els.map(el => el.offsetWidth); dock.classList.add('mag');
  }
  const R = 130;
  MAG.els.forEach((el, i) => {
    const k = Math.max(0, 1 - Math.abs(x - MAG.centres[i]) / R), sm = k * k * (3 - 2 * k), s = 1 + 0.6 * sm;
    el.style.transform = s > 1.001 ? `translateY(${-(s - 1) * 16}px) scale(${s})` : '';
    const m = (s - 1) * MAG.w[i] / 2 + 'px'; el.style.marginLeft = el.style.marginRight = s > 1.001 ? m : '';
  });
}
dock.addEventListener('pointerleave', () => { cancelAnimationFrame(magRAF); magRAF = 0; dockMagReset(); });
/* drag pens and colour swatches to rearrange them */
let dockDrag = null, suppressDockClick = false;
// Unlocked dock: just drag. Locked dock: press and hold a pen or colour for a moment, then drag it.
dock.addEventListener('pointerdown', e => {
  const el = e.target.closest('[data-preset], .sw[data-color]'); if (!el || (e.button !== 0 && e.pointerType === 'mouse')) return;
  const d = dockDrag = { el, kind: el.dataset.preset ? 'preset' : 'color', id: el.dataset.preset || el.dataset.color, sx: e.clientX, sy: e.clientY, pid: e.pointerId, started: false, idx: null, armed: !S.dockLocked };
  if (!d.armed) d.t = setTimeout(() => { if (dockDrag !== d) return; d.armed = true; d.lifted = true; dockMagReset(); el.classList.add('lifted'); navigator.vibrate?.(12); }, 380);
});
window.addEventListener('pointermove', e => {
  const d = dockDrag; if (!d || e.pointerId !== d.pid) return;
  if (!d.started) {
    if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 8) return;
    if (!d.armed) { clearTimeout(d.t); dockDrag = null; return; }       // locked and moved before the hold: not a drag
    dockMagReset(); d.started = true; d.ghost = d.el.cloneNode(true); d.ghost.classList.add('dock-ghost'); d.ghost.style.transform = ''; d.ghost.style.margin = '0'; document.body.appendChild(d.ghost); d.el.classList.add('dragging');
  }
  d.ghost.style.left = e.clientX - d.el.offsetWidth / 2 + 'px'; d.ghost.style.top = e.clientY - d.el.offsetHeight / 2 + 'px';
  const items = [...dock.querySelectorAll(d.kind === 'preset' ? '[data-preset]' : '.sw[data-color]')];
  let idx = items.length; for (let i = 0; i < items.length; i++) { const r = items[i].getBoundingClientRect(); if (e.clientX < r.left + r.width / 2) { idx = i; break; } }
  d.idx = idx; items.forEach((it, i) => { it.classList.toggle('drop-before', i === idx); it.classList.toggle('drop-after', idx === items.length && i === items.length - 1); });
});
window.addEventListener('pointerup', e => {
  const d = dockDrag; if (!d || e.pointerId !== d.pid) return; dockDrag = null; clearTimeout(d.t);
  if (!d.started) { if (d.lifted) { d.el.classList.remove('lifted'); suppressDockClick = true; setTimeout(() => { suppressDockClick = false; }, 0); toast('Now drag it to a new spot', 1200); } return; }
  d.ghost.remove(); suppressDockClick = true; setTimeout(() => { suppressDockClick = false; }, 0);
  const list = d.kind === 'preset' ? S.presets : S.quick, from = list.findIndex(x => (d.kind === 'preset' ? x.id : x) === d.id);
  if (from >= 0 && d.idx != null) { const [m] = list.splice(from, 1); list.splice(d.idx > from ? d.idx - 1 : d.idx, 0, m); savePrefs(); toast('New order saved', 900); }
  renderDock();
});
dock.addEventListener('click', e => {
  if (suppressDockClick) return;
  const el = e.target.closest('button'); if (!el) return;
  { const k = { phys: 'sym', guide: 'guide', timer: 'timer', calc: 'calc' }[el.dataset.act] || (['text', 'cover'].includes(el.dataset.tool) ? el.dataset.tool : null); if (k) { S.tlLast = k; LS.set('tlLast', k); } }
  if (el.dataset.er) { if (S.tool === 'eraser') return openToolPopover('eraser', el); return setTool('eraser'); }
  if (el.dataset.tool) {
    const tl = el.dataset.tool;
    if (S.tool === tl && ['eraser', 'shape', 'text', 'laser', 'select'].includes(tl)) return openToolPopover(tl, el);
    setTool(tl);
  } else if (el.dataset.preset) {
    const pp = S.presets.find(p => p.id === el.dataset.preset);
    if (pp?.kind === 'laser' && S.tool === 'laser') return openToolPopover('laser', el);
    if (S.tool === 'ink' && S.activePreset === el.dataset.preset) return openPenPopover(el);
    selectPreset(el.dataset.preset);
  } else if (el.dataset.qsym) { const k = el.dataset.qsym;
    if (el.classList.contains('on')) return openSymPopover(el);
    S.sym.kind = k; S.sym.color = penColor(); if (!S.sym.qsSized) S.sym.size = Math.max(2, (S.presets.find(p => p.id === S.lastPen)?.size || 2) * 1.15);
    savePrefs(); setTool('sym');
  } else if (el.dataset.qs) { if (el.classList.contains('on') && !S.shape.fill) return openToolPopover('shape', el); quickShape(el.dataset.qs); }   // on a filled rectangle, tapping the rectangle gives a plain one
  else if (el.dataset.color) applyColor(el.dataset.color);
  else if (el.dataset.size) applySize(+el.dataset.size);
  else if (el.dataset.act === 'colors') openColorPopover(el);
  else if (el.dataset.act === 'addpen' && !S.presets.some(p => p.kind === 'laser') && !el.dataset.menuDone) {   // laser pointer was removed: offer it back
    return menu(el, [
      { label: 'New pen (copy of this one)', icon: 'pen', run: () => { el.dataset.menuDone = 1; el.click(); delete el.dataset.menuDone; } },
      { label: 'Laser pointer', icon: 'laser', run: () => { const p = { id: 'l' + uid().slice(0, 5), kind: 'laser', style: 'laser', color: '#ff2d2d', size: 1, opacity: 1, pressure: false }; S.presets.push(p); savePrefs(); renderDock(); toast('Laser pointer is back on the toolbar', 2500); } },
    ]);
  }
  else if (el.dataset.act === 'addpen') { const p = { ...activePreset(), id: uid() }; S.presets.push(p); S.activePreset = p.id; S.tool = 'ink'; savePrefs(); renderDock(); openPenPopover(dock.querySelector(`[data-preset="${p.id}"]`)); toast('New pen added'); }
  else if (el.dataset.act === 'guide') openGuideMenu(el);
  else if (el.dataset.act === 'phys') toggleLib();
  else if (el.dataset.act === 'timer') toggleTimer();
  else if (el.dataset.act === 'calc') toggleCalc();
  else if (el.dataset.act === 'qsfill') {
    const wasShape = S.tool === 'shape';
    if (!wasShape) { quickShape.keepFill = true; quickShape(['rect', 'ellipse', 'triangle', 'diamond'].includes(S.qsLast) ? S.qsLast : 'rect'); quickShape.keepFill = false; }   // nothing chosen yet: a filled rectangle
    if (S.shape.fill && wasShape) return openFillPopover(dock.querySelector('[data-act=qsfill]'));
    S.shape.fill = true; savePrefs(); renderDock(); toast(wasShape ? 'Shapes: filled · tap again for fill colour & opacity' : 'Filled rectangle · tap again for fill colour & opacity', 1600);
  }
  else if (el.dataset.act === 'tltog') { S.tlOpen = !S.tlOpen; LS.set('tlOpen', S.tlOpen); renderDock(); }
  else if (el.dataset.act === 'qstog') { if (document.body.classList.contains('newlook') && window.InkboardNative) LS.set('qsOpenTop', !LS.get('qsOpenTop', false)); else { S.qsOpen = !S.qsOpen; LS.set('qsOpen', S.qsOpen); } renderDock(); }
  else if (el.dataset.act === 'lock') { S.dockLocked = !S.dockLocked; LS.set('dockLocked', S.dockLocked); renderDock(); toast(S.dockLocked ? 'Dock locked' : 'Dock unlocked: drag pens and colours to rearrange', 1600); }
  else if (el.dataset.act === 'undo') undo(); else if (el.dataset.act === 'redo') redo();
});
dock.addEventListener('dblclick', e => { const el = e.target.closest('[data-preset]'); if (el) openPenPopover(el); });
dock.addEventListener('contextmenu', e => { const el = e.target.closest('[data-preset]'); if (el) { e.preventDefault(); selectPreset(el.dataset.preset); openPenPopover(el); } });
/* ================= haptics (Android tablets such as the OnePlus Pad; does nothing on Mac/iPad) =================
   Web pages can only use the tablet's own vibration motor (navigator.vibrate). The motor inside the
   OnePlus Stylo 2 is driven by OnePlus's own apps and cannot be reached from a browser. */
const HAP = Object.assign({ level: 'light', feel: false }, LS.get('haptics', {}));
const CAN_VIBRATE = !!window.InkboardNative || typeof navigator.vibrate === 'function' && (/Android/i.test(navigator.userAgent) || navigator.userAgentData?.platform === 'Android' || (navigator.maxTouchPoints > 0 && !/Macintosh|Mac OS X|iPhone|iPad|Windows/i.test(navigator.userAgent)));
const HAP_P = { tick: [8], snap: [16], erase: [12, 45, 14], page: [10], select: [10], undo: [6], feel: [3] };
function haptic(kind) {
  if (!CAN_VIBRATE || HAP.level === 'off') return;
  const k = HAP.level === 'strong' ? 2 : 1, p = (HAP_P[kind] || [8]).map((v, i) => i % 2 ? v : v * k);
  if (window.InkboardNative) { try { window.InkboardNative.vibrate(p[0]); } catch {} return; }
  try { navigator.vibrate(p); } catch {}
}
function saveHaptics() { LS.set('haptics', HAP); }
// "paper feel": tiny ticks while the pen moves, spaced by distance on screen so fast strokes tick faster
let feelD = 0, feelT = 0;
function hapticFeel(ev, d) {
  if (!HAP.feel || !CAN_VIBRATE || HAP.level === 'off' || ev.pointerType !== 'pen') return;
  feelD += d; const now = performance.now();
  if (feelD > 18 && now - feelT > 40) { feelD = 0; feelT = now; const ms = HAP.level === 'strong' ? 6 : 3; try { window.InkboardNative ? window.InkboardNative.vibrate(ms) : navigator.vibrate(ms); } catch {} }
}
/* ---------- pen double tap → eraser: learn whatever signal the pen sends this browser ---------- */
const DTAP = { sig: LS.get('dtapSig', null), learning: false, prev: 'ink' };
function toggleEraserByPen() {
  if (S.tool === 'eraser') setTool(DTAP.prev && DTAP.prev !== 'eraser' ? DTAP.prev : 'ink'); else { DTAP.prev = S.tool; setTool('eraser'); }
  haptic('select'); toast(S.tool === 'eraser' ? 'Eraser' : 'Back to your pen', 700);
}
const dtapSigOf = e => e.type === 'keydown' ? 'key:' + (e.code || e.key || e.keyCode) : e.type === 'pointerdown' ? `btn:${e.pointerType}:${e.button}` : null;
function dtapListen(e) {
  if (e.type === 'pointerdown' && (e.button === 0 || e.pointerType !== 'pen')) return;   // ordinary writing is not a signal
  const sig = dtapSigOf(e); if (!sig) return;
  if (DTAP.learning) { e.preventDefault(); e.stopImmediatePropagation(); DTAP.learning = false; DTAP.sig = sig; LS.set('dtapSig', sig); toast('Got it: the pen\'s double tap now switches to the eraser and back', 3000); return; }
  if (DTAP.sig && sig === DTAP.sig) { e.preventDefault(); e.stopImmediatePropagation(); toggleEraserByPen(); }
}
window.__penDoubleTap = () => toggleEraserByPen();   // called by the Android app when OnePlus sends the pen's double tap
addEventListener('keydown', dtapListen, true); addEventListener('pointerdown', dtapListen, true);
function learnDoubleTap() {
  DTAP.learning = true; toast('Now double-tap the pen (within 8 seconds)…', 8000);
  setTimeout(() => { if (DTAP.learning) { DTAP.learning = false; toast('Nothing arrived from the pen: OnePlus only sends its double tap to approved apps, not to browsers.', 6000); } }, 8000);
}
function openSettings(anchor) {
  const hp = CAN_VIBRATE ? `<div class="lbl">Vibration</div>
      <div class="seg" data-hl>${[['off', 'Off'], ['light', 'Light'], ['strong', 'Strong']].map(([v, l]) => `<button data-v="${v}" class="${HAP.level === v ? 'on' : ''}">${l}</button>`).join('')}</div>
      <label class="toggle" style="margin:10px 2px 2px"><input type="checkbox" data-feel ${HAP.feel ? 'checked' : ''}> Paper feel: light ticks while writing</label>
      <div class="btnrow"><button class="pbtn" data-vtest>Test vibration</button></div>
      <div class="note" data-vnote>Short buzzes when a shape snaps, a scribble erases, the page turns or you switch tools.</div>`
    : `<div class="note">Vibration works on Android tablets such as the OnePlus Pad.</div>`;
  const acct = !CLOUD ? '' : CS.user
    ? `<div class="lbl">Sync across devices</div><label class="pp-switch"><span><b>Sync my notebooks</b><small>${esc(CS.user.email)} · same account on Mac and tablet</small></span><input type="checkbox" data-sync ${SYNC ? 'checked' : ''}><i></i></label>
       <div class="note" data-sst>${CS.syncStat ? (CS.syncStat.running ? `Syncing… ${CS.syncStat.done} of ${CS.syncStat.total || '?'}` : `Last sync: ${CS.syncStat.done} of ${CS.syncStat.total} notebooks${CS.syncStat.failed.length ? ` · couldn't sync ${CS.syncStat.failed.map(esc).join(', ')}` : ' · all good'}`) : ''}</div>
       <div class="menu" style="margin:4px -6px 0"><button data-syncnow>${icon('live')}Sync all notebooks now</button><button data-pw>${icon('share')}Password for other browsers…</button><button data-out>${icon('x')}Sign out</button></div>`
    : `<div class="lbl">Sync across devices</div><div class="menu" style="margin:0 -6px"><button data-in>${icon('share')}Sign in to sync…</button></div>`;
  setTimeout(async () => { const k = (await caches?.keys?.().catch(() => []) || []).find(x => /^inkboard-v/.test(x)); const el = $('#popover [data-ver]'); if (el && k) el.textContent = 'Inkboard ' + k.replace('inkboard-', '') + (window.InkboardNative ? ' · Android app ' + (window.InkboardNative.version?.() || '').replace('android-', 'build ') : window.InkboardDesktop ? ' · Windows app' : '') + (window.InkboardNative && !window.InkboardNative.openExternal ? ' (old: reinstall for Google sign-in)' : ''); }, 0);
  const dz = window.InkboardNative ? `<div class="lbl">Toolbar size</div><div class="seg" data-dz>${[[0.8, 'Small'], [1, 'Normal'], [1.2, 'Large']].map(([v, l]) => `<button data-v="${v}" class="${LS.get('dockZoom', 1) == v ? 'on' : ''}">${l}</button>`).join('')}</div><div class="note">Drag the toolbar by its grip to put it anywhere · double-tap the grip to put it back.</div>` : '';
  openPopover(anchor, `<h4>Settings <small data-ver style="float:right;font-weight:500;opacity:.55;font-size:11px"></small></h4>
    <div class="menu" style="margin:0 -6px 4px"><button data-side>${icon('sidebar')}Pages panel: ${LS.get('sideRight', false) ? 'right · move to left' : 'left · move to right'}</button><button data-tab>${icon('pen')}Pen & tablet settings…</button>
      <button data-dtap>${icon('eraser')}Pen double tap → eraser: ${DTAP.sig ? 'set · learn again' : 'learn…'}</button>${DTAP.sig ? `<button data-dtapx>${icon('x')}Forget pen double tap</button>` : ''}</div>
    <label class="toggle"><input type="checkbox" data-dockmag ${LS.get('dockMag', false) ? 'checked' : ''}> Grow toolbar icons under the mouse (uses more power)</label>
    <div class="lbl">Look</div><div class="seg" data-look><button data-v="0" class="${LS.get('look', 'vivid') !== 'vivid' && !LS.get('newLook', true) ? 'on' : ''}">Classic</button><button data-v="1" class="${LS.get('look', 'vivid') !== 'vivid' && LS.get('newLook', true) ? 'on' : ''}">Soft</button><button data-v="2" class="${LS.get('look', 'vivid') === 'vivid' ? 'on' : ''}">Vivid</button></div>
    ${dz}${acct}${hp}`, el => {
    el.querySelector('[data-dockmag]')?.addEventListener('change', e => { LS.set('dockMag', e.target.checked); dockMagReset(); });
    el.querySelectorAll('[data-look] button').forEach(b => b.onclick = () => { el.querySelectorAll('[data-look] button').forEach(x => x.classList.toggle('on', x === b)); const v = b.dataset.v; LS.set('look', v === '2' ? 'vivid' : 'plain'); LS.set('newLook', v !== '0'); document.body.classList.toggle('newlook', v !== '0'); document.body.classList.toggle('vivid', v === '2'); renderDock(); dock.classList.remove('vert', 'placed'); Object.assign(dock.style, { left: '', top: '', right: '', bottom: '', transform: '', maxWidth: '', maxHeight: '' }); fitDock(); setTimeout(fitPage, 60); });
    el.querySelectorAll('[data-dz] button').forEach(b => b.onclick = () => { el.querySelectorAll('[data-dz] button').forEach(x => x.classList.toggle('on', x === b)); setDockZoom(+b.dataset.v); });
    el.querySelector('[data-in]')?.addEventListener('click', () => { closePopover(); openAccount(); });
    el.querySelector('[data-out]')?.addEventListener('click', async () => { closePopover(); await CLOUD.signOut(); toast('Signed out', 1200); });
    el.querySelector('[data-syncnow]')?.addEventListener('click', () => { closePopover(); syncAll(true); });
    el.querySelector('[data-pw]')?.addEventListener('click', () => { closePopover(); openPasswordDialog(); });
    el.querySelector('[data-sync]')?.addEventListener('change', e => { SYNC = e.target.checked; LS.set('sync', SYNC); watchMineList(); if (SYNC) { watchOwn(S.nb); cloudSoon(true); syncAll(); toast('Syncing your notebooks', 1500); } else { watchOwn(null); toast('Sync off: notebooks stay on this device', 2000); } });
    el.querySelector('[data-tab]').onclick = () => { closePopover(); openTablet(); };
    el.querySelector('[data-side]')?.addEventListener('click', () => { closePopover(); swapSidebar(); });
    el.querySelector('[data-dtap]').onclick = () => { closePopover(); learnDoubleTap(); };
    el.querySelector('[data-dtapx]')?.addEventListener('click', () => { DTAP.sig = null; LS.set('dtapSig', null); closePopover(); toast('Forgotten', 1000); });
    el.querySelectorAll('[data-hl] button').forEach(b => b.onclick = () => { HAP.level = b.dataset.v; saveHaptics(); el.querySelectorAll('[data-hl] button').forEach(x => x.classList.toggle('on', x === b)); haptic('snap'); });
    const f = el.querySelector('[data-feel]'); if (f) f.onchange = () => { HAP.feel = f.checked; saveHaptics(); };
    el.querySelector('[data-vtest]')?.addEventListener('click', () => {
      let ok = false; try { ok = window.InkboardNative ? window.InkboardNative.vibrate(80) : navigator.vibrate([60, 80, 60]); } catch {}
      el.querySelector('[data-vnote]').innerHTML = ok
        ? 'Sent a buzz. Felt nothing? Turn on <b>Settings → Sound &amp; vibration → Touch feedback / Haptics</b> on the tablet, and check it isn\'t on silent or Do Not Disturb. Some tablets have no vibration motor in the body at all.'
        : 'This browser refused to vibrate. Use <b>Google Chrome</b> (not Samsung/OnePlus browser), and tap the page once first.';
    });
  });
}
/* ---------- shape fill: page colour (default), pen colour or any colour, with opacity ---------- */
function pageColorOf(page) { return page.kind === 'pdf' ? '#ffffff' : pageBg(page).color; }
function fillColorFor(page) { const m = S.shape.fm || 'page'; return m === 'pen' ? S.shape.color : m === 'custom' ? (S.shape.fcc || '#ffffff') : pageColorOf(page); }
const FILL_SW = ['#ffffff', '#fff3b0', '#ffd6e0', '#d6f5e3', '#d8e8ff', '#e8ddff', '#eeeeee', '#222222'];
function fillCtlHTML() {
  const m = S.shape.fm || 'page', fo = S.shape.fo ?? 1;
  return `<div class="pp-sec">Fill colour</div>
    <div class="seg" data-fm>${[['page', 'Page colour'], ['pen', 'Pen colour'], ['custom', 'Custom']].map(([v, l]) => `<button data-fmv="${v}" class="${m === v ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="fill-sw" ${m === 'custom' ? '' : 'hidden'}>${FILL_SW.map(c => `<button class="sw${(S.shape.fcc || '').toLowerCase() === c ? ' on' : ''}" data-fc="${c}" style="background:${c}"></button>`).join('')}<label class="sw custom" title="Any colour"><input type="color" data-fcc value="${S.shape.fcc || '#ffffff'}"></label></div>
    ${ppSlider('fo', 'Fill opacity', 0.05, 1, 0.05, fo, Math.round(fo * 100) + '%')}
    <label class="pp-switch" style="margin-top:8px"><span><b>Outline</b><small>Border line around filled shapes</small></span><input type="checkbox" data-outl ${S.shape.ns ? '' : 'checked'}><i></i></label>`;
}
function wireFillCtl(el, after) {
  el.querySelectorAll('[data-fmv]').forEach(b => b.onclick = () => {
    S.shape.fm = b.dataset.fmv; S.shape.fill = true;
    if (S.shape.fm === 'page') S.shape.fo = 1; else if (S.shape.fm === 'pen' && (S.shape.fo ?? 1) > 0.6) S.shape.fo = 0.25;
    const fo = el.querySelector('[data-k=fo]'); fo.value = S.shape.fo; fo.style.setProperty('--p', ((S.shape.fo - 0.05) / 0.95 * 100) + '%'); el.querySelector('[data-v=fo]').textContent = Math.round(S.shape.fo * 100) + '%';
    el.querySelectorAll('[data-fmv]').forEach(x => x.classList.toggle('on', x === b)); el.querySelector('.fill-sw').hidden = S.shape.fm !== 'custom'; savePrefs(); after?.();
    applyFillToSel({ fc: fillColorFor(curPage()), fo: S.shape.fo });
  });
  el.querySelectorAll('[data-fc]').forEach(b => b.onclick = () => { S.shape.fcc = b.dataset.fc; S.shape.fill = true; el.querySelectorAll('.fill-sw .sw').forEach(x => x.classList.toggle('on', x === b)); savePrefs(); after?.(); applyFillToSel({ fc: b.dataset.fc }); });
  const ol = el.querySelector('[data-outl]'); if (ol) ol.onchange = () => { S.shape.ns = !ol.checked; S.shape.fill = true; savePrefs(); after?.(); applyFillToSel({ ns: S.shape.ns ? 1 : undefined }); };
  const cc = el.querySelector('[data-fcc]'); if (cc) { cc.oninput = () => { S.shape.fcc = cc.value; S.shape.fill = true; savePrefs(); after?.(); }; cc.onchange = () => applyFillToSel({ fc: cc.value }); }
  el.querySelector('[data-k=fo]').oninput = e => { S.shape.fo = +e.target.value; e.target.style.setProperty('--p', ((S.shape.fo - 0.05) / 0.95 * 100) + '%'); el.querySelector('[data-v=fo]').textContent = Math.round(S.shape.fo * 100) + '%'; S.shape.fill = true; savePrefs(); after?.(); };
  el.querySelector('[data-k=fo]').onchange = () => applyFillToSel({ fo: S.shape.fo });
}
// while shapes are selected, the fill controls change them too
function applyFillToSel(patch) {
  if (!S.sel.size) return; const page = curPage(), before = page.items;
  const ok = i => S.sel.has(i.id) && i.t === 'shape' && !i.cover && !/line|arrow|axes|tick|cross/.test(i.kind), cov = i => S.sel.has(i.id) && i.cover;
  if (!before.some(ok) && !(patch.fc && before.some(cov))) return;
  page.items = before.map(i => ok(i) ? { ...i, fill: true, ...patch } : patch.fc && cov(i) ? { ...i, color: patch.fc } : i); commit(page, before); invalidate('ink');
}
function openFillPopover(anchor) {
  openPopover(anchor, `<div class="penpop">${ppHead('Shape fill')}${fillCtlHTML()}
    <div class="btnrow"><button class="pbtn" data-nofill>${icon('filloff')}No fill (outline only)</button></div></div>`, el => {
    wireFillCtl(el, () => { renderDock(); popAnchor = dock.querySelector('[data-act=qsfill]'); });
    el.querySelector('[data-nofill]').onclick = () => {
      if (S.sel.size) { applyFillToSel({ fill: false }); closePopover(); updateSelBar(); return; }
      S.shape.fill = false; savePrefs(); closePopover(); renderDock(); toast('Shapes: outline only', 1000);
    };
  });
}
// tap a cover box (with the cover tool or the hand) to reveal what is under it; tap again to hide it
function coverAt(page, x, y) { for (let i = page.items.length - 1; i >= 0; i--) { const o = page.items[i]; if (o.cover && x >= Math.min(o.x1, o.x2) && x <= Math.max(o.x1, o.x2) && y >= Math.min(o.y1, o.y2) && y <= Math.max(o.y1, o.y2)) return o; } return null; }
function toggleCoverAt(page, x, y) {
  const o = coverAt(page, x, y); if (!o) return false;
  const before = page.items; page.items = before.map(q => q === o ? { ...q, open: !q.open } : q); commit(page, before); invalidate('ink'); haptic('tick');
  return true;
}
function setTool(t) { queueMicrotask(renderTextBar);
  if (PHONE && t !== 'hand' && t !== 'laser') return;   // the phone is for viewing
  if (t !== S.tool) haptic('tick');
  if (S.editingText) finishText();
  if (t === 'textsel' && S.tool !== 'textsel') { const p = curPage(); toast(p && (p.kind === 'pdf' || p.ocr) ? 'Drag across the text to select it, or tap a word · then copy, highlight or underline' : 'Select text works on PDF pages. This page has none: use the Text tool (T) to edit typed text', 3200); }
  const same = t === S.tool && (t === 'ink' || t === 'laser');
  S.tool = t; if (t === 'textsel') loadChars(curPage()); else if (TS) { TS = null; hideTextBar(); invalidate('live'); }
  if (t !== 'select' && S.sel.size) { S.sel.clear(); updateSelBar(); }
  // switching between pens only moves the highlight: no rebuilding the whole toolbar (that made pen taps feel slow)
  if (same && dock.querySelector('[data-preset]')) { for (const b of dock.querySelectorAll('[data-preset]')) b.classList.toggle('on', b.dataset.preset === S.activePreset); updateCursor(); }
  else renderDock();
  invalidate('live');
  if (!lib.hidden) renderLib();
}
function selectPreset(id) {
  S.activePreset = id; const p = activePreset();
  if (p.kind === 'laser') { S.laserCfg.color = p.color; savePrefs(); return setTool('laser'); }
  if (p.kind === 'highlighter') S.lastHl = id; else S.lastPen = id;
  savePrefs(); setTool('ink');
}
function penColor() { return (S.presets.find(p => p.id === S.lastPen && p.kind === 'pen') || S.presets.find(p => p.kind === 'pen') || {}).color || '#111111'; }
function quickShape(q) {
  S.qsLast = q; LS.set('qsLast', q);
  if (!quickShape.keepFill) S.shape.fill = false;   // the plain shape buttons always draw outlines; the fill button is the way to fill
  const [kind, dash] = q === 'darrowd' ? ['arrow', true] : [q, false], pen = S.presets.find(p => p.id === S.lastPen && p.kind === 'pen');
  Object.assign(S.shape, { kind, dash, color: penColor(), size: Math.max(2, (pen?.size || 2) * 1.15) }); savePrefs(); setTool('shape');
}
function pushRecent(c) { c = c.toLowerCase(); if (PALETTE.includes(c) || S.quick.includes(c)) return; S.recent = [c, ...S.recent.filter(x => x !== c)].slice(0, 10); }
function applyColor(c) {
  if (S.sel.size) { recolorSel(c); return; }
  if (S.tool === 'sym') { S.sym.color = c; S.sym.nat = false; if (!lib.hidden) renderLib(); }
  else if (S.tool === 'shape') S.shape.color = c;
  else if (S.tool === 'text') S.text.color = c;
  else if (S.tool === 'laser') { S.laserCfg.color = c; const lp = activePreset(); if (lp?.kind === 'laser') lp.color = c; }
  else { if (S.tool !== 'ink') S.tool = 'ink'; activePreset().color = c; }
  pushRecent(c); savePrefs(); renderDock();
}
function applySize(v) {
  if (S.tool === 'sym') S.sym.size = v; else if (S.tool === 'shape') S.shape.size = v; else if (S.tool === 'text') S.text.fs = v; else if (S.tool === 'eraser') S.eraser.size = v;
  else { activePreset().size = v; }
  savePrefs(); renderDock(); invalidate('live');
}

/* ================= popovers ================= */
const pop = $('#popover');
let popAnchor = null;
function openPopover(anchor, html, mount, place = 'auto') {
  pop.innerHTML = html; pop.hidden = false; popAnchor = anchor; pop.classList.toggle('wide', html.includes('data-wide'));
  const r = anchor.getBoundingClientRect(), pr = pop.getBoundingClientRect();
  let left = clamp(r.left + r.width / 2 - pr.width / 2, 8, innerWidth - pr.width - 8);
  let top = (place === 'below' || r.top < innerHeight / 2) ? r.bottom + 8 : r.top - pr.height - 10;
  pop.style.left = left + 'px'; pop.style.top = clamp(top, 8, innerHeight - pr.height - 8) + 'px';
  mount && mount(pop);
  const fill = r => r.style.setProperty('--p', ((r.value - r.min) / ((r.max - r.min) || 1) * 100) + '%');
  pop.querySelectorAll('input[type=range]').forEach(r => { fill(r); r.addEventListener('input', () => fill(r)); });
}
function closePopover() { if (!pop.hidden) { pop.hidden = true; pop.innerHTML = ''; popAnchor = null; } }
document.addEventListener('pointerdown', e => { if (!pop.hidden && !pop.contains(e.target) && !(popAnchor && popAnchor.contains(e.target))) closePopover(); }, true);
const paletteHTML = cur => `<div class="palette">${PALETTE.map(c => `<button class="sw${cur && cur.toLowerCase() === c ? ' on' : ''}" data-c="${c}" style="background:${c}" title="${c}"></button>`).join('')}</div>` +
  `<div class="pal-row">${S.recent.length ? `<span class="pal-lab">Recent</span><div class="palette recent">${S.recent.slice(0, 7).map(c => `<button class="sw" data-c="${c}" style="background:${c}"></button>`).join('')}</div>` : '<span class="pal-lab">Custom colour</span><span style="flex:1"></span>'}
    <button class="sw drop" data-drop title="Pick a colour from the page (dropper)">${icon('drop')}</button><label class="sw custom" title="Pick any colour"><input type="color" data-custom value="${cur || '#000000'}"></label></div>`;
function openColorPopover(anchor) {
  openPopover(anchor, `<div class="penpop">${ppHead('Colour', currentColor())}${paletteHTML(currentColor())}</div>`, el => {
    el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { applyColor(b.dataset.c); closePopover(); });
    el.querySelector('[data-custom]').oninput = e => applyColor(e.target.value);
  });
}
// one size for many pens at once: tick the pens, pick a size, apply
function openBulkSize(anchor) {
  const list = S.presets.filter(p => p.kind !== 'laser');
  const sel = new Set(list.filter(p => p.kind === 'pen').map(p => p.id));
  let size = activePreset().kind === 'pen' ? activePreset().size : 4;
  const row = p => `<label class="bulkrow"><input type="checkbox" data-id="${p.id}" ${sel.has(p.id) ? 'checked' : ''}><i style="background:${p.color}${p.kind === 'highlighter' ? ';border-radius:3px;opacity:.7' : ''}"></i><span>${p.kind === 'highlighter' ? 'Highlighter' : (STYLES[p.style]?.label || 'Pen')}</span><b data-s="${p.id}">${p.size}</b></label>`;
  openPopover(anchor, `<div class="penpop">${ppHead('Pen sizes')}
    <div class="row"><div class="seg"><button data-q="pens">All pens</button><button data-q="hl">Highlighters</button><button data-q="all">Everything</button><button data-q="none">None</button></div></div>
    <div class="bulklist">${list.map(row).join('')}</div>
    <div class="row"><label>Size</label><input type="range" min="0.5" max="40" step="0.5" value="${size}" data-r><span class="val" data-v>${size}</span></div>
    <div class="btnrow"><button class="pbtn primary" data-go>Apply to ticked pens</button></div></div>`, el => {
    const sync = () => el.querySelectorAll('[data-id]').forEach(c => c.checked = sel.has(c.dataset.id));
    el.querySelectorAll('[data-id]').forEach(c => c.onchange = () => { c.checked ? sel.add(c.dataset.id) : sel.delete(c.dataset.id); });
    el.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { sel.clear(); list.forEach(p => { if (b.dataset.q === 'all' || (b.dataset.q === 'pens' && p.kind === 'pen') || (b.dataset.q === 'hl' && p.kind === 'highlighter')) sel.add(p.id); }); sync(); });
    el.querySelector('[data-r]').oninput = e => { size = +e.target.value; el.querySelector('[data-v]').textContent = size; };
    el.querySelector('[data-go]').onclick = () => {
      let n = 0; list.forEach(p => { if (sel.has(p.id)) { p.size = size; n++; const b = el.querySelector(`[data-s="${p.id}"]`); if (b) b.textContent = size; } });
      savePrefs(); renderDock(); updateCursor(); toast(n ? `Size ${size} set for ${n} pen${n > 1 ? 's' : ''}` : 'Tick at least one pen', 1500);
    };
  });
}
function openPenPopover(anchor) {
  const p = activePreset(), isHl = p.kind === 'highlighter';
  const styles = isHl ? '' : `<div class="pp-styles">${['ballpoint', 'fountain', 'brush', 'marker'].map(s => `<button data-style="${s}" class="${p.style === s ? 'on' : ''}"><canvas width="120" height="44"></canvas><span>${STYLES[s].label}</span></button>`).join('')}</div>`;
  const slider = (k, label, min, max, step, val, txt) => `<div class="pp-slider"><div class="pp-sl-top"><span>${label}</span><b data-v="${k}">${txt}</b></div><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${val}"></div>`;
  const sw = (k, label, sub, on) => `<label class="pp-switch"><span><b>${label}</b><small>${sub}</small></span><input type="checkbox" data-k="${k}" ${on ? 'checked' : ''}><i></i></label>`;
  openPopover(anchor, `<div class="penpop">
    <div class="pp-head"><span class="pp-dot" style="background:${p.color}"></span><b>${isHl ? 'Highlighter' : 'Pen'}</b>
      <div class="seg pp-kind"><button data-kind="pen" class="${!isHl ? 'on' : ''}">Pen</button><button data-kind="highlighter" class="${isHl ? 'on' : ''}">Highlighter</button></div></div>
    <div class="pp-prev"><canvas class="preview" width="600" height="128"></canvas></div>
    ${styles}
    ${slider('size', 'Thickness', isHl ? 6 : 0.5, isHl ? 90 : 40, 0.5, p.size, p.size)}
    ${slider('opacity', 'Opacity', 0.1, 1, 0.05, p.opacity, Math.round(p.opacity * 100) + '%')}
    ${isHl ? '' : `<div class="pp-slider" data-wrap="steady"><div class="pp-sl-top"><span>Steady hand <small style="opacity:.6">(this device)</small></span><b data-v="steady">${STEADY_L[S.tablet.steady ?? STEADY_DEF]}</b></div><input type="range" data-k="steady" min="0" max="3" step="1" value="${S.tablet.steady ?? STEADY_DEF}"></div>`}
    ${isHl ? sw('straight', 'Straight lines', 'Keeps highlights level', p.straight) : sw('pressure', 'Pen pressure', 'Lines get thicker as you press', p.pressure)}
    <div class="pp-sec">Colour</div>
    ${paletteHTML(p.color)}
    <div class="pp-foot">
      <button class="pp-ib" data-a="dup" title="Duplicate this pen">${icon('copy')}<span>Duplicate</span></button>
      <button class="pp-ib" data-a="bulk" title="Set one size for several pens">${icon('pen')}<span>All sizes</span></button>
      <button class="pp-ib" data-a="bar" title="Show pens as pencils or dots in the dock">${icon('grid')}<span>Dock style</span></button>
      <button class="pp-ib danger" data-a="del" title="Delete this pen">${icon('trash')}<span>Delete</span></button>
    </div></div>`, el => {
    el.querySelector('[data-a=bulk]').onclick = () => openBulkSize(anchor);
    const cv = el.querySelector('.preview');
    const prev = () => {
      const ctx = cv.getContext('2d'); ctx.setTransform(1, 0, 0, 1, 0, 0);
      const bgc = isDarkPage(curPage()) ? pageBg(curPage()).color : '#ffffff';
      ctx.fillStyle = bgc; ctx.fillRect(0, 0, 600, 128);
      if (p.kind === 'highlighter') { ctx.fillStyle = lum(bgc) < .45 ? '#ccc' : '#333'; ctx.font = '600 30px ' + FONT; ctx.fillText('Highlight this text', 140, 76); }
      const pts = []; for (let i = 0; i <= 80; i++) { const t = i / 80; pts.push([40 + t * 520, 64 + Math.sin(t * Math.PI * 2) * (isHl ? 6 : 30), p.pressure ? 0.25 + 0.7 * Math.sin(t * Math.PI) : 0.5]); }
      ctx.save(); ctx.scale(1.2, 1.2); ctx.translate(-50, -12);
      if (isHl) ctx.globalCompositeOperation = lum(bgc) < .45 ? 'screen' : 'multiply';
      drawOps(ctx, computeOps({ t: 'ink', pts, size: p.size * 1.6, color: p.color, opacity: p.opacity, style: p.style }));
      ctx.restore();
    };
    const fill = r => r.style.setProperty('--p', ((r.value - r.min) / (r.max - r.min) * 100) + '%');
    const samples = () => el.querySelectorAll('.pp-styles canvas').forEach(c => {
      const ctx = c.getContext('2d'), st = c.parentElement.dataset.style; ctx.clearRect(0, 0, 120, 44);
      const pts = []; for (let i = 0; i <= 30; i++) { const t = i / 30; pts.push([14 + t * 92, 22 + Math.sin(t * Math.PI * 2) * 9, 0.3 + 0.6 * Math.sin(t * Math.PI)]); }
      drawOps(ctx, computeOps({ t: 'ink', pts, size: 4.2, color: lum(p.color) > 0.85 ? '#8a86a0' : p.color, opacity: 1, style: st }));
    });
    prev(); samples(); el.querySelectorAll('input[type=range]').forEach(fill);
    const upd = () => { savePrefs(); renderDock(); prev(); samples(); el.querySelector('.pp-dot').style.background = p.color; const a = dock.querySelector(`[data-preset="${p.id}"]`); if (a) popAnchor = a; };
    el.querySelectorAll('input[type=range]').forEach(r => r.oninput = () => { fill(r); p[r.dataset.k] = +r.value; el.querySelector(`[data-v="${r.dataset.k}"]`).textContent = r.dataset.k === 'opacity' ? Math.round(r.value * 100) + '%' : r.value; upd(); });
    const sr = el.querySelector('[data-k=steady]'); if (sr) sr.oninput = () => { fill(sr); delete p.steady; S.tablet.steady = +sr.value; el.querySelector('[data-v=steady]').textContent = STEADY_L[+sr.value]; savePrefs(); };
    el.querySelector('[data-a=bar]').onclick = () => { S.penBar = S.penBar === 'dots' ? 'pens' : 'dots'; savePrefs(); renderDock(); closePopover(); };
    el.querySelector('[data-k=pressure]')?.addEventListener('change', e => { p.pressure = e.target.checked; upd(); });
    el.querySelector('[data-k=straight]')?.addEventListener('change', e => { p.straight = e.target.checked; upd(); });
    el.querySelectorAll('[data-style]').forEach(b => b.onclick = () => { p.style = b.dataset.style; el.querySelectorAll('[data-style]').forEach(x => x.classList.toggle('on', x === b)); upd(); });
    el.querySelectorAll('[data-kind]').forEach(b => b.onclick = () => {
      if (b.dataset.kind === p.kind) return;
      if (b.dataset.kind === 'highlighter') Object.assign(p, { kind: 'highlighter', style: 'highlighter', size: 24, opacity: 0.6, pressure: false });
      else Object.assign(p, { kind: 'pen', style: 'ballpoint', size: 3, opacity: 1, pressure: true });
      upd(); openPenPopover(popAnchor);
    });
    el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { p.color = b.dataset.c; el.querySelectorAll('.palette .sw').forEach(x => x.classList.toggle('on', x === b)); upd(); });
    el.querySelector('[data-custom]').oninput = e => { p.color = e.target.value; pushRecent(p.color); upd(); };
    el.querySelector('[data-a=dup]').onclick = () => { const n = { ...p, id: uid() }; S.presets.splice(S.presets.indexOf(p) + 1, 0, n); S.activePreset = n.id; savePrefs(); renderDock(); closePopover(); toast('Pen duplicated'); };
    el.querySelector('[data-a=del]').onclick = () => {
      if (S.presets.length <= 1) return toast('Keep at least one pen');
      const i = S.presets.indexOf(p); S.presets.splice(i, 1); S.activePreset = S.presets[Math.max(0, i - 1)].id; savePrefs(); renderDock(); closePopover();
    };
  });
}
/* popover building blocks (same look as the pen panel) */
const ppHead = (title, dot, extra = '') => `<div class="pp-head">${dot ? `<span class="pp-dot" style="background:${dot}"></span>` : ''}<b>${title}</b>${extra}</div>`;
const ppSlider = (k, label, min, max, step, val, txt) => `<div class="pp-slider" data-wrap="${k}"><div class="pp-sl-top"><span>${label}</span><b data-v="${k}">${txt}</b></div><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${val}"></div>`;
const ppSwitch = (k, label, sub, on, kbd) => `<label class="pp-switch"><span><b>${label}${kbd ? ` <kbd>${kbd}</kbd>` : ''}</b>${sub ? `<small>${sub}</small>` : ''}</span><input type="checkbox" data-k="${k}" ${on ? 'checked' : ''}><i></i></label>`;
const ppModes = (opts, cur) => `<div class="pp-modes" style="--n:${opts.length}">${opts.map(([v, l, ic]) => `<button data-m="${v}" class="${cur === v ? 'on' : ''}">${icon(ic)}<span>${l}</span></button>`).join('')}</div>`;
const ppPick = (el, sel, fn) => el.querySelectorAll(sel).forEach(b => b.onclick = () => { el.querySelectorAll(sel).forEach(x => x.classList.toggle('on', x === b)); fn(b); });
function openToolPopover(tool, anchor) {
  if (tool === 'select') {
    openPopover(anchor, `<div class="penpop">${ppHead('Select')}
      ${ppModes([['lasso', 'Lasso', 'lasso'], ['rect', 'Rectangle', 'selrect'], ['tap', 'Tap only', 'm_tap'], ['snip', 'Snip area', 'crop']], S.selMode)}
      <div class="pp-sec">Strokes partly inside the lasso</div>
      <div class="seg pp-part">${[['cut', 'Cut — take the part inside'], ['touch', 'Take whole stroke'], ['mostly', 'Only if mostly inside']].map(([v, l]) => `<button data-p="${v}" class="${S.selPart === v ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="pp-tips"><span><kbd>Shift</kbd> tap to add / remove</span><span><kbd>⟳</kbd> top handle rotates</span><span><kbd>↘</kbd> corner resizes</span><span><kbd>⌘A</kbd> select all</span></div></div>`, el => {
      ppPick(el, '[data-m]', b => { if (b.dataset.m === 'snip' && S.selMode !== 'snip') LS.set('selModePrev', S.selMode); S.selMode = b.dataset.m; LS.set('selMode', S.selMode); renderDock(); popAnchor = dock.querySelector('[data-tool=select]'); });
      ppPick(el, '[data-p]', b => { S.selPart = b.dataset.p; LS.set('selPart', S.selPart); });
    });
    return;
  }
  if (tool === 'shape') {
    openPopover(anchor, `<div class="penpop">${ppHead('Shapes & arrows', S.shape.color)}
      <div class="shapegrid">${SHAPES.map(k => `<button data-k="${k}" class="${S.shape.kind === k ? 'on' : ''}" title="${SHAPE_NAMES[k]}">${icon('s_' + k)}</button>`).join('')}</div>
      ${ppSlider('w', 'Line width', 1, 24, 0.5, S.shape.size, S.shape.size)}
      <div class="pp-chips"><label class="pp-chip"><input type="checkbox" data-k="dash" ${S.shape.dash ? 'checked' : ''}><span>┄ Dashed</span></label><label class="pp-chip"><input type="checkbox" data-k="fill" ${S.shape.fill ? 'checked' : ''}><span>■ Filled</span></label></div>
      <div data-forow ${S.shape.fill ? '' : 'hidden'}>${fillCtlHTML()}</div>
      <div class="pp-sec">Colour</div>
      ${paletteHTML(S.shape.color)}
      <div class="pp-tips"><span><kbd>Shift</kbd> perfect squares, circles, 15° angles</span><span><kbd>Space</kbd> move while drawing</span></div></div>`, el => {
      const back = () => { savePrefs(); renderDock(); popAnchor = dock.querySelector('[data-tool=shape]'); el.querySelector('.pp-dot').style.background = S.shape.color; };
      el.querySelectorAll('[data-k]').forEach(b => { if (b.tagName === 'BUTTON') b.onclick = () => { S.shape.kind = b.dataset.k; el.querySelectorAll('.shapegrid [data-k]').forEach(x => x.classList.toggle('on', x === b)); back(); }; });
      el.querySelector('[data-k=w]').oninput = e => { S.shape.size = +e.target.value; el.querySelector('[data-v=w]').textContent = e.target.value; back(); };
      el.querySelector('[data-k=dash]').onchange = e => { S.shape.dash = e.target.checked; savePrefs(); };
      el.querySelector('[data-k=fill]').onchange = e => { S.shape.fill = e.target.checked; el.querySelector('[data-forow]').hidden = !S.shape.fill; savePrefs(); };
      wireFillCtl(el.querySelector('[data-forow]'), () => renderDock());
      el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { S.shape.color = b.dataset.c; el.querySelectorAll('.palette .sw').forEach(x => x.classList.toggle('on', x === b)); back(); });
      el.querySelector('[data-custom]').oninput = e => { S.shape.color = e.target.value; back(); };
    });
  } else if (tool === 'eraser') {
    openPopover(anchor, `<div class="penpop">${ppHead('Eraser')}
      ${ppModes([['stroke', 'Whole stroke', 'eraser'], ['partial', 'Precise', 'eraserp'], ['hl', 'Highlights', 'm_hl']], S.eraser.mode)}
      <div class="pp-erow">${ppSlider('size', 'Size', 6, 120, 1, S.eraser.size, S.eraser.size)}<span class="pp-ering"><i style="width:${Math.min(44, S.eraser.size / 2.4)}px;height:${Math.min(44, S.eraser.size / 2.4)}px"></i></span></div>
      ${ppSwitch('boxes', 'Erase filled boxes too', 'Off: the eraser only removes writing on top of a box', !!S.eraser.boxes, '')}
      ${ppSwitch('scrib', 'Scribble to erase', 'Scribble over ink with a pen to remove it', S.tablet.scribble, 'W')}
      <div class="pp-tips"><span>The side button on your pen erases too.</span></div>
      <button class="pp-danger" data-clear>${icon('trash')}Clear this page</button></div>`, el => {
      ppPick(el, '[data-m]', b => { S.eraser.mode = b.dataset.m; savePrefs(); renderDock(); popAnchor = dock.querySelector('[data-tool=eraser]'); });
      el.querySelector('[data-k=size]').oninput = e => { S.eraser.size = +e.target.value; el.querySelector('[data-v=size]').textContent = e.target.value; const d = Math.min(44, S.eraser.size / 2.4) + 'px', r = el.querySelector('.pp-ering i'); r.style.width = r.style.height = d; savePrefs(); renderDock(); popAnchor = dock.querySelector('[data-tool=eraser]'); };
      el.querySelector('[data-clear]').onclick = () => { clearPage(); closePopover(); };
      el.querySelector('[data-k=scrib]').onchange = e => { S.tablet.scribble = e.target.checked; savePrefs(); };
      el.querySelector('[data-k=boxes]').onchange = e => { S.eraser.boxes = e.target.checked; savePrefs(); };
    });
  } else if (tool === 'laser') {
    const L = S.laserCfg;
    openPopover(anchor, `<div class="penpop">${ppHead('Laser pointer', L.color)}
      ${ppModes([['dot', 'Dot', 'm_dot'], ['trail', 'Trail', 'm_trail'], ['ink', 'Fading ink', 'm_ink'], ['spot', 'Spotlight', 'm_spot']], L.mode)}
      <div class="pp-mdesc"></div>
      <div class="pp-sec">Colour</div>
      <div class="pp-lasers">${LASER_COLORS.map(c => `<button class="lz${L.color === c ? ' on' : ''}" data-c="${c}" style="--c:${c}"></button>`).join('')}</div>
      ${ppSlider('size', 'Size', 0.6, 2.5, 0.1, L.size, L.size + '×')}
      ${ppSlider('fade', 'Ink fades after', 1, 10, 0.5, L.fade, L.fade + ' s')}</div>`, el => {
      const desc = { dot: 'A glowing pointer that follows your pen.', trail: 'A smooth comet tail follows the pointer.', ink: 'Write on the page; it fades away by itself.', spot: 'Dims the board except around your pen.' };
      const sync = () => { el.querySelector('.pp-mdesc').textContent = desc[L.mode]; el.querySelector('[data-wrap=fade]').classList.toggle('dim', L.mode !== 'ink'); };
      sync();
      ppPick(el, '[data-m]', b => { L.mode = b.dataset.m; S.laser = []; savePrefs(); invalidate('live'); sync(); });
      ppPick(el, '.lz', b => { L.color = b.dataset.c; el.querySelector('.pp-dot').style.background = L.color; const lp = S.presets.find(q => q.kind === 'laser'); if (lp) lp.color = L.color; savePrefs(); renderDock(); popAnchor = dock.querySelector('[data-preset].on') || popAnchor; });
      el.querySelector('[data-k=size]').oninput = e => { L.size = +e.target.value; el.querySelector('[data-v=size]').textContent = L.size + '×'; savePrefs(); };
      el.querySelector('[data-k=fade]').oninput = e => { L.fade = +e.target.value; el.querySelector('[data-v=fade]').textContent = L.fade + ' s'; savePrefs(); };
    });
  } else if (tool === 'text') {
    openPopover(anchor, `<div class="penpop">${ppHead('Text', S.text.color)}
      <div class="pp-textprev" style="color:${S.text.color}">Aa</div>
      ${ppSlider('fs', 'Size', 10, 160, 1, S.text.fs, S.text.fs)}
      <div class="pp-sec">Colour</div>
      ${paletteHTML(S.text.color)}</div>`, el => {
      const back = () => { savePrefs(); renderDock(); popAnchor = dock.querySelector('[data-tool=text]'); el.querySelector('.pp-dot').style.background = el.querySelector('.pp-textprev').style.color = S.text.color; el.querySelector('.pp-textprev').style.fontSize = Math.min(64, S.text.fs * 0.6 + 10) + 'px'; };
      el.querySelector('[data-k=fs]').oninput = e => { S.text.fs = +e.target.value; el.querySelector('[data-v=fs]').textContent = e.target.value; back(); };
      el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { S.text.color = b.dataset.c; el.querySelectorAll('.palette .sw').forEach(x => x.classList.toggle('on', x === b)); back(); });
      el.querySelector('[data-custom]').oninput = e => { S.text.color = e.target.value; back(); };
      back();
    });
  }
}
function menu(anchor, items, place, tiles) {
  if (tiles && document.body.classList.contains('newlook')) {   // New look: a sheet of tiles (Insert, Export)
    const groups = []; let g = []; for (const it of items) { if (it === '-') { if (g.length) groups.push(g); g = []; } else g.push(it); } if (g.length) groups.push(g);
    let i0 = 0; const idx = new Map(items.map((it, i) => [it, i]));
    return openPopover(anchor, `<div class="tiles-sheet"><h4>${esc(tiles)}</h4>${groups.map(gr => `<div class="tiles">${gr.map(it => `<button data-i="${idx.get(it)}" class="tile t-${it.tone || 'a'}${it.danger ? ' danger' : ''}"><i>${icon(it.icon || 'plus')}</i><b>${esc(it.label.replace(/…$/, ''))}</b>${it.sub ? `<small>${esc(it.sub)}</small>` : ''}${it.k ? `<span class="k">${it.k}</span>` : ''}</button>`).join('')}</div>`).join('')}</div>`,
      el => el.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { closePopover(); items[+b.dataset.i].run(); }), place);
  }
  openPopover(anchor, `<div class="menu">${items.map((it, i) => it === '-' ? '<hr>' : `<button data-i="${i}" class="${it.danger ? 'danger' : ''}">${it.icon ? icon(it.icon) : ''}${esc(it.label)}${it.k ? `<span class="k">${it.k}</span>` : ''}</button>`).join('')}</div>`,
    el => el.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { closePopover(); items[+b.dataset.i].run(); }), place);
}
function openPageMenu(anchor) {
  menu(anchor, [
    { label: 'New blank page after', icon: 'plus', k: 'B', run: () => addBlankPage() },
    { label: 'Duplicate page', icon: 'copy', run: duplicatePage },
    { label: curPage().mark ? 'Remove bookmark' : 'Bookmark page', icon: 'bookmark', k: 'M', run: toggleMark },
    { label: 'Extend page downward', icon: 'extend', run: extendPage },
    { label: 'Rotate page right', icon: 'rotate', run: () => rotatePage(1) },
    { label: 'Rotate page left', icon: 'rotate', run: () => rotatePage(-1) },
    ...(curPage().kind === 'pdf' ? [{ label: curPage().ocr ? 'Recognise text again (OCR)' : 'Recognise text (OCR)', icon: 'ocr', run: () => runOCR([curPage()]) }] : []),
    { label: 'Sync now / sync details', icon: 'refresh', run: () => syncReport() },
    { label: 'Find in notebook', icon: 'search', k: '⌘F', run: () => openFind() },
    { label: 'Contents (PDF outline)', icon: 'toc', run: () => openContents($('#pageMenu')) },
    { label: 'Move page up', icon: 'left', run: () => movePage(-1) },
    { label: 'Move page down', icon: 'right', run: () => movePage(1) },
    '-',
    { label: 'Clear annotations', icon: 'eraser', run: clearPage },
    { label: 'Delete page', icon: 'trash', danger: true, run: deletePage },
    { label: 'All pages (grid) · select many…', icon: 'grid', run: () => openPageGrid() },
  ], 'below');
}
$('#pageMenu').onclick = e => openPageMenu(e.currentTarget);
$('#btnInsert').onclick = e => menu(e.currentTarget, [
  { label: 'Blank page after this one…', icon: 'page', k: 'B', sub: 'Plain, lined or grid', tone: 'a', run: () => openAddPagePopover($('#addPage')) },
  { label: 'Table…', icon: 'table', sub: 'Rows and columns', tone: 'b', run: () => openTablePicker($('#btnInsert')) },
  { label: 'Sticky note', icon: 'pen', sub: 'Tap it to write; prints open in the PDF', tone: 'c', run: insertNote },
  { label: 'Class poll', icon: 'check', sub: 'Tap in answers, timer, reveal who was right', tone: 'a', run: () => openPoll() },
  { label: 'Poll dashboard', icon: 'grid', sub: 'Scores for every student across polls', tone: 'b', run: () => openDashboard() },
  { label: 'Shapes & physics library', icon: 'atom', k: 'K', sub: 'Circuits, optics, mechanics', tone: 'c', run: () => toggleLib(true) },
  { label: 'Image…', icon: 'image', k: '⌘V', sub: 'Photo or screenshot', tone: 'd', run: () => pickFile('#fileImg', f => insertImage(f)) },
  { label: 'PDF pages after this one…', icon: 'file', sub: 'Add slides into this notebook', tone: 'e', run: () => pickFile('#filePdf', f => importPdf(f, true)) },
  '-',
  { label: 'Open PDF as new notebook…', icon: 'file', sub: 'Starts a separate notebook', tone: 'f', run: () => pickFile('#filePdf', f => importPdf(f, false)) },
], 'below', 'Insert');
$('#btnExport').onclick = e => menu(e.currentTarget, [
  { label: 'Annotated PDF (all pages)', icon: 'file', sub: 'Every page with your ink', tone: 'e', run: () => exportPdf(false) },
  { label: 'Annotated PDF (only annotated pages)', icon: 'file', sub: 'Just the pages you wrote on', tone: 'a', run: () => exportPdf(true) },
  { label: 'Pages as PDF (choose range)…', icon: 'file', sub: 'Pick from and to', tone: 'b', run: exportRange },
  { label: 'This page as PNG', icon: 'image', sub: 'A picture of this page', tone: 'd', run: exportPng },
  '-',
  ...(S.nb && !S.nb.shared && SH.isOwner(CLOUD?.user) ? [{ label: 'Study Hub sync…', icon: 'upload', sub: 'Send to your Study Hub', tone: 'c', run: openShModal }, '-'] : []),
  { label: 'Backup notebook (.inkboard)', icon: 'save', sub: 'Everything, to restore later', tone: 'f', run: exportBackup },
  { label: 'Restore from backup…', icon: 'upload', sub: 'Open a .inkboard file', tone: 'f', run: () => pickFile('#fileBackup', importBackup) },
], 'below', 'Export');
$('#btnBg').onclick = e => openBgPopover(e.currentTarget);
function bgEditorHTML(bg) {
  const preset = BG_COLORS.some(([c]) => c === bg.color);
  return `<div class="lbl">Colour</div>
    <div class="bgsw">${BG_COLORS.map(([c, n]) => `<button data-c="${c}" title="${n}" style="background:${c}" class="${bg.color === c ? 'on' : ''}"></button>`).join('')}
      <label class="bgcustom${preset ? '' : ' on'}" title="Any colour"${preset ? '' : ` style="background:${bg.color}"`}><input type="color" data-custom value="${bg.color}"></label>
      <button class="bgdrop" data-drop title="Pick the colour from the page (dropper)">${icon('drop')}</button>${S.nb?.pages.some(p => p.kind === 'pdf') ? '<button class="bgpdf" data-pdfc title="Same colour as the PDF\'s background">PDF</button>' : ''}</div>
    <div class="lbl">Pattern</div>
    <div class="pat">${PATTERNS.map(([k, n]) => `<button data-p="${k}" class="${(bg.pattern || 'none') === k ? 'on' : ''}"><canvas width="160" height="100"></canvas><span>${n}</span></button>`).join('')}</div>
    <div class="row"><label>Spacing</label><div class="seg">${GAPS.map(([g, n]) => `<button data-g="${g}" class="${(bg.gap || 40) === g ? 'on' : ''}">${n}</button>`).join('')}</div></div>
    <div class="btnrow"><button class="pbtn" data-img>${icon('image')}${bg.image ? 'Change image' : 'Background image…'}</button>${bg.image ? '<button class="pbtn" data-noimg>Remove image</button>' : ''}</div>`;
}
function wireBgEditor(el, bg, onChange) {
  const previews = () => el.querySelectorAll('.pat button').forEach(b => {
    const c = b.querySelector('canvas').getContext('2d'), s = 160 / 420;
    c.setTransform(s, 0, 0, s, 0, 0); drawBoardBg(c, { w: 420, h: 262, bg: { ...bg, image: null, pattern: b.dataset.p } }, 1 / s);
  });
  const changed = () => { previews(); onChange(); };
  previews();
  el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { bg.color = b.dataset.c; el.querySelectorAll('.bgsw [data-c]').forEach(x => x.classList.toggle('on', x === b)); const cu = el.querySelector('.bgcustom'); cu.classList.remove('on'); cu.style.background = ''; changed(); });
  el.querySelector('[data-custom]').oninput = e => { bg.color = e.target.value; el.querySelectorAll('.bgsw [data-c]').forEach(x => x.classList.remove('on')); const cu = el.querySelector('.bgcustom'); cu.classList.add('on'); cu.style.background = bg.color; changed(); };
  el.querySelector('[data-pdfc]')?.addEventListener('click', async () => {
    const c = await pdfPaperColor(); if (!c) return toast('Could not read the PDF colour', 1500);
    const inp = el.querySelector('[data-custom]'); inp.value = c; inp.dispatchEvent(new Event('input', { bubbles: true }));
    toast('Matched the PDF page colour ' + c, 1400);
  });
  el.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { bg.pattern = b.dataset.p; el.querySelectorAll('[data-p]').forEach(x => x.classList.toggle('on', x === b)); changed(); });
  el.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { bg.gap = +b.dataset.g; el.querySelectorAll('[data-g]').forEach(x => x.classList.toggle('on', x === b)); changed(); });
  el.querySelector('[data-img]').onclick = () => pickFile('#fileImg', async f => { const key = uid(); await DB.put('blobs', f, key); bg.image = key; changed(); toast('Background image set'); });
  el.querySelector('[data-noimg]')?.addEventListener('click', () => { bg.image = null; changed(); });
}
// the PDF's own paper colour (the most common colour round the edge of the nearest PDF page), so added pages match exactly
async function pdfPaperColor() {
  const P = S.nb.pages; let i = S.pageIdx, best = -1;
  for (let d = 0; d < P.length && best < 0; d++) for (const k of [i - d, i + d]) if (P[k]?.kind === 'pdf') { best = k; break; }
  if (best < 0) return null;
  try {
    const cv = await renderPdfToCanvas(P[best], 0.25), ctx = cv.getContext('2d'), { width: w, height: h } = cv, cnt = new Map();
    const take = (x, y) => { const d = ctx.getImageData(x, y, 1, 1).data, k = '#' + [d[0], d[1], d[2]].map(v => v.toString(16).padStart(2, '0')).join(''); cnt.set(k, (cnt.get(k) || 0) + 1); };
    for (let x = 1; x < w - 1; x += 3) { take(x, 1); take(x, h - 2); } for (let y = 1; y < h - 1; y += 3) { take(1, y); take(w - 2, y); }
    return [...cnt].sort((a, b) => b[1] - a[1])[0][0];
  } catch { return null; }
}
// colour dropper: the popover steps aside, the next tap on the page reads the colour there and fills the colour box
function sampleStage(x, y) {
  for (const id of ['inkC', 'hlC', 'objC', 'bgC']) {
    const c = document.getElementById(id); if (!c || c.style.display === 'none') continue;
    const r = c.getBoundingClientRect(); if (x < r.left || y < r.top || x > r.right || y > r.bottom) continue;
    const d = c.getContext('2d').getImageData(Math.floor((x - r.left) * c.width / r.width), Math.floor((y - r.top) * c.height / r.height), 1, 1).data;
    if (d[3] > 140) return '#' + [d[0], d[1], d[2]].map(v => v.toString(16).padStart(2, '0')).join('');
  }
  return null;
}
document.addEventListener('click', e => {
  const b = e.target.closest?.('#popover [data-drop]'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  const pop = $('#popover'), inp = pop.querySelector('[data-custom]'); pop.style.visibility = 'hidden'; document.body.classList.add('dropping');
  toast('Tap anywhere on the page to pick that colour · Esc cancels', 4000);
  const done = hex => { removeEventListener('pointerdown', down, true); removeEventListener('keydown', esc, true); document.body.classList.remove('dropping'); pop.style.visibility = '';
    if (hex && inp) { inp.value = hex; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); toast('Picked ' + hex, 1000); } };
  const down = ev => { ev.preventDefault(); ev.stopImmediatePropagation(); done(sampleStage(ev.clientX, ev.clientY)); };
  const esc = ev => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopImmediatePropagation(); done(null); } };
  setTimeout(() => { addEventListener('pointerdown', down, true); addEventListener('keydown', esc, true); }, 0);
}, true);
function openBgPopover(anchor) {
  const p = curPage(), isPdf = p.kind === 'pdf';
  const bg = { gap: 40, ...(isPdf ? S.defaultBg : pageBg(p)) };
  let scope = isPdf ? 'all' : 'page';
  openPopover(anchor, `<h4 data-wide>Page style</h4>
    ${isPdf ? '<div class="note">This is a PDF page, which keeps its own look. Changes here style your blank pages and every new page you add.</div>' : ''}
    ${bgEditorHTML(bg)}
    <div class="row" style="margin-top:12px"><label>Apply to</label><div class="seg"><button data-s="page" class="${scope === 'page' ? 'on' : ''}" ${isPdf ? 'disabled style="opacity:.35"' : ''}>This page</button><button data-s="all" class="${scope === 'all' ? 'on' : ''}">All blank pages</button></div></div>
    <div class="row"><label class="toggle"><input type="checkbox" data-def checked> Also use for new pages</label></div>
    <div class="btnrow"><button class="pbtn primary" data-add>${icon('plus')}Add a page in this style</button></div>`, el => {
    const apply = () => {
      const targets = scope === 'all' ? S.nb.pages.filter(x => x.kind === 'blank') : [p];
      targets.forEach(t => { t.bg = { ...bg }; thumbDirty(t); });
      if (el.querySelector('[data-def]').checked) { S.defaultBg = { ...bg }; savePrefs(); }
      if (targets.length) { markSave(); invalidate('bg', 'ink'); }
    };
    wireBgEditor(el, bg, apply);
    el.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { if (b.disabled) return; scope = b.dataset.s; el.querySelectorAll('[data-s]').forEach(x => x.classList.toggle('on', x === b)); apply(); });
    el.querySelector('[data-def]').onchange = apply;
    el.querySelector('[data-add]').onclick = () => { S.defaultBg = { ...bg }; savePrefs(); closePopover(); addBlankPage(S.pageIdx, { bg: { ...bg } }); };
  }, 'below');
}
function openAddPagePopover(anchor) {
  const bg = { gap: 40, ...S.defaultBg }; let size = S.pageSize || 'wide';
  openPopover(anchor, `<h4 data-wide>New page</h4>
    <div class="row"><label>Size</label><div class="seg">${Object.entries(SIZES).map(([k, v]) => `<button data-z="${k}" class="${size === k ? 'on' : ''}">${v[2]}</button>`).join('')}</div></div>
    ${bgEditorHTML(bg)}
    <div class="row"><label>How many</label><input type="number" min="1" max="200" value="1" data-n style="width:70px"></div>
    <div class="btnrow"><button class="pbtn primary" data-add>${icon('plus')}Add page</button></div>
    <div class="note">Press B to add another page like this instantly.</div>`, el => {
    wireBgEditor(el, bg, () => {});
    el.querySelectorAll('[data-z]').forEach(b => b.onclick = () => { size = b.dataset.z; el.querySelectorAll('[data-z]').forEach(x => x.classList.toggle('on', x === b)); });
    const nIn = el.querySelector('[data-n]'), btn = el.querySelector('[data-add]');
    nIn.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') btn.click(); };
    nIn.oninput = () => { const n = clamp(Math.round(+nIn.value) || 1, 1, 200); btn.lastChild.textContent = n > 1 ? `Add ${n} pages` : 'Add page'; };
    btn.onclick = () => { S.defaultBg = { ...bg }; S.pageSize = size; savePrefs(); closePopover(); addBlankPage(S.pageIdx, { bg: { ...bg }, size, count: clamp(Math.round(+nIn.value) || 1, 1, 200) }); };
  }, 'below');
}
function pickFile(sel, cb) { const inp = $(sel); inp.value = ''; inp.onchange = () => { const f = inp.files[0]; if (f) cb(f); }; inp.click(); }

/* ================= import ================= */
async function importPdf(file, intoCurrent) {
  toast('Opening ' + file.name + '…', 8000);
  try {
    const buf = await file.arrayBuffer();
    const key = uid(); await DB.put('blobs', new Blob([buf], { type: 'application/pdf' }), key);
    const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buf.slice(0)), ...PDF_OPTS }).promise;
    const pg1 = await doc.getPage(1), vp = pg1.getViewport({ scale: 1 });
    const src = uid();
    const pages = Array.from({ length: doc.numPages }, (_, i) => ({ id: uid(), kind: 'pdf', src, idx: i, w: vp.width, h: vp.height, items: [] }));
    const name = file.name.replace(/\.pdf$/i, '');
    if (intoCurrent) {
      const before = S.nb.pages.slice();
      S.nb.sources[src] = { name, blob: key }; pdfDocs.set(src, Promise.resolve(doc));
      S.nb.pages.splice(S.pageIdx + 1, 0, ...pages); commitPages(before); buildThumbs(); gotoPage(S.pageIdx + 1);
    } else {
      const nb = newNotebook(name, pages); nb.sources[src] = { name, blob: key };
      await openNotebook(nb); pdfDocs.set(src, Promise.resolve(doc));
    }
    await saveNow();
    toast(`Loaded ${doc.numPages} page${doc.numPages > 1 ? 's' : ''}`);
    measurePages(src, doc);
  } catch (e) { console.error(e); toast('Could not open PDF: ' + e.message, 5000); }
}
async function measurePages(src, doc) {
  // correct sizes for PDFs with mixed page sizes, in the background
  let changed = false;
  for (const p of S.nb.pages) {
    if (p.src !== src) continue;
    const pg = await doc.getPage(p.idx + 1), vp = pg.getViewport({ scale: 1 });
    if (Math.abs(vp.width - p.w) > 0.5 || Math.abs(vp.height - p.h) > 0.5) { p.w = vp.width; p.h = vp.height; changed = true; }
    pg.cleanup();
  }
  if (changed) { buildThumbs(); fitPage(); markSave(); }
}
async function insertImage(file, at) {
  const key = uid(); await DB.put('blobs', file, key);
  const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
  imgCache.set(key, { img: im });
  const p = curPage(), s = Math.min(1, (p.w * 0.6) / im.width, (p.h * 0.6) / im.height), w = im.width * s, h = im.height * s;
  const cx = at ? at.x : p.w / 2, cy = at ? at.y : p.h / 2;
  const it = { id: uid(), t: 'img', key, x: cx - w / 2, y: cy - h / 2, w, h };
  const before = p.items; p.items = [...before, it]; commit(p, before);
  setTool('select'); S.sel = new Set([it.id]); updateSelBar(); invalidate('ink');
}
// drag & drop
let dragDepth = 0;
window.addEventListener('dragenter', e => { e.preventDefault(); dragDepth++; $('#dropHint').hidden = false; });
window.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; $('#dropHint').hidden = true; } });
window.addEventListener('dragover', e => e.preventDefault());
window.addEventListener('drop', async e => {
  e.preventDefault(); dragDepth = 0; $('#dropHint').hidden = true;
  const f = e.dataTransfer.files[0]; if (!f) return;
  if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) {
    const empty = S.nb.pages.length === 1 && !S.nb.pages[0].items.length && S.nb.pages[0].kind === 'blank';
    importPdf(f, empty ? false : confirm(`Add "${f.name}" after the current page?\n\nOK = add to this notebook · Cancel = open as a new notebook`));
  } else if (f.type.startsWith('image/')) { const P = evPt(e); insertImage(f, { x: P.x, y: P.y }); }
  else if (/\.inkboard$/i.test(f.name)) importBackup(f);
});
// Copy puts the items in Inkboard's own clipboard and a marker on the system clipboard. Cmd+V then pastes the items,
// unless something newer (e.g. a screenshot) was copied since — then that gets pasted instead.
let clip = [], clipTag = '', clipOk = false, pasteWait = 0, clipFrom = -1, clipPW = 0;
window.addEventListener('paste', e => {
  if (S.editingText || e.target.matches?.('input,textarea')) return;
  clearTimeout(pasteWait); pasteWait = 0;
  const f = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/')), txt = e.clipboardData?.getData('text/plain') || '';
  if (clip.length && (!clipOk || txt === clipTag || (!f && !txt))) { e.preventDefault(); pasteItems(); }
  else if (f) { e.preventDefault(); insertImage(f); }
  else if (clip.length) { e.preventDefault(); pasteItems(); }
});
function copySel(silent) {
  clip = selItems().map(it => ({ ...it })); if (!clip.length) return; clipFrom = S.pageIdx; clipPW = curPage().inf ? 0 : curPage().w; showPasteChip();
  clipTag = 'inkboard-items:' + uid(); clipOk = false; navigator.clipboard?.writeText(clipTag).then(() => { clipOk = true; }, () => { clipOk = false; });
  if (!silent) toast(`Copied ${clip.length} item${clip.length > 1 ? 's' : ''} · go to any page and tap Paste (or Cmd/Ctrl V)`, 2200);
}
// floating Paste button: shows while something is copied (for the tablet / smartboard, where there is no keyboard)
let pasteChip = null;
function showPasteChip() {
  if (!clip.length || PHONE) { pasteChip?.remove(); pasteChip = null; return; }
  if (!pasteChip) {
    pasteChip = document.createElement('div'); pasteChip.className = 'paste-chip';
    pasteChip.addEventListener('pointerdown', e => e.stopPropagation());
    pasteChip.onclick = e => { if (e.target.closest('[data-x]')) { clip = []; showPasteChip(); } else pasteItems(); };
    stage.appendChild(pasteChip);
  }
  pasteChip.innerHTML = `<button data-p>${icon('clip')}Paste ${clip.length > 1 ? clip.length + ' items' : ''}</button><button data-x title="Clear what you copied">✕</button>`;
}
function pasteItems(at) {
  if (!clip.length || !S.nb) return;
  const p = curPage(), before = p.items, nsel = new Set();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const it of clip) { const b = itemBBox(it); x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); }
  const bw = x1 - x0, bh = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  // keep the same size relative to the page (a board page is wider than a PDF page), and never bigger than the page
  let s = clipPW && !p.inf ? p.w / clipPW : 1;
  if (!p.inf) s = Math.min(s, (p.w * 0.92) / bw, (p.h * 0.92) / bh);
  // where: the given spot, else the pointer over the page, else (another page) the middle of the screen, else next to the original
  let H = at || S.hover;
  const onPage = q => q && (p.inf || (q.x >= 0 && q.y >= 0 && q.x <= p.w && q.y <= p.h));
  if (!onPage(H) && clipFrom !== S.pageIdx) { const r = stage.getBoundingClientRect(); H = { x: (r.width / 2 - S.view.x) / S.view.scale, y: (r.height / 2 - S.view.y) / S.view.scale }; }
  let nx = cx + 20, ny = cy + 20;
  if (onPage(H) && (at || Math.hypot(H.x - cx, H.y - cy) > 12 / S.view.scale)) { nx = H.x; ny = H.y; }
  if (!p.inf) {   // keep it fully on the page so every handle can still be reached
    const hw = bw * s / 2, hh = bh * s / 2;
    nx = Math.min(Math.max(nx, hw + 4), p.w - hw - 4); ny = Math.min(Math.max(ny, hh + 4), p.h - hh - 4);
  }
  clipFrom = S.pageIdx; if (!p.inf) clipPW = p.w;
  const f = (x, y) => [nx + (x - cx) * s, ny + (y - cy) * s];
  const copies = clip.map(it => { const c = transformItem(it, f, s); c.id = uid(); nsel.add(c.id); return c; });
  clip = copies.map(c => ({ ...c }));
  if (S.selMode === 'snip') { S.selMode = LS.get('selModePrev', 'lasso'); LS.set('selMode', S.selMode); }   // so the pasted snip can be moved / resized straight away
  p.items = [...before, ...copies]; commit(p, before); setTool('select'); S.sel = nsel; updateSelBar(); invalidate('ink');
  if (s < 0.98 || s > 1.02) toast(s < 1 ? 'Pasted smaller so it fits the page' : 'Pasted at the same size relative to this page', 1400);
}

/* ================= export ================= */
const NATIVE = window.InkboardNative || null;   // running inside the Inkboard Android app
function download(blob, name) {
  if (NATIVE?.saveFile) { const r = new FileReader(); r.onload = () => NATIVE.saveFile(name, blob.type || 'application/octet-stream', String(r.result).split(',')[1]); r.readAsDataURL(blob); return; } const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
const safeName = () => (S.nb.name || 'Inkboard').replace(/[\\/:*?"<>|]+/g, '-');
async function renderPageImage(p, scale) {
  const cv = document.createElement('canvas'); cv.width = Math.round(p.w * scale); cv.height = Math.round(p.h * scale);
  const ctx = cv.getContext('2d'); ctx.setTransform(scale, 0, 0, scale, 0, 0);
  if (p.kind === 'pdf') ctx.drawImage(await renderPdfToCanvas(p, scale), 0, 0, p.w, p.h); else drawBoardBg(ctx, p, 1 / scale);
  DARK = isDarkPage(p);
  paintItems(ctx, allItems(p), isDarkPage(p));
  return cv;
}
// Snip: drag a box over any part of a page (PDF, writing, pictures, everything) and it becomes a picture you can paste
// on this page or any other (Paste button / hold a finger / Cmd+V)
async function snipArea(x0, y0, x1, y1) {
  const p = curPage();
  if (!p.inf) { x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(p.w, x1); y1 = Math.min(p.h, y1); }
  const w = x1 - x0, h = y1 - y0; if (w < 6 / S.view.scale || h < 6 / S.view.scale) return toast('Drag a box over the part you want to snip', 1600);
  const k = Math.min(3, 2400 / Math.max(w, h)), cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
  const ctx = cv.getContext('2d'); ctx.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
  if (p.kind === 'pdf') { ctx.fillStyle = '#fff'; ctx.fillRect(x0, y0, w, h); ctx.drawImage(await renderPdfToCanvas(p, k), 0, 0, p.w, p.h); }
  else { ctx.fillStyle = pageBg(p).color; ctx.fillRect(x0, y0, w, h); drawBoardBg(ctx, p, 1 / k); }
  const dark = DARK; DARK = isDarkPage(p);
  paintItems(ctx, allItems(p), DARK);
  DARK = dark;
  const blob = await new Promise(res => cv.toBlob(res, 'image/png')); if (!blob) return toast('Could not snip this area');
  const key = uid(); await DB.put('blobs', blob, key);
  const im = await new Promise(res => { const i = new Image(); i.onload = () => res(i); i.src = URL.createObjectURL(blob); }); imgCache.set(key, { img: im });
  clip = [{ id: uid(), t: 'img', key, x: x0, y: y0, w, h }]; clipFrom = -1; clipPW = p.inf ? 0 : p.w; clipOk = false; showPasteChip();
  invalidate('live'); toast('Snipped · go to any page and tap Paste (or hold a finger where you want it)', 2400);
}
async function exportPng() {
  const p = curPage(), cv = await renderPageImage(p, Math.min(3, 4096 / Math.max(p.w, p.h)));
  cv.toBlob(b => download(b, `${safeName()} - page ${S.pageIdx + 1}.png`), 'image/png');
}
const PDF_MAP = { '−': '-', '–': '-', 'ν': 'v', 'λ': 'lambda', 'γ': 'gamma', 'α': 'alpha', 'β': 'beta', 'θ': 'theta', 'φ': 'phi', 'π': 'pi', 'Δ': 'D', 'μ': 'u', '∞': 'inf', '₀': '0', '₁': '1', '₂': '2', '₃': '3', 'ₘ': 'm', 'ₐ': 'a', 'ₓ': 'x', 'ᵢ': 'i', 'ₙ': 'n', 'ₚ': 'p', 'ₛ': 's', '⁻': '-', '⁺': '+', '⁴': '4', '\u0304': '', '⊙': 'o', '⊗': 'x' };
const pdfSafe = s => String(s).replace(/[^\x20-\x7E\xA0-\xFF]/g, ch => PDF_MAP[ch] ?? '');
async function exportPdf(onlyAnnotated, range, sink, opt = {}) {
  const quiet = !!sink || pdfQuiet, lite = !!opt.lite;
  let pages = S.nb.pages.filter((p, i) => (!onlyAnnotated || p.items.length) && (!range || (i >= range[0] && i <= range[1])));
  if (pages.some(p => p.inf)) {
    const mode = quiet ? 'one' : await askInfExport(); if (!mode) return;
    pages = pages.flatMap(p => p.inf ? infExportPages(p, mode) : [p]);
  }
  if (!pages.length) return quiet ? null : toast('No annotated pages yet');
  if (!quiet) toast('Building PDF…', 60000);
  try {
    const L = await import('./vendor/pdf-lib.esm.min.js');
    const { PDFDocument, rgb, StandardFonts, BlendMode, LineCapStyle } = L;
    const out = await PDFDocument.create();
    const srcDocs = {};
    const font = await out.embedFont(StandardFonts.Helvetica), fontB = await out.embedFont(StandardFonts.HelveticaBold);
    const col = h => { const [r, g, b] = hexToRgb(h); return rgb(r / 255, g / 255, b / 255); };
    const embedded = new Map(), tfonts = {};
    const embedImg = async key => {
      if (embedded.has(key)) return embedded.get(key);
      const blob = await DB.get('blobs', key); if (!blob) return null;
      let bytes = new Uint8Array(await blob.arrayBuffer()), img;
      if (lite && blob.size > 250e3) {
        const im = getImage(key) || await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = URL.createObjectURL(blob); });
        const f = Math.min(1, 1800 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * f); c.height = Math.round(im.naturalHeight * f);
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
        img = await out.embedJpg(await (await new Promise(r => c.toBlob(r, 'image/jpeg', 0.78))).arrayBuffer()); embedded.set(key, img); return img;
      }
      if (blob.type === 'image/png') img = await out.embedPng(bytes);
      else if (/jpe?g/.test(blob.type)) img = await out.embedJpg(bytes);
      else { const im = getImage(key) || await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = URL.createObjectURL(blob); }); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; c.getContext('2d').drawImage(im, 0, 0); img = await out.embedPng(await (await new Promise(r => c.toBlob(r, 'image/png'))).arrayBuffer()); }
      embedded.set(key, img); return img;
    };
    const copied = new Map(), want = {};   // copy each source PDF's pages in ONE batch: shared fonts and scans are then stored once, not once per page
    for (const p of pages) if (p.kind === 'pdf' && !p.rot) (want[p.src] ||= new Set()).add(p.idx);
    for (const [src, set] of Object.entries(want)) {
      const blob = await DB.get('blobs', S.nb.sources[src].blob); srcDocs[src] = await PDFDocument.load(await blob.arrayBuffer(), { ignoreEncryption: true });
      const idx = [...set], cp = await out.copyPages(srcDocs[src], idx); idx.forEach((k, j) => copied.set(src + '|' + k, cp[j]));
    }
    const toImg = async cv => lite ? out.embedJpg(await (await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.8))).arrayBuffer()) : out.embedPng(await (await new Promise(r => cv.toBlob(r, 'image/png'))).arrayBuffer());
    let n = 0;
    // Pages you added (blank / board pages, made at any size on any device) are scaled to the slides' width,
    // so in a PDF viewer they show as big as the slides instead of shrunk.
    let TW = 0; for (const p of pages) if (p.kind === 'pdf' && !p.rot) { const c0 = copied.get(p.src + '|' + p.idx); if (c0) { TW = c0.getCropBox().width; break; } }
    for (const p of pages) {
      let pg, ox = 0, oy = p.h, s = 1;
      const k = TW && p.kind !== 'pdf' ? TW / p.w : TW && p.rot ? TW / p.w : 1, PW = p.w * k, PH = p.h * k;
      if (k !== 1) { s = k; oy = PH; }
      if (p.kind === 'pdf' && p.rot) {          // a page you rotated: placed as a picture of the turned page
        pg = out.addPage([PW, PH]); const cv = await renderPdfToCanvas(p, lite ? 1.5 : 2);
        const png = await toImg(cv);
        pg.drawImage(png, { x: 0, y: 0, width: PW, height: PH });
      } else if (p.kind === 'pdf') {
        const k0 = p.src + '|' + p.idx; pg = copied.get(k0); if (!pg) [pg] = await out.copyPages(srcDocs[p.src], [p.idx]); else copied.delete(k0); out.addPage(pg);
        const cb = pg.getCropBox(); s = cb.width / p.w; ox = cb.x; oy = cb.y + cb.height;
      } else {
        pg = out.addPage([PW, PH]); const bg = pageBg(p);
        if (bg.image) await loadImage(bg.image);
        const kr = lite ? 1.5 : 2, cv = document.createElement('canvas'); cv.width = Math.round(p.w * kr); cv.height = Math.round(p.h * kr);
        const c2 = cv.getContext('2d'); c2.scale(kr, kr); drawBoardBg(c2, p, 1 / kr);
        const png = await toImg(cv);
        pg.drawImage(png, { x: 0, y: 0, width: PW, height: PH });
      }
      DARK = isDarkPage(p);
      const AI = allItems(p), late = lateHighlights(AI), order = [...AI.filter(i => i.t === 'img' && !late.has(i)), ...AI.filter(i => i.t !== 'img' && !i.hl && UNDER(i) && !late.has(i)), ...AI.filter(i => i.hl && !late.has(i)), ...AI.filter(i => (!i.hl && !UNDER(i)) || late.has(i))];
      const exportItem = async it => {
        if (it.t === 'img') { const im = await embedImg(it.key); if (im) pg.drawImage(im, { x: ox + it.x * s, y: oy - (it.y + it.h) * s, width: it.w * s, height: it.h * s }); return; }
        if (it.t === 'text') {
          const L = textLayout(it), fz = it.fs * s;
          for (let i = 0; i < L.lines.length; i++) {
            const parts = [];
            for (const f of L.lines[i].frags) {
              const fam = f.st.font === 'serif' ? 'TimesRoman' : f.st.font === 'mono' ? 'Courier' : 'Helvetica', nm = fam + (f.st.b ? 'Bold' : '') + (f.st.i ? (fam === 'TimesRoman' ? 'Italic' : 'Oblique') : '');
              const fnt = nm === 'Helvetica' ? font : (tfonts[nm] ||= await out.embedFont(StandardFonts[nm])), k = f.st.v ? 0.62 : 1, t = pdfSafe(f.text); let w = 0; try { w = fnt.widthOfTextAtSize(t, fz * k); } catch {}
              parts.push({ f, fnt, t, w, k });
            }
            const tot = parts.reduce((a, q) => a + q.w, 0), Y = oy - (it.y + i * it.fs * 1.25 + it.fs * 0.92) * s; let X = ox + it.x * s + (it.al === 'c' ? (L.w * s - tot) / 2 : it.al === 'r' ? L.w * s - tot : 0);
            for (const q of parts) {
              const color = col(fixC(q.f.st.color)), dy = q.f.st.v === 'sup' ? fz * 0.36 : q.f.st.v === 'sub' ? -fz * 0.14 : 0;
              try { pg.drawText(q.t, { x: X, y: Y + dy, size: fz * q.k, font: q.fnt, color }); if (q.f.st.u && q.w) pg.drawLine({ start: { x: X, y: Y - fz * 0.12 }, end: { x: X + q.w, y: Y - fz * 0.12 }, thickness: Math.max(0.5, fz * 0.06), color }); } catch (e) { console.warn('text', e); }
              X += q.w;
            }
          }
          return;
        }
        for (const op of (it.t === 'note' ? noteCardOps(it, p.w, p.h) : itemOps(it))) {
          if (op.text != null) {
            const t = pdfSafe(op.text), fz = op.fs * s, fnt = op.bold ? fontB : font; let tw = 0; try { tw = fnt.widthOfTextAtSize(t, fz); } catch {}
            const ax = op.align === 'left' ? 0 : op.align === 'right' ? tw : tw / 2;
            try { pg.drawText(t, { x: ox + op.x * s - ax, y: oy - (op.y + op.fs * 0.35) * s, size: fz, font: fnt, color: col(fixC(op.fill)), opacity: op.alpha ?? 1 }); } catch (e) { console.warn('text', e); }
            continue;
          }
          const o = { x: ox, y: oy, scale: s };
          if (it.hl) o.blendMode = isDarkPage(p) ? BlendMode.Screen : BlendMode.Multiply;
          if (op.fill) { o.color = col(op.raw || op.rawFill ? op.fill : fixC(op.fill)); o.opacity = op.fillAlpha ?? 1; }
          if (op.stroke) { o.borderColor = col(op.raw ? op.stroke : fixC(op.stroke)); o.borderWidth = op.width; o.borderOpacity = op.alpha ?? 1; o.borderLineCap = LineCapStyle.Round; if (op.dash) o.borderDashArray = op.dash; }
          pg.drawSvgPath(op.d, o);
        }
      };
      for (const it of order) {
        const R = usesRot(it);
        if (R) { const [cx, cy] = rotCentre(it), X = ox + cx * s, Y = oy - cy * s, f = -it.rot * Math.PI / 180, c = Math.cos(f), sn = Math.sin(f);
          pg.pushOperators(L.pushGraphicsState(), L.concatTransformationMatrix(c, sn, -sn, c, X - X * c + Y * sn, Y - X * sn - Y * c)); }
        await exportItem(it);
        if (R) pg.pushOperators(L.popGraphicsState());
      }
      if (++n % 25 === 0) { if (!quiet) toast(`Building PDF… ${n}/${pages.length}`, 60000); await new Promise(r => setTimeout(r)); }
    }
    const bytes = await out.save();
    const blob = new Blob([bytes], { type: 'application/pdf' }), name = `${safeName()} (annotated).pdf`;
    if (sink) return sink(blob, name);   // built for sync / viewing: never downloaded
    download(blob, name); toast('PDF exported');
  } catch (e) { console.error(e); if (!quiet) toast('Export failed: ' + e.message, 5000); if (sink) return null; }
}
const blobToDataURL = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });
/* ================= Study Hub sync (owner only) =================
   Each notebook maps to ONE Study Hub note through its permanent notebook id, so renaming never makes a duplicate.
   Sends the annotated PDF when the notebook changed AND it has been 2 hours since the last send (checked every 10 min while open),
   when the tab is hidden after 15+ minutes, or when you press "Sync now". */
let shBusy = false; const SH_GAP = 45 * 60e3, SH_HIDE = 2 * 60e3, SH_IDLE = 2 * 60e3;
// Building the PDF of a big notebook keeps the computer busy, so background uploads wait until nobody has touched the board for 2 minutes.
let lastTouch = Date.now(); for (const ev of ['pointerdown', 'keydown', 'wheel']) addEventListener(ev, () => { lastTouch = Date.now(); }, { capture: true, passive: true });
// why: 'manual' (button), 'leave' (switching notebook), 'open' / 'token' (catch up), 'hidden', 'timer'
async function shSync(why, nb = S.nb) { if (why === 'manual' && shBusy) return toast('Already sending to Study Hub — one moment', 2500);
  if (!nb || nb.shared || !nb.shub || !(nb.shub.on || why === 'manual') || shBusy || !SH.isOwner(CLOUD?.user)) return;
  const key = pdfKeyOf(nb), manual = why === 'manual';
  if (!manual) { if (key === nb.shub.key) return; const gap = why === 'timer' ? SH_GAP : why === 'hidden' ? SH_HIDE : 0; if (Date.now() - (nb.shub.at || 0) < gap) return;
    if ((why === 'timer' || why === 'open' || why === 'token') && Date.now() - lastTouch < SH_IDLE) return; }   // busy writing: try again later
  // The PDF itself goes to Ritvik's own Google Drive (no Study Hub storage used, no size limit); Study Hub keeps only the note entry.
  // Google gives a Drive key for about an hour; outside that hour a background sync waits and the Study Hub button lights up: one tap renews it.
  // With the always-on helper (a Google Apps Script in Ritvik's account) a fresh Drive key is fetched every time: no hourly expiry, no taps.
  const H = await shHelper(); let tok = H ? null : driveTokQuiet();
  if (!H && !tok && !manual) { shPending(true); return; }
  shBusy = true;
  try {
    if (H) tok = await helperTok(H);
    else if (!tok) tok = await driveTok();   // straight from the tap, so Google's window is allowed
    if (!(await reach('Study Hub', () => SH.session()))) { if (manual) toast('Sign in to Study Hub first', 4000); return; }
    if (manual) toast('Building PDF for Study Hub…', 60000); else if (why === 'leave') toast('Sending the last changes to Study Hub…', 15000);
    const hit = await makePdf(true); if (!hit || S.nb !== nb) { if (manual) toast('Study Hub sync stopped: the PDF could not be made (stay on this notebook and try again)', 6000); return; }
    if (manual) toast('Uploading to Google Drive…', 120000);
    const gd = await reach('Google Drive', () => shDriveUpload(nb, hit.file, tok, H ? 'h' : ''));
    await reach('Study Hub', () => SH.push(nb, hit.file, nb.shub.subject, nb.shub.share, nb.shub.link, gd));
    nb.shub.key = key; nb.shub.at = Date.now(); nb.shub.rename = false; nb.shub.err = ''; shPending(false); saveSoon(); if (manual || why === 'leave') toast('Sent to Study Hub', 2000);
  } catch (e) {
    console.warn('Study Hub sync', e); if (/401|invalid credentials/i.test(e?.message || '')) driveTokForget();
    const m = /popup|cancelled|closed/i.test(String(e?.code || e?.message)) ? 'Google sign-in was closed' : /has not been used|is disabled|accessNotConfigured/i.test(e?.message || '') ? 'Google Drive is not switched on for Inkboard yet (see setup)' : e?.message || String(e);
    nb.shub.err = m; saveSoon(); if (manual) toast('Study Hub sync failed: ' + m, 8000); else shPending(true);
  } finally { shBusy = false; }
}
const shPending = on => $('#btnStudyHub')?.classList.toggle('alert', !!on);
// one Drive file per notebook, in the folder "Inkboard notes (Study Hub)"; later syncs replace its contents, so the link never changes
async function shDriveUpload(nb, file, tok, mode = '') {
  if (CLOUD.kind === 'mock') return 'mock-' + nb.id;
  const gk = 'gd' + mode, fk = 'shFolder' + mode;   // helper uploads and sign-in uploads are different Google apps, so each keeps its own file ids
  let id = nb.shub[gk];
  if (id) { try { const f = await gapi(`files/${id}?fields=id,trashed`, {}, tok); if (f.trashed) id = null; } catch { id = null; } }
  let fid = LS.get(fk, '');
  if (!id && fid) { try { const f = await gapi(`files/${fid}?fields=id,trashed`, {}, tok); if (f.trashed) fid = ''; } catch { fid = ''; } }
  if (!id && !fid) { fid = (await gapi('files?fields=id', { method: 'POST', body: JSON.stringify({ name: 'Inkboard notes (Study Hub)', mimeType: 'application/vnd.google-apps.folder' }) }, tok)).id; LS.set(fk, fid); }
  const meta = id ? {} : { name: file.name, parents: [fid], description: 'Inkboard notebook, shown in Study Hub' };
  const init = await fetch(`https://www.googleapis.com/upload/drive/v3/files${id ? '/' + id : ''}?uploadType=resumable&fields=id`, { method: id ? 'PATCH' : 'POST',
    headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'application/pdf', 'X-Upload-Content-Length': String(file.size) }, body: JSON.stringify(meta) });
  if (!init.ok) { let m = init.status + ''; try { m = (await init.json()).error?.message || m; } catch {} throw new Error(m); }
  const url = init.headers.get('Location'); if (!url) throw new Error('Google Drive did not accept the upload');
  let f, tries = 0;
  for (;;) { try { f = await drivePut(url, file, () => {}); break; } catch (e) { if (++tries > 2) throw e; await new Promise(z => setTimeout(z, 2000 * tries)); } }
  if (!id) await gapi(`files/${f.id}/permissions?fields=id`, { method: 'POST', body: JSON.stringify({ role: 'reader', type: 'anyone', allowFileDiscovery: false }) }, tok);   // Study Hub (and friends you share with) can open it
  nb.shub[gk] = f.id; saveSoon(); return f.id;
}
// always-on helper: { url, key } kept in Study Hub (owner only), so it is set once for every device
let SHH; const HT = { tok: null, exp: 0 };
async function shHelper(fresh) {
  if (SHH !== undefined && !fresh) return SHH;
  SHH = LS.get('shHelper', null); try { const v = await SH.getCfg('inkboard-drive-helper'); if (v?.url) { SHH = v; LS.set('shHelper', v); } } catch {}
  return SHH;
}
// "Failed to fetch" says nothing: name the step that could not be reached, and try twice first
async function reach(what, fn) { for (let t = 0; ; t++) { try { return await fn(); } catch (e) { if (!(e instanceof TypeError) || !/fetch|network|load failed/i.test(e.message)) throw e; if (t >= 1) throw new Error(`couldn't reach ${what} (check the internet connection)`); await new Promise(z => setTimeout(z, 2500)); } } }
async function helperTok(H) {
  if (HT.tok && Date.now() < HT.exp) return HT.tok;
  const r = await reach('your Google helper script', () => fetch(H.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ k: H.key }) }));
  const j = await r.json().catch(() => ({})); if (!j.tok) throw new Error('Google helper: ' + (j.error || 'no answer (check its address and key)'));
  HT.tok = j.tok; HT.exp = Date.now() + 40 * 60e3; return HT.tok;
}
setInterval(() => shSync('timer'), 60e3);
// Warm up the Study Hub connection a few seconds after start (its library loads from the web), so the Study Hub box opens at once
setTimeout(() => { if (SH.isOwner(CLOUD?.user) || LS.get('shSignedIn', false)) SH.session().then(x => { LS.set('shSignedIn', !!x); if (x) SH.subjects().then(v => v?.length && LS.set('shSubs', v)).catch(() => {}); shHelper(true).catch(() => {}); }).catch(() => {}); }, 4000);   // checks every minute, but only sends when idle and the gap has passed
document.addEventListener('visibilitychange', () => { if (document.hidden) shSync('hidden'); });
$('#btnStudyHub').onclick = () => openShModal();
/* ---------- Speak to type: talk, and the words land in a text box (the one you're typing in, or a new one in the middle of the view) ---------- */
const DICT = { on: false, rec: null };
function dictInsert(txt) {
  txt = (txt || '').trim(); if (!txt) return;
  if (!S.editingText) { const v = S.view; startText((stage.clientWidth / 2 - v.x) / v.scale - 150, (stage.clientHeight / 3 - v.y) / v.scale); }
  const ta = S.editingText?.ta; if (!ta) return;
  ta.focus(); const sel = getSelection(); if (!ta.contains(sel.anchorNode)) { const r = document.createRange(); r.selectNodeContents(ta); r.collapse(false); sel.removeAllRanges(); sel.addRange(r); }
  const before = ta.textContent || ''; document.execCommand('insertText', false, (before && !/\s$/.test(before) ? ' ' : '') + txt);
}
function dictUI(on, live) {
  DICT.on = on; micBtn.classList.toggle('on', on);
  let cap = document.getElementById('dictCap');
  if (!on) { cap?.remove(); return; }
  if (!cap) { cap = document.createElement('div'); cap.id = 'dictCap'; cap.onclick = () => dictStop(); document.body.appendChild(cap); }
  cap.innerHTML = `<i></i><span>${esc(live || 'Listening… speak now')}</span><b>Tap to stop</b>`;
}
function dictStop() { try { DICT.rec?.stop(); } catch {} DICT.rec = null; dictUI(false); }
function dictate() {
  if (DICT.on) return dictStop();
  if (window.InkboardNative?.listen) {   // Android app: the phone's own voice typing screen
    window.__speech = t => { if (t == null) toast('Voice typing is not available on this tablet', 3000); else if (t) dictInsert(t); };
    if (!InkboardNative.listen('en-IN')) toast('Voice typing is not available here', 3000); return;
  }
  if (window.InkboardNative && !InkboardNative.listen) {   // old Android app: no voice bridge yet
    toast('Voice typing needs the newer Android app — downloading it now. Tap it to install; your notes stay.', 6000);
    try { InkboardNative.openExternal('https://github.com/ritvikbansal30/inkboard/releases/download/android-latest/Inkboard.apk'); } catch {}
    return;
  }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return toast(window.InkboardNative ? 'Update the Inkboard app to use voice typing' : 'Voice typing needs Chrome or Edge', 3500);
  const r = DICT.rec = new SR(); r.lang = LS.get('dictLang', 'en-IN'); r.continuous = true; r.interimResults = true;
  r.onresult = e => { let live = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const x = e.results[i]; if (x.isFinal) dictInsert(x[0].transcript); else live += x[0].transcript; } dictUI(true, live); };
  r.onerror = e => { if (e.error === 'not-allowed') toast('Allow the microphone for Inkboard to use voice typing', 3500); else if (e.error !== 'no-speech' && e.error !== 'aborted') toast('Voice typing stopped: ' + e.error, 2500); };
  r.onend = () => { if (DICT.rec === r && DICT.on) { try { r.start(); } catch { dictUI(false); } } else dictUI(false); };   // keep listening until you stop it
  try { r.start(); dictUI(true); } catch { toast('Could not start the microphone', 2500); }
}
const micBtn = document.createElement('button'); micBtn.className = 'ibtn'; micBtn.id = 'btnMic'; micBtn.title = 'Speak to type (Shift+M)'; micBtn.innerHTML = icon('mic'); micBtn.onclick = dictate;
$('#btnStudyHub')?.before(micBtn);
addEventListener('keydown', e => { if (e.key === 'M' && e.shiftKey && !e.target.closest('input,textarea,[contenteditable]')) { e.preventDefault(); dictate(); } });
$('#btnBrain')?.remove();   // Brain Dump moved out of Inkboard (an older saved page may still carry the button)
async function openShModal() {
  const nb = S.nb; if (!nb) return;
  const esc2 = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // Show the box straight away; the Study Hub connection and subject list fill in behind it (subjects are remembered from last time).
  card.innerHTML = `<h2>Study Hub sync</h2><div class="sub">${esc2(nb.name)}</div><div class="note" style="margin:16px 0;display:flex;gap:8px;align-items:center"><span class="spin"></span>Connecting to Study Hub…</div><div class="btnrow"><button class="pbtn" data-x>Close</button></div>`;
  modal.hidden = false; card.querySelector('[data-x]').onclick = closeModal;
  const draw = async () => {
    const ses = LS.get('shSignedIn', false) && LS.get('shSubs', null) ? true : await SH.session().catch(() => null);
    if (ses === true) SH.session().then(x => { if (!x) { LS.set('shSignedIn', false); if (!modal.hidden && card.querySelector('#shS')) draw(); } else LS.set('shSignedIn', true); }).catch(() => {});
    else if (ses) LS.set('shSignedIn', true);
    if (!ses) {
      card.innerHTML = `<h2>Study Hub sync</h2><div class="sub">Sign in once with your Study Hub login. Only the Study Hub owner can sync.</div>
        <div style="display:grid;gap:8px;margin:10px 0"><input id="shE" type="email" value="${SH.OWNER_EMAIL}" autocomplete="username"><input id="shP" type="password" placeholder="Study Hub password" autocomplete="current-password"></div>
        <div id="shErr" class="note" style="color:#e5484d"></div><div class="btnrow"><button class="pbtn primary" data-go>Sign in</button><button class="pbtn" data-x>Cancel</button></div>`;
      modal.hidden = false; card.querySelector('[data-x]').onclick = closeModal;
      card.querySelector('[data-go]').onclick = async e => { const bt = e.currentTarget, er = card.querySelector('#shErr'); bt.disabled = true; bt.textContent = 'Signing in…'; er.textContent = ''; try { await SH.login(card.querySelector('#shE').value, card.querySelector('#shP').value); LS.set('shSignedIn', true); draw(); } catch (e) { er.textContent = e.message || 'Sign-in failed'; bt.disabled = false; bt.textContent = 'Sign in'; } };
      return;
    }
    let subs = LS.get('shSubs', null) || [];
    if (!subs.length) { try { subs = await SH.subjects(); LS.set('shSubs', subs); } catch {} }
    else SH.subjects().then(x => { if (x?.length && JSON.stringify(x) !== JSON.stringify(subs)) LS.set('shSubs', x); }).catch(() => {});
    const sh = nb.shub || {}, at = sh.at ? new Date(sh.at).toLocaleString() : 'never';
    card.innerHTML = `<h2>Study Hub sync</h2><div class="sub">${esc2(nb.name)} · last sent: ${esc2(at)}${sh.err ? ` · <span style="color:#e5484d">last try failed: ${esc2(sh.err)}</span>` : ''}</div>
      <label class="note" style="display:block;margin:10px 0 4px">Name in Study Hub</label>
      <input id="shT" style="width:100%" value="${esc2(sh.title || nb.name)}">
      <div class="note">Syncing never renames it. Change it here to rename.</div>
      <label class="note" style="display:block;margin:10px 0 4px">Subject in Study Hub</label>
      <select id="shS" style="width:100%">${subs.map(s => `<option value="${esc2(s.code)}" ${s.code === sh.subject ? 'selected' : ''}>${esc2(s.name)}</option>`).join('') || '<option value="general">General</option>'}</select>
      <label class="note" style="display:block;margin:10px 0 4px">Already uploaded this to Study Hub?</label>
      <select id="shLink" style="width:100%"><option value="">No, create a new note</option></select>
      <div class="note">Pick an existing note to replace its file with this notebook. It takes the name above.</div>
      <label class="note" style="display:block;margin:10px 0 4px">Friends in Study Hub</label>
      <select id="shShare" style="width:100%"><option value="" ${!sh.share ? 'selected' : ''}>Leave as set in Study Hub</option><option value="yes" ${sh.share === 'yes' ? 'selected' : ''}>Share with friends (they get every update)</option><option value="no" ${sh.share === 'no' ? 'selected' : ''}>Keep private</option></select>
      <label style="display:flex;gap:8px;align-items:center;margin:12px 0"><input id="shOn" type="checkbox" ${sh.on ? 'checked' : ''}> Keep this notebook synced</label>
      <div class="note">Sends the annotated PDF to your Google Drive (folder “Inkboard notes (Study Hub)”) about every 2 hours while you work, and when you leave the tab; Study Hub opens it from there. If the Study Hub button turns red, tap it and press Save to renew Google access. Renaming the notebook updates the same Study Hub note. Last sent: ${esc2(at)}.</div>
      <div class="btnrow" style="margin-top:12px"><button class="pbtn primary" data-save>Save and sync now</button><button class="pbtn" data-out>Sign out of Study Hub</button><button class="pbtn" data-x>Close</button></div>
      <details style="margin-top:12px"><summary class="note">Always-on upload (no hourly Google tap): ${SHH?.url ? 'on' : 'off'}</summary>
        <div class="note" style="margin:6px 0">Paste the Web app URL and key from your “Inkboard Drive helper” Apps Script (see studyhub-drive-helper.gs in the Inkboard repo). Set once; every device picks it up.</div>
        <div style="display:grid;gap:6px"><input id="shHU" placeholder="https://script.google.com/macros/s/…/exec" value="${esc2(SHH?.url || '')}"><input id="shHK" placeholder="Key" value="${esc2(SHH?.key || '')}"></div>
        <div class="btnrow" style="margin-top:8px"><button class="pbtn" data-hsave>Test and save</button><button class="pbtn" data-hoff>Turn off</button></div><div class="note" id="shHMsg"></div></details>`;
    modal.hidden = false; card.querySelector('[data-x]').onclick = closeModal;
    const fillLinks = async () => {
      const sel = card.querySelector('#shLink'), subj = card.querySelector('#shS').value; let list = []; try { list = await SH.notes(subj); } catch {}
      sel.innerHTML = '<option value="">No, create a new note</option>' + list.map(n => `<option value="${esc2(n.id)}" ${n.id === sh.link ? 'selected' : ''}>${esc2(n.name)}</option>`).join('');
    };
    card.querySelector('#shS').onchange = () => { sh.link = ''; fillLinks(); }; fillLinks();
    card.querySelector('#shLink').onchange = e => { const o = e.target.selectedOptions[0]; if (o?.value) card.querySelector('#shT').value = o.textContent.replace(/\.pdf$/i, ''); };
    card.querySelector('[data-out]').onclick = async () => { await SH.logout(); LS.set('shSignedIn', false); draw(); };
    const hmsg = t => { card.querySelector('#shHMsg').textContent = t; };
    card.querySelector('[data-hsave]').onclick = async () => {
      const H = { url: card.querySelector('#shHU').value.trim(), key: card.querySelector('#shHK').value.trim() };
      if (!/^https:\/\/script\.google\.com\//.test(H.url) || !H.key) return hmsg('Paste the Apps Script Web app URL and its key.');
      hmsg('Testing…'); HT.tok = null;
      try { await gapi('about?fields=user', {}, await helperTok(H)); await SH.setCfg('inkboard-drive-helper', H).catch(() => {}); LS.set('shHelper', H); SHH = H; shPending(false); hmsg('Working. Notebooks now upload on their own, no taps needed.'); }
      catch (e) { hmsg('Did not work: ' + (e.message || e)); }
    };
    card.querySelector('[data-hoff]').onclick = async () => { SHH = null; HT.tok = null; LS.set('shHelper', null); await SH.setCfg('inkboard-drive-helper', null).catch(() => {}); hmsg('Off. Uploads use your Google sign-in again (renew with a tap each hour).'); };
    card.querySelector('[data-save]').onclick = async () => {
      if (!(await shHelper())) driveTok().catch(() => {});   // no always-on helper: ask Google now, while this is still the tap
      const title = card.querySelector('#shT').value.trim() || nb.name, link = card.querySelector('#shLink').value, subject = card.querySelector('#shS').value;
      const rename = !!sh.rename || title !== (sh.title || nb.name) || subject !== sh.subject || link !== (sh.link || '');
      nb.shub = { ...(nb.shub || {}), title, rename, on: card.querySelector('#shOn').checked, subject, share: card.querySelector('#shShare').value, link }; saveSoon(); closeModal();
      shSync('manual');
    };
  };
  draw();
}
async function exportBackup() {
  toast('Packing backup…', 20000);
  const keys = new Set(Object.values(S.nb.sources).map(s => s.blob));
  for (const p of S.nb.pages) { if (p.bg?.image) keys.add(p.bg.image); for (const it of p.items) if (it.t === 'img') { keys.add(it.key); if (it.ok) keys.add(it.ok); } }
  const blobs = {}; for (const k of keys) { const b = await DB.get('blobs', k); if (b) blobs[k] = await blobToDataURL(b); }
  download(new Blob([JSON.stringify({ format: 'inkboard', v: 1, notebook: S.nb, blobs })], { type: 'application/json' }), `${safeName()}.inkboard`);
  toast('Backup saved');
}
async function importBackup(file) {
  try {
    const data = JSON.parse(await file.text()); if (data.format !== 'inkboard') throw new Error('Not an Inkboard backup');
    for (const [k, url] of Object.entries(data.blobs)) await DB.put('blobs', await (await fetch(url)).blob(), k);
    const nb = data.notebook; nb.id = uid(); nb.name += ' (restored)';
    await openNotebook(nb); await saveNow(); toast('Backup restored');
  } catch (e) { toast('Restore failed: ' + e.message, 4000); }
}

/* ================= library ================= */
async function openNotebook(nb) {
  if (S.nb && S.nb.id !== nb.id) { if (S.editingText) finishText(); await saveNow(); }   // (Study Hub catches up later, when the board is idle; switching never waits for an upload)
  S.nb = nb; S.undo = []; S.redo = []; S.sel.clear();
  nb.sources ||= {};
  setTimeout(() => { if (S.nb === nb) syncNow(nb); }, 2500);   // catch up with your other devices on opening
  pdfCache.clear(); thumbPdf.clear(); pdfDocs.clear();
  $('#nbName').value = nb.name; document.title = nb.name + ' — Inkboard';
  if (!nb.shared) LS.set('last', nb.id); updateSaveUI(); cloudOnOpen(nb);
  buildThumbs(); gotoPage(LS.get('lp:' + nb.id, nb.lastPage || 0));
  if (PHONE) setTimeout(() => { if (S.nb === nb) makePdf(true).catch(() => {}); }, 1500);   // have the PDF ready before it's asked for
  setTimeout(() => { if (S.nb === nb) shSync('open'); }, 150e3);   // catch-up upload only once the board has been left alone   // changes that never reached Study Hub last time go now
}
const modal = $('#modal'), card = modal.querySelector('.modal-card');
function closeModal() { modal.hidden = true; }
modal.addEventListener('pointerdown', e => { if (e.target === modal) closeModal(); });
async function openLibrary() {
  if (S.nb) await saveNow();
  const metas = (await DB.all('meta')).sort((a, b) => b.updated - a.updated);
  card.innerHTML = `<h2>Notebooks</h2><div class="sub">Everything is saved automatically on this computer.</div>
    <div class="lib-actions">
      <button class="pbtn primary" data-a="board">${icon('plus')}New whiteboard</button>
      <button class="pbtn" data-a="infboard">${icon('board')}Infinite board</button>
      <button class="pbtn" data-a="pdf">${icon('file')}Open PDF…</button>
      <button class="pbtn" data-a="restore">${icon('upload')}Restore backup…</button>
    </div>
    <div class="lib-grid">${metas.map(m => `<div class="card${m.id === S.nb?.id ? ' cur' : ''}" data-id="${m.id}">
      <div class="cov" style="${m.cover ? `background-image:url(${m.cover})` : ''}">${m.cover ? '' : icon('page')}</div>
      <div class="meta"><div class="t">${esc(m.name)}</div><div class="d">${m.pages} page${m.pages > 1 ? 's' : ''} · ${new Date(m.updated).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</div></div>
      <button class="x" data-del="${m.id}" title="Delete notebook">${icon('trash')}</button></div>`).join('')}</div>`;
  modal.hidden = false;
  card.querySelector('[data-a=board]').onclick = async () => { closeModal(); await openNotebook(newNotebook('Untitled board')); saveNow(); };
  card.querySelector('[data-a=infboard]').onclick = async () => { closeModal(); await openNotebook(newInfBoard()); saveNow(); };
  card.querySelector('[data-a=pdf]').onclick = () => { closeModal(); pickFile('#filePdf', f => importPdf(f, false)); };
  card.querySelector('[data-a=restore]').onclick = () => { closeModal(); pickFile('#fileBackup', importBackup); };
  card.querySelectorAll('.card').forEach(c => c.onclick = async e => {
    const del = e.target.closest('[data-del]');
    if (del) {
      e.stopPropagation();
      const m = metas.find(x => x.id === del.dataset.del);
      if (!confirm(`Delete "${m.name}" permanently? This cannot be undone.`)) return;
      await deleteNotebook(m.id); return openLibrary();
    }
    const nb = await DB.get('notebooks', c.dataset.id); closeModal(); if (nb) openNotebook(nb);
  });
}
// fromCloud: it was deleted on another device, so only remove this device's copy
async function deleteNotebook(id, fromCloud) {
  const nb = await DB.get('notebooks', id);
  if (!fromCloud && CLOUD?.user && (!nb || !nb.shared)) await CLOUD.delNb(id, DEV).catch(() => {});   // leaves a "deleted" marker so your other devices delete it too
  if (nb?.file && await fsPerm(false)) { try { await FS.dir.removeEntry(nb.file, { recursive: true }); } catch {} }
  if (nb) {
    // only PDFs no other notebook uses (a copied / duplicated notebook shares the same PDF file); pictures may have been
    // pasted into other notebooks, so they are kept
    const keys = new Set(Object.values(nb.sources || {}).map(s => s.blob));
    for (const o of await DB.all('notebooks')) if (o.id !== id) for (const s of Object.values(o.sources || {})) keys.delete(s.blob);
    for (const k of keys) await DB.del('blobs', k);
  }
  await DB.del('notebooks', id); await DB.del('meta', id);
  if (S.nb?.id === id) { S.nb = null; const metas = (await DB.all('meta')).sort((a, b) => b.updated - a.updated); const next = metas[0] && await DB.get('notebooks', metas[0].id); await openNotebook(next || newNotebook('Untitled board')); }
}
function openHelp() {
  const K = [['Pen presets', '1 – 9'], ['Last pen / highlighter', 'P / H'], ['Eraser', 'E'], ['Select / lasso', 'V'], ['Text', 'T'], ['Laser pointer', 'L'],
    ['Arrow / Rectangle', 'A / R'], ['Ellipse / Line', 'O / I'], ['Pan', 'Space + drag'], ['Zoom', 'Cmd +/− · pinch'], ['Fit page', 'Cmd 0'], ['Next / previous page', '→ ← · PgDn PgUp'],
    ['New blank page', 'B'], ['Undo / Redo', 'Cmd Z / Cmd ⇧ Z'], ['Copy / Paste / Duplicate', 'Cmd C / V / D'], ['Delete selection', 'Delete'],
    ['Select all', 'Cmd A'], ['Pen size − / +', '[ / ]'], ['Present (full screen)', 'F'], ['Ruler on/off', 'G'], ['Scribble-to-erase on/off', 'W'], ['Calculator', 'C'], ['Shapes & physics library', 'K'], ['Radial menu', 'Q'], ['Bookmark page', 'M'], ['Notebooks', 'Cmd O'], ['Snap to shape', 'Hold pen still'], ['Cover box (hide an answer)', 'J'], ['Straight / square', 'Shift']];
  card.innerHTML = `<h2>Shortcuts</h2><div class="sub">Pen side button = eraser. Click the active pen again to edit it, right-click a pen to edit any pen.</div><div class="keys">${K.map(([a, b]) => `<div><span>${a}</span><span>${b.split(' · ').map(x => `<kbd>${x}</kbd>`).join(' ')}</span></div>`).join('')}</div>`;
  card.insertAdjacentHTML('beforeend', `<h2 style="margin-top:26px">Pen tablet lines up wrong?</h2>
    <div class="sub">A Deco tablet maps its whole surface to the whole screen, so the board only matches when the board fills the screen.</div>
    <ol class="tablet-steps">
      <li>Press <b>F</b> for focus mode. The page fills the screen with the dock below it.</li>
      <li>XP-Pen driver → <b>Work Area</b>: choose your Mac's built-in display only, not "All displays".</li>
      <li>Turn on <b>Proportional</b> (or "Force proportions") so circles stay round.</li>
      <li>Rotation 0°, then quit and reopen the browser.</li>
    </ol>
    <div class="btnrow" style="margin-top:18px"><button class="pbtn primary" data-upd>${icon('download')}Check for updates</button></div>`);
  card.querySelector('[data-upd]').onclick = () => { closeModal(); checkForUpdate(true); };
  modal.hidden = false;
}

/* ================= dashboard ================= */
const home = $('#home');
const HS = { q: '', sort: 'recent', f: 'all', metas: [], disk: [], perm: 'none' };
let installEvt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (!home.hidden) renderHome(); });
function closeHome() { home.hidden = true; }
function showInstallHelp() {
  if (IOS) {
    card.innerHTML = `<h2>Add Inkboard to your Home Screen</h2>
      <ol class="tablet-steps"><li>Open Inkboard in <b>Safari</b>.</li><li>Tap the <b>Share</b> button (square with an arrow).</li><li>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li><li>Open it from the new icon and sign in (⚙ or Home → Sign in to sync) with the same account as your Mac.</li></ol>
      <div class="btnrow"><button class="pbtn primary" data-close>Got it</button></div>`;
    modal.hidden = false; card.querySelector('[data-close]').onclick = closeModal; return;
  }
  card.innerHTML = `<h2>Install Inkboard as an app</h2>
    <div class="sub">This browser can't install web apps, so here are two ways to get Inkboard in your Dock.</div>
    <ol class="tablet-steps">
      <li><b>Easiest:</b> in your Inkboard folder, double-click <b>Make Inkboard App.command</b>. It puts <b>Inkboard.app</b> in your Applications folder; drag it to the Dock. It opens Inkboard in its own window (needs Google Chrome, Edge or Brave installed).</li>
      <li><b>Or</b> open <b>http://127.0.0.1:8777</b> in Google Chrome and click <b>Install as app</b> here, or the install icon in Chrome's address bar.</li>
    </ol>
    <h3>Bring your notebooks with you</h3>
    <div class="note">Each browser keeps its own notes. Before switching, click <b>Choose notes folder</b> on the dashboard and <b>Save all</b>. In the app, choose the same folder and your notebooks appear there. A backup file (Export → Backup) works too.</div>
    <div class="btnrow"><button class="pbtn primary" data-close>Got it</button></div>`;
  modal.hidden = false; card.querySelector('[data-close]').onclick = closeModal;
}
async function openHome() {
  if (S.editingText) finishText();
  closePopover(); closeModal();
  if (S.nb) await saveNow();
  home.hidden = false; HS.anim = true; await loadHome(); renderHome();
  autoArrange().catch(e => console.warn('arrange', e));
  setTimeout(() => makeCovers(), 600);
  setTimeout(async () => { if (!home.hidden && await saveAllQuiet()) { await loadHome(); renderHome(); } }, 1500);
  if (CLOUD?.user && SYNC && Date.now() - (CS.syncStat?.at || 0) > 60000) syncAll();
}
// Home covers: notebooks without a cover get one, drawn from their first page (slide + your ink), in the background,
// one at a time while the home page is open. Uses the saved page picture when there is one, so it is quick.
let coverRun = false;
async function makeCovers() {
  if (coverRun) return; coverRun = true;
  try {
    for (const m of HS.metas.filter(m => !m.cover && !m.cloudOnly && (m.pages || 0) > 0)) {
      if (home.hidden) break;
      await new Promise(r => (window.requestIdleCallback || setTimeout)(r, { timeout: 800 }));
      const nb = m.id === S.nb?.id ? S.nb : await DB.get('notebooks', m.id).catch(() => null); const p = nb?.pages?.[0]; if (!p) continue;
      try {
        const W = 360, k = W / p.w, cv = document.createElement('canvas'); cv.width = W; cv.height = Math.round(p.h * k);
        const ctx = cv.getContext('2d'); ctx.setTransform(k, 0, 0, k, 0, 0);
        if (p.kind === 'pdf') {
          let img = null;
          try { const r = await (await caches.open(PGC)).match(pgcUrl(p)); if (r) img = await createImageBitmap(await r.blob()); } catch {}
          if (!img) { const blob = await DB.get('blobs', nb.sources?.[p.src]?.blob); if (!blob) continue;
            const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), ...PDF_OPTS }).promise;
            const pg = await doc.getPage(p.idx + 1), vp = pg.getViewport({ scale: W / pg.getViewport({ scale: 1, rotation: p.rot || 0 }).width, rotation: p.rot || 0 });
            const c2 = document.createElement('canvas'); c2.width = Math.round(vp.width); c2.height = Math.round(vp.height);
            await pg.render({ canvasContext: c2.getContext('2d'), viewport: vp }).promise; img = c2; doc.destroy(); }
          ctx.drawImage(img, 0, 0, p.w, p.h);
        } else drawBoardBg(ctx, p, 1 / k);
        paintItems(ctx, p.items || [], isDarkPage(p));
        m.cover = cv.toDataURL('image/jpeg', 0.72); await DB.put('meta', m);
        const el = home.querySelector(`.hx-card[data-id="${CSS.escape(m.id)}"] .cov`); if (el) { el.classList.remove('blank'); el.innerHTML = el.querySelector('.hx-kind')?.outerHTML || ''; el.style.backgroundImage = `url(${m.cover})`; }
      } catch (e) { console.warn('cover', m.name, e); }
    }
  } finally { coverRun = false; }
}
async function loadHome() {
  HS.metas = await DB.all('meta');
  if (PHONE) {   // the phone only views: the empty board every fresh install starts with stays out of the list
    const keep = []; for (const m of HS.metas) { if ((m.pages || 1) === 1 && !m.cover && m.kind !== 'pdf' && !String(m.id).startsWith('shared-')) { const nb = m.id === S.nb?.id ? S.nb : await DB.get('notebooks', m.id).catch(() => null); if (nb && untouched(nb)) continue; } keep.push(m); }
    HS.metas = keep;
  }
  HS.perm = FS.dir ? await FS.dir.queryPermission({ mode: 'readwrite' }).catch(() => 'denied') : 'none';
  if (HS.perm === 'granted' && await saveAllQuiet()) HS.metas = await DB.all('meta');
  HS.disk = HS.perm === 'granted' ? await scanFolder() : [];
  HS.cloud = CLOUD?.user && SYNC ? await Promise.race([CLOUD.listMine().catch(() => []), new Promise(r => setTimeout(() => r(HS.cloud || []), 6000))]) : [];
  for (const c of HS.cloud) if (c.deleted && c.dev !== DEV && HS.metas.some(m => m.id === c.id)) { await deleteNotebook(c.id, true).catch(() => {}); HS.metas = HS.metas.filter(m => m.id !== c.id); }   // deleted on another device
}
function homeEntries() {
  const map = new Map(HS.metas.map(m => [m.id, { ...m }]));
  for (const d of HS.disk) {
    const e = map.get(d.id);
    if (!e) map.set(d.id, { ...d, diskOnly: true });
    else { e.dir = d.dir; e.dirName = d.dirName; if ((d.updated || 0) > (e.updated || 0) + 1000) e.newer = true; }
  }
  for (const c of HS.cloud || []) {
    if (c.deleted) { map.delete(c.id); continue; }
    const e = map.get(c.id), at = c.at || c.updated || 0;
    if (!e) map.set(c.id, { id: c.id, name: c.name, updated: at, pages: (c.order || []).length, kind: c.kind || 'board', cover: c.cover || null, folder: c.folder || '', cloudOnly: true });
    else if (c.dev !== DEV && at > (e.updated || 0) + 2000) e.cloudNewer = true;
  }
  return [...map.values()];
}
function cardBadges(m) {
  const b = [`<span class="badge ${m.kind === 'pdf' ? 'pdf' : ''}">${m.kind === 'pdf' ? 'PDF' : 'Board'}</span>`];
  if (m.cloudOnly) b.push('<span class="badge cloud">From your other device</span>');
  else if (m.cloudNewer) b.push('<span class="badge cloud">Updated on other device</span>');
  if (m.diskOnly) b.push('<span class="badge disk">In folder</span>');
  else if (m.newer) b.push('<span class="badge disk">Newer in folder</span>');
  else if (FS.dir && (!m.savedAt || (m.updated || 0) > m.savedAt)) b.push('<span class="badge warn">Unsaved</span>');
  return b.join('');
}
/* ================= Home: folders, recent notebooks, animated =================
   A notebook's folder is saved on the notebook (nb.folder, a name), so it travels with sync to every device.
   Empty folders and the folder order are kept on this device. */
const FOLD_COLS = ['#8b7cf6', '#f59e6b', '#4cc3a5', '#f06f9a', '#5aa9f0', '#e8b93c', '#9b6fe0', '#5fbf6a'];
const foldCol = n => { const c = LS.get('foldCol', {})[n]; if (c) return c; let h = 0; for (const ch of String(n)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return FOLD_COLS[h % FOLD_COLS.length]; };
// Folders can hold folders: a subfolder is saved as a path, "B.Tech/Sem 7" (works with sync as it is just the name)
function folderList(all) {
  const own = LS.get('folders', []), seen = new Set(), out = [];
  const add = f => { const parts = f.split('/'); for (let i = 1; i <= parts.length; i++) { const p = parts.slice(0, i).join('/'); if (!seen.has(p)) { seen.add(p); out.push(p); } } };
  for (const f of own) add(f); for (const m of all) if (m.folder) add(m.folder);
  return out;
}
const fParent = f => f.includes('/') ? f.slice(0, f.lastIndexOf('/')) : '';
const fName = f => f.slice(f.lastIndexOf('/') + 1);
const inTree = (folder, f) => folder === f || (folder || '').startsWith(f + '/');
// Sort notebooks that are in no folder into B.Tech, B.Sc Physics, Tutoring or Notes by their name.
// Each notebook is looked at once, so moving one out by hand is never undone.
const AUTO_F = [
  ['B.Tech', /\b(b\.?\s?tech|btech|mait|ggsipu|ipu|cic[- ]?\d|cie[- ]?\d|es[- ]?\d{3}|compiler|daa|algorithm|dbms|database|operating system|\bos\b|computer network|\bcn\b|automata|\btoc\b|software eng|machine learning|deep learning|\bml\b|\bai\b|artificial|data structure|\bdsa\b|java|python|c\+\+|web tech|microprocessor|digital logic|discrete|cloud computing|cyber|sem(ester)?\s?\d|unit\s?(i|ii|iii|iv|\d)\b|exam deck|minor project|viva|lab\\b)/i],
  ['B.Sc Physics', /\b(b\.?\s?sc|bsc|bscm|ignou|tee|term[- ]end|bph[a-z]*\d*|bpcl|bmtc|bche|bpl|bbyc|assignment)/i],
  ['Tutoring', /\b(jee|neet|dpp|olympiad|ipho|inpho|nsep|kvpy|class\s?1[12]|xi|xii|jm\b|jee main|advanced|crash course|batch|lecture|lec\s?\d|innovation|unacademy|invisible mechanics|kinematics|rotation|electrostatics|gauss|capacit|current electricity|magnet|emi\b|optics|waves|sho\b|thermo|kinetic theory|gravitation|fluids|modern physics|units and dim|vectors|newton|work energy|momentum|circular motion|ray optics|wave optics|semiconductor|nlm|com\b|sheet|worksheet|test series|mock)/i],
];
async function autoArrange() {
  const seen = new Set(LS.get('autoSeen', [])), all = homeEntries(), moves = {};
  for (const m of all) {
    if (seen.has(m.id) || m.cloudOnly || m.diskOnly || String(m.id).startsWith('shared-')) continue;
    seen.add(m.id); if (m.folder) continue;
    const n = m.name || '', hit = AUTO_F.find(([, re]) => re.test(n));
    const f = hit ? hit[0] : /untitled/i.test(n) ? '' : 'Notes';
    if (f) (moves[f] ||= []).push(m.id);
  }
  LS.set('autoSeen', [...seen].slice(-3000));
  const n = Object.values(moves).reduce((a, x) => a + x.length, 0); if (!n) return;
  for (const [f, ids] of Object.entries(moves)) await setFolder(ids, f);
  toast(`Arranged ${n} notebook${n === 1 ? '' : 's'} into ${Object.keys(moves).join(', ')}. Move any with its ⋯ menu.`, 4000);
}
async function setFolder(ids, name) {
  name = (name || '').trim();
  for (const id of ids) {
    if (S.nb?.id === id) { S.nb.folder = name; S.nb.updated = Date.now(); await saveNow(); cloudSoon?.(true); continue; }
    const nb = await DB.get('notebooks', id).catch(() => null); if (!nb) continue;
    nb.folder = name; nb.updated = Date.now(); await DB.put('notebooks', nb);
    const mm = HS.metas.find(x => x.id === id); if (mm) { mm.folder = name; mm.updated = nb.updated; await DB.put('meta', mm); }
  }
  if (name && !LS.get('folders', []).includes(name)) LS.set('folders', [...LS.get('folders', []), name]);
  if (CLOUD?.user && SYNC) syncSoon(800);
  await loadHome(); renderHome();
}
async function renameFolder(from, to) {
  to = to.trim(); if (!to || to === from) return;
  if (!to.includes('/') && fParent(from)) to = fParent(from) + '/' + to;   // renaming a subfolder keeps it where it is
  const sw = f => f === from ? to : f.startsWith(from + '/') ? to + f.slice(from.length) : f;
  LS.set('folders', LS.get('folders', []).map(sw));
  const cols = LS.get('foldCol', {}); if (cols[from]) { cols[to] = cols[from]; delete cols[from]; LS.set('foldCol', cols); }
  if (HS.folder && inTree(HS.folder, from)) HS.folder = sw(HS.folder);
  const ms = homeEntries().filter(m => inTree(m.folder, from) && !m.cloudOnly && !m.diskOnly), by = new Map();
  for (const m of ms) { const t = sw(m.folder); (by.get(t) || by.set(t, []).get(t)).push(m.id); }
  for (const [t, ids] of by) await setFolder(ids, t);
  if (!ms.length) { await loadHome(); renderHome(); }
}
async function deleteFolder(n) {
  // deleting a folder moves what's in it (notebooks and subfolders' notebooks) up to the folder it was in
  const up = fParent(n);
  LS.set('folders', LS.get('folders', []).filter(f => !inTree(f, n))); if (HS.folder && inTree(HS.folder, n)) HS.folder = up || null;
  await setFolder(homeEntries().filter(m => inTree(m.folder, n) && !m.cloudOnly && !m.diskOnly).map(m => m.id), up);
}
function askText(title, sub, val, ok, extra = '') {
  card.innerHTML = `<h2>${title}</h2>${sub ? `<div class="sub">${sub}</div>` : ''}<input id="askT" value="${esc(val || '')}" spellcheck="false" style="width:100%;margin:12px 0">${extra}
    <div class="btnrow"><button class="pbtn primary" data-ok>${ok}</button><button class="pbtn" data-x>Cancel</button></div>`;
  modal.hidden = false; const inp = card.querySelector('#askT'); setTimeout(() => { inp.focus(); inp.select(); }, 30);
  return new Promise(res => {
    const done = v => { closeModal(); res(v); };
    card.querySelector('[data-ok]').onclick = () => done(inp.value.trim() || null); card.querySelector('[data-x]').onclick = () => done(null);
    inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') done(inp.value.trim() || null); if (e.key === 'Escape') done(null); };
  });
}
async function newFolderFlow(moveIds) {
  const parent = !moveIds && HS.folder ? HS.folder : '';
  let n = await askText(parent ? `New folder in ${fName(parent)}` : 'New folder', moveIds ? 'The notebook moves into it.' : parent ? 'It goes inside this folder.' : 'Group notebooks by subject, batch or chapter.', '', 'Create');
  if (n) n = n.replace(/\/+/g, '-'); if (n && parent) n = parent + '/' + n;
  if (!n) return; if (!LS.get('folders', []).includes(n)) LS.set('folders', [...LS.get('folders', []), n]);
  if (moveIds) return setFolder(moveIds, n);
  renderHome();
}
function moveDialog(m) {
  const fl = folderList(homeEntries());
  card.innerHTML = `<h2>Move “${esc(m.name || 'Untitled')}”</h2><div class="hx-mv">
    ${fl.slice().sort().map(f => `<button data-to="${esc(f)}" class="${m.folder === f ? 'on' : ''}" style="padding-left:${12 + 16 * (f.split('/').length - 1)}px"><i style="--c:${foldCol(f)}"></i>${esc(fName(f))}</button>`).join('')}
    <button data-to="" class="${!m.folder ? 'on' : ''}"><i class="none"></i>No folder</button>
    <button data-new>${icon('plus')}New folder…</button></div>
    <div class="btnrow"><button class="pbtn" data-x>Cancel</button></div>`;
  modal.hidden = false; card.querySelector('[data-x]').onclick = closeModal;
  card.querySelectorAll('[data-to]').forEach(b => b.onclick = () => { closeModal(); setFolder([m.id], b.dataset.to); });
  card.querySelector('[data-new]').onclick = () => { closeModal(); newFolderFlow([m.id]); };
}
function homeNav(fn) {   // smooth hand-over between home and a folder where the browser can morph the views
  HS.anim = true;
  if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) { const t = document.startViewTransition(fn); for (const p of [t.ready, t.finished, t.updateCallbackDone]) p?.catch(() => {}); } else fn();   // a skipped animation is not an error
}
function renderHome(focusSearch) {
  const all = homeEntries(), q = HS.q.trim().toLowerCase();
  if (HS.view !== 'list' && HS.view !== 'grid') HS.view = PHONE ? 'list' : (LS.get('homeView', 'grid') === 'list' ? 'list' : 'grid');
  const view = HS.view, nShared = HS.f === 'shared', folders = folderList(all);
  if (HS.folder && !folders.includes(HS.folder)) HS.folder = null;
  const inF = HS.folder, root = !inF && !q && !nShared;
  const sorter = HS.sort === 'name' ? (a, b) => (a.name || '').localeCompare(b.name || '') : HS.sort === 'pages' ? (a, b) => (b.pages || 0) - (a.pages || 0) : (a, b) => (b.updated || 0) - (a.updated || 0);
  const kindOK = m => HS.f === 'all' || HS.f === 'shared' || (m.kind || 'board') === HS.f;
  const list = all.filter(m => (!q || (m.name || '').toLowerCase().includes(q)) && kindOK(m) && (q ? true : inF ? m.folder === inF : !m.folder || !folders.includes(m.folder))).sort(sorter);
  const shownFolders = folders.filter(f => fParent(f) === (inF || ''));
  const pages = all.reduce((s, m) => s + (m.pages || 0), 0);
  const unsaved = FS.dir ? all.filter(m => !m.diskOnly && (!m.savedAt || (m.updated || 0) > m.savedAt)).length : 0;
  const folderOK = FS.dir && HS.perm === 'granted';
  const folderBar = !window.showDirectoryPicker ? '' : !FS.dir ? '' : HS.perm !== 'granted'
    ? `<div class="folderbar">${icon('folder')}<span>Notes folder <b>${esc(FS.dir.name)}</b> needs permission again.</span><button class="pbtn primary" data-a="reconnect">Reconnect folder</button></div>` : '';
  const when = t => { const d = Date.now() - (t || 0); return d < 864e5 ? new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d < 6 * 864e5 ? new Date(t).toLocaleDateString([], { weekday: 'long' }) : new Date(t || Date.now()).toLocaleDateString([], { day: 'numeric', month: 'short' }); };
  let k = 0; const A = () => `style="--i:${Math.min(k++, 18)}"`;
  const cardHTML = (m, big) => `<div class="card hx-card hx-in${big ? ' big' : ''}${m.id === S.nb?.id ? ' cur' : ''}" data-id="${esc(m.id)}" tabindex="0" ${A()} ${!TOUCH_SCREEN() && !m.cloudOnly && !m.diskOnly ? 'draggable="true"' : ''}>
      <div class="cov${m.cover ? '' : ' blank'}" style="${m.cover ? `background-image:url(${m.cover})` : ''}">${m.cover ? '' : `<span class="hx-lines"></span>${icon(m.kind === 'pdf' ? 'file' : 'pen')}`}
        <span class="hx-kind ${m.kind === 'pdf' ? 'pdf' : ''}">${m.kind === 'pdf' ? 'PDF' : 'Board'}</span>${m.folder && q ? `<span class="hx-fchip" style="--c:${foldCol(m.folder)}">${esc(m.folder)}</span>` : ''}</div>
      <div class="meta"><div class="t">${esc(m.name || 'Untitled')}</div><div class="d"><span>${m.pages || 0} page${m.pages === 1 ? '' : 's'} · ${when(m.updated)}</span>${cardBadges(m).replace(/<span class="badge (pdf)?">(PDF|Board)<\/span>/, '')}</div></div>
      ${m.diskOnly ? '' : `<button class="hx-dots" data-cm title="More">${icon('dots')}</button><div class="acts hx-menu"><button data-ren>${icon('text')}Rename</button>${m.cloudOnly ? '' : `<button data-mv>${icon('folder')}Move to folder</button>`}<button data-del class="danger">${icon('trash')}Delete</button></div>`}
      ${PHONE && !m.diskOnly ? `<button class="inapp" data-inapp>${PHONE_OPEN === 'app' ? icon('file') + 'PDF' : 'In app'}</button>` : ''}</div>`;
  const folderHTML = f => {
    const ms = all.filter(m => inTree(m.folder, f)).sort((a, b) => (b.updated || 0) - (a.updated || 0)), c = foldCol(f), subs = folders.filter(x => fParent(x) === f).length;
    return `<div class="hx-folder hx-in" data-fold="${esc(f)}" tabindex="0" style="--c:${c};--i:${Math.min(k++, 18)}">
      <div class="hx-fback"></div>
      <div class="hx-papers">${ms.slice(0, 3).map((m, i) => `<span style="--j:${i};${m.cover ? `background-image:url(${m.cover})` : ''}"></span>`).join('') || '<span style="--j:0"></span>'}</div>
      <div class="hx-ffront"><b>${esc(fName(f))}</b><small>${subs ? subs + ' folder' + (subs === 1 ? '' : 's') + ' · ' : ''}${ms.length} notebook${ms.length === 1 ? '' : 's'}${ms[0] ? ' · ' + when(ms[0].updated) : ''}</small></div></div>`;
  };
  const hr = new Date().getHours(), hello = hr < 5 ? 'Working late' : hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  const who = (CS.user?.name || '').split(' ')[0];
  const chips = [['all', 'All'], ['board', 'Whiteboards'], ['pdf', 'PDFs'], ...(CLOUD ? [['shared', 'Shared with me']] : [])];
  const recent = root && HS.f === 'all' && all.length > 4 ? [...all].sort((a, b) => (b.updated || 0) - (a.updated || 0)).slice(0, 6) : [];
  const cont = S.nb && !(PHONE && untouched(S.nb)) ? S.nb : null;
  let body = '';
  if (!nShared) {
    if (root || inF) body += `<section class="hx-sec"><div class="hx-sh"><h2>${inF ? 'Folders inside' : 'Folders'}</h2><span class="c">${shownFolders.length}</span></div>
      <div class="hx-folders">${shownFolders.map(folderHTML).join('')}<button class="hx-folder hx-newf hx-in" data-a="newfolder" ${A()}><div class="hx-fback"></div><div class="hx-ffront">${icon('plus')}<b>New folder</b></div></button></div></section>`;
    if (recent.length) body += `<section class="hx-sec"><div class="hx-sh"><h2>Jump back in</h2></div><div class="hx-recent">${recent.map(m => cardHTML(m, true)).join('')}</div></section>`;
    body += `<section class="hx-sec"><div class="hx-sh"><h2>${q ? 'Results' : inF ? 'Notebooks' : folders.length ? 'Not in a folder' : 'Notebooks'}</h2><span class="c">${list.length}</span></div>
      ${list.length ? `<div class="${view === 'list' ? 'hl hx-list' : 'hx-grid'}">${list.map(m => cardHTML(m)).join('')}</div>`
        : `<div class="hx-empty hx-in" ${A()}><div class="hx-eart">${icon(inF ? 'folder' : 'pen')}</div><b>${q ? 'Nothing matches “' + esc(HS.q) + '”' : inF ? 'This folder is empty' : all.length ? 'Everything is tucked into folders' : 'Your first notebook is one tap away'}</b>
          <span>${inF ? 'Create a notebook here, or move one in from its ⋯ menu' + (TOUCH_SCREEN() ? '.' : ' (or drag it onto the folder).') : q ? 'Try a different word.' : all.length ? 'Open a folder above.' : 'Start a whiteboard or open a PDF to annotate.'}</span>
          ${q ? '' : `<div class="hx-erow"><button class="pbtn primary" data-a="board2">${icon('plus')}New whiteboard</button><button class="pbtn" data-a="pdf2">${icon('file')}Open PDF</button></div>`}</div>`}</section>`;
  }
  home.classList.toggle('hx-anim', !!HS.anim && !focusSearch); HS.anim = false;
  home.innerHTML = `<div class="hx-bg" aria-hidden="true"><i></i><i></i><i></i></div>
    <header class="hx-top">
      <div class="hx-brand"><i>${icon('pen')}</i><span>Inkboard</span></div>
      <label class="hx-search">${icon('search')}<input id="hSearch" placeholder="Search notebooks" value="${esc(HS.q)}" spellcheck="false"></label>
      <span class="grow"></span>
      ${CLOUD ? `<button class="hx-pill" data-a="acct" title="${CS.user ? 'Signed in as ' + esc(CS.user.email) : 'Sign in to sync'}">${icon(CS.user ? 'live' : 'share')}<span>${CS.user ? esc(syncLabel()) : 'Sign in'}</span></button>` : ''}
      <button class="hx-ib" data-a="settings" title="Settings">${icon('gear')}</button>
      <div class="hx-pop"><button class="hx-ib" data-pop="more" title="More">${icon('dots')}</button>
        <div class="hx-menu hx-dd" data-dd="more">
          <button data-a="import">${icon('folder')}Import notes folder…</button><button data-a="restore">${icon('upload')}Import backup file…</button>
          ${window.showDirectoryPicker ? `<button data-a="folder">${icon('folder')}${folderOK ? 'Notes folder: ' + esc(FS.dir.name) + (unsaved ? ' (saving…)' : '') : 'Choose notes folder…'}</button>` : ''}
          ${folderOK && unsaved ? `<button data-a="saveall">${icon('download')}Save all to folder</button>` : ''}
          ${matchMedia('(display-mode: standalone)').matches || window.InkboardNative ? '' : `<button data-a="install">${icon('download')}Install as app</button>`}
          <button data-a="help">${icon('help')}Shortcuts & help</button></div></div>
      <div class="hx-pop"><button class="hx-new" data-pop="new">${icon('plus')}<span>New</span></button>
        <div class="hx-menu hx-dd right" data-dd="new">
          <button data-a="board">${icon('pen')}<span><b>Whiteboard</b><small>Pages you write on</small></span></button>
          <button data-a="infboard">${icon('board')}<span><b>Infinite board</b><small>One canvas, no edges</small></span></button>
          <button data-a="pdf">${icon('file')}<span><b>Open a PDF</b><small>Annotate slides or notes</small></span></button>
          <button data-a="newfolder">${icon('folder')}<span><b>Folder</b><small>Group your notebooks</small></span></button></div></div>
    </header>
    <main class="hx-main">
      <div class="hx-hero${inF ? '' : ' root'}">
        ${inF ? `<div class="hx-crumb"><button data-a="root">${icon('left')}All notebooks</button>${inF.split('/').slice(0, -1).map((seg, i, arr) => `<span class="hx-sep">/</span><button data-fold="${esc(inF.split('/').slice(0, i + 1).join('/'))}">${esc(seg)}</button>`).join('')}</div>
          <div class="hx-ftitle"><i class="hx-ficon" style="--c:${foldCol(inF)}">${icon('folder')}</i><h1>${esc(fName(inF))}</h1>
            <button class="hx-ib sm" data-a="frename" title="Rename folder">${icon('text')}</button><button class="hx-ib sm" data-a="fcolor" title="Folder colour"><i class="hx-dot" style="--c:${foldCol(inF)}"></i></button><button class="hx-ib sm" data-a="fdelete" title="Delete folder (notebooks stay)">${icon('trash')}</button></div>`
        : `<h1 class="hx-hello">${hello}${who ? ', <span>' + esc(who) + '</span>' : ''}</h1><p class="hx-sub">${all.length} notebook${all.length === 1 ? '' : 's'} · ${pages} pages${folders.length ? ` · ${folders.length} folder${folders.length === 1 ? '' : 's'}` : ''}</p>`}
        ${cont && !inF ? `<button class="hx-cont" data-a="back"><span class="cv" style="${HS.metas.find(x => x.id === cont.id)?.cover ? `background-image:url(${HS.metas.find(x => x.id === cont.id).cover})` : ''}"></span><span class="tx"><small>Continue</small><b>${esc(cont.name)}</b></span>${icon('right')}</button>` : ''}
      </div>
      <div class="hx-tools">
        <div class="hx-chips">${chips.map(([v, l]) => `<button data-f="${v}" class="${HS.f === v ? 'on' : ''}">${l}</button>`).join('')}</div>
        <span class="grow"></span>
        ${nShared ? '' : `<div class="seg">${[['recent', 'Recent'], ['name', 'Name'], ['pages', 'Pages']].map(([v, l]) => `<button data-s="${v}" class="${HS.sort === v ? 'on' : ''}">${l}</button>`).join('')}</div>
        <div class="hx-vt">${[['grid', 'grid'], ['list', 'list']].map(([v, ic]) => `<button data-v="${v}" class="${view === v ? 'on' : ''}" title="${v}">${icon(ic)}</button>`).join('')}</div>`}
      </div>
      ${PHONE && !nShared ? `<div class="ph-open"><span>Tap opens in</span><div class="seg"><button data-po="pdf" class="${PHONE_OPEN === 'pdf' ? 'on' : ''}">PDF viewer</button><button data-po="app" class="${PHONE_OPEN === 'app' ? 'on' : ''}">Inkboard</button></div></div>` : ''}
      <div class="hm-body hx-body">
        ${folderBar}
        ${(HS.f === 'all' && root) || nShared ? '<div id="homeShared"></div>' : ''}
        ${body}
      </div>
    </main>`;
  fillShared();
  const sIn = home.querySelector('#hSearch');
  sIn.oninput = () => { HS.q = sIn.value; renderHome(true); };
  sIn.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') { HS.q = ''; renderHome(true); } };
  if (focusSearch) { sIn.focus(); sIn.setSelectionRange(sIn.value.length, sIn.value.length); }
  // dropdowns
  const closeDD = () => home.querySelectorAll('.hx-dd.open,.hx-card .hx-menu.open').forEach(d => d.classList.remove('open'));
  home.querySelectorAll('[data-pop]').forEach(b => b.onclick = e => { e.stopPropagation(); const d = home.querySelector(`[data-dd=${b.dataset.pop}]`), was = d.classList.contains('open'); closeDD(); if (!was) d.classList.add('open'); });
  home.onclick = e => { if (!e.target.closest('.hx-dd,.hx-menu')) closeDD(); };
  home.querySelectorAll('.hx-dd button').forEach(b => b.addEventListener('click', closeDD));
  home.querySelectorAll('[data-po]').forEach(b => b.onclick = () => { PHONE_OPEN = b.dataset.po; LS.set('phoneOpen', PHONE_OPEN); renderHome(); });
  home.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { HS.view = b.dataset.v; LS.set('homeView', HS.view); homeNav(() => renderHome()); });
  const on = (a, fn) => home.querySelectorAll(`[data-a=${a}]`).forEach(el => el.addEventListener('click', fn));
  home.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { HS.f = b.dataset.f; homeNav(() => renderHome()); });
  home.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { HS.sort = b.dataset.s; homeNav(() => renderHome()); });
  on('back', closeHome);
  on('root', () => { const f = HS.folder; HS.folder = null; homeNav(() => { renderHome(); const t = home.querySelector(`.hx-folder[data-fold="${CSS.escape(f || '')}"]`); if (t) t.style.viewTransitionName = 'hxf'; }); });
  const fold = () => HS.folder || '';
  const mkBoard = async () => { const nb = newNotebook('Untitled board'); nb.folder = fold(); closeHome(); await openNotebook(nb); saveNow(); };
  on('board', mkBoard); on('board2', mkBoard);
  on('infboard', async () => { const nb = newInfBoard(); nb.folder = fold(); closeHome(); await openNotebook(nb); saveNow(); });
  const openPdf = () => { const f0 = fold(); pickFile('#filePdf', async f => { closeHome(); await importPdf(f, false); if (f0 && S.nb && !S.nb.folder) { S.nb.folder = f0; saveNow(); } }); };
  on('pdf', openPdf); on('pdf2', openPdf);
  on('newfolder', () => newFolderFlow());
  on('frename', async () => { const n = await askText('Rename folder', '', fName(inF), 'Rename'); if (n) renameFolder(inF, n.replace(/\/+/g, '-')); });
  on('fdelete', () => { if (confirm(`Delete the folder “${inF}”? Its notebooks are kept and move back to the main list.`)) deleteFolder(inF); });
  on('fcolor', e => {
    const b = e.currentTarget, pal = document.createElement('div'); pal.className = 'hx-menu hx-pal open';
    pal.innerHTML = FOLD_COLS.map(c => `<button style="--c:${c}" data-c="${c}"></button>`).join(''); b.parentElement.appendChild(pal);
    pal.querySelectorAll('[data-c]').forEach(x => x.onclick = ev => { ev.stopPropagation(); const cols = LS.get('foldCol', {}); cols[inF] = x.dataset.c; LS.set('foldCol', cols); renderHome(); });
  });
  on('help', openHelp);
  on('settings', () => openSettings(home.querySelector('[data-a=settings]')));
  on('acct', () => !CS.user ? openAccount() : CS.syncStat?.failed.length && SYNC ? syncAll(true) : openSettings(home.querySelector('[data-a=acct]')));
  on('restore', () => pickFile('#fileBackup', f => { closeHome(); importBackup(f); }));
  on('import', importNotesFolder);
  on('install', async () => { if (installEvt) { const ev = installEvt; installEvt = null; await ev.prompt(); return renderHome(); } showInstallHelp(); });
  on('folder', async () => { if (await chooseFolder()) { await loadHome(); renderHome(); } });
  on('reconnect', async () => { await fsPerm(true); await loadHome(); renderHome(); });
  on('saveall', saveAll);
  // folders: open, and drop notebooks on them (mouse / pen on a computer)
  home.querySelectorAll('.hx-folder[data-fold]').forEach(t => {
    const f = t.dataset.fold;
    const go = () => { t.style.viewTransitionName = 'hxf'; HS.folder = f; homeNav(() => renderHome()); };
    t.onclick = go; t.onkeydown = e => { if (e.key === 'Enter') go(); };
    t.ondragover = e => { if (HS.drag) { e.preventDefault(); t.classList.add('drop'); } };
    t.ondragleave = () => t.classList.remove('drop');
    t.ondrop = e => { e.preventDefault(); t.classList.remove('drop'); if (HS.drag) { const id = HS.drag; HS.drag = null; setFolder([id], f); toast('Moved to ' + f, 1200); } };
  });
  const ft = home.querySelector('.hx-ficon'); if (ft) ft.style.viewTransitionName = 'hxf';
  home.querySelectorAll('.hx-crumb [data-fold]').forEach(b => b.onclick = () => { HS.folder = b.dataset.fold; homeNav(() => renderHome()); });
  home.querySelectorAll('.card').forEach(c => {
    const id = c.dataset.id, m = all.find(x => x.id === id);
    c.ondragstart = e => { HS.drag = id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', id); c.classList.add('dragging'); home.classList.add('dragging'); };
    c.ondragend = () => { HS.drag = null; c.classList.remove('dragging'); home.classList.remove('dragging'); };
    const open = async () => {
      if (m.cloudOnly) return pullNotebook(id);
      if (m.diskOnly || m.newer) return openFromDisk(m.dir, m.dirName);
      const nb = await DB.get('notebooks', id); c.classList.add('opening'); await new Promise(r => setTimeout(r, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 160)); closeHome(); if (nb && nb.id !== S.nb?.id) await openNotebook(nb);
    };
    c.onclick = async e => {
      if (e.target.closest('.acts,input,[data-cm]')) return;
      if (!PHONE || (PHONE_OPEN === 'app') !== !!e.target.closest('[data-inapp]')) return open();
      const win = previewWin();   // phone: the notes open in the system PDF viewer
      const saved = m.cloudOnly || !PV[id] ? null : await DB.get('notebooks', id).catch(() => null), hit = saved ? await pdfCached(id, pdfKeyOf(saved)).catch(() => null) : null;
      if (hit) return showPdf(hit, win);
      c.classList.add('busy');
      Promise.resolve(open()).then(() => S.nb?.id === id ? openInPreview(win) : win?.close(), () => win?.close());
    };
    c.onkeydown = e => { if (e.key === 'Enter' && e.target === c) open(); };
    c.querySelector('[data-cm]')?.addEventListener('click', e => { e.stopPropagation(); const mn = c.querySelector('.hx-menu'), was = mn.classList.contains('open'); closeDD(); if (!was) mn.classList.add('open'); });
    c.querySelector('[data-mv]')?.addEventListener('click', e => { e.stopPropagation(); closeDD(); moveDialog(m); });
    c.querySelector('[data-del]')?.addEventListener('click', async e => {
      e.stopPropagation(); closeDD();
      if (!confirm(`Delete "${m.name}" permanently?${m.file ? ' Its copy in your notes folder is deleted too.' : ''} This cannot be undone.`)) return;
      c.classList.add('leaving'); await deleteNotebook(id); await loadHome(); renderHome();
    });
    c.querySelector('[data-ren]')?.addEventListener('click', e => {
      e.stopPropagation(); closeDD();
      const t = c.querySelector('.t'); t.innerHTML = '<input>'; const inp = t.firstChild; inp.value = m.name; inp.focus(); inp.select();
      let done = false;
      const finish = async ok => {
        if (done) return; done = true;
        const v = inp.value.trim(); if (!ok || !v || v === m.name) return renderHome();
        if (S.nb?.id === id) { S.nb.name = v; $('#nbName').value = v; document.title = v + ' — Inkboard'; markSave(); await saveNow(); }
        else { const nb = await DB.get('notebooks', id); if (nb) { nb.name = v; nb.updated = Date.now(); await DB.put('notebooks', nb); const mm = HS.metas.find(x => x.id === id); if (mm) { mm.name = v; mm.updated = nb.updated; await DB.put('meta', mm); } } }
        await loadHome(); renderHome();
      };
      inp.onclick = ev => ev.stopPropagation();
      inp.onkeydown = ev => { ev.stopPropagation(); if (ev.key === 'Enter') finish(true); if (ev.key === 'Escape') finish(false); };
      inp.onblur = () => finish(true);
    });
  });
}

/* ================= top bar wiring ================= */
$('#btnLibrary').onclick = openHome;
$('#btnHelp').onclick = openHelp;
$('#btnSidebar').onclick = () => { $('#sidebar').classList.toggle('hidden'); LS.set('sidebar', !$('#sidebar').classList.contains('hidden')); if (!window.InkboardNative) setTimeout(fitPage, 220); };   // in the app the panel floats over the page: nothing to re-fit
if (LS.get('sidebar', !window.InkboardNative) === false) $('#sidebar').classList.add('hidden');   // the Android app starts with the pages panel hidden
$('#prevPage').onclick = () => gotoPage(S.pageIdx - 1);
$('#nextPage').onclick = () => gotoPage(S.pageIdx + 1);
$('#addPage').onclick = e => openAddPagePopover(e.currentTarget);
$('#pageInput').addEventListener('change', e => gotoPage((parseInt(e.target.value, 10) || 1) - 1));
$('#pageInput').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); });
$('#nbName').addEventListener('change', e => { S.nb.name = e.target.value.trim() || 'Untitled'; document.title = S.nb.name + ' — Inkboard'; markSave(); });
$('#nbName').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); });
$('#zoomIn').onclick = () => zoomAt(1.25, stage.clientWidth / 2, stage.clientHeight / 2);
$('#zoomOut').onclick = () => zoomAt(0.8, stage.clientWidth / 2, stage.clientHeight / 2);
$('#zoomPct').onclick = fitPage;
$('#btnPresent').onclick = togglePresent;
function togglePresent() {
  S.present = !S.present; document.body.classList.remove('peek'); document.body.classList.toggle('present', S.present);
  if (S.present && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
  if (!S.present && document.fullscreenElement) document.exitFullscreen?.();
  setTimeout(fitPage, 120);
}
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && S.present) { S.present = false; document.body.classList.remove('present'); setTimeout(fitPage, 120); } });

/* ================= notes folder (real files on disk) ================= */
// Layout: <notes folder>/<Name>.inkboard/{notebook.json, meta.json, files/<blob key>}
const FS = { dir: null };
async function fsPerm(ask) {
  if (!FS.dir) return false;
  const o = { mode: 'readwrite' };
  try { if (await FS.dir.queryPermission(o) === 'granted') return true; return !!ask && (await FS.dir.requestPermission(o)) === 'granted'; }
  catch { return false; }
}
async function chooseFolder() {
  if (!window.showDirectoryPicker) { toast(/Android/i.test(navigator.userAgent) ? 'Folders are not available on Android. Notes autosave on this device; use Export → Backup to move them.' : 'Saving to a folder needs Chrome or Edge', 4500); return false; }
  try {
    const h = await showDirectoryPicker({ id: 'inkboard-notes', mode: 'readwrite', startIn: 'documents' });
    FS.dir = h; await DB.put('blobs', h, '__fsroot'); toast('Notes folder: ' + h.name); updateSaveUI(); return true;
  } catch { return false; }
}
// Browsers forget folder access when they close. Ask again on the first click or key press
// (a permission request needs one), so the folder reconnects without visiting the dashboard.
// Chrome's prompt offers "Allow on every visit", which makes this a one-time question.
async function autoReconnectFolder() {
  if (!FS.dir || !FS.dir.requestPermission) return;
  const st = await FS.dir.queryPermission({ mode: 'readwrite' }).catch(() => 'denied');
  if (st !== 'prompt') return;
  const ask = () => {
    removeEventListener('pointerdown', ask, true); removeEventListener('keydown', ask, true);
    FS.dir.requestPermission({ mode: 'readwrite' }).then(async r => {
      if (r !== 'granted') return;
      toast('Notes folder reconnected. Tip: choose "Allow on every visit" so Inkboard never asks again.', 4000);
      updateSaveUI(); if (!home.hidden) { await loadHome(); renderHome(); }
    }).catch(() => {});
  };
  addEventListener('pointerdown', ask, true); addEventListener('keydown', ask, true);
}
function isDirty(nb = S.nb) { return !!nb && (!nb.savedAt || (nb.updated || 0) > nb.savedAt); }
function updateSaveUI() {
  const b = $('#btnSave'); if (!b || !S.nb) return;
  if (!window.showDirectoryPicker) { b.classList.remove('dirty'); b.innerHTML = icon('save') + 'Autosaved'; return; }
  const d = isDirty(), label = !FS.dir ? 'Save to folder…' : d ? 'Save changes' : 'Saved';
  b.classList.toggle('dirty', !!FS.dir && d);
  b.innerHTML = icon('save') + label;
}
async function writeFile(dir, name, data) { const fh = await dir.getFileHandle(name, { create: true }); const w = await fh.createWritable(); await w.write(data); await w.close(); }
async function fileExists(dir, name) { try { await dir.getFileHandle(name); return true; } catch { return false; } }
function blobKeysOf(nb) {
  const keys = new Set(Object.values(nb.sources || {}).map(s => s.blob));
  for (const p of nb.pages) { if (p.bg?.image) keys.add(p.bg.image); for (const it of p.items) if (it.t === 'img') { keys.add(it.key); if (it.ok) keys.add(it.ok); } }
  return keys;
}
async function uniqueDirName(name, id) {
  const base = (name || 'Notebook').replace(/[\\/:*?"<>|]+/g, '-').trim().slice(0, 80) || 'Notebook';
  for (let i = 1; ; i++) {
    const cand = (i === 1 ? base : `${base} ${i}`) + '.inkboard';
    try {
      const d = await FS.dir.getDirectoryHandle(cand);
      const m = JSON.parse(await (await (await d.getFileHandle('meta.json')).getFile()).text());
      if (m.id === id) return cand;
    } catch (e) { if (e.name === 'NotFoundError') return cand; }
  }
}
async function writeNotebook(nb, cover) {
  if (!nb.file) nb.file = await uniqueDirName(nb.name, nb.id);
  nb.updated = nb.updated || Date.now(); nb.savedAt = nb.updated;
  const d = await FS.dir.getDirectoryHandle(nb.file, { create: true }), fd = await d.getDirectoryHandle('files', { create: true });
  for (const k of blobKeysOf(nb)) { if (await fileExists(fd, k)) continue; const b = await DB.get('blobs', k); if (b) await writeFile(fd, k, b); }
  const meta = { id: nb.id, name: nb.name, updated: nb.updated, savedAt: nb.savedAt, file: nb.file, pages: nb.pages.length, kind: nb.pages.some(p => p.kind === 'pdf') ? 'pdf' : 'board', cover: cover || null , folder: nb.folder || '' };
  await writeFile(d, 'notebook.json', JSON.stringify({ format: 'inkboard', v: 2, notebook: nb }));
  await writeFile(d, 'meta.json', JSON.stringify(meta));
  await DB.put('notebooks', nb); await DB.put('meta', meta);
}
let savingFs = false;
// Autosave to the notes folder too (when the browser already allows it), so "unsaved changes" doesn't pile up.
let folderT = 0;
function folderSoon() {
  if (!FS.dir || !S.nb || S.nb.shared) return;
  clearTimeout(folderT); folderT = setTimeout(async function go() {
    if (drag || savingFs) { folderT = setTimeout(go, 3000); return; }
    const nb = S.nb; if (!nb || nb.shared || !isDirty(nb) || !(await fsPerm(false))) return;
    savingFs = true; try { await writeNotebook(nb, coverImage()); } catch (e) { console.warn('folder autosave', e); } savingFs = false; updateSaveUI();
  }, 20000);   /* wait for a pause in writing: a big notebook takes a moment to write out */
}
// quietly save every notebook with unsaved changes (dashboard open, folder allowed)
async function saveAllQuiet() {
  if (savingFs || !(await fsPerm(false))) return false; savingFs = true; let n = 0;
  try { for (const m of await DB.all('meta')) { const cur = m.id === S.nb?.id, nb = cur ? S.nb : await DB.get('notebooks', m.id); if (nb && !nb.shared && isDirty(nb)) { try { await writeNotebook(nb, cur ? coverImage() : m.cover); n++; } catch (e) { console.warn(e); } } } }
  finally { savingFs = false; }
  return n > 0;
}
async function saveChanges() {
  if (!S.nb || savingFs) return;
  if (!window.showDirectoryPicker) { await saveNow(); return toast('Saved on this device'); }
  if (S.editingText) finishText();
  await saveNow();
  if (!FS.dir && !(await chooseFolder())) return toast('Autosaved in this browser');
  if (!(await fsPerm(true))) return toast('Folder access not allowed. Your work is still autosaved in this browser.', 4000);
  savingFs = true; $('#btnSave').innerHTML = icon('save') + 'Saving…';
  try { await writeNotebook(S.nb, coverImage()); toast(`Saved to "${FS.dir.name}"`); }
  catch (e) { console.error(e); toast('Could not save: ' + e.message, 5000); }
  savingFs = false; updateSaveUI();
}
async function saveAll() {
  if (!(await fsPerm(true))) return;
  toast('Saving…', 60000); let n = 0;
  for (const m of HS.metas) {
    const cur = m.id === S.nb?.id, nb = cur ? S.nb : await DB.get('notebooks', m.id);
    if (nb && isDirty(nb)) { try { await writeNotebook(nb, cur ? coverImage() : m.cover); n++; } catch (e) { console.error(e); } }
  }
  toast(n ? `Saved ${n} notebook${n > 1 ? 's' : ''} to "${FS.dir.name}"` : 'Everything is already saved');
  updateSaveUI(); await loadHome(); renderHome();
}
async function scanFolder() {
  const out = [];
  try {
    for await (const [name, h] of FS.dir.entries()) {
      if (h.kind !== 'directory' || !name.endsWith('.inkboard')) continue;
      try { const m = JSON.parse(await (await (await h.getFileHandle('meta.json')).getFile()).text()); out.push({ ...m, dirName: name, dir: h }); } catch {}
    }
  } catch (e) { console.warn(e); }
  return out;
}
// load a notebook saved in the notes folder into the app (without opening it)
async function readDiskNotebook(dir, dirName) {
  const data = JSON.parse(await (await (await dir.getFileHandle('notebook.json')).getFile()).text());
  if (data.format !== 'inkboard' || !data.notebook) throw new Error('not an Inkboard notebook');
  const nb = data.notebook;
  try { const fd = await dir.getDirectoryHandle('files'); for await (const [k, h] of fd.entries()) if (h.kind === 'file' && !(await DB.has('blobs', k))) await DB.put('blobs', await h.getFile(), k); } catch {}
  nb.file = dirName || null; nb.savedAt = dirName ? nb.updated : 0;
  await DB.put('notebooks', nb);
  await DB.put('meta', { id: nb.id, name: nb.name, updated: nb.updated, savedAt: nb.savedAt, file: nb.file, pages: nb.pages.length, kind: nb.pages.some(p => p.kind === 'pdf') ? 'pdf' : 'board', cover: null, folder: nb.folder || '' });
  return nb;
}
async function openFromDisk(dir, dirName) {
  try {
    toast('Opening…', 8000);
    const nb = await readDiskNotebook(dir, dirName);
    closeHome();
    if (S.nb?.id === nb.id) S.nb = null;
    await openNotebook(nb); await saveNow(); toast('Opened ' + nb.name);
  } catch (e) { toast('Could not open: ' + e.message, 4000); }
}
async function importNotesFolder() {
  if (!window.showDirectoryPicker) return pickFile('#fileBackup', f => { closeHome(); importBackup(f); });
  try { const h = await showDirectoryPicker({ id: 'inkboard-import', startIn: 'documents' }); await openFromDisk(h, null); }
  catch (e) { if (e.name !== 'AbortError') toast('Pick a folder ending in .inkboard', 3500); }
}
$('#btnSave').onclick = saveChanges;

/* ================= pen tablet panel (XP-Pen Deco Mini 7) ================= */
const BTN_ACTS = [['radial', 'Radial menu'], ['eraser', 'Eraser'], ['pan', 'Pan'], ['laser', 'Laser'], ['select', 'Select'], ['undo', 'Undo'], ['none', 'Nothing']];
const DECO_KEYS = [['Key 1', 'P', 'Pen'], ['Key 2', 'E', 'Eraser'], ['Key 3', 'H', 'Highlighter'], ['Key 4', 'V', 'Select / move'], ['Key 5', '⌘ Z', 'Undo'], ['Key 6', 'Space (hold)', 'Pan'], ['Key 7', '→', 'Next page'], ['Key 8', 'F', 'Focus mode']];
function openTablet() {
  const T = S.tablet, lbl = v => (BTN_ACTS.find(a => a[0] === v) || [, v])[1];
  const sel = k => `<select data-k="${k}">${BTN_ACTS.map(([v, l]) => `<option value="${v}"${T[k] === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
  card.innerHTML = `<h2>Pen tablet</h2>
    <div class="sub">Tuned for the XP-Pen Deco Mini 7: 7 × 4.37 in active area (16:10), two pen buttons, 8 shortcut keys.</div>
    <div class="tgrid">
      <div><canvas id="tpad"></canvas><div id="tread" class="tread">Hover or write on the pad to test your pen.</div>
        <div class="btnrow"><button class="pbtn" data-clear>Clear pad</button><button class="pbtn" data-page>Add a 16:10 page that matches the tablet</button></div></div>
      <div class="tset">
        <div class="row"><label>Pressure</label><div class="seg">${[['soft', 'Soft'], ['normal', 'Normal'], ['firm', 'Firm']].map(([v, l]) => `<button data-curve="${v}" class="${T.curve === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
        <div class="row"><label>Thinnest line</label><input type="range" min="0" max="0.6" step="0.02" value="${T.min}" data-min><span class="val">${Math.round(T.min * 100)}%</span></div>
        <div class="row"><label>Lower button</label>${sel('btn2')}</div>
        <div class="row"><label>Upper button</label>${sel('btn1')}</div>
        <label class="toggle"><input type="checkbox" data-snap ${T.snap ? 'checked' : ''}> Hold still to snap a stroke into a shape</label>
        <label class="toggle"><input type="checkbox" data-ring ${T.sizeRing ? 'checked' : ''}> Show a pen-size ring instead of the normal pointer</label>
        <label class="toggle"><input type="checkbox" data-spen ${T.screenPens !== false ? 'checked' : ''}> Same pen thickness at every zoom and page size</label>
        <label class="toggle"><input type="checkbox" data-scrib ${T.scribble ? 'checked' : ''}> Scribble over ink to erase it</label>
        <label class="toggle"><input type="checkbox" data-palm ${T.palmErase ? 'checked' : ''}> Smartboard: palm rubs out (very wide touches erase)</label>
        <label class="toggle" style="gap:8px">Big-screen speed <select data-fast>${['Sharpest', 'Fast', 'Fastest (Maxhub / slow boards)'].map((t, i) => `<option value="${i}" ${fastLevel() === i ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="toggle"><input type="checkbox" data-finger ${T.fingerDraw ? 'checked' : ''}> Draw with finger (off: fingers pan and pinch-zoom, palm ignored)</label>
        <div class="note">Soft gives thick lines with light pressure; Firm needs more force. Pressure only affects pens with "Use pen pressure" on.</div>
      </div>
    </div>
    <h3>Set up the XP-Pen driver once</h3>
    <ol class="tablet-steps">
      <li><b>Work Area → Screen:</b> pick your built-in display only (not "All displays") and turn on <b>Proportional</b>, so circles stay round and the pen lands where you expect.</li>
      <li><b>Pen buttons:</b> set the lower button to <b>Right click</b> and the upper to <b>Middle click</b>. Inkboard turns those into the actions chosen above.</li>
      <li>Leave the driver's pressure curve straight and tune it here instead.</li>
      <li>In Inkboard, press <b>F</b> for focus mode. On a 16:10 page, the tablet surface then maps one-to-one onto the page.</li>
    </ol>
    <h3>Shortcut keys</h3>
    <div class="note">Choose what each of the 8 keys does. Then in the XP-Pen driver, set each key to send any keystroke (for example ⌃⌥1 to ⌃⌥8), click <b>Learn key</b> here and press that tablet key. Keys already set to the keystroke shown work right away.</div>
    <div class="kwrap"><div class="decobox"></div><div class="kmap"></div></div>
    <div class="btnrow"><button class="pbtn" data-kreset>Reset to suggested keys</button></div>`;
  modal.hidden = false; wireKeyMap(card);
  const pad = card.querySelector('#tpad'), pc = pad.getContext('2d'), read = card.querySelector('#tread');
  const sizePad = () => { const r = pad.getBoundingClientRect(), d = DPR(); pad.width = Math.round(r.width * d); pad.height = Math.round(r.height * d); pc.setTransform(d, 0, 0, d, 0, 0); pc.fillStyle = '#fff'; pc.fillRect(0, 0, r.width, r.height); pc.fillStyle = '#c3c8d2'; pc.font = '13px ' + FONT; pc.fillText('Write here', 14, 24); };
  sizePad();
  let last = null, lastBtn = '';
  const xy = ev => { const r = pad.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
  const show = e => {
    const raw = e.pressure || 0, cur = e.pointerType === 'pen' ? curvePressure(raw || 0.5) : 0.5;
    read.innerHTML = (e.pointerType === 'pen' ? `Device: <b>pen</b>` : `Device: <b>${esc(e.pointerType)}</b>${e.pointerType === 'mouse' ? ' (no pressure; if this is your tablet pen, restart the browser after installing the driver)' : ''}`) +
      ` · pressure ${raw.toFixed(2)} → <b>${cur.toFixed(2)}</b> · tilt ${e.tiltX || 0}°, ${e.tiltY || 0}°` + (lastBtn ? `<br>${lastBtn}` : '');
  };
  pad.oncontextmenu = e => e.preventDefault();
  pad.onpointerdown = e => {
    e.preventDefault(); pad.setPointerCapture(e.pointerId);
    const a = buttonAction(e);
    lastBtn = e.button === 0 && !a ? 'Last press: <b>tip</b> → draws' : `Last press: <b>${e.button === 2 ? 'lower button (right-click)' : e.button === 1 ? 'upper button (middle-click)' : 'eraser end'}</b> → ${lbl(a)}`;
    last = a ? null : xy(e); show(e);
  };
  pad.onpointermove = e => {
    show(e);
    if (!last || !(e.buttons & 1)) return;
    const pr = activePreset(), base = clamp(pr.size, 1, 30);
    pc.lineCap = 'round'; pc.strokeStyle = pr.kind === 'highlighter' ? '#111' : pr.color;
    for (const ev of (e.getCoalescedEvents ? e.getCoalescedEvents() : [e])) {
      const p = xy(ev), w = pr.pressure ? base * (0.3 + 1.4 * pressureOf(ev, pr)) : base;
      pc.lineWidth = Math.max(0.6, w); pc.beginPath(); pc.moveTo(last[0], last[1]); pc.lineTo(p[0], p[1]); pc.stroke(); last = p;
    }
  };
  pad.onpointerup = pad.onpointercancel = () => { last = null; };
  card.querySelector('[data-clear]').onclick = sizePad;
  card.querySelector('[data-page]').onclick = () => { closeModal(); S.pageSize = 'tablet'; savePrefs(); addBlankPage(S.pageIdx, { bg: S.defaultBg, size: 'tablet' }); toast('16:10 page added. Press F for focus mode'); };
  card.querySelectorAll('[data-curve]').forEach(b => b.onclick = () => { T.curve = b.dataset.curve; card.querySelectorAll('[data-curve]').forEach(x => x.classList.toggle('on', x === b)); savePrefs(); });
  const mi = card.querySelector('[data-min]'); mi.oninput = () => { T.min = +mi.value; mi.nextElementSibling.textContent = Math.round(T.min * 100) + '%'; savePrefs(); };
  card.querySelectorAll('select[data-k]').forEach(s => s.onchange = () => { T[s.dataset.k] = s.value; savePrefs(); });
  card.querySelector('[data-snap]').onchange = e => { T.snap = e.target.checked; savePrefs(); };
  card.querySelector('[data-ring]').onchange = e => { T.sizeRing = e.target.checked; savePrefs(); updateCursor(); };
  card.querySelector('[data-spen]').onchange = e => { T.screenPens = e.target.checked; savePrefs(); updateCursor(); };
  card.querySelector('[data-scrib]').onchange = e => { T.scribble = e.target.checked; savePrefs(); };
  card.querySelector('[data-palm]').onchange = e => { T.palmErase = e.target.checked; savePrefs(); };
  card.querySelector('[data-finger]').onchange = e => { T.fingerDraw = e.target.checked; savePrefs(); resizeCanvases(); };
  card.querySelector('[data-fast]').onchange = e => { T.fast = +e.target.value; savePrefs(); resizeCanvases(); toast(['Full sharpness', 'Fast mode', 'Fastest mode: ink a little softer, much less lag'][T.fast], 1600); };
}
{ const b = $('#btnLockView'); if (b) { if (navigator.maxTouchPoints > 0 && !PHONE) b.hidden = false; b.classList.toggle('on', !!S.tablet.lockView); b.onclick = () => setViewLock(!S.tablet.lockView); } }
{ const b = $('#btnTouch'); if (navigator.maxTouchPoints > 0 && !PHONE) b.hidden = false; b.classList.toggle('on', !!S.tablet.fingerDraw); b.onclick = () => setTouchWrites(!S.tablet.fingerDraw); }
// pages / bookmarks / contents panel: left or right side (per device — handy on a smartboard)
function applySidebarSide() { document.body.classList.toggle('side-right', LS.get('sideRight', false)); requestAnimationFrame(() => { resizeCanvases(); invalidate('bg', 'ink', 'live'); fitDock(); }); }
function swapSidebar() { LS.set('sideRight', !LS.get('sideRight', false)); applySidebarSide(); toast(LS.get('sideRight', false) ? 'Pages panel on the right' : 'Pages panel on the left', 1200); }
$('#btnSideSwap').onclick = swapSidebar;
applySidebarSide();
// full-screen page slider: drag to jump through the notebook (the pages panel is hidden in full screen)
{ const ps = $('#pgSlide'), r = ps.querySelector('input'); let t = 0;
  ps.addEventListener('pointerdown', e => e.stopPropagation());
  const placePS = () => { const pos = LS.get('pgSlidePos', null); if (!pos) { ps.style.left = ''; ps.style.top = ''; ps.style.transform = ''; return; }
    const w = ps.offsetWidth || 600, h = ps.offsetHeight || 46; ps.style.transform = 'none'; ps.style.left = clamp(pos.fx * innerWidth - w / 2, 4, innerWidth - w - 4) + 'px'; ps.style.top = clamp(pos.fy * innerHeight, 4, innerHeight - h - 4) + 'px'; };
  makeMovable(ps, 'pgSlidePos', (x, y) => { ps.style.transform = 'none'; ps.style.left = x + 'px'; ps.style.top = y + 'px'; });
  addEventListener('resize', placePS); new MutationObserver(placePS).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  r.addEventListener('input', () => { ps.dragging = true; ps.querySelector('.ps-n').textContent = `${r.value} / ${S.nb.pages.length}`; r.style.setProperty('--p', S.nb.pages.length > 1 ? ((r.value - 1) / (S.nb.pages.length - 1) * 100) + '%' : '0%'); clearTimeout(t); t = setTimeout(() => gotoPage(+r.value - 1), 60); });
  r.addEventListener('change', () => { ps.dragging = false; gotoPage(+r.value - 1); });
  ps.querySelector('[data-ps=prev]').onclick = () => gotoPage(S.pageIdx - 1);
  ps.querySelector('[data-ps=next]').onclick = () => gotoPage(S.pageIdx + 1);
}
$('#btnSettings').onclick = e => openSettings(e.currentTarget);

/* ================= ruler & protractor (Drawboard-style) ================= */
const RULER_W = 84;
function showGuide(kind) {
  const v = S.view, sc = v.scale, cx = (stage.clientWidth / 2 - v.x) / sc, cy = (stage.clientHeight / 2 - v.y) / sc;
  S.guide = kind === 'protractor' ? { kind, x: cx, y: cy + 110 / sc, a: 0, r: 210 / sc } : { kind: 'ruler', x: cx, y: cy, a: 0, len: Math.min(stage.clientWidth * 0.75, 1100) / sc };
  renderDock(); invalidate('live');
}
function toggleGuide(kind) { if (S.guide) { S.guide = null; renderDock(); invalidate('live'); } else showGuide(kind); }
function openGuideMenu(anchor) {
  menu(anchor, [
    { label: 'Ruler', icon: 'ruler', k: 'G', run: () => showGuide('ruler') },
    { label: 'Protractor', icon: 'protractor', run: () => showGuide('protractor') },
    ...(S.guide ? ['-', { label: 'Hide', icon: 'trash', run: () => { S.guide = null; renderDock(); invalidate('live'); } }] : []),
  ]);
}
function guideLocal(g, x, y) { const c = Math.cos(-g.a), s = Math.sin(-g.a), dx = x - g.x, dy = y - g.y; return [dx * c - dy * s, dx * s + dy * c]; }
function guideWorld(g, lx, ly) { const c = Math.cos(g.a), s = Math.sin(g.a); return [g.x + lx * c - ly * s, g.y + lx * s + ly * c]; }
function guideHit(x, y) {
  const g = S.guide; if (!g) return null;
  const sc = S.view.scale, [lx, ly] = guideLocal(g, x, y), D = 22 / sc;
  if (g.kind === 'ruler') {
    const W = RULER_W / sc, hl = g.len / 2;
    if (Math.hypot(lx - (hl - W * 0.5), ly - W * 0.5) < W * 0.3) return 'rotate';
    if (Math.abs(lx) <= hl && ly >= -D && ly <= W) return ly < D * 0.6 ? 'edge' : 'move';
    return null;
  }
  const d = Math.hypot(lx, ly);
  if (Math.hypot(lx - (g.r + 22 / sc), ly) < 16 / sc) return 'rotate';
  if (ly <= 8 / sc && Math.abs(d - g.r) < D) return 'edge';
  if (ly <= 8 / sc && d < g.r) return 'move';
  return null;
}
function guideSnap(x, y, size) {
  const g = S.guide;
  if (g.kind === 'ruler') { const [lx] = guideLocal(g, x, y), hl = g.len / 2; return guideWorld(g, clamp(lx, -hl, hl), -size / 2); }
  const [lx, ly] = guideLocal(g, x, y), a = clamp(Math.atan2(Math.min(ly, 0), lx), -Math.PI, 0), R = g.r + size / 2;
  return guideWorld(g, Math.cos(a) * R, Math.sin(a) * R);
}
function niceStep(min) { for (const m of [1, 2, 5, 10, 20, 50, 100, 200, 500]) if (m >= min) return m; return 1000; }
function drawGuide(ctx, sc) {
  const g = S.guide; if (!g) return;
  const norm = d => { d = Math.round(d) % 360; if (d > 180) d -= 360; if (d <= -180) d += 360; return d; };
  ctx.save(); ctx.translate(g.x, g.y); ctx.rotate(g.a);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const ink = 'rgba(20,24,30,.62)', acc = '#8f84e8';
  if (g.kind === 'ruler') {
    const W = RULER_W / sc, hl = g.len / 2;
    ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 16 * DPR(); ctx.shadowOffsetY = 3 * DPR();
    ctx.fillStyle = 'rgba(238,241,245,.88)'; ctx.beginPath(); ctx.roundRect(-hl, 0, g.len, W, 8 / sc); ctx.fill();
    ctx.shadowColor = 'transparent';
    const step = niceStep(7 / sc); ctx.strokeStyle = ink; ctx.lineWidth = 1 / sc; ctx.beginPath();
    for (let i = Math.ceil(-hl / step); i * step <= hl; i++) { const x = i * step, h = (i % 10 === 0 ? 22 : i % 5 === 0 ? 14 : 8) / sc; ctx.moveTo(x, 0); ctx.lineTo(x, h); }
    ctx.stroke();
    ctx.fillStyle = ink; ctx.font = `${10.5 / sc}px ${FONT}`;
    for (let i = Math.ceil(-hl / step / 10) * 10; i * step <= hl; i += 10) ctx.fillText(String(Math.abs(i / 10)), i * step, 32 / sc);
    ctx.fillStyle = acc; ctx.font = `600 ${15 / sc}px ${FONT}`; ctx.fillText(`${norm(g.a * 180 / Math.PI)}°`, 0, W * 0.7);
    const kx = hl - W * 0.5, ky = W * 0.5;
    ctx.beginPath(); ctx.arc(kx, ky, W * 0.26, 0, 7); ctx.fillStyle = 'rgba(143,132,232,.16)'; ctx.fill(); ctx.strokeStyle = acc; ctx.lineWidth = 1.5 / sc; ctx.stroke();
    ctx.beginPath(); ctx.arc(kx, ky, W * 0.13, -2.4, 1.4); ctx.stroke();
    ctx.lineWidth = 2 / sc; ctx.beginPath(); ctx.moveTo(-hl, 0); ctx.lineTo(hl, 0); ctx.stroke();
  } else {
    const r = g.r;
    ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 16 * DPR(); ctx.shadowOffsetY = 3 * DPR();
    ctx.fillStyle = 'rgba(238,241,245,.82)'; ctx.beginPath(); ctx.moveTo(-r, 0); ctx.arc(0, 0, r, Math.PI, 2 * Math.PI); ctx.closePath(); ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = ink; ctx.lineWidth = 1 / sc; ctx.beginPath();
    for (let d = 0; d <= 180; d++) { const t = Math.PI + d * Math.PI / 180, L = (d % 10 === 0 ? 20 : d % 5 === 0 ? 13 : 7) / sc; ctx.moveTo(Math.cos(t) * r, Math.sin(t) * r); ctx.lineTo(Math.cos(t) * (r - L), Math.sin(t) * (r - L)); }
    ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.moveTo(0, -8 / sc); ctx.lineTo(0, 8 / sc); ctx.stroke();
    ctx.fillStyle = ink; ctx.font = `${10 / sc}px ${FONT}`;
    for (let d = 0; d <= 180; d += 10) { const t = Math.PI + d * Math.PI / 180, rr = r - 32 / sc; ctx.fillText(String(180 - d), Math.cos(t) * rr, Math.sin(t) * rr); }
    const h = S.hover;
    if (h) {
      const [lx, ly] = guideLocal(g, h.x, h.y);
      if (ly < 0 && Math.hypot(lx, ly) < r * 1.4) {
        const a = Math.atan2(ly, lx), deg = Math.round(-a * 180 / Math.PI);
        ctx.strokeStyle = acc; ctx.lineWidth = 1.5 / sc; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, r * 0.22, a, 0); ctx.stroke();
        ctx.fillStyle = acc; ctx.font = `600 ${15 / sc}px ${FONT}`; ctx.fillText(`θ = ${deg}°`, 0, -r * 0.45);
      }
    }
    ctx.fillStyle = 'rgba(20,24,30,.5)'; ctx.font = `${11 / sc}px ${FONT}`; ctx.fillText(`rotation ${norm(g.a * 180 / Math.PI)}°`, 0, -r * 0.62);
    ctx.beginPath(); ctx.arc(r + 22 / sc, 0, 13 / sc, 0, 7); ctx.fillStyle = 'rgba(143,132,232,.18)'; ctx.fill(); ctx.strokeStyle = acc; ctx.lineWidth = 1.5 / sc; ctx.stroke();
    ctx.beginPath(); ctx.arc(r + 22 / sc, 0, 6 / sc, -2.4, 1.4); ctx.stroke();
  }
  ctx.restore();
}

/* ================= radial menu (Drawboard-style) ================= */
const radial = document.createElement('div'); radial.id = 'radial'; radial.hidden = true; document.body.appendChild(radial);
const lastClient = { x: innerWidth / 2, y: innerHeight / 2 };
window.addEventListener('pointermove', e => { lastClient.x = e.clientX; lastClient.y = e.clientY; }, { passive: true });
function openRadial(cx, cy) {
  closePopover();
  const items = [
    ...S.presets.slice(0, 5).map(p => ({ html: `<i class="rdot${p.kind === 'highlighter' ? ' hl' : ''}" style="background:${p.color}"></i>`, title: (p.kind === 'highlighter' ? 'Highlighter' : STYLES[p.style]?.label || 'Pen'), run: () => selectPreset(p.id), on: S.tool === 'ink' && S.activePreset === p.id })),
    { html: icon('eraser'), title: 'Eraser', run: () => setTool('eraser'), on: S.tool === 'eraser' },
    { html: icon('lasso'), title: 'Select', run: () => setTool('select'), on: S.tool === 'select' },
    { html: icon('laser'), title: 'Laser', run: () => setTool('laser'), on: S.tool === 'laser' },
  ];
  const R = 80, n = items.length;
  radial.innerHTML = items.map((it, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return `<button class="ritem${it.on ? ' on' : ''}" data-i="${i}" title="${esc(it.title)}" style="left:${105 + Math.cos(a) * R}px;top:${105 + Math.sin(a) * R}px">${it.html}</button>`; }).join('') +
    `<button class="rcenter" data-undo title="Undo">${icon('undo')}</button>`;
  radial.style.left = clamp(cx, 110, innerWidth - 110) - 105 + 'px'; radial.style.top = clamp(cy, 110, innerHeight - 110) - 105 + 'px';
  radial.hidden = false;
  radial.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.hasAttribute('data-undo')) return undo(); items[+b.dataset.i].run(); closeRadial(); };
}
function closeRadial() { radial.hidden = true; }
document.addEventListener('pointerdown', e => { if (!radial.hidden && !radial.contains(e.target)) closeRadial(); }, true);

/* ================= bookmarks ================= */
function toggleMark() {
  const p = curPage(); p.mark = !p.mark; markSave();
  document.querySelector(`.thumb[data-i="${S.pageIdx}"]`)?.classList.toggle('marked', !!p.mark);
  toast(p.mark ? 'Page bookmarked' : 'Bookmark removed');
}
// pages panel tabs: an icon and a label each, grouped as one control (the New look shows icons, with the label on the open tab)
(() => { const h = $('#thumbHead'), seg = document.createElement('div'); seg.className = 'tf-seg';
  for (const [sel, ic] of [['[data-tf="all"]', 'page'], ['[data-tf="marked"]', 'bookmark'], ['#btnToc', 'toc']]) { const b = h.querySelector(sel); if (!b) continue; const t = b.textContent; b.title ||= t; b.innerHTML = icon(ic, 'i tf-ic') + `<span class="tf-l">${t}</span>`; seg.appendChild(b); }
  h.prepend(seg); })();
$('#thumbHead').onclick = e => {
  if (e.target.closest('#btnPgSel')) return openPageGrid();
  const b = e.target.closest('[data-tf]'); if (!b) return;
  $('#thumbHead').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
  thumbsEl.classList.toggle('only-marked', b.dataset.tf === 'marked');
  if (b.dataset.tf === 'marked' && !S.nb.pages.some(p => p.mark)) toast('No bookmarks yet. Press M on a page to bookmark it', 2600);
};

/* ================= actions for tablet shortcut keys ================= */
const pickPen = () => selectPreset(S.presets.find(p => p.id === S.lastPen && p.kind === 'pen')?.id || S.presets.find(p => p.kind === 'pen')?.id || S.presets[0].id);
const pickHl = () => { const h = S.presets.find(p => p.id === S.lastHl && p.kind === 'highlighter') || S.presets.find(p => p.kind === 'highlighter'); if (h) selectPreset(h.id); };
const cyclePen = d => { const i = S.presets.findIndex(p => p.id === S.activePreset), n = S.presets.length; selectPreset(S.presets[((i + d) % n + n) % n].id); };
const resizeTool = f => { const sc = sizeChoices(); applySize(r2(clamp(sc.cur * f, 0.5, 160))); toast('Size ' + sizeChoices().cur, 700); };
const ACTIONS = {
  pen: ['Pen (last used)', pickPen], hl: ['Highlighter', pickHl], nextPen: ['Next pen', () => cyclePen(1)], prevPen: ['Previous pen', () => cyclePen(-1)],
  eraser: ['Eraser', () => setTool('eraser')], select: ['Select / lasso', () => setTool('select')], text: ['Text', () => setTool('text')],
  laser: ['Laser pointer', () => setTool('laser')], shape: ['Shapes', () => setTool('shape')], hand: ['Hand tool', () => setTool('hand')],
  panHold: ['Pan while held', () => {}], radial: ['Radial menu', () => openRadial(lastClient.x, lastClient.y)],
  undo: ['Undo', undo], redo: ['Redo', redo], ruler: ['Ruler on/off', () => toggleGuide('ruler')], scribble: ['Scribble-to-erase on/off', toggleScribble], calc: ['Calculator on/off', () => toggleCalc()], protractor: ['Protractor on/off', () => toggleGuide('protractor')],
  nextPage: ['Next page', () => gotoPage(S.pageIdx + 1)], prevPage: ['Previous page', () => gotoPage(S.pageIdx - 1)], newPage: ['New page', () => addBlankPage()],
  focus: ['Focus mode', togglePresent], fit: ['Fit page', fitPage], zoomIn: ['Zoom in', () => zoomAt(1.25, stage.clientWidth / 2, stage.clientHeight / 2)], zoomOut: ['Zoom out', () => zoomAt(0.8, stage.clientWidth / 2, stage.clientHeight / 2)],
  sizeUp: ['Pen size +', () => resizeTool(1.25)], sizeDown: ['Pen size −', () => resizeTool(0.8)], bookmark: ['Bookmark page', toggleMark],
  clear: ['Clear page', clearPage], timer: ['Timer', () => toggleTimer()], physics: ['Shapes & physics library', () => toggleLib()], save: ['Save changes', saveChanges], dashboard: ['Dashboard', openHome], none: ['Nothing', () => {}],
};
function comboOf(e) { return [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Cmd', e.code || e.key].filter(Boolean).join('+'); }
function prettyCombo(c) {
  const M = { Ctrl: '⌃', Alt: '⌥', Shift: '⇧', Cmd: '⌘', ArrowRight: '→', ArrowLeft: '←', ArrowUp: '↑', ArrowDown: '↓', BracketLeft: '[', BracketRight: ']', Escape: 'Esc', Minus: '−', Equal: '=' };
  return c.split('+').map(x => M[x] || x.replace(/^Key|^Digit|^Numpad/, '')).join(' ');
}
function runKeyBinding(e) {
  const combo = comboOf(e), row = S.tabletKeys.find(r => r.combo === combo);
  if (!row || !row.action || row.action === 'none' || !ACTIONS[row.action]) return false;
  e.preventDefault();
  if (row.action === 'panHold') { if (!spaceDown) { spaceDown = true; S.panCode = e.code; stage.classList.add('t-hand'); } return true; }
  if (!e.repeat) ACTIONS[row.action][1]();
  return true;
}
function decoSVG() {
  return `<svg viewBox="0 0 300 186" class="deco" aria-label="Deco Mini 7 layout"><rect x="1" y="1" width="298" height="184" rx="14" fill="#23262d" stroke="#3a3f48"/>
    ${S.tabletKeys.map((r, i) => `<rect x="14" y="${16 + i * 19.5}" width="34" height="15" rx="4" fill="${r.combo ? '#8f84e8' : '#3a3f48'}"/><text x="31" y="${26.5 + i * 19.5}" text-anchor="middle" font-size="9" font-family="sans-serif" fill="${r.combo ? '#ffffff' : '#cfd3db'}">${i + 1}</text>`).join('')}
    <rect x="66" y="16" width="218" height="136" rx="4" fill="#1a1c21" stroke="#4a515b" stroke-dasharray="4 3"/>
    <text x="175" y="82" text-anchor="middle" font-size="11" font-family="sans-serif" fill="#9aa1ad">Active area 7 × 4.37 in</text>
    <text x="175" y="98" text-anchor="middle" font-size="10" font-family="sans-serif" fill="#6c7380">16:10 · maps to your screen</text>
    <circle cx="150" cy="170" r="3" fill="#8f84e8"/></svg>`;
}
function wireKeyMap(card) {
  const km = card.querySelector('.kmap'), dz = card.querySelector('.decobox');
  const render = () => {
    dz.innerHTML = decoSVG();
    km.innerHTML = S.tabletKeys.map((r, i) => `<div class="krow"><span class="kn">Key ${i + 1}</span><select data-ka="${i}">${Object.entries(ACTIONS).map(([v, [l]]) => `<option value="${v}"${r.action === v ? ' selected' : ''}>${l}</option>`).join('')}</select><button class="pbtn klearn" data-learn="${i}">${r.combo ? `<kbd>${esc(prettyCombo(r.combo))}</kbd>` : 'Learn key'}</button></div>`).join('');
    km.querySelectorAll('[data-ka]').forEach(s => s.onchange = () => { S.tabletKeys[+s.dataset.ka].action = s.value; savePrefs(); });
    km.querySelectorAll('[data-learn]').forEach(b => b.onclick = () => {
      const i = +b.dataset.learn; b.textContent = 'Press the tablet key…'; b.classList.add('listening');
      const h = ev => {
        if (['Shift', 'Control', 'Alt', 'Meta'].includes(ev.key)) return;
        ev.preventDefault(); ev.stopImmediatePropagation(); window.removeEventListener('keydown', h, true);
        if (ev.key !== 'Escape') { const c = comboOf(ev); S.tabletKeys.forEach(r => { if (r.combo === c) r.combo = ''; }); S.tabletKeys[i].combo = c; savePrefs(); toast(`Key ${i + 1} → ${prettyCombo(c)}`); }
        render();
      };
      window.addEventListener('keydown', h, true);
    });
  };
  render();
  card.querySelector('[data-kreset]').onclick = () => { S.tabletKeys = DEFAULT_TKEYS.map(r => ({ ...r })); savePrefs(); render(); };
}

/* ================= physics & shapes library panel ================= */
const lib = $('#lib');
let libQ = '';
// New shapes start at a comfortable on-screen size, whatever the page size or zoom.
const placeScale = (dw = 300, dh = 200) => { const p = curPage(); return clamp(Math.min(0.85 / S.view.scale, (p ? p.w * 0.45 : 1e4) / dw, (p ? p.h * 0.45 : 1e4) / dh), 0.5, 8); };
function newSym(kind, x, y) { const d = SYMS[kind], k = placeScale(d.w, d.h), it = { t: 'sym', kind, x, y, w: d.w * k, h: d.h * k, color: S.sym.color, size: r2(S.sym.size * penK()), nat: S.sym.nat, rot: 0 };
  if (SOLID_KINDS[kind]) { it.d3 = defaultD3(kind); const b = solidDrawing(kind, it.d3).box; it.h = it.w * b.h / b.w; }   // a real 3D solid: turn it, unfold it, cut it open (double-tap it)
  return it; }
// ---------- 3D solid editor: drag to turn, Solid / Cut open / Net, sizes, labels ----------
function solidAt(P) { const p = curPage(); return p && p.items.slice().reverse().find(i => i.t === 'sym' && i.d3 && P.x >= i.x && P.x <= i.x + i.w && P.y >= i.y && P.y <= i.y + i.h); }
function openSolid(id) {
  const page = curPage(), it0 = page?.items.find(i => i.id === id); if (!it0?.d3) return;
  document.querySelector('.solid-ed')?.remove();
  const d3 = JSON.parse(JSON.stringify(it0.d3)), u = it0.w / (solidDrawing(it0.kind, it0.d3).box.w * 100);
  const ed = document.createElement('div'); ed.className = 'solid-ed';
  const name = { cube: 'Cube / cuboid', cylinder: 'Cylinder', cone: 'Cone', sphere: 'Sphere' }[it0.kind];
  ed.innerHTML = `<div class="se-card"><div class="se-head"><b>${name}</b><span class="se-tip">Drag the shape to turn it</span><button class="ibtn" data-x title="Close">${icon('x')}</button></div>
    <canvas width="760" height="520"></canvas>
    <div class="se-modes">${[['solid', 'Solid'], ['cut', 'Cut open'], ['net', 'Unfold (net)']].map(([m, n]) => `<button data-m="${m}">${n}</button>`).join('')}</div>
    <div class="se-dims">${DIMS[it0.kind].map(([k, n]) => `<label><span>${n}</span><input type="range" min="0.2" max="3" step="0.05" data-d="${k}" value="${d3.dims[k]}"><b data-o="${k}">${d3.dims[k]}</b></label>`).join('')}</div>
    <div class="se-foot"><label class="toggle"><input type="checkbox" data-l ${d3.labels ? 'checked' : ''}> Labels</label>
      <button class="pbtn" data-reset>Reset view</button><span style="flex:1"></span><button class="pbtn" data-cancel>Cancel</button><button class="pbtn primary" data-ok>Put on page</button></div></div>`;
  document.body.appendChild(ed);
  const cv = ed.querySelector('canvas'), ctx = cv.getContext('2d');
  const draw = () => {
    ed.querySelectorAll('[data-m]').forEach(b => b.classList.toggle('on', b.dataset.m === d3.mode));
    ed.querySelector('.se-tip').textContent = d3.mode === 'net' ? 'The flat net: dashed lines are the folds' : 'Drag the shape to turn it';
    const b = solidDrawing(it0.kind, d3).box, s = Math.min((cv.width - 70) / (b.w * 100), (cv.height - 70) / (b.h * 100)), W = b.w * 100 * s, H = b.h * 100 * s;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height);
    DARK = false; drawOps(ctx, solidOps({ ...it0, rot: 0, flip: false, x: (cv.width - W) / 2, y: (cv.height - H) / 2, w: W, h: H, color: lum(it0.color || '#111111') > 0.8 ? '#111111' : it0.color, size: 2.4 / s, d3 }, builder));
  };
  let rot = null;
  cv.addEventListener('pointerdown', e => { if (d3.mode === 'net') return; rot = { x: e.clientX, y: e.clientY, yaw: d3.yaw, pitch: d3.pitch }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (!rot) return; d3.view = 'ortho'; d3.yaw = rot.yaw + (e.clientX - rot.x) * 0.5; d3.pitch = clamp(rot.pitch + (e.clientY - rot.y) * 0.5, -89, 89); draw(); });
  const endRot = () => { rot = null; }; cv.addEventListener('pointerup', endRot); cv.addEventListener('pointercancel', endRot);
  ed.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { d3.mode = b.dataset.m; draw(); });
  ed.querySelectorAll('[data-d]').forEach(r => r.oninput = () => { d3.dims[r.dataset.d] = +r.value; ed.querySelector(`[data-o="${r.dataset.d}"]`).textContent = r.value; draw(); });
  ed.querySelector('[data-l]').onchange = e => { d3.labels = e.target.checked; draw(); };
  ed.querySelector('[data-reset]').onclick = () => { const d = defaultD3(it0.kind); d3.yaw = d.yaw; d3.pitch = d.pitch; d3.view = d.view; draw(); };
  const close = () => ed.remove();
  ed.querySelector('[data-x]').onclick = close; ed.querySelector('[data-cancel]').onclick = close;
  ed.addEventListener('pointerdown', e => { if (e.target === ed) close(); });
  ed.addEventListener('keydown', e => e.stopPropagation());
  ed.querySelector('[data-ok]').onclick = () => {
    const pg = curPage(), cur = pg.items.find(i => i.id === id); if (!cur) return close();
    const b = solidDrawing(cur.kind, d3).box, w = b.w * 100 * u, h = b.h * 100 * u, cx = cur.x + cur.w / 2, cy = cur.y + cur.h / 2;
    const before = pg.items; pg.items = pg.items.map(i => i.id === id ? { ...i, d3, w, h, x: cx - w / 2, y: cy - h / 2 } : i); commit(pg, before);
    invalidate('ink'); if (S.sel.size) updateSelBar(); close();
  };
  draw();
}

const SYM_QUICK = ['cube', 'cylinder', 'sphere', 'cone', 'axes3', 'axes2'];
const symIconCache = new Map();
function symIcon(k) {   // the shape's own drawing as a small picture for the toolbar
  if (symIconCache.has(k)) return symIconCache.get(k);
  const d = SYMS[k], ops = symOps({ t: 'sym', kind: k, x: 0, y: 0, w: d.w, h: d.h, color: '#000', size: Math.max(d.w, d.h) / 14 }), pad = Math.max(d.w, d.h) * 0.08;
  const paths = ops.filter(o => o.d).map(o => `<path d="${o.d}" fill="${o.fill ? 'currentColor' : 'none'}" fill-opacity="${o.fill ? 0.25 : 0}" stroke="${o.stroke ? 'currentColor' : 'none'}" stroke-width="${o.width || 0}" stroke-linecap="round" stroke-linejoin="round"${o.dash ? ` stroke-dasharray="${o.dash.join(' ')}"` : ''}/>`).join('');
  const svg = `<svg class="ic" viewBox="${-pad} ${-pad} ${d.w + pad * 2} ${d.h + pad * 2}" width="20" height="20">${paths}</svg>`;
  symIconCache.set(k, svg); return svg;
}
function openSymPopover(anchor) {
  const v = S.sym.size;
  openPopover(anchor, `<div class="pp-slider"><div class="pp-sl-top"><span>Thickness</span><b data-v>${v}</b></div><input type="range" min="0.5" max="12" step="0.5" value="${v}" data-r></div>
    <label class="toggle" style="margin-top:8px"><input type="checkbox" data-nat ${S.sym.nat ? 'checked' : ''}> Natural colours</label>
    <button class="pbtn" data-lib style="margin-top:8px">${icon('atom')}All shapes…</button>`, p => {
    const r = p.querySelector('[data-r]'), out = p.querySelector('[data-v]');
    r.oninput = () => { S.sym.size = +r.value; S.sym.qsSized = true; out.textContent = r.value; savePrefs(); invalidate('live'); };
    p.querySelector('[data-nat]').onchange = e => { S.sym.nat = e.target.checked; savePrefs(); invalidate('live'); };
    p.querySelector('[data-lib]').onclick = () => { closePopover(); toggleLib(true); };
  });
}
function toggleLib(force) {
  const show = force ?? lib.hidden;
  lib.hidden = !show;
  if (show) { if (S.tool !== 'sym') setTool('sym'); renderLib(); }
  else if (S.tool === 'sym') pickPen();
}
function renderLib(keepFocus) {
  const q = libQ.trim().toLowerCase(), chName = k => (CHAPTERS.find(c => c[0] === k) || [, ''])[1];
  const list = Object.entries(SYMS).filter(([k, d]) => q ? (d.name + ' ' + (d.kw || '') + ' ' + chName(d.ch)).toLowerCase().includes(q) : d.ch === S.sym.chapter);
  lib.innerHTML = `<div class="lib-head"><b>Shapes &amp; physics</b><button class="ibtn" data-x title="Close (K)">${icon('x')}</button></div>
    <input id="libQ" placeholder="Search: proton, lens, diode, axes…" value="${esc(libQ)}" spellcheck="false">
    <div class="lib-ch">${CHAPTERS.map(([k, n]) => `<button data-ch="${k}" class="${!q && S.sym.chapter === k ? 'on' : ''}">${n}</button>`).join('')}</div>
    <div class="lib-grid">${list.map(([k, d]) => `<button class="lib-it${S.tool === 'sym' && S.sym.kind === k ? ' on' : ''}" data-k="${k}" title="${esc(d.name)}"><canvas width="160" height="112"></canvas><span>${esc(d.name)}</span></button>`).join('') || '<div class="note">Nothing matches. Try another word.</div>'}</div>
    <div class="lib-foot"><label class="toggle"><input type="checkbox" data-nat ${S.sym.nat ? 'checked' : ''}> Natural colours</label><button class="pbtn" data-table>${icon('table')}Table…</button></div>
    <div class="note" style="margin:0 12px 10px">Click a shape, then click the page to drop it, or drag to size it. Keep clicking to place more. Select it later to move, resize, rotate or recolour.</div>`;
  lib.querySelectorAll('.lib-it').forEach(b => {
    const k = b.dataset.k, d = SYMS[k], cv = b.querySelector('canvas'), ctx = cv.getContext('2d'), pad = 14;
    const s = Math.min((cv.width - pad * 2) / d.w, (cv.height - pad * 2) / d.h);
    DARK = false; ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.setTransform(s, 0, 0, s, (cv.width - d.w * s) / 2, (cv.height - d.h * s) / 2);
    drawOps(ctx, symOps({ t: 'sym', kind: k, x: 0, y: 0, w: d.w, h: d.h, color: S.sym.color, nat: S.sym.nat, size: clamp(2.4 / s, 1.2, 7) }));
    b.onclick = () => { S.sym.kind = k; savePrefs(); setTool('sym'); renderLib(); };
  });
  const qi = lib.querySelector('#libQ');
  qi.oninput = () => { libQ = qi.value; renderLib(true); };
  qi.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') { libQ = ''; renderLib(); } };
  if (keepFocus) { qi.focus(); qi.setSelectionRange(qi.value.length, qi.value.length); }
  lib.querySelectorAll('[data-ch]').forEach(b => b.onclick = () => { S.sym.chapter = b.dataset.ch; libQ = ''; savePrefs(); renderLib(); lib.querySelector('.lib-grid').scrollTop = 0; });
  lib.querySelector('[data-x]').onclick = () => toggleLib(false);
  lib.querySelector('[data-nat]').onchange = e => { S.sym.nat = e.target.checked; savePrefs(); renderLib(); invalidate('live'); };
  lib.querySelector('[data-table]').onclick = e => openTablePicker(e.currentTarget);
}
function rotSel(d) { const p = curPage(), before = p.items, b = selBBox(); if (!b) return; const cx = b.x + b.w / 2, cy = b.y + b.h / 2; p.items = before.map(it => S.sel.has(it.id) ? rotateItem(it, d, cx, cy) : it); commit(p, before); invalidate('ink'); updateSelBar(); }
function flipSel() { const p = curPage(), before = p.items; p.items = before.map(it => S.sel.has(it.id) && it.t === 'sym' ? { ...it, flip: !it.flip } : it); commit(p, before); invalidate('ink'); updateSelBar(); }

/* ================= tables ================= */
let cellEd = null;
function openTablePicker(anchor) {
  const R = 12, Cn = 10;
  openPopover(anchor, `<h4>Insert table</h4><div class="tpick" style="grid-template-columns:repeat(${Cn},20px)">${Array.from({ length: R * Cn }, (_, i) => `<i data-r="${Math.floor(i / Cn) + 1}" data-c="${i % Cn + 1}"></i>`).join('')}</div><div class="note" data-lbl>Pick a size</div>
    <div class="tp-own">Or <input type="number" min="1" max="60" value="15" data-tr> rows × <input type="number" min="1" max="30" value="4" data-tc> columns <button class="pbtn" data-tgo>Insert</button></div>
    <div class="note">Drag a column or row line to resize it; drag a side handle to stretch the whole table.</div>`, el => {
    el.querySelector('[data-tgo]').onclick = () => { const r = clamp(+el.querySelector('[data-tr]').value || 1, 1, 60), c = clamp(+el.querySelector('[data-tc]').value || 1, 1, 30); closePopover(); insertTable(r, c); };
    el.querySelectorAll('.tp-own input').forEach(i => i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') el.querySelector('[data-tgo]').click(); });
    const cells = [...el.querySelectorAll('.tpick i')], lbl = el.querySelector('[data-lbl]');
    cells.forEach(c => {
      c.onmouseenter = () => { const r = +c.dataset.r, k = +c.dataset.c; cells.forEach(x => x.classList.toggle('on', +x.dataset.r <= r && +x.dataset.c <= k)); lbl.textContent = `${r} × ${k} table`; };
      c.onclick = () => { closePopover(); insertTable(+c.dataset.r, +c.dataset.c); };
    });
  });
}
function insertTable(rows, cols) {
  const p = curPage(), v = S.view, k = placeScale(170 * cols, 56 * rows), cw = 170 * k, rh = 56 * k, w = cols * cw, h = rows * rh;
  const cx = clamp((stage.clientWidth / 2 - v.x) / v.scale, w / 2, Math.max(w / 2, p.w - w / 2)), cy = clamp((stage.clientHeight / 2 - v.y) / v.scale, h / 2, Math.max(h / 2, p.h - h / 2));
  const it = { id: uid(), t: 'table', x: cx - w / 2, y: cy - h / 2, w, h, rows, cols, cells: Array.from({ length: rows }, () => Array(cols).fill('')), fs: 24 * k, color: S.text.color, header: true };
  const before = p.items; p.items = [...before, it]; commit(p, before);
  setTool('select'); S.sel = new Set([it.id]); updateSelBar(); invalidate('ink');
  setTimeout(() => editCell(it, 0, 0), 30);
}
// Column widths and row heights can differ: it.cf / it.rf hold each one's share (they add up to 1). Missing or stale = all equal.
const tFr = (a, n) => a && a.length === n ? a : Array(n).fill(1 / n);
const tColX = (it, c) => { const f = tFr(it.cf, it.cols); let s = 0; for (let i = 0; i < c; i++) s += f[i]; return it.x + s * it.w; };
const tRowY = (it, r) => { const f = tFr(it.rf, it.rows); let s = 0; for (let i = 0; i < r; i++) s += f[i]; return it.y + s * it.h; };
/* ---------- Sticky notes: a small note icon on the page; tap it to open a card you write in.
   In the exported PDF (Drive / Study Hub) the card is printed open, with the handwriting, where the note sits. ---------- */
const NOTE_COLS = ['#fde68a', '#fbcfe8', '#bfdbfe', '#bbf7d0', '#fed7aa'];
function noteIconOps(it) {
  const { x, y, w, h } = it, f = w * 0.3, c = it.color || NOTE_COLS[0], ink = (it.strokes || []).length;
  return [
    { d: `M${r2(x)} ${r2(y)}H${r2(x + w)}V${r2(y + h - f)}L${r2(x + w - f)} ${r2(y + h)}H${r2(x)}Z`, fill: c, fillAlpha: 1, raw: 1, stroke: '#8a7a3a', width: w * 0.04, alpha: 0.55 },
    { d: `M${r2(x + w)} ${r2(y + h - f)}H${r2(x + w - f)}V${r2(y + h)}Z`, fill: '#000000', fillAlpha: 0.16, raw: 1 },
    ...(ink ? [{ d: `M${r2(x + w * 0.22)} ${r2(y + h * 0.32)}H${r2(x + w * 0.78)}M${r2(x + w * 0.22)} ${r2(y + h * 0.52)}H${r2(x + w * 0.62)}`, stroke: '#6b5a1e', width: w * 0.07, alpha: 0.75 }] : []),
  ];
}
function noteCardPos(it, pw, ph) { const cw = it.cw, ch = it.ch; return { X: clamp(it.x, 0, Math.max(0, pw - cw)), Y: clamp(it.y, 0, Math.max(0, ph - ch)), cw, ch }; }
function noteCardOps(it, pw = 1e9, ph = 1e9) {
  const { X, Y, cw, ch } = noteCardPos(it, pw, ph), c = it.color || NOTE_COLS[0], ops = [];
  ops.push({ d: `M${r2(X)} ${r2(Y)}H${r2(X + cw)}V${r2(Y + ch)}H${r2(X)}Z`, fill: c, fillAlpha: 0.97, raw: 1, stroke: '#8a7a3a', width: cw * 0.004, alpha: 0.5 });
  ops.push({ d: `M${r2(X + cw * 0.38)} ${r2(Y - ch * 0.03)}H${r2(X + cw * 0.62)}V${r2(Y + ch * 0.05)}H${r2(X + cw * 0.38)}Z`, fill: '#e8a0a0', fillAlpha: 0.8, raw: 1 });   // tape
  for (const st of it.strokes || []) ops.push({ d: svgFromOutline(getStroke(st.pts.map(([px, py, pr]) => [X + px * cw, Y + py * ch, pr]), { size: st.size * cw, thinning: 0.55, smoothing: 0.5, streamline: 0.4, simulatePressure: !st.pen, last: true })), fill: st.color, fillAlpha: 1, raw: 1 });
  return ops;
}
function noteAt(x, y) { const its = S.nb ? curPage().items : [], pad = 6 / S.view.scale; for (let i = its.length - 1; i >= 0; i--) { const n = its[i]; if (n.t === 'note' && x >= n.x - pad && x <= n.x + n.w + pad && y >= n.y - pad && y <= n.y + n.h + pad) return n; } return null; }
function insertNote() {
  const p = curPage(), v = S.view, sz = 34 / Math.max(0.3, v.scale) * 1, cw = Math.min(p.w * 0.36, 560), ch = cw * 0.78;
  const x = clamp((stage.clientWidth * 0.62 - v.x) / v.scale, 0, p.w - sz), y = clamp((stage.clientHeight * 0.3 - v.y) / v.scale, 0, p.h - sz);
  const it = { id: uid(), t: 'note', x, y, w: sz, h: sz, cw, ch, color: NOTE_COLS[0], strokes: [] };
  const before = p.items; p.items = [...before, it]; commit(p, before); invalidate('ink'); openNote(it);
}
let NOTE_ED = null;
function closeNote() { NOTE_ED?.save(); NOTE_ED?.el.remove(); NOTE_ED = null; }
function openNote(n) {
  closeNote(); const p = curPage(), v = S.view, r = stage.getBoundingClientRect();
  const el = document.createElement('div'); el.className = 'note-ed'; el.style.setProperty('--nc', n.color || NOTE_COLS[0]);
  const W = Math.min(420, innerWidth - 24), H = Math.round(W * n.ch / n.cw);
  el.style.width = W + 'px';
  el.innerHTML = `<div class="ne-top"><span class="ne-tape"></span>${NOTE_COLS.map(c => `<button class="ne-c${c === (n.color || NOTE_COLS[0]) ? ' on' : ''}" data-c="${c}" style="--c:${c}"></button>`).join('')}<span class="grow"></span>
    ${['#1f1d2b', '#2f6fde', '#d6455d'].map((c, i) => `<button class="ne-ink${i ? '' : ' on'}" data-ink="${c}" style="--c:${c}"></button>`).join('')}
    <button data-undo title="Undo">${icon('undo')}</button><button data-del title="Delete note">${icon('trash')}</button><button data-x title="Close">${icon('x')}</button></div>
    <canvas style="height:${H}px"></canvas><div class="ne-hint">Write with the pen · tap ✕ when done</div>`;
  document.body.appendChild(el);
  const sx = r.left + v.x + (n.x + n.w) * v.scale + 8, sy = r.top + v.y + n.y * v.scale;
  el.style.left = clamp(sx, 8, innerWidth - W - 8) + 'px'; el.style.top = clamp(sy, 60, innerHeight - H - 70) + 'px';
  const cv = el.querySelector('canvas'), dpr = Math.min(2, devicePixelRatio || 1); cv.width = W * dpr; cv.height = H * dpr; const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
  let strokes = (n.strokes || []).map(s => ({ ...s })), cur = null, color = '#1f1d2b', penSeen = !!LS.get('seenPen', 0), dirty = false, nc = n.color || NOTE_COLS[0];
  const draw = () => { ctx.clearRect(0, 0, W, H); for (const s of [...strokes, ...(cur ? [cur] : [])]) { ctx.fillStyle = s.color; ctx.fill(new Path2D(svgFromOutline(getStroke(s.pts.map(([x, y, pr]) => [x * W, y * H, pr]), { size: s.size * W, thinning: 0.55, smoothing: 0.5, streamline: 0.4, simulatePressure: !s.pen, last: s !== cur }))));} };
  const pt = e => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height, e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5]; };
  cv.onpointerdown = e => { if (e.pointerType === 'pen') penSeen = true; if (penSeen && e.pointerType === 'touch') return; e.preventDefault(); cv.setPointerCapture(e.pointerId); cur = { pts: [pt(e)], color, size: 0.0085, pen: e.pointerType === 'pen', id: e.pointerId }; };
  cv.onpointermove = e => { if (!cur || e.pointerId !== cur.id) return; for (const x of (e.getCoalescedEvents?.() || [e])) cur.pts.push(pt(x)); draw(); };
  cv.onpointerup = cv.onpointercancel = e => { if (!cur || e.pointerId !== cur.id) return; delete cur.id; strokes.push(cur); cur = null; dirty = true; draw(); };
  el.addEventListener('pointerdown', e => e.stopPropagation()); el.addEventListener('keydown', e => e.stopPropagation());
  el.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.c) { nc = b.dataset.c; el.style.setProperty('--nc', nc); el.querySelectorAll('.ne-c').forEach(x => x.classList.toggle('on', x === b)); dirty = true; }
    if (b.dataset.ink) { color = b.dataset.ink; el.querySelectorAll('.ne-ink').forEach(x => x.classList.toggle('on', x === b)); }
    if (b.hasAttribute('data-undo')) { strokes.pop(); dirty = true; draw(); }
    if (b.hasAttribute('data-x')) closeNote();
    if (b.hasAttribute('data-del')) { NOTE_ED = null; el.remove(); const pg = curPage(), before = pg.items; pg.items = before.filter(i => i.id !== n.id); commit(pg, before); invalidate('ink'); }
  };
  NOTE_ED = { el, id: n.id, save: () => {
    if (!dirty) return; const pg = curPage(), before = pg.items, cur0 = before.find(i => i.id === n.id); if (!cur0) return;
    pg.items = before.map(i => i.id === n.id ? { ...cur0, color: nc, strokes: strokes.map(s => ({ pts: s.pts.map(([x, y, pr]) => [Math.round(x * 1e4) / 1e4, Math.round(y * 1e4) / 1e4, Math.round(pr * 100) / 100]), color: s.color, size: s.size, pen: s.pen })) } : i);
    commit(pg, before); invalidate('ink');
  } };
  draw();
}
function tableOps(it) {
  const { x, y, w, h, rows, cols, color } = it, lw = 1.6 * it.fs / 24, ops = [];
  if (it.header) ops.push({ d: `M${r2(x)} ${r2(y)}H${r2(x + w)}V${r2(tRowY(it, 1))}H${r2(x)}Z`, fill: color, fillAlpha: 0.09 });
  let d = `M${r2(x)} ${r2(y)}H${r2(x + w)}V${r2(y + h)}H${r2(x)}Z`;
  for (let r = 1; r < rows; r++) d += `M${r2(x)} ${r2(tRowY(it, r))}H${r2(x + w)}`;
  for (let c = 1; c < cols; c++) d += `M${r2(tColX(it, c))} ${r2(y)}V${r2(y + h)}`;
  ops.push({ d, stroke: color, width: lw, alpha: 1 });
  it.cells.forEach((row, r) => row.forEach((s, c) => {
    if (!s) return; const lines = s.split('\n'), lh = it.fs * 1.2;
    lines.forEach((ln, i) => ops.push({ text: ln, x: r2((tColX(it, c) + tColX(it, c + 1)) / 2), y: r2((tRowY(it, r) + tRowY(it, r + 1)) / 2 + (i - (lines.length - 1) / 2) * lh), fs: it.fs, fill: color, bold: it.header && r === 0, align: 'center', alpha: 1 }));
  }));
  return ops;
}
function cellAt(it, x, y) { let r = 0, c = 0; while (r < it.rows - 1 && y >= tRowY(it, r + 1)) r++; while (c < it.cols - 1 && x >= tColX(it, c + 1)) c++; return [r, c]; }
function tableAt(x, y) { return [...curPage().items].reverse().find(it => it.t === 'table' && x >= it.x && x <= it.x + it.w && y >= it.y && y <= it.y + it.h); }
function editCell(it, r, c) {
  finishCell();
  const cw = tColX(it, c + 1) - tColX(it, c), rh = tRowY(it, r + 1) - tRowY(it, r), v = S.view, ta = document.createElement('textarea');
  ta.className = 'cell-editor'; ta.value = it.cells[r][c] || ''; ta.spellcheck = false;
  Object.assign(ta.style, { left: v.x + tColX(it, c) * v.scale + 'px', top: v.y + tRowY(it, r) * v.scale + 'px', width: cw * v.scale + 'px', height: rh * v.scale + 'px', fontSize: it.fs * v.scale + 'px', color: it.color, fontWeight: it.header && r === 0 ? 600 : 400, paddingTop: Math.max(0, (rh - it.fs * 1.25) / 2) * v.scale + 'px' });
  stage.appendChild(ta); ta.focus(); ta.select();
  cellEd = { ta, id: it.id, r, c };
  ta.onkeydown = e => {
    e.stopPropagation();
    if (e.key === 'Tab') {
      e.preventDefault(); finishCell();
      let cur = curPage().items.find(x => x.id === it.id); if (!cur) return;
      let nr = r, nc = c + (e.shiftKey ? -1 : 1);
      if (nc >= cur.cols) { nc = 0; nr++; } if (nc < 0) { nc = cur.cols - 1; nr--; }
      if (nr < 0) return;
      if (nr >= cur.rows) { tableEdit(cur.id, 'row+'); cur = curPage().items.find(x => x.id === it.id); }
      editCell(cur, nr, nc);
    } else if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey)) { e.preventDefault(); finishCell(); }
  };
  ta.onblur = () => setTimeout(() => { if (cellEd?.ta === ta) finishCell(); }, 0);
}
function finishCell() {
  const ce = cellEd; if (!ce) return; cellEd = null;
  const v = ce.ta.value.replace(/\s+$/, ''); ce.ta.remove();
  const p = curPage(), before = p.items, t = before.find(x => x.id === ce.id);
  if (!t || (t.cells[ce.r]?.[ce.c] || '') === v) return;
  const cells = t.cells.map(row => row.slice()); cells[ce.r][ce.c] = v;
  p.items = before.map(x => x.id === ce.id ? { ...t, cells } : x); commit(p, before); invalidate('ink');
}
function tableEdit(id, op) {
  const p = curPage(), before = p.items, t = before.find(x => x.id === id); if (!t) return;
  const cw = t.w / t.cols, rh = t.h / t.rows; let n = { ...t, cells: t.cells.map(r => r.slice()) };
  if (op === 'row+') { n.rows++; n.h += rh; n.cells.push(Array(t.cols).fill('')); }
  if (op === 'col+') { n.cols++; n.w += cw; n.cells.forEach(r => r.push('')); }
  if (op === 'row-' && t.rows > 1) { n.rows--; n.h -= rh; n.cells.pop(); }
  if (op === 'col-' && t.cols > 1) { n.cols--; n.w -= cw; n.cells.forEach(r => r.pop()); }
  if (op === 'head') n.header = !t.header;
  if (/row|col/.test(op)) {   // keep the other rows / columns the same size on the page
    const cf = tFr(t.cf, t.cols).map(f => f * t.w), rf = tFr(t.rf, t.rows).map(f => f * t.h);
    if (op === 'col+') cf.push(cw); if (op === 'col-' && t.cols > 1) cf.pop(); if (op === 'row+') rf.push(rh); if (op === 'row-' && t.rows > 1) rf.pop();
    n.w = cf.reduce((a, b) => a + b, 0); n.h = rf.reduce((a, b) => a + b, 0); n.cf = cf.map(v => v / n.w); n.rf = rf.map(v => v / n.h);
  }
  p.items = before.map(x => x.id === id ? n : x); commit(p, before); invalidate('ink'); updateSelBar();
}
$('#selBar').addEventListener('click', e => {
  const act = e.target.closest('button')?.dataset.act; if (!act) return;
  const its = selItems();
  if (act === 'solid') { if (its[0]?.d3) openSolid(its[0].id); return; }
  if (act === 'rotl') rotSel(-15); else if (act === 'rotr') rotSel(15); else if (act === 'flip') flipSel();
  else if (act === 'fill') {   // fill on/off for the selected shapes
    const page = curPage(), ids = new Set(its.filter(i => i.t === 'shape' && !i.cover && !/line|arrow|axes/.test(i.kind)).map(i => i.id)); if (!ids.size) return;
    const on = ![...ids].every(id => page.items.find(i => i.id === id)?.fill), before = page.items;
    if (!on) return openFillPopover(e.target.closest('button'));   // already filled: colour, opacity, outline or no fill
    page.items = before.map(i => ids.has(i.id) ? { ...i, fill: on, ...(on ? { fo: S.shape.fo ?? 1, fc: fillColorFor(page) } : {}) } : i); commit(page, before); invalidate('ink'); updateSelBar();
  }
  else if (/^(row|col)[+-]$|^head$/.test(act) && its.length === 1 && its[0].t === 'table') tableEdit(its[0].id, act);
});

/* ================= cursor: the pen-size ring is the real system cursor (moves in sync, no shake) ================= */
let baseCursor = '';
let cursorKey = '';
const wantCursorKey = () => { const p = activePreset(); return [S.nb ? 1 : 0, S.tool, S.tablet.sizeRing, p?.color, p?.size, S.shape.color, Math.round(S.view.scale * 100)].join('|'); };
// re-checked on every hover move, so switching pens, colours or tools from anywhere always updates the pointer
stage.addEventListener('pointerenter', () => updateCursor());
stage.addEventListener('pointermove', () => { if (!drag && !S.guide && cursorKey !== wantCursorKey()) updateCursor(); });
function updateCursor() {
  cursorKey = wantCursorKey();
  baseCursor = '';
  if (S.tool === 'ink' && S.tablet.sizeRing && S.nb) {
    const p = activePreset(), d = clamp(Math.round((p?.size || 3) * S.view.scale * penK()), 5, 110), W = d + 6, c = W / 2;
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${W}' height='${W}'><circle cx='${c}' cy='${c}' r='${d / 2}' fill='none' stroke='white' stroke-width='2.6'/><circle cx='${c}' cy='${c}' r='${d / 2}' fill='none' stroke='%23111' stroke-width='1.1'/><circle cx='${c}' cy='${c}' r='1.3' fill='%23111'/></svg>`;
    baseCursor = `url("data:image/svg+xml,${svg.replace(/</g, '%3C').replace(/>/g, '%3E').replace(/"/g, "'")}") ${c} ${c}, crosshair`;
  }
  else if (S.nb && ['ink', 'shape', 'cover'].includes(S.tool)) {   // writing tools: a small dot in the pen colour instead of the arrow
    const col = (S.tool === 'shape' ? S.shape.color : activePreset()?.color) || '#222', fill = lum(col) > 0.85 ? '%23888' : col.replace('#', '%23');
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='12' height='12'><circle cx='6' cy='6' r='4.2' fill='white' fill-opacity='.9'/><circle cx='6' cy='6' r='2.8' fill='${fill}'/></svg>`;
    baseCursor = `url("data:image/svg+xml,${svg.replace(/</g, '%3C').replace(/>/g, '%3E')}") 6 6, crosshair`;
  }
  stage.style.cursor = baseCursor;
}

/* ================= fast strokes: only draw what's new each frame ================= */
function canDrawIncrementally(d) {
  const it = d.item, st = STYLES[it.style] || STYLES.ballpoint;
  const varies = (it.sim || it.pts.some(p => p[2] !== 0.5)) && st.thinning > 0.05;
  return !it.hl && (it.opacity ?? 1) >= 1 && !varies && !S.laser.length;
}
function drawInkIncrement(ctx, d) {
  const it = d.item, pts = it.pts, v = S.view, key = v.scale + ',' + v.x + ',' + v.y;
  if (!d.inc || d.inc.key !== key) {
    clearCtx(ctx); setView(ctx); drawGuide(ctx, v.scale); drawLiveInk(ctx, it);
    d.inc = { key, i: Math.max(1, pts.length - 1) }; drawTip(d); return;
  }
  if (pts.length - 2 >= d.inc.i) {
    setView(ctx); ctx.globalAlpha = 1; ctx.strokeStyle = fixC(it.color); ctx.lineWidth = it.size; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = d.inc.i; i <= pts.length - 2; i++) {
      const a = i === 1 ? pts[0] : [(pts[i - 1][0] + pts[i][0]) / 2, (pts[i - 1][1] + pts[i][1]) / 2];
      ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
    }
    ctx.stroke(); d.inc.i = pts.length - 1;
  }
  drawTip(d);
}
// The smooth curve above always ends half a step behind the pen. This small top layer joins it to where the pen really is,
// and is wiped and redrawn on every move, so the ink stays glued to the tip.
// It is a small square canvas that moves with the pen, not another full-screen layer for the board to blend.
const TIP_CSS = 160; let tipCss = TIP_CSS;
function sizeTip(css) { const c = C.tip, k = DPR(); tipCss = css; c.width = c.height = Math.ceil(css * k); c.style.width = c.style.height = css + 'px'; tipBox = null; }
function clearTip() { if (!tipBox) return; X.tip.setTransform(1, 0, 0, 1, 0, 0); X.tip.clearRect(0, 0, C.tip.width, C.tip.height); tipBox = null; }
function drawTip(d) {
  clearTip();
  const it = d.item, pts = it.pts, n = pts.length; if (n < 2) return;
  const L = pts[n - 1], A = n === 2 ? pts[0] : [(pts[n - 2][0] + L[0]) / 2, (pts[n - 2][1] + L[1]) / 2], path = [A, L]; if (d.raw) path.push(d.raw);
  const v = S.view, pad = it.size * v.scale / 2 + 3;   // CSS pixels
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of path) { const px = x * v.scale + v.x, py = y * v.scale + v.y; x0 = Math.min(x0, px); y0 = Math.min(y0, py); x1 = Math.max(x1, px); y1 = Math.max(y1, py); }
  const need = Math.ceil(Math.max(x1 - x0, y1 - y0) + pad * 2 + 2); if (need > tipCss) sizeTip(Math.min(2048, Math.ceil(need * 1.5)));
  const ox = Math.floor((x0 + x1) / 2 - tipCss / 2), oy = Math.floor((y0 + y1) / 2 - tipCss / 2), k = DPR(), c = X.tip;
  C.tip.style.transform = `translate(${ox}px,${oy}px)`;
  c.setTransform(k * v.scale, 0, 0, k * v.scale, k * (v.x - ox), k * (v.y - oy));
  c.strokeStyle = fixC(it.color); c.lineWidth = it.size; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(A[0], A[1]); for (let i = 1; i < path.length; i++) c.lineTo(path[i][0], path[i][1]); c.stroke();
  tipBox = 1;
}

/* ================= scribble to erase ================= */
function toggleScribble() { S.tablet.scribble = !S.tablet.scribble; savePrefs(); toast('Scribble to erase: ' + (S.tablet.scribble ? 'on' : 'off'), 1200); }
function scribblePoints(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  // sample finely enough that even a tiny scribble (over the dot of an i) keeps its zig-zags
  const step = Math.max(1.5 / S.view.scale, Math.min(6 / S.view.scale, Math.min(x1 - x0, y1 - y0, Math.hypot(x1 - x0, y1 - y0) / 4) / 3)), rs = [pts[0]];
  for (const p of pts) { const q = rs[rs.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) >= step) rs.push(p); }
  return rs;
}
// A scribble is a fast back-and-forth over a small area: several sharp reversals and a path many times longer than
// the area it covers. Handwriting (even cursive like "hello") moves on across the page, so it fails the density test.
function isScribble(rs) {
  if (rs.length < 8) return false;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, len = 0, rev = 0;
  rs.forEach(([x, y], i) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); if (i) len += Math.hypot(x - rs[i - 1][0], y - rs[i - 1][1]); });
  const major = Math.max(x1 - x0, y1 - y0, 1e-6);
  for (let i = 1; i < rs.length - 1; i++) {
    const ax = rs[i][0] - rs[i - 1][0], ay = rs[i][1] - rs[i - 1][1], bx = rs[i + 1][0] - rs[i][0], by = rs[i + 1][1] - rs[i][1];
    const c = (ax * bx + ay * by) / ((Math.hypot(ax, ay) * Math.hypot(bx, by)) || 1);
    if (c < -0.5) { rev++; i++; }
  }
  return rev >= 4 && len >= major * 3.6;
}
// how many times the polyline A crosses the polyline B
function crossCount(A, B) {
  let n = 0;
  for (let i = 1; i < A.length; i++) {
    const [ax, ay] = A[i - 1], [bx, by] = A[i];
    for (let k = 1; k < B.length; k++) {
      const [cx, cy] = B[k - 1], [dx, dy] = B[k];
      const d = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx); if (!d) continue;
      const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / d, u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) n++;
    }
  }
  return n;
}
// Big back-and-forth sweeps along the stroke's long axis. A scribble goes over the same ground again and again;
// handwriting ("value", "minimum") only wiggles up and down while it moves steadily along the line, so it scores 0.
function sweeps(rs) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of rs) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const ax = x1 - x0 >= y1 - y0 ? 0 : 1, hys = Math.max(x1 - x0, y1 - y0) * 0.45;
  let n = 0, dir = 0, hi = rs[0][ax], lo = hi;
  for (const p of rs) {
    const v = p[ax]; hi = Math.max(hi, v); lo = Math.min(lo, v);
    if (dir >= 0 && hi - v > hys) { if (dir > 0) n++; dir = -1; lo = hi = v; }
    else if (dir <= 0 && v - lo > hys) { if (dir < 0) n++; dir = 1; lo = hi = v; }
  }
  return n;
}
// back-and-forth turns along one axis (0 = x, 1 = y), ignoring wiggles smaller than frac of the stroke's extent on that axis.
// Works on smoothed finger / board-pen strokes too, where the turns are rounded and the sharp-angle test misses them.
function axisTurns(rs, ax, frac = 0.35) {
  let lo0 = Infinity, hi0 = -Infinity; for (const p of rs) { lo0 = Math.min(lo0, p[ax]); hi0 = Math.max(hi0, p[ax]); }
  const hys = Math.max((hi0 - lo0) * frac, 3 / S.view.scale);
  let n = 0, dir = 0, hi = rs[0][ax], lo = hi;
  for (const p of rs) {
    const v = p[ax]; hi = Math.max(hi, v); lo = Math.min(lo, v);
    if (dir >= 0 && hi - v > hys) { if (dir > 0) n++; dir = -1; lo = hi = v; }
    else if (dir <= 0 && v - lo > hys) { if (dir < 0) n++; dir = 1; lo = hi = v; }
  }
  return n;
}
function zigzags(rs) {
  let rev = 0;
  for (let i = 1; i < rs.length - 1; i++) {
    const ax = rs[i][0] - rs[i - 1][0], ay = rs[i][1] - rs[i - 1][1], bx = rs[i + 1][0] - rs[i][0], by = rs[i + 1][1] - rs[i][1];
    if ((ax * bx + ay * by) / ((Math.hypot(ax, ay) * Math.hypot(bx, by)) || 1) < -0.5) { rev++; i++; }
  }
  return rev;
}
// Returns true (and erases) when the stroke is a scribble drawn over existing marks.
// Two ways to count as a scribble:
//  - dense: a tight back-and-forth (≥ 4 sharp turns, path ≥ 3.6× the area it covers) — e.g. over the dot of an i
//  - crossing: a looser zig-zag (≥ 2 sharp turns) that cuts back and forth across existing ink (≥ 3 crossings)
// Plain handwriting has no zig-zag over other ink, so it is left alone.
function scribbleErase(page, it, board = false) {
  const rs = scribblePoints(it.pts); if (rs.length < 5) return false;
  // dense (tight, over the same spot) needs big sweeps so cursive words never count on their own;
  // a looser zig-zag counts only if it also cuts across existing writing 3+ times (checked below) — handwriting doesn't
  const sw = sweeps(rs), dense = isScribble(rs) && sw >= 2, rev = board ? Math.max(zigzags(rs), axisTurns(rs, 0), axisTurns(rs, 1)) : zigzags(rs);
  // a pen (tablet / Mac) needs real back-and-forth sweeps, so fast handwriting over other writing is never eaten;
  // smoothed board / finger strokes get the looser test
  if (!dense && (rev < 2 || (!board && sw < 2))) return false;
  const r = Math.max(it.size, 6 / S.view.scale);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of rs) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const bx0 = x0 - r, by0 = y0 - r, bx1 = x1 + r, by1 = y1 + r;
  const hit = new Set(); let crosses = 0;
  for (const o of page.items) {
    if (o.t !== 'ink' || o.id === it.id || o.lock) continue;   // scribbling only removes handwriting, never shapes, text, pictures or tables
    const b = itemBBox(o); if (b.x > bx1 || b.y > by1 || b.x + b.w < bx0 || b.y + b.h < by0) continue;
    const polys = itemPolys(o), c = polys.reduce((n, P) => n + crossCount(rs, P), 0);
    const touched = c > 0 || rs.some(p => itemHit(o, p[0], p[1], r)); if (!touched) continue;
    const P = polys.flat(), inside = P.filter(([x, y]) => x >= bx0 && x <= bx1 && y >= by0 && y <= by1).length / (P.length || 1);
    if (c >= 2 || inside >= 0.4) { hit.add(o.id); crosses += c; }
  }
  if (!hit.size || (!dense && crosses < Math.max(3, sw >= 2 ? 3 : 4))) return false;
  const before = page.items; page.items = before.filter(o => !hit.has(o.id)); commit(page, before);
  haptic('erase'); toast(`Scribble erased ${hit.size} item${hit.size > 1 ? 's' : ''} · Cmd/Ctrl Z to undo`, 1600);
  return true;
}

/* ================= fast live ink (keeps the pen glued to the tip) ================= */
function drawLiveInk(ctx, it, pred) {
  const pts = pred?.length ? it.pts.concat(pred) : it.pts, st = STYLES[it.style] || STYLES.ballpoint;
  const varies = (it.sim || it.pts.some(p => p[2] !== 0.5)) && st.thinning > 0.05 && !it.hl;
  if (varies && pts.length < 500) return drawOps(ctx, computeOps({ ...it, pts }, true));
  ctx.globalAlpha = it.opacity ?? 1; ctx.strokeStyle = fixC(it.color); ctx.lineWidth = it.size; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  if (pts.length < 2) ctx.lineTo(pts[0][0] + 0.01, pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) ctx.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
  const L = pts[pts.length - 1]; ctx.lineTo(L[0], L[1]); ctx.stroke(); ctx.globalAlpha = 1;
}

/* ================= touch: fingers pan & pinch, stylus draws (palm rejection) ================= */
const touches = new Map();
function startTouchGesture() {
  const pts = [...touches.values()];
  if (pts.length === 1) drag = { mode: 'tpan', sx: pts[0].x, sy: pts[0].y, vx: S.view.x, vy: S.view.y, t0: performance.now(), n: 1 };
  else if (pts.length >= 2) { const [a, b] = pts; drag = { mode: 'tpinch', d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, m0: [(a.x + b.x) / 2, (a.y + b.y) / 2], s0: S.view.scale, vx: S.view.x, vy: S.view.y, t0: performance.now(), n: pts.length, moved: false }; }
}
// a finger tap is followed by a pretend mouse click, which would take the cursor straight back out of a new text box
stage.addEventListener('touchend', e => { if (S.tool === 'text' && !S.tablet.fingerDraw && !e.target.closest?.('.text-editor, .cell-editor, .te-h, #selBar, #zoomCtl, button, input')) e.preventDefault(); }, { passive: false });
function touchDown(e) {
  if (S.tablet.lockView && touches.size) return;   // scroll lock: one finger scrolls up/down only — no zoom, no sideways
  if (penNear() && !touches.size) return;   // hand resting while writing
  capture(e); touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (drag && drag.mode !== 'tpan' && drag.mode !== 'tpinch') return;   // stylus is busy: ignore the palm
  clearTimeout(drag?.holdT);
  startTouchGesture();
  if (drag) drag.ed = !!S.editingText;
  // press and hold one finger still on a picture / box / writing: it gets picked up and follows the finger
  if (drag?.mode === 'tpan' && touches.size === 1 && S.nb && !S.tablet.fingerDraw && !PHONE && Math.max(e.width || 0, e.height || 0) < 45)
    drag.holdT = setTimeout(fingerHold, 450, e.pointerId, e.clientX, e.clientY);
}
function fingerHold(pid, cx, cy) {
  if (drag?.mode !== 'tpan' || touches.size !== 1 || !touches.has(pid)) return;
  const t = touches.get(pid); if (Math.hypot(t.x - cx, t.y - cy) > 10) return;
  S.view.x = drag.vx; S.view.y = drag.vy; viewChanged();   // undo the tiny pan from the hold
  const P = evPt({ clientX: cx, clientY: cy }), page = curPage(), r = 10 / S.view.scale;
  const hit = [...page.items].reverse().find(it => !it.lock && (it.t !== 'ink' || !it.hl) && itemHit(it, P.x, P.y, r));
  const onSel = S.sel.size && (() => { const b = selBBox(); return b && P.x > b.x && P.x < b.x + b.w && P.y > b.y && P.y < b.y + b.h; })();
  if (!hit && !onSel) { const lk = [...page.items].reverse().find(it => it.lock && itemHit(it, P.x, P.y, r)); if (lk) { offerUnlock(lk, P); return; } if (clip.length) { touches.delete(pid); drag = null; haptic('tick'); pasteItems(P); } return; }
  if (hit && !S.sel.has(hit.id)) S.sel = new Set([hit.id]);
  touches.delete(pid); drag = { touchSel: true };
  if (!selGrab(P, page)) { drag = null; return; }
  haptic('tick'); invalidate('live'); $('#selBar').hidden = true;
}
function touchMove(e) {
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (drag?.holdT && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 10) { clearTimeout(drag.holdT); drag.holdT = 0; }
  const pts = [...touches.values()];
  if (drag?.mode === 'tpan' && pts.length === 1) {
    if (S.tablet.lockView) {   // up/down only; remember recent movement for the fling
      S.view.y = drag.vy + pts[0].y - drag.sy; (drag.vs ||= []).push([performance.now(), pts[0].y]); if (drag.vs.length > 8) drag.vs.shift();
    } else { S.view.x = drag.vx + pts[0].x - drag.sx; S.view.y = drag.vy + pts[0].y - drag.sy; }
    limitScroll(); S.autoFit = false; panView();
  }
  else if (drag?.mode === 'tpinch' && pts.length >= 2) {
    const [a, b] = pts, r = stage.getBoundingClientRect(), d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const sc = clamp(drag.s0 * d / drag.d0, 0.05, 24), px = (drag.m0[0] - r.left - drag.vx) / drag.s0, py = (drag.m0[1] - r.top - drag.vy) / drag.s0;
    if (Math.abs(d - drag.d0) > 12 || Math.hypot(mx - drag.m0[0], my - drag.m0[1]) > 12) drag.moved = true;
    S.view.scale = sc; S.view.x = mx - r.left - px * sc; S.view.y = my - r.top - py * sc; S.autoFit = false; panView();
  }
}
function touchUp(e) {
  touches.delete(e.pointerId); clearTimeout(drag?.holdT);
  if (drag?.mode !== 'tpan' && drag?.mode !== 'tpinch') return;
  const d = drag; drag = null;
  if (d.mode === 'tpinch' && !d.moved && performance.now() - d.t0 < 300 && !touches.size) { d.n >= 3 ? redo() : undo(); toast(d.n >= 3 ? 'Redo' : 'Undo', 700); }
  // quick one-finger tap: reveal a cover box
  if (d.mode === 'tpan' && !touches.size && performance.now() - d.t0 < 250 && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 10 && !S.tablet.fingerDraw && !PHONE) {
    const P = evPt(e);
    if (S.tool === 'text') {   // tap with a finger or board pen to type there (or to edit the text under it)
      if (S.editingText || d.ed) { if (S.editingText) finishText(); }
      else { const tb = tableAt(P.x, P.y), hit = !tb && [...curPage().items].reverse().find(it => it.t === 'text' && itemHit(it, P.x, P.y, 12 / S.view.scale));
        if (tb) { const [r, c] = cellAt(tb, P.x, P.y); editCell(tb, r, c); } else startText(hit ? hit.x : P.x, hit ? hit.y : P.y - S.text.fs * penK() * 0.6, hit); }
    } else if (!toggleCoverAt(curPage(), P.x, P.y) && S.sel.size) { S.sel.clear(); invalidate('live'); updateSelBar(); }   // tap empty paper: deselect
  }
  if (d.mode === 'tpan' && S.tablet.lockView && d.vs?.length > 2) fling(d.vs);
  if (touches.size) startTouchGesture(); else if (S.sel.size) updateSelBar();   // bring the selection bar back after a pan / zoom
}
// smooth momentum after a flick (scroll lock): keeps gliding and slows down; any new touch / pen stops it
let flingId = 0;
function fling(vs) {
  const now = performance.now(), recent = vs.filter(([t]) => now - t < 100); if (recent.length < 2) return;
  const [t0, y0] = recent[0], [t1, y1] = recent[recent.length - 1]; let v = (y1 - y0) / Math.max(16, t1 - t0);   // px per ms
  if (Math.abs(v) < 0.25) return;
  v = clamp(v, -6, 6); const id = ++flingId; let last = performance.now();
  const step = t => { if (id !== flingId) return; const dt = Math.min(40, t - last); last = t;
    const y = S.view.y; S.view.y += v * dt; limitScroll(); panView(); v *= Math.pow(0.9965, dt);
    if (Math.abs(v) > 0.03 && S.view.y !== y) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
addEventListener('pointerdown', () => { flingId++; }, { capture: true });

/* ================= class timer ================= */
// drag a floating panel by its body (not its buttons/inputs); the spot is saved as a fraction of the window, per device
function makeMovable(el, key, onMove) {
  el.addEventListener('pointerdown', e => {
    if (e.target.closest('button, input, select, a, .tm-time') && !e.target.closest('.mv-grip')) return;
    e.preventDefault(); e.stopPropagation(); el.setPointerCapture(e.pointerId);
    const r = el.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top; el.classList.add('moving');
    const mv = ev => { const x = clamp(ev.clientX - ox, 4, innerWidth - r.width - 4), y = clamp(ev.clientY - oy, 4, innerHeight - r.height - 4); onMove(x, y); };
    const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.classList.remove('moving');
      const b = el.getBoundingClientRect(); LS.set(key, { fx: (b.left + b.width / 2) / innerWidth, fy: b.top / innerHeight }); };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  });
}
const timerEl = document.createElement('div'); timerEl.id = 'timer'; timerEl.hidden = true; document.body.appendChild(timerEl);
const TM = Object.assign({ mode: 'down', total: 300, x: null, y: 70 }, LS.get('timer', {}), { left: 0, end: 0, running: false, t0: 0, acc: 0, tick: 0, rang: false });
TM.left = TM.total;
function fmt(sec) { sec = Math.max(0, Math.round(sec)); const m = Math.floor(sec / 60), s = sec % 60; return `${m}:${String(s).padStart(2, '0')}`; }
function timerNow() { if (TM.mode === 'down') return TM.running ? (TM.end - Date.now()) / 1000 : TM.left; return (TM.acc + (TM.running ? Date.now() - TM.t0 : 0)) / 1000; }
function beep() {
  try {
    const A = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.35, 0.7].forEach(t => { const o = A.createOscillator(), g = A.createGain(); o.frequency.value = 880; o.connect(g); g.connect(A.destination); g.gain.setValueAtTime(0.0001, A.currentTime + t); g.gain.exponentialRampToValueAtTime(0.3, A.currentTime + t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, A.currentTime + t + 0.25); o.start(A.currentTime + t); o.stop(A.currentTime + t + 0.3); });
  } catch {}
  navigator.vibrate?.([200, 100, 200]);
}
function renderTimer() {
  const v = timerNow(), done = TM.mode === 'down' && v <= 0;
  // touch the page only when something visible changes (rewriting it 4× a second made the board stutter on the smart board)
  const txt = fmt(v), st = (done && TM.rang ? 'd' : '') + (TM.running ? 'r' : '');
  if (TM._st !== st) { TM._st = st; timerEl.classList.toggle('done', done && TM.rang); timerEl.classList.toggle('running', TM.running); timerEl.querySelector('[data-t=play]').innerHTML = icon(TM.running ? 'pause' : 'play'); }
  if (TM._txt !== txt) { TM._txt = txt; timerEl.querySelector('.tm-time').textContent = txt; }
}
function timerLoop() {
  if (!TM.running) return;
  if (TM.mode === 'down' && timerNow() <= 0) { TM.running = false; TM.left = 0; TM.rang = true; beep(); toast("Time's up", 2500); }
  renderTimer();
  const v = timerNow(), frac = ((v % 1) + 1) % 1;   // wake just after the next whole second, not 4 times a second
  TM.tick = setTimeout(timerLoop, Math.max(40, (TM.mode === 'down' ? frac : 1 - frac) * 1000 + 15));
}
function timerPlay() {
  if (TM.running) { if (TM.mode === 'down') TM.left = timerNow(); else TM.acc += Date.now() - TM.t0; TM.running = false; clearTimeout(TM.tick); return renderTimer(); }
  if (TM.mode === 'down') { if (TM.left <= 0) TM.left = TM.total; TM.end = Date.now() + TM.left * 1000; } else TM.t0 = Date.now();
  TM.running = true; TM.rang = false; timerLoop();
}
function timerReset() { clearTimeout(TM.tick); TM.running = false; TM.rang = false; TM.left = TM.total; TM.acc = 0; renderTimer(); }
function timerSet(sec) { TM.mode = 'down'; TM.total = sec; LS.set('timer', { mode: TM.mode, total: TM.total, x: TM.x, y: TM.y }); timerReset(); timerPlay(); }
function placeTimer() {
  const w = timerEl.offsetWidth || 220, h = timerEl.offsetHeight || 48, pos = LS.get('timerPos', null);
  const x = pos ? pos.fx * innerWidth - w / 2 : TM.x == null ? (innerWidth - w) / 2 : TM.x, y = pos ? pos.fy * innerHeight : TM.y;
  timerEl.style.left = clamp(x, 4, innerWidth - w - 4) + 'px'; timerEl.style.top = clamp(y, 4, innerHeight - h - 4) + 'px';
}
makeMovable(timerEl, 'timerPos', (x, y) => { timerEl.style.left = x + 'px'; timerEl.style.top = y + 'px'; });
function openTimer() {
  timerEl.innerHTML = `<span class="tm-grip" title="Drag to move">${icon('timer')}</span><button class="tm-time" title="Presets">${fmt(TM.left)}</button>
    <button data-t="play" title="Start / pause">${icon('play')}</button><button data-t="reset" title="Reset">${icon('undo')}</button><button data-t="close" title="Close">${icon('x')}</button>`;
  timerEl.hidden = false; placeTimer(); renderTimer();
  timerEl.querySelector('[data-t=play]').onclick = timerPlay;
  timerEl.querySelector('[data-t=reset]').onclick = timerReset;
  timerEl.querySelector('[data-t=close]').onclick = () => { timerReset(); timerEl.hidden = true; renderDock(); };
  timerEl.querySelector('.tm-time').onclick = e => openPopover(e.currentTarget, `<h4>Timer</h4>
    <div class="tpresets">${[[30, '30 s'], [60, '1 min'], [120, '2 min'], [180, '3 min'], [300, '5 min'], [600, '10 min'], [900, '15 min'], [1800, '30 min']].map(([s, l]) => `<button class="pbtn" data-s="${s}">${l}</button>`).join('')}</div>
    <div class="row" style="margin-top:10px"><label>Custom</label><input type="number" min="1" max="180" value="${Math.round(TM.total / 60)}" data-min class="tm-min"><span class="val">min</span><button class="pbtn primary" data-go style="flex:none">Start</button></div>
    <div class="btnrow"><button class="pbtn" data-sw>${icon('timer')}Stopwatch (count up)</button></div>`, el => {
      el.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { closePopover(); timerSet(+b.dataset.s); });
      el.querySelector('[data-go]').onclick = () => { const m = clamp(+el.querySelector('[data-min]').value || 5, 1, 180); closePopover(); timerSet(m * 60); };
      el.querySelector('[data-min]').onkeydown = ev => ev.stopPropagation();
      el.querySelector('[data-sw]').onclick = () => { closePopover(); TM.mode = 'up'; LS.set('timer', { mode: 'up', total: TM.total, x: TM.x, y: TM.y }); timerReset(); timerPlay(); };
    }, 'below');
  const grip = timerEl.querySelector('.tm-grip');
  grip.classList.add('mv-grip'); if (0) grip.onpointerdown = e => {
    e.preventDefault(); grip.setPointerCapture(e.pointerId); const r = timerEl.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top;
    grip.onpointermove = ev => { TM.x = ev.clientX - ox; TM.y = ev.clientY - oy; placeTimer(); };
    grip.onpointerup = () => { grip.onpointermove = null; LS.set('timer', { mode: TM.mode, total: TM.total, x: TM.x, y: TM.y }); };
  };
}
function toggleTimer() { if (timerEl.hidden) openTimer(); else { timerReset(); timerEl.hidden = true; } renderDock(); }
$('#btnTimer').onclick = toggleTimer;
window.addEventListener('resize', () => { if (!timerEl.hidden) placeTimer(); });

/* ================= class recording: board + microphone into one video file (all in the browser, nothing uploaded) ================= */
const REC = { st: 'idle', mr: null, chunks: [], mic: null, ac: null, an: null, out: null, oc: null, disp: null, t0: 0, acc: 0, tick: 0, frameT: 0, iv: 0, raf: 0, mime: '', ext: 'webm', txt: null, ptr: null, src: LS.get('recSrc', 'board'), micId: LS.get('recMic', '') };
const recBar = document.createElement('div'); recBar.id = 'recBar'; recBar.hidden = true; document.body.appendChild(recBar);
function recMime() {
  for (const m of ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'])
    if (window.MediaRecorder?.isTypeSupported?.(m)) return m;
  return '';
}
const recSecs = () => (REC.acc + (REC.st === 'rec' ? Date.now() - REC.t0 : 0)) / 1000;
const fmtLong = s => { s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
// where the pen / mouse is, so students can follow what is pointed at
stage.addEventListener('pointermove', e => { if (REC.st !== 'idle') { const r = stage.getBoundingClientRect(); REC.ptr = { x: e.clientX - r.left, y: e.clientY - r.top, t: performance.now(), down: e.buttons > 0, pen: e.pointerType }; } }, { capture: true, passive: true });
stage.addEventListener('pointerleave', () => { REC.ptr = null; }, { passive: true });
// the text box being typed is a DOM element, not on the canvases: draw it into the recording as the student would see it once finished
function recTextItem() {
  const t = S.editingText; if (!t) return REC.txt = null;
  const key = t.ta.innerHTML + '|' + t.x + '|' + t.y + '|' + t.fs + '|' + t.bw + '|' + t.color + '|' + JSON.stringify(t.st);
  if (REC.txt?.key === key) return REC.txt.it;
  let it = null;
  try {
    const spans = edRead(t);
    while (spans.length && !(spans.at(-1).t = spans.at(-1).t.replace(/\s+$/, ''))) spans.pop();
    if (spans.some(s => s.t.trim())) {
      it = { id: '_rec', t: 'text', x: t.x, y: t.y, text: '', color: t.color, fs: t.fs };
      if (t.st.al) it.al = t.st.al; if (t.bw) it.bw = r2(t.bw); if (t.existing?.rot) it.rot = t.existing.rot;
      spansToItem(it, spans, t.color); const L = textLayout(it); it.w = L.w; it.h = L.h;
    }
  } catch { it = null; }
  REC.txt = { key, it }; return it;
}
function recFrame() {
  const oc = REC.oc, W = REC.out.width, H = REC.out.height, cw = C.bg.width, ch = C.bg.height;
  oc.globalCompositeOperation = 'source-over'; oc.setTransform(1, 0, 0, 1, 0, 0);
  if (!REC.desk) { const cs = getComputedStyle(document.documentElement), dk = cs.getPropertyValue('--desk').trim(); REC.desk = dk && dk !== 'transparent' ? dk : cs.getPropertyValue('--bg').trim() || '#efedf6'; }
  oc.fillStyle = REC.desk; oc.fillRect(0, 0, W, H);
  if (!cw || !ch) return;
  const s = Math.min(W / cw, H / ch), dw = cw * s, dh = ch * s, ox = (W - dw) / 2, oy = (H - dh) / 2;
  oc.imageSmoothingQuality = 'high';
  for (const k of ['bg', 'obj', 'hl', 'ink', 'live']) { if (C[k].style.display === 'none') continue; oc.globalCompositeOperation = k === 'hl' ? 'multiply' : 'source-over'; oc.drawImage(C[k], ox, oy, dw, dh); }
  oc.globalCompositeOperation = 'source-over';
  const d = DPR(), it = S.nb && recTextItem();
  if (it) {
    const p = curPage(), v = S.view; DARK = isDarkPage(p);
    oc.save(); oc.setTransform(s * d * v.scale, 0, 0, s * d * v.scale, ox + s * d * v.x, oy + s * d * v.y);
    oc.beginPath(); oc.rect(0, 0, p.w, p.h); oc.clip(); drawItem(oc, it); oc.restore();
    oc.setTransform(1, 0, 0, 1, 0, 0);
  }
  const q = REC.ptr;
  if (q && performance.now() - q.t < 2500) {
    const x = ox + q.x * d * s, y = oy + q.y * d * s, r = Math.max(4, W / 260) * (q.down ? 0.8 : 1);
    oc.beginPath(); oc.arc(x, y, r, 0, 7); oc.fillStyle = q.down ? 'rgba(229,48,47,.55)' : 'rgba(133,118,230,.5)'; oc.fill();
    oc.lineWidth = Math.max(1.5, r / 4); oc.strokeStyle = 'rgba(255,255,255,.9)'; oc.stroke();
  }
}
function recLoop(ts) {
  if (REC.st === 'idle') return;
  REC.raf = requestAnimationFrame(recLoop);
  if (REC.disp || ts - REC.frameT < 1000 / 30) return;
  REC.frameT = ts; recFrame();
}
async function recMicStream(id) {
  const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 };
  if (id) audio.deviceId = { exact: id };
  try { return await navigator.mediaDevices.getUserMedia({ audio }); }
  catch (e) { if (id) { delete audio.deviceId; return navigator.mediaDevices.getUserMedia({ audio }); } throw e; }
}
function recMeter(el) {
  if (!REC.an || !el) return; const buf = new Uint8Array(REC.an.fftSize);
  const go = () => {
    if (!el.isConnected || !REC.an) return; REC.an.getByteTimeDomainData(buf);
    let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v - 128)); el.style.setProperty('--lv', Math.min(100, m / 128 * 260) + '%');
    requestAnimationFrame(go);
  };
  go();
}
function recPrepareMic(id) { const p = REC.micP = recOpenMic(id); p.catch(() => {}).finally(() => { if (REC.micP === p) REC.micP = null; }); return p; }
async function recOpenMic(id) {
  recDropMic();
  REC.mic = await recMicStream(id);
  // the level meter only: the recording takes the microphone track itself
  try { REC.ac = new (window.AudioContext || window.webkitAudioContext)(); REC.ac.resume?.().catch(() => {}); const src = REC.ac.createMediaStreamSource(REC.mic); REC.an = REC.ac.createAnalyser(); REC.an.fftSize = 1024; src.connect(REC.an); } catch { REC.an = null; }
}
function recDropMic() { REC.mic?.getTracks().forEach(t => t.stop()); REC.mic = null; REC.ac?.close().catch(() => {}); REC.ac = REC.an = null; }
function openRecorder(anchor) {
  if (REC.st !== 'idle') return;
  if (!window.MediaRecorder || !navigator.mediaDevices?.getUserMedia) return toast('This browser cannot record. Use Chrome, Edge or Safari.', 3500);
  const canTab = !!navigator.mediaDevices.getDisplayMedia && !document.body.classList.contains('phone') && !/Android/i.test(navigator.userAgent);
  if (!canTab) REC.src = 'board';
  openPopover(anchor, `<h4>Record this class</h4>
    <div class="lbl" style="margin-top:0">Microphone</div>
    <select data-mic class="rec-sel"><option value="">Default microphone</option></select>
    <div class="rec-meter" title="Speak: the bar should move"><i></i></div>
    <div class="rec-note" data-mnote>Asking for the microphone…</div>
    ${canTab ? `<div class="lbl">What to record</div>
    <div class="seg rec-seg"><button data-src="board"${REC.src === 'board' ? ' class="on"' : ''}>Board only</button><button data-src="tab"${REC.src === 'tab' ? ' class="on"' : ''}>Whole screen</button></div>
    <div class="rec-note" data-snote></div>` : ''}
    <div class="btnrow"><button class="pbtn primary" data-go>${icon('rec')}Start recording</button></div>
    <div class="rec-note">Saved as a video file on this device when you stop. Nothing is uploaded.</div>`, async el => {
    const sel = el.querySelector('[data-mic]'), note = el.querySelector('[data-mnote]'), snote = el.querySelector('[data-snote]');
    const setS = () => { if (snote) snote.textContent = REC.src === 'tab' ? 'Records the whole Inkboard window (calculator, timer, menus too). Chrome will ask which tab: pick this one.' : 'Records the page you write on, your pen pointer and typed text. Menus and pop-ups are not recorded.'; };
    setS();
    el.querySelectorAll('[data-src]').forEach(b => b.onclick = () => { REC.src = b.dataset.src; LS.set('recSrc', REC.src); el.querySelectorAll('[data-src]').forEach(x => x.classList.toggle('on', x === b)); setS(); });
    el.addEventListener('pointerdown', () => REC.ac?.resume?.().catch(() => {}));
    el.querySelector('[data-go]').onclick = e => { if (!REC.mic && REC.micP) e.currentTarget.textContent = 'Waiting for the microphone…'; startRecording(); };
    sel.onchange = async () => { REC.micId = sel.value; LS.set('recMic', REC.micId); try { await recPrepareMic(REC.micId); recMeter(el.querySelector('.rec-meter')); } catch (e) { note.textContent = 'That microphone could not be opened.'; } };
    try {
      await recPrepareMic(REC.micId);
      if (!el.isConnected) return recDropMic();
      const devs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications');
      const cur = REC.mic.getAudioTracks()[0]?.getSettings?.().deviceId || '';
      sel.innerHTML = '<option value="">Default microphone</option>' + devs.map(d => `<option value="${esc(d.deviceId)}"${d.deviceId === REC.micId ? ' selected' : ''}>${esc(d.label || 'Microphone')}</option>`).join('');
      note.textContent = 'Speak to check the level. ' + (REC.mic.getAudioTracks()[0]?.label ? 'Using: ' + REC.mic.getAudioTracks()[0].label : '');
      if (!REC.micId && cur) sel.value = devs.some(d => d.deviceId === cur) ? cur : '';
      recMeter(el.querySelector('.rec-meter'));
    } catch (e) {
      note.textContent = 'No microphone access. Allow the microphone for this site (lock icon in the address bar), then try again. You can still record without sound.';
    }
  }, 'below');
  const obs = new MutationObserver(() => { if (pop.hidden || !pop.querySelector('.rec-meter')) { obs.disconnect(); if (REC.st === 'idle') recDropMic(); } });
  obs.observe(pop, { attributes: true, childList: true });
}
async function startRecording() {
  if (REC.st !== 'idle') return;
  const mime = recMime(); if (!mime) return toast('This browser cannot make video files.', 3000);
  try {
    let video;
    if (REC.src === 'tab') {
      REC.disp = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 24, width: { max: 1920 }, height: { max: 1080 } }, audio: false, preferCurrentTab: true, selfBrowserSurface: 'include', surfaceSwitching: 'exclude' });
      video = REC.disp.getVideoTracks()[0];
      video.addEventListener('ended', () => stopRecording());
    } else {
      const k = Math.min(DPR(), 2), bw = stage.clientWidth * k, bh = stage.clientHeight * k, f = Math.min(1, 1920 / bw, 1080 / bh);
      REC.out = document.createElement('canvas'); REC.out.width = Math.max(2, Math.round(bw * f / 2) * 2); REC.out.height = Math.max(2, Math.round(bh * f / 2) * 2);
      REC.oc = REC.out.getContext('2d', { alpha: false }); recFrame();
      video = REC.out.captureStream(30).getVideoTracks()[0];
    }
    if (!REC.mic) { try { await (REC.micP || recPrepareMic(REC.micId)); } catch { toast('Recording without sound: the microphone is blocked', 3500); } }
    REC.ac?.resume?.().catch(() => {});
    const tracks = [video, ...(REC.mic ? REC.mic.getAudioTracks().filter(t => t.readyState === 'live') : [])];
    const mr = REC.mr = new MediaRecorder(new MediaStream(tracks), { mimeType: mime, videoBitsPerSecond: 2_500_000, audioBitsPerSecond: 128_000 });
    REC.mime = mime; REC.ext = mime.startsWith('video/mp4') ? 'mp4' : 'webm'; REC.chunks = []; REC.started = new Date();
    mr.ondataavailable = e => { if (e.data?.size) REC.chunks.push(e.data); };
    mr.onstop = recFinish;
    mr.onerror = e => { console.error('recorder', e); toast('Recording error: saving what was recorded', 3500); stopRecording(); };
    mr.start(2000);
    REC.st = 'rec'; REC.t0 = Date.now(); REC.acc = 0; REC.frameT = 0;
    if (!REC.disp) { REC.raf = requestAnimationFrame(recLoop); REC.iv = setInterval(() => { if (document.hidden && REC.st !== 'idle') recFrame(); }, 1000); }
    closePopover(); showRecBar(); toast('Recording started');
  } catch (e) {
    console.error(e); recCleanup();
    toast(e?.name === 'NotAllowedError' ? 'Recording cancelled' : 'Could not start recording: ' + (e?.message || e), 3500);
  }
}
function pauseRecording() {
  if (!REC.mr) return;
  if (REC.st === 'rec') { REC.mr.pause(); REC.acc += Date.now() - REC.t0; REC.st = 'pause'; }
  else if (REC.st === 'pause') { REC.mr.resume(); REC.t0 = Date.now(); REC.st = 'rec'; }
  renderRecBar();
}
function stopRecording() {
  if (!REC.mr || REC.st === 'idle' || REC.st === 'saving') return;
  if (REC.st === 'rec') REC.acc += Date.now() - REC.t0;
  REC.st = 'saving'; renderRecBar();
  try { if (REC.mr.state !== 'inactive') { REC.mr.requestData?.(); REC.mr.stop(); } else recFinish(); } catch { recFinish(); }
}
// WebM files from the browser recorder have no length written in them, so players (and Google Drive) can't seek or
// sometimes show only the sound. Write the length in before saving.
async function recFixWebm(blob, secs) {
  if (!blob.type.includes('webm')) return blob;
  try {
    if (!window.ysFixWebmDuration) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = './vendor/fix-webm-duration.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
    return await window.ysFixWebmDuration(blob, Math.round(secs * 1000), { logger: false });
  } catch (e) { console.warn('webm duration', e); return blob; }
}
async function recFinish() {
  const secs = REC.acc / 1000; let blob = new Blob(REC.chunks, { type: REC.mime.split(';')[0] });
  if (blob.size) blob = await recFixWebm(blob, secs);
  const d = REC.started || new Date(), p2 = n => String(n).padStart(2, '0');
  const name = `${S.nb ? safeName() : 'Inkboard'} - class ${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}.${p2(d.getMinutes())}.${REC.ext}`;
  recCleanup();
  if (!blob.size) return toast('Nothing was recorded', 3000);
  window.__lastRecording = blob;
  recKeep(blob, name, secs, d.getTime()).then(r => recSavedDialog(r)).catch(e => { console.error(e); download(blob, name); toast('Saved to Downloads', 3000); });
}
function recCleanup() {
  cancelAnimationFrame(REC.raf); clearInterval(REC.iv); clearInterval(REC.tick);
  REC.disp?.getTracks().forEach(t => t.stop()); REC.disp = null;
  recDropMic(); REC.mr = null; REC.chunks = []; REC.out = REC.oc = null; REC.txt = null; REC.desk = ''; REC.st = 'idle';
  recBar.hidden = true; $('#btnRec')?.classList.remove('recording');
}
function showRecBar() {
  recBar.innerHTML = `<span class="rb-dot"></span><span class="rb-time">0:00</span><span class="rb-lv"><i></i></span>
    <button data-r="pause" title="Pause / resume (the video skips the paused part)"></button><button data-r="stop" class="rb-stop" title="Stop and save the video">${icon('stopsq')}Stop</button>`;
  recBar.hidden = false; $('#btnRec')?.classList.add('recording');
  recBar.querySelector('[data-r=pause]').onclick = pauseRecording;
  recBar.querySelector('[data-r=stop]').onclick = stopRecording;
  recMeter(recBar.querySelector('.rb-lv'));
  renderRecBar(); REC.tick = setInterval(renderRecBar, 500);
}
function renderRecBar() {
  if (recBar.hidden) return;
  recBar.className = REC.st;
  recBar.querySelector('.rb-time').textContent = REC.st === 'saving' ? 'Saving…' : fmtLong(recSecs()) + (REC.st === 'pause' ? ' paused' : '');
  recBar.querySelector('[data-r=pause]').innerHTML = icon(REC.st === 'pause' ? 'play' : 'pause');
}
$('#btnRec').onclick = e => { if (REC.st === 'idle') openRecorder(e.currentTarget); else stopRecording(); };
window.addEventListener('beforeunload', e => { if (REC.st === 'rec' || REC.st === 'pause') { e.preventDefault(); e.returnValue = ''; } });
window.__REC = REC;

/* ---- class recordings for students: uploaded to the teacher's own Google Drive (free), listed in the notebook ----
   nb.recs = [{ f: Drive file id, at, dur, size, t: title }] travels with the notebook's cloud info, so students who can open the notes see them.
   A recording waits on this device (IndexedDB) until it is uploaded: nothing is lost if the upload fails or the tab closes. */
const recLocal = () => LS.get('recLocal', []);
const setRecLocal = l => { LS.set('recLocal', l); updateRecsBtn(); };
const UP = { k: null, pct: 0 };
async function recKeep(blob, name, secs, at) {
  const r = { k: 'rec:' + uid(), nb: S.nb && !S.nb.shared ? S.nb.id : null, t: name.replace(/\.(mp4|webm)$/, ''), name, at, dur: Math.round(secs), size: blob.size, type: blob.type };
  await DB.put('blobs', blob, r.k); setRecLocal([r, ...recLocal()]); return r;
}
async function recDropLocal(k) { setRecLocal(recLocal().filter(x => x.k !== k)); await DB.del('blobs', k).catch(() => {}); }
const canUploadRecs = () => !!(CLOUD && CS.user && S.nb && !S.nb.shared);
const recWhen = at => new Date(at).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const recMB = b => (b / 1048576).toFixed(b < 10485760 ? 1 : 0) + ' MB';
function recSavedDialog(r) {
  const up = canUploadRecs();
  card.innerHTML = `<h2>Class recorded</h2><div class="sub">${esc(recWhen(r.at))} · ${fmtLong(r.dur)} · ${recMB(r.size)}</div>
    ${up ? `<p class="rec-p">Put it in this notebook so your students can watch it here, under <b>Recordings</b>. It is stored in your own Google Drive (free), in a folder called “Inkboard class recordings”.</p>`
      : `<p class="rec-p">${CLOUD ? 'Sign in (Home → account) to put recordings in the notebook for students.' : 'Cloud sharing is off on this device.'} The recording is kept on this device under <b>Recordings</b> until you upload or download it.</p>`}
    <div class="rec-prog" hidden><i></i><span></span></div>
    <div class="btnrow rec-acts">${up ? `<button class="pbtn primary" data-up>${icon('upload')}Upload for students</button>` : ''}
      <button class="pbtn" data-dl>${icon('download')}Download a copy</button><button class="pbtn" data-later>Later</button></div>`;
  modal.hidden = false;
  card.querySelector('[data-up]')?.addEventListener('click', () => recUpload(r, card));
  card.querySelector('[data-dl]').onclick = () => recDownload(r);
  card.querySelector('[data-later]').onclick = closeModal;
}
async function recDownload(r) { const b = await DB.get('blobs', r.k); if (!b) return toast('That recording is no longer on this device', 3000); download(b, r.name); toast('Saved to Downloads', 2500); }
/* Google Drive (scope drive.file: Inkboard only sees the files it made) */
const DRV = LS.get('drvTok', { tok: null, exp: 0 });
function driveTokQuiet() { return DRV.tok && Date.now() < DRV.exp ? DRV.tok : null; }
function driveTokForget() { DRV.tok = null; DRV.exp = 0; LS.set('drvTok', { tok: null, exp: 0 }); }
async function driveTok(fresh) {
  if (!fresh && DRV.tok && Date.now() < DRV.exp) return DRV.tok;
  if (DRV.wait) return DRV.wait;   // one Google window at a time
  if (APP_SHELL) {   // inside the app Google won't open its window: get the Drive key in the browser and bring it back
    DRV.wait = new Promise((res, rej) => { DRV.res = res; setTimeout(() => rej(new Error('Google Drive access was not finished in the browser')), 5 * 60e3); }).finally(() => { DRV.wait = null; DRV.res = null; });
    startAppLogin('drive'); return DRV.wait;
  }
  DRV.wait = CLOUD.driveToken().then(t => { DRV.tok = t; DRV.exp = Date.now() + 50 * 60e3; LS.set('drvTok', { tok: t, exp: DRV.exp }); setTimeout(() => shSync('token'), 1500); return t; }).finally(() => { DRV.wait = null; });
  return DRV.wait;
}
async function gapi(path, opt = {}, tok) {
  const r = await fetch('https://www.googleapis.com/drive/v3/' + path, { ...opt, headers: { Authorization: 'Bearer ' + tok, ...(opt.body ? { 'Content-Type': 'application/json' } : {}), ...opt.headers } });
  if (!r.ok) { let m = r.status + ''; try { m = (await r.json()).error?.message || m; } catch {} throw new Error(m); }
  return r.status === 204 ? null : r.json();
}
async function driveFolder(tok) {
  const id = LS.get('recFolder', '');
  if (id) { try { const f = await gapi(`files/${id}?fields=id,trashed`, {}, tok); if (!f.trashed) return id; } catch {} }
  const f = await gapi('files?fields=id', { method: 'POST', body: JSON.stringify({ name: 'Inkboard class recordings', mimeType: 'application/vnd.google-apps.folder' }) }, tok);
  LS.set('recFolder', f.id); return f.id;
}
function drivePut(url, blob, onp) {
  return new Promise((res, rej) => {
    const x = new XMLHttpRequest(); x.open('PUT', url); x.setRequestHeader('Content-Type', blob.type || 'video/mp4');
    x.upload.onprogress = e => e.lengthComputable && onp(e.loaded / e.total);
    x.onload = () => x.status < 300 ? res(JSON.parse(x.responseText || '{}')) : rej(new Error('Upload failed (' + x.status + ')'));
    x.onerror = () => rej(new Error('Network error while uploading')); x.send(blob);
  });
}
async function recUpload(r, ui) {
  if (UP.k) return toast('Another recording is uploading', 2500);
  const nb = S.nb; if (!canUploadRecs() || nb.id !== (r.nb || nb.id)) return toast('Open the notebook this recording belongs to, then upload', 3500);
  const prog = ui?.querySelector('.rec-prog'), acts = ui?.querySelector('.rec-acts');
  const show = (p, msg) => { UP.pct = p; if (prog?.isConnected) { prog.hidden = false; prog.querySelector('i').style.width = Math.round(p * 100) + '%'; prog.querySelector('span').textContent = msg; } };
  UP.k = r.k; if (acts) acts.hidden = true; updateRecsBtn();
  try {
    show(0, 'Connecting to Google Drive…');
    const tok = await driveTok();   // first call opens Google's window: it must come straight from the click
    const blob = await DB.get('blobs', r.k); if (!blob) throw new Error('the recording is no longer on this device');
    let fileId;
    if (CLOUD.kind === 'mock') { for (let i = 1; i <= 10; i++) { await new Promise(z => setTimeout(z, 120)); show(i / 10, `Uploading… ${i * 10}%`); } fileId = 'mock-' + r.k.slice(4); await DB.put('blobs', blob, 'mockdrive:' + fileId); }
    else {
      const folder = await driveFolder(tok);
      const init = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id', { method: 'POST',
        headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': blob.type || 'video/mp4', 'X-Upload-Content-Length': String(blob.size) },
        body: JSON.stringify({ name: r.name, parents: [folder], description: `Inkboard class recording · ${nb.name}` }) });
      if (!init.ok) { let m = init.status + ''; try { m = (await init.json()).error?.message || m; } catch {} throw new Error(m); }
      const url = init.headers.get('Location'); if (!url) throw new Error('Google Drive did not accept the upload');
      let f, tries = 0;
      for (;;) { try { f = await drivePut(url, blob, p => show(p, `Uploading… ${Math.round(p * 100)}%`)); break; } catch (e) { if (++tries > 2) throw e; show(0, 'Connection dropped, trying again…'); await new Promise(z => setTimeout(z, 2000 * tries)); } }
      fileId = f.id;
      show(1, 'Letting your students open it…');
      await gapi(`files/${fileId}/permissions?fields=id`, { method: 'POST', body: JSON.stringify({ role: 'reader', type: 'anyone', allowFileDiscovery: false }) }, tok);
    }
    nb.recs = [{ f: fileId, at: r.at, dur: r.dur, size: r.size, t: r.t }, ...(nb.recs || [])];
    await recDropLocal(r.k); saveSoon(); cloudSoon(true);
    show(1, 'Done'); if (ui?.isConnected) closeModal();
    toast(nb.cloud?.students?.length ? 'Recording added: your students can watch it under Recordings' : 'Recording added to this notebook. Share the notebook so students can watch it', 4500);
  } catch (e) {
    console.error(e);
    const m = /popup|cancelled|closed/i.test(String(e?.code || e?.message)) ? 'Google sign-in was closed' : /has not been used|is disabled|accessNotConfigured/i.test(e?.message || '') ? 'Google Drive is not switched on for Inkboard yet (see setup)' : e?.message || String(e);
    toast('Upload failed: ' + m, 5000); if (/401|invalid credentials/i.test(m)) DRV.tok = null;
    if (prog?.isConnected) { prog.querySelector('span').textContent = 'Upload failed: ' + m + '. The recording is still on this device.'; if (acts) acts.hidden = false; }
  } finally { UP.k = null; updateRecsBtn(); }
}
/* the Recordings button and list (teacher and students; iPhone too) */
function updateRecsBtn() {
  const b = $('#btnRecs'); if (!b) return;
  const nb = S.nb, n = (nb?.recs?.length || 0), local = nb && !nb.shared ? recLocal().filter(x => !x.nb || x.nb === nb.id).length : 0;
  b.hidden = !nb || !(n + local); b.querySelector('b').textContent = n + local || '';
  b.classList.toggle('alert', !!local && !nb?.shared); b.classList.toggle('busy', !!UP.k);
}
function openRecs(anchor) {
  const nb = S.nb; if (!nb) return;
  const owner = !nb.shared, recs = nb.recs || [], local = owner ? recLocal().filter(x => !x.nb || x.nb === nb.id) : [];
  openPopover(anchor, `<h4>Class recordings</h4>
    ${local.map(r => `<div class="rec-row local"><button class="rec-play" data-lp="${r.k}" title="Play">${icon('play')}</button><div class="rec-txt"><b>${esc(recWhen(r.at))}</b><span>${fmtLong(r.dur)} · on this device only${UP.k === r.k ? ' · uploading' : ''}</span></div>
      <button class="ibtn" data-lu="${r.k}" title="Upload for students">${icon('upload')}</button><button class="ibtn" data-ld="${r.k}" title="Download">${icon('download')}</button><button class="ibtn" data-lx="${r.k}" title="Delete from this device">${icon('trash')}</button></div>`).join('')}
    ${recs.map((r, i) => `<div class="rec-row"><button class="rec-play" data-p="${i}" title="Watch">${icon('play')}</button><div class="rec-txt"><b>${esc(recWhen(r.at))}</b><span>${fmtLong(r.dur)}</span></div>
      ${owner ? `<button class="ibtn" data-x="${i}" title="Remove from the notebook">${icon('trash')}</button>` : ''}</div>`).join('')}
    ${!recs.length && !local.length ? '<div class="rec-note">No recordings yet.</div>' : ''}
    ${owner && recs.length ? `<div class="rec-note">${nb.cloud?.students?.length ? 'Students who can open these notes can watch these.' : 'Share this notebook so students can watch these.'}</div>` : ''}`, el => {
    el.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { closePopover(); playRec(recs[+b.dataset.p]); });
    el.querySelectorAll('[data-lp]').forEach(b => b.onclick = () => { closePopover(); playRec(local.find(x => x.k === b.dataset.lp), true); });
    el.querySelectorAll('[data-lu]').forEach(b => b.onclick = () => { closePopover(); const r = local.find(x => x.k === b.dataset.lu); recSavedDialog(r); });
    el.querySelectorAll('[data-ld]').forEach(b => b.onclick = () => recDownload(local.find(x => x.k === b.dataset.ld)));
    el.querySelectorAll('[data-lx]').forEach(b => b.onclick = async () => { if (!confirm('Delete this recording from this device? It has not been uploaded.')) return; closePopover(); await recDropLocal(b.dataset.lx); toast('Deleted'); });
    el.querySelectorAll('[data-x]').forEach(b => b.onclick = async () => {
      const r = recs[+b.dataset.x]; if (!confirm('Remove this recording from the notebook? Students will no longer see it. The video stays in your Google Drive (folder “Inkboard class recordings”) until you delete it there.')) return;
      nb.recs = nb.recs.filter(x => x !== r); closePopover(); saveSoon(); cloudSoon(true); updateRecsBtn(); toast('Removed from the notebook');
    });
  }, 'below');
}
async function playRec(r, local) {
  if (!r) return;
  let src = null, frame = '';
  if (local) { const b = await DB.get('blobs', r.k); if (!b) return toast('That recording is no longer on this device', 3000); src = URL.createObjectURL(b); }
  else if (String(r.f).startsWith('mock-')) { const b = await DB.get('blobs', 'mockdrive:' + r.f); if (b) src = URL.createObjectURL(b); }
  else { frame = `https://drive.google.com/file/d/${encodeURIComponent(r.f)}/preview`; src = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(r.f)}?alt=media&key=${encodeURIComponent(CLOUD_KEY)}`; }
  card.innerHTML = `<div class="rec-head"><div><h2>Class recording</h2><div class="sub">${esc(recWhen(r.at))} · ${fmtLong(r.dur)}${S.nb ? ' · ' + esc(S.nb.name) : ''}</div></div><button class="ibtn" data-close title="Close">${icon('x')}</button></div>
    <div class="rec-player">${src ? `<video controls autoplay playsinline src="${src}"></video>` : frame ? `<iframe src="${frame}" allow="autoplay; fullscreen" allowfullscreen></iframe>` : '<div class="rec-note">This recording could not be found.</div>'}</div>
    ${frame ? `<div class="rec-note">Just uploaded? Google Drive may need a few minutes to get the video ready. <a href="https://drive.google.com/file/d/${encodeURIComponent(r.f)}/view" target="_blank" rel="noopener">Open in Google Drive</a></div>` : ''}`;
  card.classList.add('rec-card'); modal.hidden = false;
  // streaming the file straight from Drive; if that fails (or only sound comes through), fall back to Drive's own player
  const vid = card.querySelector('video');
  if (vid && frame) {
    const fallback = () => { const box = card.querySelector('.rec-player'); if (box && !box.querySelector('iframe')) box.innerHTML = `<iframe src="${frame}" allow="autoplay; fullscreen" allowfullscreen></iframe>`; };
    vid.addEventListener('error', fallback, { once: true });
    vid.addEventListener('loadedmetadata', () => { if (!vid.videoWidth) fallback(); }, { once: true });
    setTimeout(() => { if (vid.isConnected && vid.readyState === 0) fallback(); }, 8000);
  }
  const done = () => { card.classList.remove('rec-card'); card.querySelector('video')?.pause(); if (src) setTimeout(() => URL.revokeObjectURL(src), 1000); card.innerHTML = ''; };
  card.querySelector('[data-close]').onclick = () => { closeModal(); done(); };
  const obs = new MutationObserver(() => { if (modal.hidden) { obs.disconnect(); if (card.classList.contains('rec-card')) done(); } }); obs.observe(modal, { attributes: true });
}
$('#btnRecs').onclick = e => openRecs(e.currentTarget);

/* ================= scientific calculator ================= */
const calcEl = document.createElement('div'); calcEl.id = 'calc'; calcEl.hidden = true; document.body.appendChild(calcEl);
const CALC = Object.assign({ deg: true, x: null, y: 80, hist: [] }, LS.get('calc', {}), { ans: 0 });
CALC.ans = CALC.hist[0]?.v ?? 0;
const saveCalc = () => LS.set('calc', { deg: CALC.deg, x: CALC.x, y: CALC.y, hist: CALC.hist.slice(0, 8) });
const CALC_CONSTS = [['c', 'c'], ['h', 'h'], ['ħ', 'ħ'], ['qe', 'e⁻'], ['me', 'mₑ'], ['mp', 'mₚ'], ['NA', 'Nₐ'], ['kB', 'k_B'], ['G', 'G'], ['g', 'g'], ['ε0', 'ε₀'], ['μ0', 'μ₀'], ['k', 'k'], ['R', 'R'], ['eV', 'eV'], ['u', 'u']];
const CALC_KEYS = [
  ['sin', 'sin('], ['cos', 'cos('], ['tan', 'tan('], ['ln', 'ln('], ['log', 'log('], ['√', '√('],
  ['sin⁻¹', 'asin('], ['cos⁻¹', 'acos('], ['tan⁻¹', 'atan('], ['eˣ', 'exp('], ['x²', '^2'], ['xʸ', '^'],
  ['(', '('], [')', ')'], ['π', 'π'], ['e', 'e'], ['×10ˣ', 'E'], ['x!', '!'],
  ['7', '7'], ['8', '8'], ['9', '9'], ['÷', '÷'], ['⌫', 'back', 'fn'], ['AC', 'clear', 'fn'],
  ['4', '4'], ['5', '5'], ['6', '6'], ['×', '×'], ['1/x', '^-1'], ['%', '%'],
  ['1', '1'], ['2', '2'], ['3', '3'], ['−', '−'], ['Ans', 'Ans'], ['=', 'eq', 'eq'],
  ['0', '0'], ['.', '.'], ['+/−', 'neg', 'fn'], ['+', '+'],
];
function placeCalc() { const w = calcEl.offsetWidth || 340; calcEl.style.left = (CALC.x == null ? innerWidth - w - 24 : clamp(CALC.x, 4, innerWidth - w - 4)) + 'px'; calcEl.style.top = clamp(CALC.y, 4, Math.max(4, innerHeight - 120)) + 'px'; }
function openCalc() {
  calcEl.innerHTML = `<div class="cl-head"><span class="cl-grip" title="Drag to move">${icon('calc')}<b>Calculator</b></span>
      <button class="cl-mode" title="Angle unit">${CALC.deg ? 'DEG' : 'RAD'}</button><button data-c="board" title="Write the last answer on the board">${icon('text')}</button><button data-c="close" title="Close (C)">${icon('x')}</button></div>
    <div class="cl-screen"><div class="cl-hist"></div><input class="cl-in" spellcheck="false" autocomplete="off" placeholder="0"><div class="cl-out"></div></div>
    <div class="cl-consts" title="Physical constants (SI units)">${CALC_CONSTS.map(([n, l]) => `<button data-k="${n}" title="${esc(CONSTS[n][1])} = ${calcPretty(CONSTS[n][0], 11)}">${l}</button>`).join('')}</div>
    <div class="cl-keys">${CALC_KEYS.map(([l, v, cls]) => `<button data-v="${esc(v)}" class="${cls || (/^[0-9.]$/.test(l) ? 'num' : /^[÷×−+]$/.test(l) ? 'op' : '')}">${l}</button>`).join('')}</div>`;
  calcEl.hidden = false; placeCalc(); renderDock();
  const inp = calcEl.querySelector('.cl-in'), out = calcEl.querySelector('.cl-out');
  const preview = () => { const s = inp.value.trim(); if (!s) { out.textContent = ''; out.className = 'cl-out'; return; }
    try { out.textContent = '= ' + calcPretty(calcEval(s, { deg: CALC.deg, ans: CALC.ans })); out.className = 'cl-out'; } catch (e) { out.textContent = e.message; out.className = 'cl-out err'; } };
  const renderHist = () => { calcEl.querySelector('.cl-hist').innerHTML = CALC.hist.slice(0, 3).reverse().map((h, i) => `<div data-h="${CALC.hist.length > 2 ? 2 - i : Math.min(CALC.hist.length, 3) - 1 - i}" title="Click to reuse"><span>${esc(h.e)}</span> = <b>${esc(calcPretty(h.v))}</b></div>`).join('');
    calcEl.querySelectorAll('[data-h]').forEach(d => d.onclick = () => { const h = CALC.hist[+d.dataset.h]; if (h) { inp.value = h.e; preview(); inp.focus(); } }); };
  const insert = t => { const a = inp.selectionStart ?? inp.value.length, b = inp.selectionEnd ?? a; inp.value = inp.value.slice(0, a) + t + inp.value.slice(b); const c = a + t.length; inp.setSelectionRange(c, c); preview(); };
  const equals = () => {
    const s = inp.value.trim(); if (!s) return;
    try { const v = calcEval(s, { deg: CALC.deg, ans: CALC.ans }); CALC.ans = v; CALC.hist.unshift({ e: s, v }); CALC.hist = CALC.hist.slice(0, 8); saveCalc();
      inp.value = calcPlain(v); out.textContent = ''; renderHist(); inp.setSelectionRange(inp.value.length, inp.value.length); inp.dataset.fresh = '1';
    } catch (e) { out.textContent = e.message; out.className = 'cl-out err'; }
  };
  inp.oninput = () => { delete inp.dataset.fresh; preview(); };
  inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter' || e.key === '=') { e.preventDefault(); equals(); } else if (e.key === 'Escape') { inp.blur(); }
    else if (inp.dataset.fresh && e.key.length === 1) { delete inp.dataset.fresh; if (/[0-9.(a-zπ√]/i.test(e.key) && !/[eE]/.test(e.key)) inp.value = ''; else if (/[+\-*/^!%×÷]/.test(e.key)) { inp.value = 'Ans'; inp.setSelectionRange(3, 3); } } };
  calcEl.querySelectorAll('.cl-keys button, .cl-consts button').forEach(btn => btn.onpointerdown = e => {
    e.preventDefault(); const v = btn.dataset.v ?? btn.dataset.k;
    const fresh = inp.dataset.fresh; delete inp.dataset.fresh;
    if (v === 'eq') return equals();
    if (v === 'clear') { inp.value = ''; return preview(); }
    if (v === 'back') { const a = inp.selectionStart ?? inp.value.length, b = inp.selectionEnd ?? a; if (a !== b) { inp.value = inp.value.slice(0, a) + inp.value.slice(b); inp.setSelectionRange(a, a); } else if (a > 0) { inp.value = inp.value.slice(0, a - 1) + inp.value.slice(a); inp.setSelectionRange(a - 1, a - 1); } return preview(); }
    if (v === 'neg') { inp.value = inp.value ? `−(${inp.value})` : '−'; inp.setSelectionRange(inp.value.length, inp.value.length); return preview(); }
    if (fresh) { if (/^[\^!%÷×−+E]/.test(v) && v !== 'E') inp.value = 'Ans'; else inp.value = ''; inp.setSelectionRange(inp.value.length, inp.value.length); }
    insert(v);
  });
  calcEl.querySelector('.cl-mode').onclick = e => { CALC.deg = !CALC.deg; e.currentTarget.textContent = CALC.deg ? 'DEG' : 'RAD'; saveCalc(); preview(); };
  calcEl.querySelector('[data-c=close]').onclick = () => toggleCalc(false);
  calcEl.querySelector('[data-c=board]').onclick = () => {
    const h = CALC.hist[0]; if (!h) return toast('Press = first', 1200);
    const text = `${h.e.replace(/\*/g, '×')} = ${calcPretty(h.v)}`, fs = r2(S.text.fs * penK()), m = measureText(text, fs), page = curPage(), before = page.items, v = S.view;
    const x = clamp((stage.clientWidth / 2 - v.x) / v.scale - m.w / 2, 0, Math.max(0, page.w - m.w)), y = clamp((stage.clientHeight / 2 - v.y) / v.scale - m.h / 2, 0, Math.max(0, page.h - m.h));
    const it = { id: uid(), t: 'text', x, y, text, color: S.text.color, fs, w: m.w, h: m.h };
    page.items = [...before, it]; commit(page, before); invalidate('ink'); setTool('select'); S.sel = new Set([it.id]); updateSelBar(); invalidate('live'); toast('Answer placed on the board', 1200);
  };
  const grip = calcEl.querySelector('.cl-grip');
  grip.onpointerdown = e => {
    e.preventDefault(); grip.setPointerCapture(e.pointerId); const rr = calcEl.getBoundingClientRect(), ox = e.clientX - rr.left, oy = e.clientY - rr.top;
    grip.onpointermove = ev => { CALC.x = ev.clientX - ox; CALC.y = ev.clientY - oy; placeCalc(); };
    grip.onpointerup = () => { grip.onpointermove = null; saveCalc(); };
  };
  renderHist(); if (!matchMedia('(pointer: coarse)').matches) inp.focus();
}
function toggleCalc(show = calcEl.hidden) { if (show) openCalc(); else { calcEl.hidden = true; renderDock(); } }
window.addEventListener('resize', () => { if (!calcEl.hidden) placeCalc(); });
$('#btnCalc').onclick = () => toggleCalc();

/* ================= new-version banner: a refresh is all it takes ================= */
function watchForNewVersion(reg) {
  if (!navigator.serviceWorker.controller) return;          // first visit: already the newest
  const show = () => {
    if (document.getElementById('updBar') || Date.now() - (LS.get('updReload', 0) || 0) < 180000) return;   // just updated: don't nag again
    const b = document.createElement('div'); b.id = 'updBar';
    b.innerHTML = `<span>A new version of Inkboard is ready.</span><button>Refresh now</button><button class="x" title="Later">✕</button>`;
    b.querySelector('button').onclick = () => { saveNow(); setTimeout(() => location.reload(), 300); };
    b.querySelector('.x').onclick = () => b.remove();
    document.body.appendChild(b);
  };
  // Apply it by itself: right away on the home page, otherwise the next time you come back to the app (never mid-writing).
  let pending = false;
  // never reload over and over: at most once in 3 minutes (if the tablet keeps reporting an update, the bar just stays closable)
  const apply = () => { if (!pending || drag || S.editingText) return; if (Date.now() - (LS.get('updReload', 0) || 0) < 180000) return; LS.set('updReload', Date.now()); saveNow(); setTimeout(() => location.reload(), 250); };
  const got = () => { pending = true; show(); if (!home.hidden) apply(); };
  reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'activated' || w.state === 'installed') got(); }); });
  if (reg.waiting) got();
  document.addEventListener('visibilitychange', () => { if (document.hidden && pending) saveNow(); else if (!document.hidden) apply(); });
  setInterval(() => reg.update().catch(() => {}), 5 * 60 * 1000);   // look for updates every 5 minutes
  document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
}

/* ================= self-update (Mac app's local server pulls from GitHub) ================= */
function checkForUpdate(manual) {
  if (!/^(127\.0\.0\.1|localhost)$/.test(location.hostname)) { if (manual) location.reload(); return; }
  fetch('/__update?' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(j => {
    if (j?.updated) { toast('Inkboard updated — reloading…', 1500); saveNow(); setTimeout(() => location.reload(), 1200); }
    else if (manual) toast(j ? 'You have the newest version' : 'Rebuild the app once (Make Inkboard App.command) to enable updates', 2500);
  }).catch(() => { if (manual) toast('Could not check for updates', 2000); });
}


/* ================= students: sharing, roles, visible pages, class writing, comment threads ================= */
let CLOUD = null;
const CS = { user: null, t: 0, busy: false, metaSig: '', blobsUp: new Set(), unsubs: [], threads: [], seenT: null, tUnsub: null, tFor: null,
  mineSaved: new Map(), order: [], role: null, writeClass: false, sUnsub: null, sFor: null, panel: false, panelAll: false, showResolved: false, focus: null };
if (location.search.includes('mockcloud')) { window.__CS = CS; window.__S = S; window.__T = { pdfCache, RQ, pdfKey, gotoPage, maxScale, DPR }; }   // test hook
const $pins = document.createElement('div'); $pins.id = 'pins'; $('#stage').appendChild($pins);
const $cpanel = document.createElement('aside'); $cpanel.id = 'cpanel'; $cpanel.hidden = true; $('#main').appendChild($cpanel);
const $chip = document.createElement('div'); $chip.id = 'classChip'; $chip.hidden = true; $('#stage').appendChild($chip);
const shareLink = id => location.origin + location.pathname + '#shared=' + id;
const viewLink = id => location.origin + location.pathname + '#view=' + id;   // anyone with it can look, no sign-in
const ROLES = [['viewer', 'Viewer', 'can only look'], ['commenter', 'Commenter', 'own notes, doubts & comments'], ['editor', 'Editor', 'can also write for the class']];
const roleName = r => (ROLES.find(x => x[0] === r) || ROLES[1])[1];
const nbKeys = nb => { const k = new Set(Object.values(nb.sources || {}).map(x => x.blob)); for (const p of nb.pages) { if (p.bg?.image) k.add(p.bg.image); for (const it of p.items) if (it.t === 'img') { k.add(it.key); if (it.ok) k.add(it.ok); } } return k; };
const pageVisible = (nb, p, i = nb.pages.indexOf(p)) => !nb.cloud || (nb.cloud.pages === 'some' ? !!nb.cloud.vis?.[p.id] : nb.cloud.pages === 'upto' ? i < (nb.cloud.upto || 1) : true);
const amOwner = () => S.nb && !S.nb.shared;
const cloudNbId = () => S.nb?.shared ? S.nb.shared.id : S.nb?.id;
const canCommentUI = () => !!S.nb && (S.nb.shared ? CS.role !== 'viewer' : !!S.nb.cloud?.students?.length) && !!CLOUD?.user;

/* ---- signing in from the Android / Windows app: Google sign-in happens in the real browser, then hands back to the app ---- */
const APP_SHELL = window.InkboardNative?.openExternal ? 'android' : window.InkboardDesktop ? 'win' : null;
if (window.InkboardNative) document.body.classList.add('app-android');   // the Android app: flatter, calmer look (styles.css)
function startAppLogin(what) {
  const url = location.origin + location.pathname + '?applogin=' + APP_SHELL + (what === 'drive' ? '&drive=1' : '');
  try { APP_SHELL === 'android' ? window.InkboardNative.openExternal(url) : window.InkboardDesktop.openExternal(url); } catch (e) { return toast('Could not open the browser: ' + e.message, 4000); }
  toast('Sign in with Google in the browser that opened, then tap "Back to the Inkboard app"', 8000);
}
window.__appLogin = async tok => {
  if (!tok) return;
  if (tok.startsWith('d:')) {   // a Google Drive key for Study Hub / recordings
    DRV.tok = tok.slice(2); DRV.exp = Date.now() + 50 * 60e3; LS.set('drvTok', { tok: DRV.tok, exp: DRV.exp }); DRV.res?.(DRV.tok); shPending?.(false); toast('Google Drive connected', 1500); if (!DRV.res) setTimeout(() => shSync('token'), 1500); return;
  } const go = async () => { try { await CLOUD.signInIdToken(tok); closeModal?.(); toast('Signed in', 1500); } catch (e) { toast('Sign-in failed: ' + e.message, 6000); } };
  if (CLOUD) go(); else { const t = setInterval(() => { if (CLOUD) { clearInterval(t); go(); } }, 300); }
};
// in the browser: the page the app opened for signing in
function appLoginPage(shell, drive) {
  const ov = document.createElement('div'); ov.id = 'appLogin';
  ov.innerHTML = `<div class="al-card"><h2>${drive ? 'Connect Google Drive for the Inkboard app' : 'Sign in to the Inkboard app'}</h2><p>Google only allows this in a browser, so it happens here and then goes back to the app.</p>
    <button class="primary" data-go>${icon('user')}Sign in with Google</button><p class="al-msg"></p></div>`;
  document.body.appendChild(ov);
  const msg = ov.querySelector('.al-msg'), btn = ov.querySelector('[data-go]');
  btn.onclick = async () => {
    if (!CLOUD) return (msg.textContent = 'Still loading, try again in a second');
    try {
      btn.disabled = true; msg.textContent = 'Signing in…';
      const tok = drive ? 'd:' + await CLOUD.driveToken() : await CLOUD.googleIdToken();
      const link = shell === 'android' ? `intent://auth?t=${encodeURIComponent(tok)}#Intent;scheme=inkboard;package=app.inkboard;end` : `inkboard://auth?t=${encodeURIComponent(tok)}`;
      btn.outerHTML = `<a class="primary" href="${link}">${icon('check')}Back to the Inkboard app</a>`; msg.textContent = 'Signed in. Tap the button to finish in the app (the link works for one hour).';
      setTimeout(() => { location.href = link; }, 300);
    } catch (e) { btn.disabled = false; msg.textContent = 'Sign-in failed: ' + e.message; }
  };
}
{ const q = new URLSearchParams(location.search), sh = q.get('applogin'); if (sh && !APP_SHELL) appLoginPage(sh, q.has('drive')); }
initCloud().then(c => {
  CLOUD = c; updateCloudUI(); if (!c) return;
  { const t = window.InkboardNative?.takeLogin?.(); if (t) window.__appLogin(t); }
  c.onAuth(u => { CS.user = u; updateCloudUI(); if (!home.hidden) loadHome().then(() => renderHome()); openSharedFromLink(); if (S.nb && !S.nb.shared) { watchThreads(); watchClassLayers(); watchOwn(u ? S.nb : null); cloudSoon(true); } watchMineList(); if (u) setTimeout(syncAll, 2500); });
});
function updateCloudUI() {
  const nb = S.nb, student = !!nb?.shared, role = student ? CS.role : null;
  const cls = { student, viewer: role === 'viewer', editor: role === 'editor' };
  let changed = false; for (const [k, v] of Object.entries(cls)) if (document.body.classList.contains(k) !== v) { document.body.classList.toggle(k, v); changed = true; }
  if (changed) renderDock();
  $('#btnShare').hidden = student; $('#btnRec').hidden = student; updateRecsBtn();
  $('#btnStudyHub').hidden = !(nb && !student && SH.isOwner(CLOUD?.user));
  $('#btnShare').classList.toggle('on', !!nb?.cloud?.students?.length);
  $('#btnComments').hidden = !(nb && (student || nb.cloud?.students?.length));
  $('#nbName').readOnly = student;
  const open = CS.threads.filter(t => !t.resolved), doubts = open.filter(t => t.vis === 'private');
  $('#btnComments').querySelector('b').textContent = open.length || ''; $('#btnComments').classList.toggle('alert', !student && doubts.length > 0);
  const pill = $('#sharedPill'); pill.hidden = !student;
  if (student) {
    pill.innerHTML = `${icon('live')}<span>Live from <b>${esc(nb.shared.ownerName || 'teacher')}</b> · ${roleName(role)}</span>` +
      (role === 'editor' ? `<button data-wc class="${CS.writeClass ? 'on' : ''}" title="Where your writing goes">${CS.writeClass ? 'Writing for class' : 'Writing privately'}</button>` : '');
    pill.querySelector('[data-wc]')?.addEventListener('click', () => { CS.writeClass = !CS.writeClass; toast(CS.writeClass ? 'What you write now is visible to the whole class' : 'What you write now is private to you', 2200); updateCloudUI(); });
  }
  decorateThumbs(); placeChip(); if (CS.panel) renderPanel();
}

/* ---------- push changes: live sharing with students, and your own notebooks to your other devices ---------- */
const DEV = LS.get('dev', null) || (() => { const d = 'd' + Math.random().toString(36).slice(2, 10); LS.set('dev', d); return d; })();
let SYNC = LS.get('sync', true);
const syncable = nb => !!(CLOUD && CS.user && nb && !nb.shared && (SYNC || nb.cloud?.students?.length || nb.cloud?.link));
const untouched = nb => !nb.cloud?.students?.length && !nb.cloud?.link && !nb.cloud?.at && nb.pages.length === 1 && !nb.pages[0].items.length && nb.pages[0].kind !== 'pdf';   // empty new boards stay off the cloud until used
const pageSig = (nb, p, i) => `${p.v || 0}|${pageVisible(nb, p, i)}|${i}|${p.w}|${p.h}|${JSON.stringify(p.bg || '')}|${p.rot || 0}|${p.ocr?.length || 0}`;
const metaSigOf = nb => JSON.stringify([!!nb.cloud?.link, nb.name, nb.pages.map(p => p.id), nb.cloud?.students || [], nb.cloud?.roles || {}, nb.cloud?.pages || 'all', nb.cloud?.vis || {}, nb.cloud?.upto || 0, nb.cloud?.auto ?? true, Object.keys(nb.sources || {}), nb.recs || [], nb.folder || '']);
function cloudSoon(now) {
  if (!syncable(S.nb)) return;
  clearTimeout(CS.t); CS.t = setTimeout(cloudPush, now ? 0 : S.nb.cloud?.students?.length ? 450 : 1500);
}
// Tap the save status ("Synced", "Autosaved"...) to see exactly what sync is doing on this device
document.addEventListener('click', e => { if (e.target.closest('#saveState')) syncReport(); });
// The same as pressing "Send and fetch now": fetch the latest first, then send. Runs by itself when you open a notebook,
// when you come back to the app, and every 90 s while a notebook is open, so you never have to press it.
let syncNowBusy = false;
async function syncNow(nb = S.nb, full = false) {
  if (!nb || !CLOUD || !CS.user || nb.shared || syncNowBusy || drag) return;
  syncNowBusy = true;
  try {
    const m = await CLOUD.getMeta(nb.id);
    // nothing new in the cloud and nothing new here: stop (downloading all 300 pages every 90 s made Windows stutter)
    if (!full && m && nb.cloud && (m.touched || m.at || 0) <= (nb.cloud.pulledAt || 0) && (m.order || []).length === nb.pages.length && metaSigOf(nb) === nb.cloud.metaSig) return;
    if (m && nb.cloud) { const r = await mergeRemote(nb, m, await pagesOnce(nb.id)); nb.cloud.pulledAt = Math.max(nb.cloud.pulledAt || 0, m.touched || m.at || 0);
      if (r.changed && S.nb === nb) {   // stay on the page you're on; only rebuild the page list if it changed
        if (r.reorder) { const cur = curPage()?.id, i = nb.pages.findIndex(p => p.id === cur); buildThumbs(); if (i >= 0 && i !== S.pageIdx) selectPage(i); else if (i < 0) selectPage(Math.min(S.pageIdx, nb.pages.length - 1)); }
        invalidate('bg', 'ink'); updatePageUI(); saveSoon(); } }
    // (only the button re-sends everything: doing it automatically made a device push its older page list back over
    // pages you had just deleted on another device)
    if (!m) full = true;
    if (full && nb.cloud) { nb.cloud.pv = {}; nb.cloud.metaSig = null; }
    CS.ownFor = null; await cloudPush(); if (S.nb === nb) watchOwn(nb);
  } catch (e) { console.error('sync', e); } finally { syncNowBusy = false; }
}
setInterval(() => { if (!document.hidden && S.nb && Date.now() - (lastTouch || 0) > 20000) syncNow(S.nb); }, 90000);   // only after 20 s without writing
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.nb) setTimeout(() => syncNow(S.nb), 1500); });
async function syncReport() {
  const nb = S.nb, c = nb?.cloud || {}, t = x => x ? new Date(x).toLocaleTimeString() : 'never';
  let remote = null, rp = null; try { if (CLOUD && CS.user && nb) { remote = await CLOUD.getMeta?.(nb.id); rp = remote?.order?.length; } } catch (e) { remote = { err: e.message }; }
  const lines = [
    ['Signed in', CS.user ? (CS.user.email || CS.user.name || 'yes') : 'NO — sign in (Home → Sign in) on both devices with the same account'],
    ['Sync to my devices', SYNC ? 'on' : 'OFF — turn on in Settings'],
    ['This notebook syncs', syncable(nb) ? 'yes' : 'no'],
    ['Pages here / in the cloud', `${nb?.pages.length ?? '-'} / ${rp ?? (remote?.err ? 'error: ' + remote.err : 'not uploaded yet')}`],
    ['Last change sent from here', t(c.metaAt)], ['Last update received', t(c.pulledAt)],
    ['Waiting for missing pages', c.partial ? 'yes, since ' + t(c.partialSince) : 'no'],
    ['Device id', DEV],
  ];
  card.innerHTML = (`<h2>Sync on this device</h2><table class="sync-rep">${lines.map(([a, b]) => `<tr><td>${a}</td><td><b>${esc(String(b))}</b></td></tr>`).join('')}</table>
    <div class="btnrow" style="margin-top:12px"><button class="pbtn primary" data-now>Send and fetch now</button><button class="pbtn" data-close>Close</button></div>
    ${rp != null ? `<div class="sub" style="margin-top:14px">${rp !== nb?.pages.length ? 'This device and the cloud disagree. Pick the copy that is right:' : 'If your devices still differ, pick the copy that is right:'}</div>
    <div class="btnrow"><button class="pbtn" data-take>Use the cloud copy here (${rp} pages)</button><button class="pbtn" data-give>Make the cloud match this device (${nb.pages.length} pages)</button></div>` : ''}`);
  modal.hidden = false;
  { card.querySelector('[data-close]').onclick = closeModal;
    const take = card.querySelector('[data-take]'), give = card.querySelector('[data-give]');
    if (take) take.onclick = async () => {   // this device takes exactly the cloud's pages, in the cloud's order
      if (!confirm(`Replace this device's ${nb.pages.length} pages with the cloud's ${rp}? Pages only on this device will be removed here.`)) return;
      closeModal();
      const m = await CLOUD.getMeta(nb.id), list = await pagesOnce(nb.id), byId = new Map(list.map(r => [r.id, r])), have = new Map(nb.pages.map(p => [p.id, p]));
      for (const k of Object.values(m.sources || {}).map(x => x.blob)) await ensureBlob(k);
      const pages = (m.order || []).map(id => byId.get(id) ? Object.assign(have.get(id) || {}, remotePage(byId.get(id))) : have.get(id)).filter(Boolean);
      for (const p of pages) { if (p.bg?.image) await ensureBlob(p.bg.image); for (const it of p.items || []) if (it.t === 'img') await ensureBlob(it.key); }
      nb.pages = pages; nb.sources = { ...(nb.sources || {}), ...(m.sources || {}) };
      Object.assign(nb.cloud, { order: pages.map(p => p.id), metaAt: m.at, pulledAt: m.touched || m.at, partial: undefined, partialSince: undefined }); nb.cloud.metaSig = metaSigOf(nb);
      buildThumbs(); selectPage(0); invalidate('bg', 'ink'); updatePageUI(); saveSoon(); toast(`This device now has the cloud's ${pages.length} pages`, 4000);
    };
    if (give) give.onclick = async () => {   // the cloud takes exactly this device's pages; pages only in the cloud are removed there
      if (!confirm(`Make the cloud (and your other devices) have this device's ${nb.pages.length} pages?`)) return;
      closeModal();
      const m = await CLOUD.getMeta(nb.id).catch(() => null);
      nb.cloud.order = [...new Set([...(m?.order || []), ...(nb.cloud.order || [])])]; nb.cloud.metaSig = null; nb.cloud.pv = {}; nb.cloud.metaAt = Date.now();
      await cloudPush(); toast(`Cloud now has this device's ${nb.pages.length} pages`, 4000);
    };
    card.querySelector('[data-now]').onclick = async () => { closeModal(); await syncNow(nb, true); toast(`Synced: ${nb.pages.length} pages`, 3000); };
  }
}
async function cloudPush() {
  if (CS.busy) return cloudSoon();
  const nb = S.nb; if (!syncable(nb) || untouched(nb)) return;
  CS.busy = true;
  try { if (await pushNotebook(nb)) saveSoon(); if (!CS.ownOk && S.nb === nb) { CS.ownFor = null; watchOwn(nb); } /* first upload: (re)start listening */ $('#saveState').textContent = nb.cloud.students?.length ? 'Live · synced' : 'Synced'; }
  catch (e) { console.error(e); toast('Sync failed: ' + e.message, 3000); }
  CS.busy = false;
}
// Upload what changed in one notebook. Returns true when something was sent.
async function pushNotebook(nb, quiet) {
  const c = nb.cloud ||= { students: [] }; let sent = false, bad = null;
  for (const k of nbKeys(nb)) if (!CS.blobsUp.has(k)) {
    if (!(await CLOUD.hasBlob(k))) { const b = await DB.get('blobs', k); if (b) { if (!quiet) $('#saveState').textContent = 'Uploading files…'; await CLOUD.putBlob(nb.id, k, b); } }
    CS.blobsUp.add(k);
  }
  const sig = metaSigOf(nb);
  // a copy that came down incomplete (pages still missing) must not send its shorter page list back: that would cut the pages from your other devices
  if (sig !== c.metaSig && !c.partial) {
    const m = nb === S.nb ? null : await DB.get('meta', nb.id).catch(() => null);
    c.metaAt = Date.now();
    await CLOUD.putMeta(nb, c.students || [], c.roles || {}, { dev: DEV, at: c.metaAt, kind: nb.pages.some(p => p.kind === 'pdf') ? 'pdf' : 'board', cover: (nb === S.nb ? coverImage() : m?.cover) || null, created: nb.created || Date.now(), folder: nb.folder || '',
      share: { pages: c.pages || 'all', vis: c.vis || {}, upto: c.upto || 1, auto: c.auto ?? true }, recs: nb.recs || [], linkView: !!c.link });
    const ids = new Set(nb.pages.map(p => p.id)); for (const id of c.order || []) if (!ids.has(id)) await CLOUD.delPage(nb.id, id).catch(() => {});
    c.metaSig = sig; c.order = nb.pages.map(p => p.id); sent = true;
  }
  c.pv ||= {};
  for (let i = 0; i < nb.pages.length; i++) {
    const p = nb.pages[i], ps = pageSig(nb, p, i);
    if (c.pv[p.id] === ps) continue;
    p.mt = Date.now(); const nla = p.la?.length || 0;
    try { await CLOUD.putPage(nb.id, nla ? { ...p, la: undefined } : p, i, pageVisible(nb, p, i), { dev: DEV }); }
    catch (e) { console.error('page upload', i + 1, e); (bad ||= []).push(`page ${i + 1}: ${e.message || e}`); continue; }   // try the next pages anyway; this one is retried next time
    c.pv[p.id] = ps; sent = true;
    if (nla) { p.la.splice(0, nla); if (!p.la.length) delete p.la; }
  }
  if (sent) await CLOUD.touch(nb.id, { touched: Date.now(), tdev: DEV }).catch(() => {});
  if (bad) throw new Error(`${bad.length} page${bad.length > 1 ? 's' : ''} could not upload (${bad[0]})`);
  c.at = Date.now();
  c.pulledAt = Math.max(c.pulledAt || 0, c.at);
  return sent;
}
// Sync everything both ways: notebooks from the notes folder, uploads of local changes,
// changes made on your other devices, and notebooks that only exist on the other device.
async function syncAll(manual) {
  if (!CLOUD?.user || !SYNC) { if (manual) openAccount(); return; }
  if (CS.syncingAll) { if (manual) toast('Already syncing…', 1500); return; }
  CS.syncingAll = true; const st = CS.syncStat = { total: 0, done: 0, failed: [], at: 0, running: true }; const failed = (n, e) => { console.warn('sync', n, e); st.failed.push(n); };
  if (manual) toast('Syncing all notebooks…', 2500);
  const tick = setInterval(syncUI, 600);
  try {
    // notebooks that are only in the notes folder (Mac) come into the app first
    if (FS.dir && await fsPerm(false)) for (const d of await scanFolder()) {
      const have = await DB.get('meta', d.id).catch(() => null);
      if (!have || (d.updated || 0) > (have.updated || 0) + 1000) { try { await readDiskNotebook(d.dir, d.dirName); } catch (e) { failed(d.name, e); } }
    }
    const cloud = new Map((await CLOUD.listMine()).map(m => [m.id, m])), locals = (await DB.all('meta')).filter(m => !String(m.id).startsWith('shared-'));
    st.total = new Set([...locals.map(m => m.id), ...cloud.keys()]).size;
    for (const lm of locals) {
      if (!CLOUD?.user || !SYNC) break;
      const cm = cloud.get(lm.id); cloud.delete(lm.id);
      if (cm?.deleted) { try { await deleteNotebook(lm.id, true); } catch (e) { failed(lm.name, e); } st.done++; continue; }   // deleted on another device
      if (S.nb?.id === lm.id) { cloudSoon(true); st.done++; continue; }       // the open one syncs live
      const nb = await DB.get('notebooks', lm.id).catch(() => null); if (!nb || nb.shared) { st.done++; continue; }
      try {
        let dirty = false, kept = false;
        if (cm && cm.tdev !== DEV && (cm.touched || cm.at || 0) > (nb.cloud?.pulledAt || 0)) { const r = await mergeRemote(nb, cm, await pagesOnce(nb.id)); dirty = r.changed; kept = r.kept; nb.cloud.pulledAt = nb.cloud.partial ? 0 : cm.touched || cm.at; }
        if (!untouched(nb) && (kept || !cm || !nb.cloud?.at || (nb.updated || 0) > nb.cloud.at)) { await pushNotebook(nb, true); dirty = true; }
        if (dirty) { await DB.put('notebooks', nb); await DB.put('meta', { ...lm, name: nb.name, updated: nb.updated, pages: nb.pages.length, folder: nb.folder || '' }); }
        st.done++;
      } catch (e) { failed(lm.name || 'Untitled', e); }
    }
    for (const [id, cm] of cloud) { if (!CLOUD?.user || !SYNC) break; if (cm.deleted) { st.total--; continue; } try { await pullNotebook(id, false); st.done++; } catch (e) { failed(cm.name || 'Untitled', e); } }
  } catch (e) { console.error(e); st.failed.push('(cloud unreachable: ' + e.message + ')'); }
  finally { clearInterval(tick); CS.syncingAll = false; st.running = false; st.at = Date.now(); syncUI(); }
  await saveAllQuiet().catch(() => {});   // what came in from other devices goes to the notes folder too
  if (!home.hidden) { await loadHome(); renderHome(); }
  if (manual || st.failed.length) toast(st.failed.length ? `Synced ${st.done} of ${st.total}. Couldn't sync: ${st.failed.slice(0, 3).join(', ')}${st.failed.length > 3 ? '…' : ''}` : `All ${st.total} notebooks synced`, st.failed.length ? 5000 : 2200);
}
// your own notebook, open here and changed on another device: bring those changes in
function watchOwn(nb) {
  const key = nb && syncable(nb) ? nb.id : null; if (CS.ownFor === key) return;
  CS.ownUnsub?.(); CS.ownUnsub = null; CS.ownFor = key; CS.ownMeta = null; CS.ownPages = null; if (!key) return;
  CS.ownOk = false;
  const u1 = CLOUD.watchNotebook(nb.id, async m => {
    if (m?.deleted && m.dev !== DEV && S.nb === nb) { CS.ownUnsub?.(); CS.ownUnsub = null; CS.ownFor = null; toast(`"${nb.name}" was deleted on your other device`, 3500); await deleteNotebook(nb.id, true); openHome(); return; }
    CS.ownOk = !!m && !m.deleted; CS.ownMeta = m; applyOwn(nb);
  }, () => { CS.ownOk = false; });
  const u2 = CLOUD.watchPages(nb.id, list => { CS.ownPages = list; applyOwn(nb); }, () => { CS.ownOk = false; }, true);
  CS.ownUnsub = () => { u1?.(); u2?.(); };
}
const remotePage = r => { const { i: _i, vis: _v, dev: _d, d: _dd, n: _n, la: _la, ...p } = r; return p; };
// bring another device's changes into a notebook: newer pages win; a newer page order/name/sharing from the other device wins
async function mergeRemote(nb, m, list) {
  const byId = new Map(list.map(r => [r.id, r])), c = nb.cloud ||= { students: [] };
  let changed = false, reorder = false; const keep = new Set();
  if (m.folder !== undefined && m.dev !== DEV && (m.folder || '') !== (nb.folder || '')) { nb.folder = m.folder || ''; changed = true; }   // moved into a folder on another device
  for (const p of nb.pages) {
    const r = byId.get(p.id); if (!r || r.dev === DEV || (r.mt || 0) <= (p.mt || 0)) continue;
    const rid = new Set(r.items.map(it => it.id)), mine = p.la?.length ? p.items.filter(it => p.la.includes(it.id) && !rid.has(it.id)) : [];   // written here and not uploaded yet
    for (const it of r.items) if (it.t === 'img') await ensureBlob(it.key);
    if (r.bg?.image) await ensureBlob(r.bg.image);
    Object.assign(p, remotePage(r), { v: (p.v || 0) + 1 }); if (nb === S.nb) { pdfCache.delete(pdfKey(p)); thumbPdf.delete(pdfKey(p)); thumbDirty(p); } changed = true;
    if (mine.length) { p.items = [...p.items, ...mine]; p.la = mine.map(it => it.id); keep.add(p.id); } else delete p.la;
  }
  let missing = m ? (m.order || []).some(id => !byId.has(id) && !nb.pages.some(p => p.id === id)) : false;   // new pages still on their way: wait for them
  // ...but not forever: after 3 minutes take the pages that did arrive (the rest join when they come)
  if (missing && c.partialSince && Date.now() - c.partialSince > 180000) missing = false;
  if (missing && m.dev !== DEV) { if (!c.partial) c.partialSince = Date.now(); c.partial = true; }
  // a page the other device listed that never arrives must not freeze this copy forever: after 3 minutes stop waiting
  // (otherwise pages you add here, like a PDF inserted before a page, never reach your other devices)
  if (c.partial && !missing) delete c.partialSince;

  // pages in the other device's list that this copy never got (an earlier download that stopped short), and this device hasn't changed its own page list since
  const lacking = m && m.dev !== DEV && metaSigOf(nb) === c.metaSig && (m.order || []).some(id => byId.has(id) && !nb.pages.some(p => p.id === id));
  // pages the other device has that this copy never had (whatever the clocks say): take them
  const newer = m && (m.order || []).some(id => byId.has(id) && !nb.pages.some(p => p.id === id) && !(c.order || []).includes(id));
  if (m && !missing && m.dev !== DEV && ((m.at || 0) > (c.metaAt || 0) || c.partial || lacking || newer)) {
    // pages added here that the other device doesn't have yet stay: all of them while this copy was incomplete, otherwise the ones
    // added since this device last sent its page list (pages it had sent and the other device then removed do go)
    const sentOrder = new Set(c.order || []), extra = nb.pages.filter(p => !(m.order || []).includes(p.id) && (c.partial || !sentOrder.has(p.id)));
    delete c.partial;   // every page in the other device's list is here now
    for (const k of Object.values(m.sources || {}).map(x => x.blob)) await ensureBlob(k);
    const have = new Map(nb.pages.map(p => [p.id, p]));
    const pages = (m.order || []).map(id => have.get(id) || (byId.get(id) && remotePage(byId.get(id)))).filter(Boolean);
    // pages added here while waiting go back where you put them (after the page that was before them), not at the end
    for (const p of extra) { const at = nb.pages.indexOf(p); let j = -1; for (let k = at - 1; k >= 0 && j < 0; k--) j = pages.indexOf(nb.pages[k]) >= 0 ? pages.indexOf(nb.pages[k]) : (pages.findIndex(q => q.id === nb.pages[k].id)); pages.splice(j + 1, 0, p); }
    for (const p of pages) if (!have.has(p.id)) { if (p.bg?.image) await ensureBlob(p.bg.image); for (const it of p.items) if (it.t === 'img') await ensureBlob(it.key); }
    if (pages.length) { reorder = pages.length !== nb.pages.length || pages.some((p, i) => p !== nb.pages[i]); nb.pages = pages; }
    // keep the PDFs this copy's own pages still use (a PDF inserted here that the other device doesn't know about yet):
    // dropping them made those pages unopenable here
    const used = new Set(nb.pages.filter(p => p.kind === 'pdf').map(p => p.src)), mine = Object.fromEntries(Object.entries(nb.sources || {}).filter(([k]) => used.has(k)));
    nb.name = m.name; nb.sources = { ...mine, ...(m.sources || {}) }; nb.recs = m.recs || [];
    Object.assign(c, { students: m.students || [], roles: m.roles || {}, ...(m.share || {}), metaAt: m.at }); c.metaSig = extra.length ? null : metaSigOf(nb); c.order = nb.pages.map(p => p.id); changed = true;   // with pages of our own added: send the new list
  }
  if (changed) { c.pv ||= {}; nb.pages.forEach((p, i) => { c.pv[p.id] = keep.has(p.id) ? '' : pageSig(nb, p, i); }); nb.updated = Math.max(nb.updated || 0, Date.now()); c.at = nb.updated; }   // what came in doesn't go back out (pages with writing kept from this device do)
  return { changed, reorder, kept: keep.size > 0 };
}
async function applyOwn(nb) {
  if (S.nb !== nb || !CS.ownPages) return;
  if (drag || S.editingText) { clearTimeout(CS.ownT); CS.ownT = setTimeout(() => applyOwn(nb), 700); return; }
  const { changed, reorder, kept } = await mergeRemote(nb, CS.ownMeta, CS.ownPages);
  if (CS.ownMeta?.touched) nb.cloud.pulledAt = Math.max(nb.cloud.pulledAt || 0, CS.ownMeta.touched);
  if (!changed) return;
  $('#nbName').value = nb.name;
  if (reorder) { const cur = curPage()?.id; buildThumbs(); selectPage(Math.max(0, nb.pages.findIndex(p => p.id === cur))); }
  invalidate('bg', 'ink'); updatePageUI(); updateCloudUI(); saveSoon();
  $('#saveState').textContent = 'Updated from your other device';
  if (kept) cloudSoon(true);
}
// changes to any of your notebooks on another device (new, edited, deleted) start a sync here within seconds
function watchMineList() {
  CS.mineUnsub?.(); CS.mineUnsub = null; CS.mineSeen = null;
  if (!CLOUD?.user || !SYNC || !CLOUD.watchMine) return;
  CS.mineUnsub = CLOUD.watchMine(list => {
    const seen = new Map(list.map(m => [m.id, `${m.touched || 0}|${m.at || 0}|${!!m.deleted}`])), old = CS.mineSeen; CS.mineSeen = seen;
    if (!old) return;   // first answer: the sync at sign-in covers it
    if (list.some(m => old.get(m.id) !== seen.get(m.id) && (m.tdev || m.dev) !== DEV && m.id !== S.nb?.id)) syncSoon(1500);
  }, () => {});
}
function syncSoon(ms = 0) { clearTimeout(CS.syncT); CS.syncT = setTimeout(() => { if (CS.syncingAll) return syncSoon(3000); syncAll(); }, ms); }
// back in the app, or back online: send what's waiting and catch up
const resync = () => { if (!CLOUD?.user || !SYNC || document.hidden) return; syncUI(); cloudSoon(true); if (Date.now() - (CS.syncStat?.at || 0) > 20000) syncSoon(800); };
document.addEventListener('visibilitychange', resync); addEventListener('online', resync); addEventListener('offline', () => syncUI()); addEventListener('pageshow', e => { if (e.persisted) resync(); });
const agoText = t => { const s = (Date.now() - t) / 1000; return s < 60 ? 'just now' : s < 3600 ? Math.round(s / 60) + ' min ago' : s < 86400 ? Math.round(s / 3600) + ' h ago' : new Date(t).toLocaleDateString([], { dateStyle: 'medium' }); };
function syncLabel() {
  const st = CS.syncStat;
  if (!SYNC) return 'Sync is off';
  if (!navigator.onLine) return 'Offline · syncs when back online';
  if (st?.running) return `Syncing… ${st.done} of ${st.total || '?'}`;
  if (st?.failed.length) return `Sync problem · tap to retry`;
  if (st?.at) return 'Synced · ' + agoText(st.at);
  return 'Sync on · ' + (CS.user?.email || '').split('@')[0];
}
function syncUI() { const el = home.querySelector('[data-a=acct] span'); if (el && CS.user) el.textContent = syncLabel(); }
setInterval(() => { if (!home.hidden) syncUI(); }, 20000);
// open one of your notebooks that is only in the cloud (made on another device)
const pagesOnce = id => new Promise((res, rej) => { let u = null, done = false; u = CLOUD.watchPages(id, l => { if (done) return; done = true; res(l); setTimeout(() => u?.(), 0); }, rej, true); });
async function pullNotebook(id, open = true) {
  if (!CLOUD?.user) return;
  if (open) toast('Downloading notebook…', 2000);
  try {
    const m = await CLOUD.getMeta(id); if (!m || m.deleted) { if (open) toast('That notebook was deleted', 2500); return false; }
    const list = await pagesOnce(id);
    const byId = new Map(list.map(r => [r.id, r]));
    for (const k of Object.values(m.sources || {}).map(x => x.blob)) await ensureBlob(k);
    const pages = (m.order || list.map(r => r.id)).filter(pid => byId.has(pid)).map(pid => remotePage(byId.get(pid)));
    for (const p of pages) { if (p.bg?.image) await ensureBlob(p.bg.image); for (const it of p.items) if (it.t === 'img') await ensureBlob(it.key); }
    const nb = { id, name: m.name, folder: m.folder || '', created: m.created || Date.now(), updated: m.at || Date.now(), sources: m.sources || {}, recs: m.recs || [], pages: pages.length ? pages : [blankPage()], lastPage: 0,
      cloud: { students: m.students || [], roles: m.roles || {}, ...(m.share || {}), metaAt: m.at || 0 } };
    nb.cloud.metaSig = metaSigOf(nb); nb.cloud.order = nb.pages.map(p => p.id); nb.cloud.pv = {}; nb.pages.forEach((p, i) => { nb.cloud.pv[p.id] = pageSig(nb, p, i); }); nb.cloud.at = nb.updated; nb.cloud.pulledAt = m.touched || m.at || 0;
    if ((m.order || []).some(pid => !byId.has(pid))) { nb.cloud.partial = true; nb.cloud.pulledAt = 0; if (open) toast(`Only ${pages.length} of ${m.order.length} pages have reached the cloud so far. The rest come in when your other device finishes uploading.`, 6000); }
    if (!open) { await DB.put('notebooks', nb); await DB.put('meta', { id, name: nb.name, updated: nb.updated, savedAt: 0, file: null, pages: nb.pages.length, kind: m.kind || 'board', cover: m.cover || null, folder: nb.folder }); return true; }
    closeHome(); await openNotebook(nb); await saveNow();
    return true;
  } catch (e) { console.error(e); if (open) toast('Could not download: ' + e.message, 3500); throw e; }
}
function openAccount() {
  if (!CLOUD) { card.innerHTML = `<h2>Sync across devices</h2><div class="sub">Syncing needs the one-time Firebase setup in <b>CLOUD-SETUP.md</b>.</div><div class="btnrow"><button class="pbtn" data-x>Close</button></div>`; modal.hidden = false; card.querySelector('[data-x]').onclick = closeModal; return; }
  if (!CS.user) { card.innerHTML = `<h2>Sync across devices</h2>${signInBlock('Sign in with the same Google account on your Mac and your tablet. Your notebooks then appear on both and stay in sync.')}`; modal.hidden = false; wireSignIn(card, closeModal); return; }
}

/* ---------- sign in ---------- */
function signInBlock(why) {
  return `<div class="sh-sign"><p>${why}</p>
    <button class="pbtn primary" data-g>${icon('share')}Continue with Google</button>
    <div class="sh-or">or get a sign-in link by email</div>
    <div class="sh-row"><input type="email" data-em placeholder="you@example.com"><button class="pbtn" data-el>Send link</button></div>
    <details class="sh-more"><summary>Google and email aren't signed in on this browser?</summary>
      <div class="sh-or">sign in with your Inkboard password</div>
      <div class="sh-row"><input type="email" data-pe placeholder="you@example.com" autocomplete="username"><input type="password" data-pp placeholder="Password" autocomplete="current-password"><button class="pbtn primary" data-pi>Sign in</button></div>
      <div class="sh-hint">Set the password once on a device where you're already signed in: ⚙ Settings → Password for other browsers. <a href="#" data-pr>Forgot it?</a></div>
      <div class="sh-or">or paste a sign-in link you opened on your phone</div>
      <div class="sh-row"><input data-pl placeholder="https://…  (the link from the email)"><button class="pbtn" data-pg>Use link</button></div>
      <div class="sh-hint">Send the link above to your email, open the email on your phone, copy the link (long-press → Copy link) and paste it here.</div>
    </details></div>`;
}
function wireSignIn(root, after) {
  root.querySelector('[data-g]')?.addEventListener('click', async () => { if (APP_SHELL) return startAppLogin(); try { await CLOUD.signInGoogle(); after?.(); } catch (e) { toast(e.message, 3000); } });
  root.querySelector('[data-el]')?.addEventListener('click', async () => {
    const em = root.querySelector('[data-em]').value.trim(); if (!/\S+@\S+\.\S+/.test(em)) return toast('Enter your email address', 1500);
    try { await CLOUD.sendEmailLink(em); toast('Sign-in link sent. Open it from your email on this device.', 4000); } catch (e) { toast(e.message, 3500); }
  });
  root.querySelectorAll('input').forEach(i => i.addEventListener('keydown', e => e.stopPropagation()));
  const authMsg = e => /operation-not-allowed/.test(e.code || e.message) ? 'Password sign-in is switched off. In Firebase console → Authentication → Sign-in method, enable "Email/Password".'
    : /invalid-credential|wrong-password|user-not-found|invalid-login/.test(e.code || e.message) ? 'Wrong email or password (or no password set yet for this account).' : e.message;
  const em = () => (root.querySelector('[data-pe]')?.value || root.querySelector('[data-em]')?.value || '').trim();
  root.querySelector('[data-pi]')?.addEventListener('click', async () => {
    const pw = root.querySelector('[data-pp]').value; if (!/\S+@\S+\.\S+/.test(em()) || !pw) return toast('Enter your email and password', 1800);
    try { await CLOUD.signInPassword(em(), pw); toast('Signed in', 1200); after?.(); } catch (e) { toast(authMsg(e), 5000); }
  });
  root.querySelector('[data-pp]')?.addEventListener('keydown', e => { if (e.key === 'Enter') root.querySelector('[data-pi]').click(); });
  root.querySelector('[data-pr]')?.addEventListener('click', async e => { e.preventDefault(); if (!/\S+@\S+\.\S+/.test(em())) return toast('Type your email first', 1800); try { await CLOUD.resetPassword(em()); toast('Password reset email sent', 3000); } catch (er) { toast(authMsg(er), 4000); } });
  root.querySelector('[data-pg]')?.addEventListener('click', async () => {
    const link = root.querySelector('[data-pl]').value.trim(); let e2 = em() || prompt('Which email was the link sent to?') || '';
    try { await CLOUD.finishLink(link, e2); toast('Signed in', 1200); after?.(); } catch (e) { toast(authMsg(e), 4000); }
  });
}
// set or change the password used to sign in on other browsers
function openPasswordDialog() {
  const has = CLOUD.hasPassword?.();
  card.innerHTML = `<h2>${has ? 'Change' : 'Set'} password for other browsers</h2>
    <div class="sub">Lets you sign in as <b>${esc(CS.user.email)}</b> on any browser, even where Google and your email aren't signed in. Use at least 8 characters.</div>
    <div class="sh-row"><input type="password" data-a1 placeholder="New password" autocomplete="new-password"></div>
    <div class="sh-row"><input type="password" data-a2 placeholder="Type it again" autocomplete="new-password"></div>
    <div class="btnrow"><button class="pbtn" data-x>Cancel</button><button class="pbtn primary" data-ok>Save password</button></div>`;
  modal.hidden = false; card.querySelectorAll('input').forEach(i => i.addEventListener('keydown', e => e.stopPropagation()));
  card.querySelector('[data-x]').onclick = closeModal;
  card.querySelector('[data-ok]').onclick = async () => {
    const p1 = card.querySelector('[data-a1]').value, p2 = card.querySelector('[data-a2]').value;
    if (p1.length < 8) return toast('Use at least 8 characters', 1800); if (p1 !== p2) return toast("The two passwords don't match", 1800);
    try { await CLOUD.setPassword(p1); closeModal(); toast('Password saved. On another browser: Sign in → "Google and email aren\'t signed in…"', 5000); }
    catch (e) { toast(/requires-recent-login/.test(e.code || e.message) ? 'For safety, sign out and back in on this device, then set the password again.' : /operation-not-allowed/.test(e.code || e.message) ? 'Password sign-in is switched off. In Firebase console → Authentication → Sign-in method, enable "Email/Password".' : e.message, 6000); }
  };
}

/* ---------- teacher: share dialog (students, roles, visible pages) ---------- */
$('#btnShare').onclick = () => openShare();
function openShare() {
  const nb = S.nb; if (!nb || nb.shared) return;
  if (!CLOUD) {
    card.innerHTML = `<h2>Share with students</h2><div class="sub">Sharing needs the one-time Firebase setup in <b>CLOUD-SETUP.md</b>.</div><div class="btnrow"><button class="pbtn" data-x>Close</button></div>`;
    modal.hidden = false; card.querySelector('[data-x]').onclick = closeModal; return;
  }
  if (!CS.user) { card.innerHTML = `<h2>Share with students</h2>${signInBlock('Sign in first, so students know the notes are from you.')}`; modal.hidden = false; wireSignIn(card, openShare); return; }
  const list = [...(nb.cloud?.students || [])], roles = { ...(nb.cloud?.roles || {}) };
  let mode = ['some', 'upto'].includes(nb.cloud?.pages) ? nb.cloud.pages : 'all', vis = { ...(nb.cloud?.vis || {}) }, newRole = 'commenter';
  let upto = nb.cloud?.upto || S.pageIdx + 1, auto = nb.cloud?.auto ?? true, linkOn = !!nb.cloud?.link;
  const roleSel = (cur, attr) => `<select ${attr}>${ROLES.map(([v, l, d]) => `<option value="${v}" ${cur === v ? 'selected' : ''} title="${d}">${l}</option>`).join('')}</select>`;
  const draw = () => {
    const nVis = nb.pages.filter(p => vis[p.id]).length;
    card.innerHTML = `<h2>Share “${esc(nb.name)}”</h2>
      <div class="sub">Students sign in with these emails. <b>Viewer</b>: only looks · <b>Commenter</b>: own private notes, doubts and comments · <b>Editor</b>: can also write on the board for the whole class.</div>
      <div class="sh-row"><input data-add placeholder="Add student emails (comma or space separated)">${roleSel(newRole, 'data-nr')}<button class="pbtn primary" data-plus>Add</button></div>
      <div class="sh-list">${list.length ? list.map((e, i) => `<div class="sh-st">${icon('share')}<span>${esc(e)}</span>${roleSel(roles[e] || 'commenter', `data-role="${i}"`)}<button data-rm="${i}" title="Remove">${icon('x')}</button></div>`).join('') : '<div class="note">No students yet.</div>'}</div>
      <div class="sh-sec">Pages students can see</div>
      <div class="seg sh-mode"><button data-pm="all" class="${mode === 'all' ? 'on' : ''}">All pages</button><button data-pm="upto" class="${mode === 'upto' ? 'on' : ''}">Up to a page</button><button data-pm="some" class="${mode === 'some' ? 'on' : ''}">Pages I choose</button></div>
      ${mode === 'upto' ? `<div class="sh-upto">Students see pages <b>1</b> to <input type="number" min="1" max="${nb.pages.length}" value="${Math.min(upto, nb.pages.length)}" data-upto> of ${nb.pages.length}
        <button data-uc>= current page (${S.pageIdx + 1})</button></div>
        <label class="pp-switch"><span><b>Move forward as I teach</b><small>When you go past page ${Math.min(upto, nb.pages.length)}, students get the new pages too</small></span><input type="checkbox" data-auto ${auto ? 'checked' : ''}><i></i></label>` : ''}
      ${mode === 'some' ? `<div class="sh-range">Pages <input type="number" min="1" max="${nb.pages.length}" value="1" data-r1> to <input type="number" min="1" max="${nb.pages.length}" value="${S.pageIdx + 1}" data-r2><button data-rs>Show only these</button><button data-ra>+ Add</button></div>
        <div class="sh-pages">${nb.pages.map((p, i) => `<button data-pv="${p.id}" class="${vis[p.id] ? 'on' : ''}">${i + 1}</button>`).join('')}</div>
        <div class="sh-pgact"><span>${nVis} of ${nb.pages.length} visible</span><button data-pa="all">All</button><button data-pa="none">None</button><button data-pa="cur">+ Current page</button></div>
        <div class="note">Tip: in the page sidebar, click the eye on any page to show or hide it. New pages stay hidden until you show them.</div>` : ''}
      <div class="sh-sec">Link sharing</div>
      <label class="pp-switch"><span><b>Anyone with the link can view</b><small>No sign-in needed. They see the pages above, live, but can't write, comment or download your files.</small></span><input type="checkbox" data-lv ${linkOn ? 'checked' : ''}><i></i></label>
      ${linkOn ? `<div class="sh-link"><input readonly value="${esc(viewLink(nb.id))}"><button class="pbtn primary" data-copyv>Copy view link</button></div>` : ''}
      <div class="sh-sec">Link for students you added</div>
      <div class="sh-link"><input readonly value="${esc(shareLink(nb.id))}"><button class="pbtn" data-copy>Copy link</button></div>
      <div class="btnrow"><button class="pbtn primary" data-save>${nb.cloud?.students?.length ? 'Save' : 'Share now'}</button><button class="pbtn" data-mail>${icon('share')}Email students</button>${nb.cloud?.students?.length || nb.cloud?.link ? '<button class="pbtn danger" data-stop>Stop sharing</button>' : ''}</div>
      <div class="note">Signed in as ${esc(CS.user.email)} · <a href="#" data-out>sign out</a></div>`;
    const inp = card.querySelector('[data-add]');
    const add = () => { const v = inp.value; v.split(/[\s,;]+/).map(x => x.trim().toLowerCase()).filter(x => /\S+@\S+\.\S+/.test(x) && !list.includes(x)).forEach(x => { list.push(x); roles[x] = newRole; }); inp.value = ''; draw(); card.querySelector('[data-add]').focus(); };
    inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') add(); };
    card.querySelector('[data-nr]').onchange = e => { newRole = e.target.value; };
    card.querySelector('[data-plus]').onclick = add;
    card.querySelectorAll('[data-role]').forEach(sel => sel.onchange = () => { roles[list[+sel.dataset.role]] = sel.value; });
    card.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { delete roles[list[+b.dataset.rm]]; list.splice(+b.dataset.rm, 1); draw(); });
    card.querySelectorAll('[data-pm]').forEach(b => b.onclick = () => { mode = b.dataset.pm; if (mode === 'some' && !Object.values(vis).some(Boolean)) vis[curPage().id] = true; draw(); });
    card.querySelectorAll('[data-pv]').forEach(b => b.onclick = () => { vis[b.dataset.pv] = !vis[b.dataset.pv]; draw(); });
    const num = (q, d) => { const v = parseInt(card.querySelector(q)?.value, 10); return Number.isFinite(v) ? clamp(v, 1, nb.pages.length) : d; };
    card.querySelector('[data-upto]')?.addEventListener('change', () => { upto = num('[data-upto]', upto); draw(); });
    card.querySelector('[data-upto]')?.addEventListener('keydown', e => e.stopPropagation());
    card.querySelector('[data-uc]')?.addEventListener('click', () => { upto = S.pageIdx + 1; draw(); });
    card.querySelector('[data-auto]')?.addEventListener('change', e => { auto = e.target.checked; });
    card.querySelectorAll('[data-r1],[data-r2]').forEach(x => x.addEventListener('keydown', e => e.stopPropagation()));
    const range = only => { let a = num('[data-r1]', 1), b = num('[data-r2]', S.pageIdx + 1); if (a > b) [a, b] = [b, a]; nb.pages.forEach((p, i) => { if (i >= a - 1 && i <= b - 1) vis[p.id] = true; else if (only) vis[p.id] = false; }); draw(); };
    card.querySelector('[data-rs]')?.addEventListener('click', () => range(true));
    card.querySelector('[data-ra]')?.addEventListener('click', () => range(false));
    card.querySelectorAll('[data-pa]').forEach(b => b.onclick = () => { const a = b.dataset.pa; if (a === 'cur') vis[curPage().id] = true; else nb.pages.forEach(p => { vis[p.id] = a === 'all'; }); draw(); });
    card.querySelector('[data-lv]').onchange = e => { linkOn = e.target.checked; draw(); };
    card.querySelector('[data-copyv]')?.addEventListener('click', () => { navigator.clipboard?.writeText(viewLink(nb.id)); toast('View link copied. Save to switch it on.', 1800); });
    card.querySelector('[data-copy]').onclick = () => { navigator.clipboard?.writeText(shareLink(nb.id)); toast('Link copied', 1200); };
    card.querySelector('[data-mail]').onclick = () => {
      const body = `Hi,\n\nI've shared my class notes "${nb.name}" with you on Inkboard. Open this link and sign in with this email address (Google, or a sign-in link):\n\n${shareLink(nb.id)}\n\nYou'll see the notes live during class.`;
      location.href = `mailto:?bcc=${encodeURIComponent(list.join(','))}&subject=${encodeURIComponent('Class notes: ' + nb.name)}&body=${encodeURIComponent(body)}`;
    };
    card.querySelector('[data-save]').onclick = async () => {
      if (inp.value.trim()) add();
      for (const e of Object.keys(roles)) if (!list.includes(e)) delete roles[e];
      if (card.querySelector('[data-upto]')) upto = num('[data-upto]', upto);
      nb.cloud = { ...(nb.cloud || {}), students: list.slice(), roles, pages: mode, vis, upto, auto, link: linkOn, metaSig: '' }; markSave(); closeModal();
      toast(list.length ? `Sharing with ${list.length} student${list.length > 1 ? 's' : ''}…` : 'Saved', 1600);
      // send it now and say plainly whether it worked (a shared notebook must reach the cloud before students can see it)
      let ok = true; while (CS.busy) await new Promise(r => setTimeout(r, 200));
      CS.busy = true; try { await pushNotebook(nb); saveSoon(); } catch (e) { ok = false; console.error(e); toast('Sharing failed: ' + e.message + (/permission/i.test(e.message) ? ' — republish firestore.rules in Firebase' : ''), 7000); } CS.busy = false;
      updateCloudUI(); watchThreads(); watchClassLayers(); watchOwn(nb);
      if (ok && linkOn) { navigator.clipboard?.writeText(viewLink(nb.id)).catch(() => {}); toast('Link sharing is on. View link copied: anyone with it can watch, no sign-in.', 5000); }
      else if (ok && list.length) toast(`Shared with ${list.join(', ')}. They sign in with that exact email and it appears under "Shared with me".`, 5000);
    };
    card.querySelector('[data-stop]')?.addEventListener('click', async () => {
      if (!confirm('Stop sharing? Students lose access to this notebook.')) return;
      await CLOUD.unshare(nb.id).catch(() => {}); nb.cloud = { students: [] }; markSave(); closeModal(); updateCloudUI(); toast('Sharing stopped', 1500);
    });
    card.querySelector('[data-out]').onclick = async e => { e.preventDefault(); await CLOUD.signOut(); closeModal(); toast('Signed out', 1200); };
  };
  draw(); modal.hidden = false;
}
// eye buttons on page thumbnails (teacher, "only pages I choose")
function decorateThumbs() {
  const nb = S.nb, shared = nb && !nb.shared && nb.cloud?.students?.length, on = shared && nb.cloud.pages === 'some';
  thumbsEl.classList.toggle('vismode', !!on);
  thumbsEl.querySelectorAll('.thumb').forEach(t => {
    let b = t.querySelector('.veye'); const p = nb?.pages[+t.dataset.i];
    if (shared && p && nb.cloud.pages === 'upto') { b?.remove(); t.classList.toggle('hiddenpg', !pageVisible(nb, p, +t.dataset.i)); return; }
    if (!on || !p) { b?.remove(); t.classList.remove('hiddenpg'); return; }
    const v = !!nb.cloud.vis?.[p.id];
    if (!b) { b = document.createElement('button'); b.className = 'veye'; t.appendChild(b); b.onclick = e => { e.stopPropagation(); const pg = S.nb.pages[+t.dataset.i]; S.nb.cloud.vis ||= {}; S.nb.cloud.vis[pg.id] = !S.nb.cloud.vis[pg.id]; markSave(); decorateThumbs(); toast(S.nb.cloud.vis[pg.id] ? `Page ${+t.dataset.i + 1} is now visible to students` : `Page ${+t.dataset.i + 1} hidden from students`, 1500); }; }
    b.title = v ? 'Visible to students: click to hide' : 'Hidden from students: click to show'; b.innerHTML = v ? '👁' : '⊘'; t.classList.toggle('hiddenpg', !v);
  });
}

/* ---------- opening notebooks ---------- */
function cloudOnOpen(nb) {
  const key = nb.shared ? 's:' + nb.shared.id : 'o:' + nb.id;
  if (CS.tFor !== key) { CS.tUnsub?.(); CS.tUnsub = null; CS.tFor = null; CS.threads = []; CS.seenT = null; }
  if (CS.sFor !== key) { CS.sUnsub?.(); CS.sUnsub = null; CS.sFor = null; }
  if (!nb.shared) { CS.unsubs.forEach(f => f()); CS.unsubs = []; for (const p of nb.pages) delete p.others; }
  updateCloudUI(); placePins(); if (!nb.shared) { watchThreads(); watchClassLayers(); }
  if (CLOUD) { watchOwn(nb.shared ? null : nb); if (!nb.shared && CS.user) cloudSoon(true); }
}
// editors' class writing → page.others (shown to everyone, owned by the student who wrote it)
function watchClassLayers() {
  const nb = S.nb; if (!CLOUD || !CS.user || !nb) return;
  const owner = !nb.shared, id = cloudNbId(); if (owner && !nb.cloud?.students?.length) return;
  const key = (owner ? 'o:' : 's:') + id; if (CS.sFor === key) return; CS.sUnsub?.(); CS.sFor = key;
  let firstOwn = !owner;
  CS.sUnsub = CLOUD.watchShared(id, list => {
    if (S.nb !== nb) return;
    const by = new Map(); for (const L of list) { if (L.uid === CS.user.uid) continue; const a = by.get(L.page) || []; a.push(...L.items.map(it => ({ ...it, by: L.name, byId: L.id }))); by.set(L.page, a); }
    for (const p of nb.pages) { const o = by.get(p.id) || null; if ((p.others?.length || 0) !== (o?.length || 0) || JSON.stringify(p.others || null) !== JSON.stringify(o)) { p.others = o; thumbDirty(p); } }
    if (firstOwn) {   // a student's own class writing comes back into their own layer (marked pub)
      firstOwn = false;
      for (const L of list) if (L.uid === CS.user.uid) { const p = nb.pages.find(q => q.id === L.page); if (p && !p.items.some(it => it.pub)) { p.items = [...p.items, ...L.items.map(it => ({ ...it, pub: 1 }))]; CS.mineSaved.set(p.id, p.items); } }
    }
    CS.layers = list; invalidate('bg', 'ink'); placeChip();
  });
}
// teacher: chip to keep or clear what students wrote on this page
function placeChip() {
  const p = S.nb && curPage(), others = amOwner() ? p?.others : null;
  if (!others?.length) { $chip.hidden = true; return; }
  const names = [...new Set(others.map(o => o.by))];
  $chip.hidden = false;
  $chip.innerHTML = `${icon('pen')}<span>Class writing by <b>${esc(names.join(', '))}</b></span><button data-k>Keep on my page</button><button data-c>Clear</button>`;
  $chip.onpointerdown = e => e.stopPropagation();
  const ids = () => [...new Set(others.map(o => o.byId))];
  $chip.querySelector('[data-k]').onclick = async () => {
    const before = p.items; p.items = [...before, ...others.map(({ by, byId, pub, ...it }) => ({ ...it, id: uid() }))]; commit(p, before); invalidate('ink');
    for (const id of ids()) await CLOUD.delShared(S.nb.id, id).catch(() => {}); toast('Added to your page', 1400);
  };
  $chip.querySelector('[data-c]').onclick = async () => { for (const id of ids()) await CLOUD.delShared(S.nb.id, id).catch(() => {}); toast('Cleared students’ writing on this page', 1400); };
}
async function openSharedFromLink() {
  const v = location.hash.match(/view=([\w-]+)/);
  if (v && CLOUD) { if (!CS.user) { history.replaceState(null, '', location.pathname + location.search); return openShared(v[1], true); } location.hash = '#shared=' + v[1]; }
  const m = location.hash.match(/shared=([\w-]+)/); if (!m || !CLOUD) return;
  if (!CS.user) { openHome(); return; }
  history.replaceState(null, '', location.pathname + location.search);
  openShared(m[1]);
}
// a file this notebook needs isn't in this browser's storage: fetch it from your account, or from the notes folder
const blobFetching = new Map();
function fetchMissingBlob(k) {
  if (!k) return Promise.resolve(null);
  if (!blobFetching.has(k)) blobFetching.set(k, (async () => {
    try { if (CLOUD?.user) { toast('Downloading the PDF from your account…', 4000); await ensureBlob(k); const b = await DB.get('blobs', k); if (b) return b; } } catch {}
    try { if (S.nb?.file && await fsPerm(false)) { const fd = await (await FS.dir.getDirectoryHandle(S.nb.file)).getDirectoryHandle('files'); const f = await (await fd.getFileHandle(k)).getFile(); await DB.put('blobs', f, k); return f; } } catch {}
    return null;
  })().finally(() => setTimeout(() => blobFetching.delete(k), 5000)));
  return blobFetching.get(k);
}
async function ensureBlob(k) {
  if (!k || await DB.has('blobs', k)) return;
  const b = await CLOUD.getBlob(k).catch(() => null); if (b) { await DB.put('blobs', b, k); imgCache.delete(k); }
}
async function openShared(id, linkOnly) {
  if (!CLOUD?.user && !linkOnly) return openHome();
  CS.linkView = !CLOUD?.user;   // watching through a view link, not signed in
  toast('Opening shared notes…', 1500);
  CS.unsubs.forEach(f => f()); CS.unsubs = []; CS.mineSaved = new Map(); CS.writeClass = false;
  let mine = {};
  let nb = null, meta = null, first = true, chain = Promise.resolve(), pagesNow = null;
  const apply = list => { chain = chain.then(() => applyNow(list)).catch(e => console.error(e)); };
  const applyNow = async (list) => {
    if (!meta) return;
    const order = meta.order || list.map(p => p.id), byId = new Map(list.map(p => [p.id, p]));
    for (const p of list) { if (p.bg?.image) await ensureBlob(p.bg.image); for (const it of p.items) if (it.t === 'img') await ensureBlob(it.key); }
    const old = nb ? new Map(nb.pages.map(p => [p.id, p])) : new Map(), curId = nb?.pages[S.pageIdx]?.id;
    const pages = order.filter(pid => byId.has(pid)).map(pid => {
      const t = byId.get(pid), o = old.get(pid), { items, i: _i, v: _v, vis: _vs, ...pm } = t;
      if (o) { const changed = o.base !== items; Object.assign(o, pm); o.base = items; if (changed) thumbDirty(o); return o; }
      const np = { ...pm, id: pid, base: items, items: mine[pid] || [] }; CS.mineSaved.set(pid, np.items); return np;
    });
    if (first) {
      first = false;
      for (const k of Object.values(meta.sources || {}).map(x => x.blob)) await ensureBlob(k);
      nb = { id: 'shared-' + id, shared: { id, owner: meta.owner, ownerName: meta.ownerName }, name: meta.name, sources: meta.sources || {}, recs: meta.recs || [], pages, lastPage: 0, created: Date.now(), updated: Date.now() };
      if (!pages.length) { toast('Your teacher hasn’t made any pages visible yet', 3000); nb.pages = [{ ...blankPage(), base: [] }]; }
      closeHome(); await openNotebook(nb); watchThreads(); watchClassLayers(); return;
    }
    if (S.nb !== nb) return;
    const reorder = pages.length !== nb.pages.length || pages.some((p, i) => p !== nb.pages[i]);
    if (pages.length) nb.pages = pages; nb.name = meta.name; nb.sources = meta.sources || {}; nb.recs = meta.recs || []; $('#nbName').value = nb.name; updateRecsBtn();
    if (reorder) { buildThumbs(); const ni = Math.max(0, nb.pages.findIndex(p => p.id === curId)); selectPage(ni); }
    invalidate('bg', 'ink'); updatePageUI(); placePins();
  };
  CS.unsubs.push(CLOUD.watchNotebook(id, async m => {
    if (!m && CS.linkView) { toast('This link isn\'t shared (or link sharing was switched off).', 4000); openHome(); return; }
    if (!m) { toast("You don't have access to these notes (ask your teacher to add your email).", 4000); if (S.nb?.shared?.id === id) openHome(); return; }
    if (CS.user && m.owner === CS.user.uid) {   // it's your own notebook (opened from its link or on another device): open it as the teacher
      CS.unsubs.forEach(f => f()); CS.unsubs = [];
      const local = await DB.get('notebooks', id).catch(() => null);
      if (local) { closeHome(); await openNotebook(local); } else await pullNotebook(id);
      return;
    }
    const role = CS.user ? m.roles?.[CS.user.email] || 'commenter' : 'viewer', firstMeta = !meta;
    if (CS.role && CS.role !== role && !firstMeta) toast(`Your access changed to ${roleName(role)}`, 2500);
    CS.role = role; meta = m;
    if (firstMeta && role !== 'viewer') mine = await CLOUD.loadMine(id).catch(() => ({}));
    if (role !== 'editor') CS.writeClass = false;
    updateCloudUI(); if (pagesNow) apply(pagesNow);
  }, e => toast('Could not open: ' + e.message, 4000)));
  CS.unsubs.push(CLOUD.watchPages(id, list => { pagesNow = list; apply(list); }, e => toast('Could not load pages: ' + e.message, 4000), false));
}
// a student's own writing: private notes → "mine", class writing (editors) → "shared"
async function saveMineNow() {
  const nb = S.nb; if (!nb?.shared || !CLOUD?.user || CS.role === 'viewer') return;
  try {
    for (const p of nb.pages) {
      if (CS.mineSaved.get(p.id) === p.items) continue;
      const priv = p.items.filter(it => !it.pub), pub = p.items.filter(it => it.pub);
      await CLOUD.saveMine(nb.shared.id, p.id, priv);
      if (CS.role === 'editor') await CLOUD.saveShared(nb.shared.id, p.id, pub);
      CS.mineSaved.set(p.id, p.items);
    }
    $('#saveState').textContent = 'Your notes saved';
  } catch (e) { $('#saveState').textContent = 'Not saved!'; toast('Could not save your notes: ' + e.message, 3000); }
}
// editors writing "for class": mark new items so they go to the shared layer
function markPub(page, before) {
  if (!S.nb?.shared || !CS.writeClass || CS.role !== 'editor') return;
  const old = new Set(before); for (const it of page.items) if (!old.has(it)) it.pub = 1;
}

/* ---------- dashboard: notes shared with me ---------- */
async function fillShared() {
  const box = home.querySelector('#homeShared'); if (!box) return;
  if (!CLOUD) { box.innerHTML = ''; return; }
  const linked = /shared=/.test(location.hash), tab = HS.f === 'shared';
  if (!CS.user) {
    if (!tab && !linked) { box.innerHTML = ''; return; }
    box.innerHTML = `<div class="shared-box${linked ? ' hi' : ''}"><div class="sb-h">${icon('share')}<b>${linked ? 'Sign in to open the notes your teacher shared' : 'Notes shared with you'}</b></div>${signInBlock('Use the email address your teacher added.')}</div>`;
    wireSignIn(box); return;
  }
  const shell = inner => `<div class="shared-box"><div class="sb-h">${icon('share')}<b>Shared with me</b><span class="sb-me">${esc(CS.user.email)} · <a href="#" data-out>sign out</a></span></div><div class="sb-list">${inner}</div></div>`;
  const wireOut = () => { const o = box.querySelector('[data-out]'); if (o) o.onclick = async e => { e.preventDefault(); await CLOUD.signOut(); renderHome(); }; };
  box.innerHTML = tab ? shell('<div class="note">Loading…</div>') : ''; wireOut();
  const list = await CLOUD.listShared().catch(e => { if (tab) box.querySelector('.sb-list').innerHTML = `<div class="note">Could not load: ${esc(e.message)}</div>`; return null; });
  if (!list || !box.isConnected) return;
  // on "All notebooks" the box only appears when a teacher has actually shared something
  if (!list.length && !tab) { box.innerHTML = ''; return; }
  box.innerHTML = shell(list.length ? list.sort((a, b) => b.updated - a.updated).map(m => `<button class="sb-card" data-sh="${esc(m.id)}">${icon('live')}<span><b>${esc(m.name)}</b><small>from ${esc(m.ownerName || m.ownerEmail)} · ${roleName(m.roles?.[CS.user.email] || 'commenter')}</small></span></button>`).join('')
    : `<div class="note">Nothing shared with ${esc(CS.user.email)} yet. Ask your teacher to add this email.</div>`); wireOut();
  box.querySelectorAll('[data-sh]').forEach(b => b.onclick = () => openShared(b.dataset.sh));
}

/* ---------- comment threads (Google Docs style) ---------- */
function watchThreads() {
  const nb = S.nb; if (!CLOUD || !CS.user || !nb) return;
  const owner = !nb.shared, id = cloudNbId(); if (owner && !nb.cloud?.students?.length) return;
  const key = (owner ? 'o:' : 's:') + id; if (CS.tFor === key) return; CS.tUnsub?.(); CS.tFor = key;
  CS.tUnsub = CLOUD.watchThreads(id, owner, list => {
    if (S.nb !== nb) return;
    const prev = new Map(CS.threads.map(t => [t.id, t]));
    if (CS.seenT) for (const t of list) {
      const o = prev.get(t.id), pi = nb.pages.findIndex(p => p.id === t.page) + 1;
      if (!o && t.uid !== CS.user.uid) toast(`${t.vis === 'private' ? 'New doubt' : 'New comment'} from ${t.name} on page ${pi}`, 3000);
      else if (o && (t.msgs?.length || 0) > (o.msgs?.length || 0)) { const m = t.msgs[t.msgs.length - 1]; if (m.uid !== CS.user.uid) toast(`${m.name} replied: ${m.text.slice(0, 60)}`, 3000); }
    }
    CS.seenT = true; CS.threads = list; updateCloudUI(); placePins();
  });
}
function newThread(P) {
  const nb = S.nb, pg = curPage(), owner = amOwner();
  card.innerHTML = `<h2>${owner ? 'Comment for the class' : 'Ask or comment'}</h2><div class="sub">Pinned to page ${S.pageIdx + 1}.</div>
    ${owner ? '' : `<div class="seg sh-mode"><button data-v="private" class="on">🔒 Private doubt (only teacher)</button><button data-v="class">💬 Comment for the class</button></div>`}
    <textarea data-q rows="4" placeholder="${owner ? 'Write a note students will see here…' : 'Type your question or comment…'}"></textarea>
    <div class="btnrow"><button class="pbtn primary" data-send>Post</button><button class="pbtn" data-x>Cancel</button></div>`;
  modal.hidden = false; let vis = owner ? 'class' : 'private';
  card.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { vis = b.dataset.v; card.querySelectorAll('[data-v]').forEach(x => x.classList.toggle('on', x === b)); });
  const ta = card.querySelector('[data-q]'); ta.focus(); ta.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send(); };
  const send = async () => {
    const text = ta.value.trim(); if (!text) return ta.focus(); closeModal();
    try { await CLOUD.addThread(cloudNbId(), { page: pg.id, x: r2(P.x), y: r2(P.y), text, vis }); toast(vis === 'private' ? 'Doubt sent to your teacher' : 'Comment posted', 1600); openPanel(); }
    catch (e) { toast('Could not post: ' + e.message, 3000); }
  };
  card.querySelector('[data-send]').onclick = send; card.querySelector('[data-x]').onclick = closeModal;
}
const visibleThreads = () => CS.threads.filter(t => CS.showResolved || !t.resolved);
function placePins() {
  if (!S.nb) { $pins.innerHTML = ''; return; }
  const pg = curPage(), v = S.view, list = visibleThreads().filter(t => t.page === pg?.id).sort((a, b) => a.at - b.at);
  $pins.innerHTML = list.map((t, i) => `<button class="pin ${t.resolved ? 'done' : t.vis}${CS.focus === t.id ? ' focus' : ''}" data-t="${t.id}" style="left:${v.x + t.x * v.scale}px;top:${v.y + t.y * v.scale}px" title="${esc(t.name)}: ${esc(t.text)}"><span>${t.resolved ? '✓' : i + 1}</span></button>`).join('');
  $pins.querySelectorAll('.pin').forEach(b => { b.onpointerdown = e => e.stopPropagation(); b.onclick = e => { e.stopPropagation(); CS.focus = b.dataset.t; openPanel(); }; });
}
$('#btnComments').onclick = () => CS.panel ? closePanel() : openPanel();
function openPanel() { CS.panel = true; $cpanel.hidden = false; document.body.classList.add('cpanel-open'); fitDock(); renderPanel(); placePins(); }
function closePanel() { CS.panel = false; $cpanel.hidden = true; document.body.classList.remove('cpanel-open'); fitDock(); CS.focus = null; placePins(); }
function renderPanel() {
  const nb = S.nb; if (!nb) return;
  const owner = amOwner(), me = CS.user?.uid, pg = curPage();
  const when = t => new Date(t).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const list = visibleThreads().filter(t => CS.panelAll || t.page === pg.id).sort((a, b) => (a.resolved - b.resolved) || b.at - a.at);
  const canReply = t => owner || t.uid === me || (t.vis === 'class' && CS.role !== 'viewer');
  const resolvedN = CS.threads.filter(t => t.resolved).length;
  $cpanel.innerHTML = `<div class="cp-head"><b>Comments</b><button class="cp-x" title="Close">${icon('x')}</button></div>
    <div class="cp-tools"><div class="seg"><button data-sc="page" class="${CS.panelAll ? '' : 'on'}">This page</button><button data-sc="all" class="${CS.panelAll ? 'on' : ''}">All pages</button></div>
      <label class="cp-res"><input type="checkbox" data-sr ${CS.showResolved ? 'checked' : ''}> Resolved (${resolvedN})</label></div>
    ${canCommentUI() ? `<div class="cp-hint">Use the <b>💬</b> tool in the dock, then tap the page to ${owner ? 'pin a note' : 'ask a doubt or comment'}.</div>` : ''}
    <div class="cp-list">${list.length ? list.map(t => {
      const pi = nb.pages.findIndex(p => p.id === t.page) + 1;
      return `<div class="cth ${t.vis}${t.resolved ? ' done' : ''}${CS.focus === t.id ? ' focus' : ''}" data-t="${t.id}">
        <div class="cth-top"><span class="av">${esc((t.name || '?')[0].toUpperCase())}</span><span class="cth-who"><b>${esc(t.name)}</b><small>${when(t.at)} · page ${pi}</small></span>
          <span class="tag">${t.vis === 'private' ? '🔒 Doubt' : '💬 Class'}</span></div>
        ${(t.msgs || [{ name: t.name, text: t.text, at: t.at }]).map((m, k) => `<div class="cmsg${k ? ' reply' : ''}">${k ? `<b>${esc(m.name)}</b> <small>${when(m.at)}</small><br>` : ''}${esc(m.text)}</div>`).join('')}
        ${!t.resolved && canReply(t) ? `<div class="cth-reply"><input data-r placeholder="Reply…"><button data-send title="Send">➤</button></div>` : ''}
        <div class="cth-act">${owner || t.uid === me ? `<button data-res>${t.resolved ? 'Reopen' : '✓ Resolve'}</button><button data-del>Delete</button>` : ''}</div>
      </div>`; }).join('') : `<div class="note">${CS.panelAll ? 'No comments yet.' : 'No comments on this page.'}</div>`}</div>`;
  $cpanel.querySelector('.cp-x').onclick = closePanel;
  $cpanel.querySelectorAll('[data-sc]').forEach(b => b.onclick = () => { CS.panelAll = b.dataset.sc === 'all'; renderPanel(); });
  $cpanel.querySelector('[data-sr]').onchange = e => { CS.showResolved = e.target.checked; renderPanel(); placePins(); };
  $cpanel.querySelectorAll('.cth').forEach(el => {
    const t = CS.threads.find(x => x.id === el.dataset.t), id = cloudNbId();
    el.onclick = e => { if (e.target.closest('input,button')) return; CS.focus = t.id; const pi = nb.pages.findIndex(p => p.id === t.page); if (pi >= 0 && pi !== S.pageIdx) gotoPage(pi); renderPanel(); placePins(); };
    const inp = el.querySelector('[data-r]');
    const send = async () => { const v = inp.value.trim(); if (!v) return; inp.value = ''; try { await CLOUD.replyThread(id, t.id, v); } catch (er) { toast('Could not reply: ' + er.message, 3000); } };
    inp?.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') send(); });
    el.querySelector('[data-send]')?.addEventListener('click', send);
    el.querySelector('[data-res]')?.addEventListener('click', () => CLOUD.updThread(id, t.id, { resolved: !t.resolved }));
    el.querySelector('[data-del]')?.addEventListener('click', () => { if (confirm('Delete this thread?')) CLOUD.delThread(id, t.id); });
  });
  if (CS.focus) $cpanel.querySelector('.cth.focus')?.scrollIntoView({ block: 'nearest' });
}

/* ================= PDF text: select & copy, highlight/underline/strike, white-out & replace, find, links, contents, OCR ================= */
const textCache = new Map();          // pdfKey -> Promise<runs>; a run = { s, x, y, w, h } in page units (y = top)
function pdfRot(p) { return p.rot || 0; }
async function pdfPageAndViewport(p) {
  const doc = await getPdfDoc(p.src), pg = await doc.getPage(p.idx + 1);
  return { doc, pg, vp: pg.getViewport({ scale: 1, rotation: (pg.rotate + pdfRot(p)) % 360 }) };
}
function pageRuns(p) {
  if (p.kind !== 'pdf') return Promise.resolve(p.ocr || []);
  const k = pdfKey(p) + '@' + pdfRot(p);
  if (!textCache.has(k)) textCache.set(k, (async () => {
    try {
      const { pg, vp } = await pdfPageAndViewport(p), tc = await pg.getTextContent(), sx = p.w / vp.width, sy = p.h / vp.height, runs = [];
      for (const it of tc.items) {
        if (!it.str || !it.str.trim()) { if (it.hasEOL && runs.length) runs[runs.length - 1].eol = true; continue; }
        const t = pdfjsLib.Util.transform(vp.transform, it.transform), fh = Math.hypot(t[2], t[3]) || 10, ang = Math.atan2(t[1], t[0]);
        if (Math.abs(ang) > 0.2) continue;                                   // skip rotated text
        const w = (it.width || it.str.length * fh * 0.5) * (Math.hypot(t[0], t[1]) / (Math.hypot(it.transform[0], it.transform[1]) || 1));
        runs.push({ s: it.str, x: t[4] * sx, y: (t[5] - fh * 0.88) * sy, w: w * sx, h: fh * 1.12 * sy, eol: !!it.hasEOL });
      }
      if (!runs.length && p.ocr) return p.ocr;
      return runs;
    } catch (e) { console.warn(e); return p.ocr || []; }
  })());
  return textCache.get(k);
}
// all characters of a page in reading order, each with its box; '\n' between lines
async function pageChars(p) {
  const runs = (await pageRuns(p)).slice(), lines = [];
  runs.sort((a, b) => (a.y + a.h / 2) - (b.y + b.h / 2));
  for (const r of runs) { const L = lines.find(l => Math.abs((l.y + l.h / 2) - (r.y + r.h / 2)) < Math.min(l.h, r.h) * 0.5); if (L) { L.runs.push(r); L.y = Math.min(L.y, r.y); L.h = Math.max(L.h, r.h); } else lines.push({ y: r.y, h: r.h, runs: [r] }); }
  lines.sort((a, b) => a.y - b.y);
  const chars = [];
  lines.forEach((L, li) => {
    L.runs.sort((a, b) => a.x - b.x);
    L.runs.forEach((r, ri) => {
      if (ri) { const prev = L.runs[ri - 1]; if (r.x - (prev.x + prev.w) > r.h * 0.15 && !/\s$/.test(prev.s) && !/^\s/.test(r.s)) chars.push({ c: ' ', x: prev.x + prev.w, y: L.y, w: Math.max(0, r.x - prev.x - prev.w), h: L.h, li }); }
      const n = r.s.length; for (let i = 0; i < n; i++) chars.push({ c: r.s[i], x: r.x + r.w * i / n, y: L.y, w: r.w / n, h: L.h, li });
    });
    if (li < lines.length - 1) chars.push({ c: '\n', x: 0, y: L.y, w: 0, h: L.h, li, nl: true });
  });
  return chars;
}
// merge selected characters into one box per line
function charRects(chars, a, b) {
  const by = new Map();
  for (let i = a; i <= b; i++) { const c = chars[i]; if (!c || c.nl) continue; const r = by.get(c.li); if (r) { r.x0 = Math.min(r.x0, c.x); r.x1 = Math.max(r.x1, c.x + c.w); r.y0 = Math.min(r.y0, c.y); r.y1 = Math.max(r.y1, c.y + c.h); } else by.set(c.li, { x0: c.x, x1: c.x + c.w, y0: c.y, y1: c.y + c.h }); }
  return [...by.values()].filter(r => r.x1 - r.x0 > 0.5);
}

/* ---- text select tool ---- */
let TS = null;   // { pid, chars, a, b }
// the line under the pointer (or the closest line), then the closest character on it
function nearestChar(chars, P) {
  let li = -1, bdy = Infinity;
  for (const c of chars) { if (c.nl) continue; const dy = P.y < c.y ? c.y - P.y : P.y > c.y + c.h ? P.y - c.y - c.h : 0; if (dy < bdy) { bdy = dy; li = c.li; } }
  let best = -1, bd = Infinity;
  chars.forEach((c, i) => { if (c.nl || c.li !== li) return; const d = Math.abs(P.x - (c.x + c.w / 2)); if (d < bd) { bd = d; best = i; } });
  return best;
}
const charsSync = new Map(), charsKey = p => p.id + '@' + pdfRot(p) + (p.ocr ? ':o' + p.ocr.length : '');
async function loadChars(p) { if (!p || (p.kind !== 'pdf' && !p.ocr)) return []; const k = charsKey(p); if (charsSync.has(k)) return charsSync.get(k); const c = await pageChars(p); charsSync.set(k, c); return c; }
function textDown(P, e) {
  const p = curPage(); hideTextBar();
  const chars = charsSync.get(charsKey(p));
  if (!chars) { TS = null; toast('Reading the text on this page…', 900); loadChars(p).then(c => { if (!c.length) offerOCR(p); }); return; }
  if (!chars.length) { TS = null; offerOCR(p); return; }
  const i = nearestChar(chars, P); if (i < 0) return;
  const now = performance.now(), dbl = TS?.last && now - TS.last.t < 400 && Math.hypot(P.sx - TS.last.sx, P.sy - TS.last.sy) < 8;
  if (dbl) {   // double click: the word
    let a = i, b = i; while (a > 0 && /\w/.test(chars[a - 1].c)) a--; while (b < chars.length - 1 && /\w/.test(chars[b + 1].c)) b++;
    TS = { pid: p.id, chars, a, b, word: true }; invalidate('live'); showTextBar(); return;
  }
  TS = { pid: p.id, chars, a: i, b: i, anchor: i, dragging: true, last: { t: now, sx: P.sx, sy: P.sy } };
  drag = { mode: 'tsel' }; invalidate('live');
}
function textMove(P) { if (!TS) return; const i = nearestChar(TS.chars, P); if (i < 0) return; TS.a = Math.min(TS.anchor, i); TS.b = Math.max(TS.anchor, i); invalidate('live'); }
function textUp() {
  if (!TS) return; TS.dragging = false;
  if (TS.b === TS.a && TS.anchor != null && /\w/.test(TS.chars[TS.a]?.c || '')) { const ch = TS.chars; let a = TS.a, b = TS.a; while (a > 0 && /\w/.test(ch[a - 1].c)) a--; while (b < ch.length - 1 && /\w/.test(ch[b + 1].c)) b++; TS.a = a; TS.b = b; TS.word = true; }   // a tap on a word selects it
  if (TS.b > TS.a || TS.word) { invalidate('live'); showTextBar(); } else invalidate('live');
}   // a plain click selects nothing (double-click selects a word)
const selectedText = () => TS ? TS.chars.slice(TS.a, TS.b + 1).map(c => c.c).join('').replace(/[ \t]+\n/g, '\n').trim() : '';
function drawTextSel(ctx) {
  if (TS && TS.pid === curPage()?.id && (TS.b > TS.a || TS.word)) { ctx.fillStyle = 'rgba(30,110,255,.28)'; for (const r of charRects(TS.chars, TS.a, TS.b)) ctx.fillRect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0); }
  if (FD.open && FD.hits.length) {
    for (const [k, h] of FD.hits.entries()) if (h.pid === curPage()?.id) { ctx.fillStyle = k === FD.cur ? 'rgba(255,140,0,.55)' : 'rgba(255,214,0,.45)'; for (const r of h.rects) ctx.fillRect(r.x0 - 1, r.y0, r.x1 - r.x0 + 2, r.y1 - r.y0); }
  }
}
const $tbar = document.createElement('div'); $tbar.id = 'textBar'; $tbar.hidden = true; document.body.appendChild($tbar);
function hideTextBar() { $tbar.hidden = true; }
function showTextBar() {
  const rects = charRects(TS.chars, TS.a, TS.b); if (!rects.length) return;
  const v = S.view, top = Math.min(...rects.map(r => r.y0)), x0 = Math.min(...rects.map(r => r.x0)), x1 = Math.max(...rects.map(r => r.x1)), sr = stage.getBoundingClientRect();
  $tbar.innerHTML = `<button data-a="copy">${icon('copy')}Copy</button><span class="tsep"></span>
    <button data-a="hl" title="Highlight"><i class="mk hl"></i>Highlight</button><button data-a="ul" title="Underline"><i class="mk ul"></i></button><button data-a="st" title="Strikethrough"><i class="mk st"></i></button><span class="tsep"></span>
    <button data-a="wo" title="Cover with white">White-out</button><button data-a="rp" title="Cover and type new text">Replace…</button><button data-a="find" title="Find this text">${icon('search')}</button>`;
  $tbar.hidden = false;
  const bw = $tbar.offsetWidth, cx = sr.left + v.x + (x0 + x1) / 2 * v.scale, ty = sr.top + v.y + top * v.scale - 50;
  $tbar.style.left = clamp(cx - bw / 2, 8, innerWidth - bw - 8) + 'px'; $tbar.style.top = Math.max(8, ty) + 'px';
  $tbar.onpointerdown = e => e.stopPropagation();
  $tbar.querySelectorAll('[data-a]').forEach(b => b.onclick = () => textAction(b.dataset.a));
}
function hlColor() { const h = S.presets.find(p => p.kind === 'highlighter'); return h?.color || '#ffe14d'; }
function textAction(a) {
  if (!TS) return;
  const p = curPage(), rects = charRects(TS.chars, TS.a, TS.b), txt = selectedText();
  if (a === 'copy') { navigator.clipboard?.writeText(txt).then(() => toast('Copied text', 1000), () => toast('Could not copy', 1500)); return; }
  if (a === 'find') { hideTextBar(); openFind(txt.split('\n')[0].slice(0, 60)); return; }
  const before = p.items, add = [];
  const pen = activePreset()?.kind === 'pen' ? activePreset().color : '#e5302f';
  for (const r of rects) {
    const h = r.y1 - r.y0, mid = (r.y0 + r.y1) / 2;
    if (a === 'hl') add.push({ id: uid(), t: 'ink', hl: true, color: hlColor(), size: r2(h * 0.95), opacity: 0.55, style: 'marker', sim: false, mark: 'hl', pts: [[r2(r.x0 + h * 0.3), r2(mid), 0.5], [r2(r.x1 - h * 0.3), r2(mid), 0.5]] });
    if (a === 'ul') add.push({ id: uid(), t: 'ink', color: pen, size: r2(Math.max(0.8, h * 0.07)), opacity: 1, style: 'marker', sim: false, mark: 'ul', pts: [[r2(r.x0), r2(r.y1 - h * 0.06), 0.5], [r2(r.x1), r2(r.y1 - h * 0.06), 0.5]] });
    if (a === 'st') add.push({ id: uid(), t: 'ink', color: pen, size: r2(Math.max(0.8, h * 0.07)), opacity: 1, style: 'marker', sim: false, mark: 'st', pts: [[r2(r.x0), r2(mid + h * 0.04), 0.5], [r2(r.x1), r2(mid + h * 0.04), 0.5]] });
    if (a === 'wo' || a === 'rp') add.push({ id: uid(), t: 'shape', kind: 'rect', x1: r2(r.x0 - 1), y1: r2(r.y0), x2: r2(r.x1 + 1), y2: r2(r.y1), color: '#ffffff', size: 0.5, opacity: 1, fill: true, fo: 1 });
  }
  p.items = [...before, ...add]; commit(p, before); invalidate('ink');
  if (a === 'rp') {
    const r = rects[0], fs = r2((r.y1 - r.y0) * 0.78);
    TS = null; hideTextBar(); invalidate('live');
    card.innerHTML = `<h2>Replace text</h2><div class="sub">Type the new text. It goes where the old text was.</div><textarea data-t rows="3">${esc(txt)}</textarea><div class="btnrow"><button class="pbtn primary" data-ok>Place text</button><button class="pbtn" data-x>Cancel</button></div>`;
    modal.hidden = false; const ta = card.querySelector('[data-t]'); ta.focus(); ta.select(); ta.onkeydown = e => e.stopPropagation();
    card.querySelector('[data-x]').onclick = closeModal;
    card.querySelector('[data-ok]').onclick = () => {
      const text = ta.value; closeModal(); if (!text.trim()) return;
      const m = measureText(text, fs), b2 = p.items; p.items = [...b2, { id: uid(), t: 'text', x: r.x0, y: r.y0 + (r.y1 - r.y0 - m.h / Math.max(1, text.split('\n').length)) / 2, text, color: '#111111', fs, w: m.w, h: m.h }]; commit(p, b2); invalidate('ink');
    };
    return;
  }
  TS = null; hideTextBar(); invalidate('live');
  toast({ hl: 'Highlighted', ul: 'Underlined', st: 'Struck through', wo: 'Covered with white' }[a], 900);
}

/* ---- find (Cmd/Ctrl F) ---- */
const FD = { open: false, q: '', hits: [], cur: -1, t: 0, run: 0 };
const $find = document.createElement('div'); $find.id = 'findBar'; $find.hidden = true;
$find.innerHTML = `${icon('search')}<input placeholder="Find in notebook" spellcheck="false"><span class="fcount"></span><button data-p title="Previous (Shift+Enter)">▲</button><button data-n title="Next (Enter)">▼</button><button data-x title="Close (Esc)">${icon('x')}</button>`;
document.body.appendChild($find);
const $fin = $find.querySelector('input');
$('#btnToc').onclick = e => openContents(e.currentTarget);
function openFind(q) { FD.open = true; $find.hidden = false; if (q != null) $fin.value = q; $fin.focus(); $fin.select(); runFind(); }
function closeFind() { FD.open = false; $find.hidden = true; FD.hits = []; invalidate('live'); }
$find.querySelector('[data-x]').onclick = closeFind;
$find.querySelector('[data-n]').onclick = () => stepFind(1);
$find.querySelector('[data-p]').onclick = () => stepFind(-1);
$fin.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') closeFind(); else if (e.key === 'Enter') stepFind(e.shiftKey ? -1 : 1); });
$fin.addEventListener('input', () => { clearTimeout(FD.t); FD.t = setTimeout(runFind, 220); });
async function runFind() {
  const q = $fin.value.trim().toLowerCase(), run = ++FD.run; FD.q = q; FD.hits = []; FD.cur = -1;
  const cnt = $find.querySelector('.fcount');
  if (q.length < 2) { cnt.textContent = ''; invalidate('live'); return; }
  const nb = S.nb, here = S.pageIdx; cnt.textContent = 'Searching…';
  for (let pi = 0; pi < nb.pages.length; pi++) {
    const p = nb.pages[pi];
    const chars = p.kind === 'pdf' || p.ocr ? await pageChars(p) : [];
    if (run !== FD.run) return;
    const str = chars.map(c => c.c).join('').toLowerCase();
    for (let i = str.indexOf(q); i >= 0; i = str.indexOf(q, i + 1)) FD.hits.push({ pi, pid: p.id, rects: charRects(chars, i, i + q.length - 1) });
    for (const it of allItems(p)) if (it.t === 'text' && it.text.toLowerCase().includes(q)) FD.hits.push({ pi, pid: p.id, rects: [{ x0: it.x, x1: it.x + it.w, y0: it.y, y1: it.y + it.h }] });
    if (pi % 10 === 0) cnt.textContent = `${FD.hits.length} found… (page ${pi + 1})`;
  }
  cnt.textContent = FD.hits.length ? `${FD.hits.length} found` : 'Not found';
  if (FD.hits.length) { const k = FD.hits.findIndex(h => h.pi >= here); FD.cur = k < 0 ? 0 : k; showHit(); }
  invalidate('live');
}
function stepFind(d) { if (!FD.hits.length) return; FD.cur = (FD.cur + d + FD.hits.length) % FD.hits.length; showHit(); }
function showHit() {
  const h = FD.hits[FD.cur]; if (!h) return;
  $find.querySelector('.fcount').textContent = `${FD.cur + 1} of ${FD.hits.length}`;
  if (h.pi !== S.pageIdx) gotoPage(h.pi);
  const r = h.rects[0], v = S.view, H = stage.clientHeight, W = stage.clientWidth, sy = v.y + r.y0 * v.scale, sx = v.x + r.x0 * v.scale;
  if (sy < 60 || sy > H - 140 || sx < 0 || sx > W - 40) { v.y = H * 0.35 - r.y0 * v.scale; if (sx < 0 || sx > W - 40) v.x = W * 0.3 - r.x0 * v.scale; viewChanged(); }
  invalidate('live');
}

/* ---- links inside PDFs + the PDF's own table of contents ---- */
const linkCache = new Map();
function pageLinks(p) {
  if (p.kind !== 'pdf') return [];
  const k = pdfKey(p) + '@' + pdfRot(p), c = linkCache.get(k);
  if (c) return c.list;
  const e = { list: [] }; linkCache.set(k, e);
  (async () => {
    const { pg, vp } = await pdfPageAndViewport(p), an = await pg.getAnnotations(), sx = p.w / vp.width, sy = p.h / vp.height;
    e.list = an.filter(a => a.subtype === 'Link' && (a.url || a.dest)).map(a => { const [x0, y0, x1, y1] = vp.convertToViewportRectangle(a.rect); return { url: a.url, dest: a.dest, x0: Math.min(x0, x1) * sx, x1: Math.max(x0, x1) * sx, y0: Math.min(y0, y1) * sy, y1: Math.max(y0, y1) * sy }; });
  })().catch(() => {});
  return e.list;
}
function linkAt(P) { const p = curPage(); return p ? pageLinks(p).find(l => P.x >= l.x0 && P.x <= l.x1 && P.y >= l.y0 && P.y <= l.y1) : null; }
async function destPage(src, dest) {
  const doc = await getPdfDoc(src); let d = dest; if (typeof d === 'string') d = await doc.getDestination(d); if (!d) return -1;
  const idx = typeof d[0] === 'object' ? await doc.getPageIndex(d[0]) : d[0];
  return S.nb.pages.findIndex(p => p.src === src && p.idx === idx);
}
async function followLink(L) {
  if (L.url) { window.open(L.url, '_blank', 'noopener'); return; }
  const pi = await destPage(curPage().src, L.dest); if (pi >= 0) { gotoPage(pi); toast(`Page ${pi + 1}`, 800); }
}
async function openContents(anchor) {
  const srcs = [...new Set(S.nb.pages.filter(p => p.kind === 'pdf').map(p => p.src))];
  const parts = [];
  for (const src of srcs) { const doc = await getPdfDoc(src).catch(() => null); const ol = doc && await doc.getOutline().catch(() => null); if (ol?.length) parts.push({ src, name: S.nb.sources[src]?.name, ol }); }
  const tree = (items, src, lvl) => items.map(o => `<button class="oc-i" style="padding-left:${10 + lvl * 14}px" data-src="${src}" data-d='${esc(JSON.stringify(o.dest ?? null))}'>${esc(o.title)}</button>${o.items?.length ? tree(o.items, src, lvl + 1) : ''}`).join('');
  openPopover(anchor, `<div class="penpop">${ppHead('Contents')}${parts.length ? `<div class="oc-list">${parts.map(pt => (parts.length > 1 ? `<div class="pp-sec">${esc(pt.name || 'PDF')}</div>` : '') + tree(pt.ol, pt.src, 0)).join('')}</div>` : '<div class="note">This PDF has no table of contents. Use Find (⌘F) or bookmarks (M) instead.</div>'}</div>`, el => {
    el.querySelectorAll('.oc-i').forEach(b => b.onclick = async () => { const pi = await destPage(b.dataset.src, JSON.parse(b.dataset.d)); if (pi >= 0) { closePopover(); gotoPage(pi); } else toast('That entry has no page', 1200); });
  });
}

/* ---- OCR: make scanned pages searchable and selectable ---- */
let ocrWorker = null;
async function getOCR() {
  if (ocrWorker) return ocrWorker;
  if (!window.Tesseract) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = './vendor/ocr/tesseract.min.js'; s.onload = res; s.onerror = () => rej(new Error('OCR engine missing')); document.head.appendChild(s); });
  const base = new URL('./vendor/ocr/', location.href).href;
  ocrWorker = await Tesseract.createWorker('eng', 1, { workerPath: base + 'worker.min.js', corePath: base, langPath: base + 'lang', workerBlobURL: false });
  return ocrWorker;
}
async function ocrPage(p) {
  const scale = Math.min(2.5, 2400 / Math.max(p.w, p.h) || 2);
  const cv = p.kind === 'pdf' ? await renderPdfToCanvas(p, scale) : null;
  if (!cv) return 0;
  const w = await getOCR(), { data } = await w.recognize(cv);
  const words = (data.words || []).filter(x => x.text.trim() && x.confidence > 35).map(x => ({ s: x.text + ' ', x: r2(x.bbox.x0 / scale), y: r2(x.bbox.y0 / scale), w: r2((x.bbox.x1 - x.bbox.x0) / scale), h: r2((x.bbox.y1 - x.bbox.y0) / scale) }));
  p.ocr = words; textCache.delete(pdfKey(p) + '@' + pdfRot(p)); loadChars(p); markSave();
  return words.length;
}
async function runOCR(pages) {
  const todo = pages.filter(p => p.kind === 'pdf'); if (!todo.length) return toast('OCR works on PDF pages', 1500);
  toast('Loading text recognition…', 3000);
  try {
    let n = 0, i = 0;
    for (const p of todo) { i++; toast(`Recognising text… page ${i} of ${todo.length}`, 60000); n += await ocrPage(p); }
    toast(`Text recognised: ${n} words. You can now select, copy and search it.`, 3000);
  } catch (e) { console.error(e); toast('Text recognition failed: ' + e.message, 4000); }
}
function offerOCR(p) {
  if (p.kind !== 'pdf') return toast('No text here. Text tools work on PDF pages and typed text.', 2500);
  card.innerHTML = `<h2>No text on this page</h2><div class="sub">This looks like a scanned page or picture. Inkboard can recognise the text (OCR) so you can select, copy, highlight and search it. It runs on this computer.</div>
    <div class="btnrow"><button class="pbtn primary" data-one>Recognise this page</button><button class="pbtn" data-all>All pages</button><button class="pbtn" data-x>Not now</button></div>`;
  modal.hidden = false;
  card.querySelector('[data-x]').onclick = closeModal;
  card.querySelector('[data-one]').onclick = () => { closeModal(); runOCR([p]); };
  card.querySelector('[data-all]').onclick = () => { closeModal(); runOCR(S.nb.pages.filter(q => q.kind === 'pdf' && !q.ocr)); };
}

/* ---- page tools: rotate, extract ---- */
function rotatePage(dir = 1) {
  const p = curPage(); if (S.nb?.shared) return toast('Only your teacher can change pages', 1500);
  const before = p.items, W = p.w, H = p.h, deg = 90 * dir;
  // turn every item with the page: rotate about the old centre, then shift into the new (swapped) frame
  p.items = before.map(it => { const n = rotateItem(it, deg, W / 2, H / 2), dx = (H - W) / 2, dy = (W - H) / 2; return transformItem(n, (x, y) => [x + dx, y + dy]); });
  p.w = H; p.h = W; p.rot = ((pdfRot(p) + deg) % 360 + 360) % 360; if (p.ocr) p.ocr = null;
  pdfCache.delete(pdfKey(p)); thumbPdf.delete(pdfKey(p)); nbCache.delete(p);
  commit(p, before); fitPage(); invalidate('bg', 'ink'); thumbDirty(p); markSave(); toast('Page rotated', 900);
}
async function exportRange() {
  const n = S.nb.pages.length;
  card.innerHTML = `<h2>Extract pages</h2><div class="sub">Save some pages, with your annotations, as a separate PDF.</div>
    <div class="sh-range">Pages <input type="number" min="1" max="${n}" value="${S.pageIdx + 1}" data-a> to <input type="number" min="1" max="${n}" value="${S.pageIdx + 1}" data-b> of ${n}</div>
    <div class="btnrow"><button class="pbtn primary" data-ok>Save PDF</button><button class="pbtn" data-x>Cancel</button></div>`;
  modal.hidden = false; card.querySelectorAll('input').forEach(i => i.onkeydown = e => e.stopPropagation());
  card.querySelector('[data-x]').onclick = closeModal;
  card.querySelector('[data-ok]').onclick = () => { let a = clamp(+card.querySelector('[data-a]').value || 1, 1, n), b = clamp(+card.querySelector('[data-b]').value || a, 1, n); if (a > b) [a, b] = [b, a]; closeModal(); exportPdf(false, [a - 1, b - 1]); };
}

/* ================= keyboard ================= */
window.addEventListener('keydown', e => {
  if (e.target.matches?.('input, textarea, select')) return;
  if (home.hidden && modal.hidden && runKeyBinding(e)) return;
  const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
  if (k === ' ' && !spaceDown) { spaceDown = true; stage.classList.add('t-hand'); e.preventDefault(); return; }
  if (mod) {
    if (k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    else if (k === 'y') { e.preventDefault(); redo(); }
    else if (k === 'd') { e.preventDefault(); if (S.sel.size) duplicateSel(); }
    else if (k === 'c') { if (S.sel.size) { e.preventDefault(); copySel(); } }
    else if (k === 'v') { if (clip.length) { clearTimeout(pasteWait); pasteWait = setTimeout(() => { pasteWait = 0; pasteItems(); }, 120); } }   // fallback if the browser sends no paste event
    else if (k === 'x') { if (S.sel.size) { e.preventDefault(); copySel(); deleteSel(); } }
    else if (k === 'a') { e.preventDefault(); setTool('select'); S.sel = new Set(curPage().items.filter(i => !i.lock).map(i => i.id)); updateSelBar(); }
    else if (k === '0') { e.preventDefault(); fitPage(); }
    else if (k === '=' || k === '+') { e.preventDefault(); zoomAt(1.25, stage.clientWidth / 2, stage.clientHeight / 2); }
    else if (k === '-') { e.preventDefault(); zoomAt(0.8, stage.clientWidth / 2, stage.clientHeight / 2); }
    else if (k === 's') { e.preventDefault(); saveChanges(); }
    else if (k === 'o') { e.preventDefault(); openHome(); }
    else if (k === 'f') { e.preventDefault(); openFind(selectedText() || undefined); }
    return;
  }
  if (!home.hidden) { if (k === 'escape' && S.nb) closeHome(); return; }
  if (k === 'escape' && (TS || !$tbar.hidden)) { TS = null; hideTextBar(); invalidate('live'); }
  if (!modal.hidden) { if (k === 'escape') closeModal(); return; }
  if (/^[1-9]$/.test(k)) { const p = S.presets[+k - 1]; if (p) selectPreset(p.id); return; }
  switch (k) {
    case 'arrowright': case 'pagedown': e.preventDefault(); gotoPage(S.pageIdx + 1); break;
    case 'arrowleft': case 'pageup': e.preventDefault(); gotoPage(S.pageIdx - 1); break;
    case 'home': gotoPage(0); break; case 'end': gotoPage(S.nb.pages.length - 1); break;
    case 'p': selectPreset(S.presets.find(p => p.id === S.lastPen && p.kind === 'pen')?.id || S.presets.find(p => p.kind === 'pen')?.id || S.presets[0].id); break;
    case 'h': { const h = S.presets.find(p => p.id === S.lastHl && p.kind === 'highlighter') || S.presets.find(p => p.kind === 'highlighter'); if (h) selectPreset(h.id); break; }
    case 'e': if (e.shiftKey) S.eraser.mode = 'partial'; else if (S.eraser.mode === 'partial' && S.tool !== 'eraser') S.eraser.mode = 'stroke'; savePrefs(); setTool('eraser'); break; case 'v': setTool('select'); break; case 't': setTool('text'); break;
    case 'l': { const lp = S.presets.find(p => p.kind === 'laser'); if (lp) selectPreset(lp.id); else setTool('laser'); break; }
    case 'a': S.shape.kind = 'arrow'; savePrefs(); setTool('shape'); break;
    case 'r': S.shape.kind = 'rect'; savePrefs(); setTool('shape'); break;
    case 'o': S.shape.kind = 'ellipse'; savePrefs(); setTool('shape'); break;
    case 'i': S.shape.kind = 'line'; savePrefs(); setTool('shape'); break;
    case 'g': toggleGuide('ruler'); break;
    case 'k': toggleLib(); break;
    case 'x': setTool('textsel'); break;
    case 'q': openRadial(lastClient.x, lastClient.y); break;
    case 'j': setTool('cover'); break;
    case 'm': toggleMark(); break;
    case 'b': addBlankPage(S.pageIdx, { bg: curPage().kind === 'blank' && curPage().bg ? curPage().bg : S.defaultBg }); break;
    case 'f': togglePresent(); break;
    case 'w': toggleScribble(); break;
    case 'c': e.preventDefault(); toggleCalc(); break;
    case '?': case '/': openHelp(); break;
    case '[': case ']': { const sc = sizeChoices(), f = k === ']' ? 1.25 : 0.8; applySize(r2(clamp(sc.cur * f, 0.5, 160))); toast('Size ' + sizeChoices().cur, 700); break; }
    case 'delete': case 'backspace': if (S.sel.size) { e.preventDefault(); deleteSel(); } break;
    case 'escape': if (!radial.hidden) closeRadial(); else if (S.tool === 'sym') pickPen(); else if (!pop.hidden) closePopover(); else if (S.sel.size) { S.sel.clear(); updateSelBar(); } else if (S.present) togglePresent(); break;
  }
});
window.addEventListener('pointermove', e => {
  if (!S.present) return;
  const near = e.clientY > innerHeight - 96 || !!e.target.closest?.('#dock') || !pop.hidden;
  if (!drag || !near) document.body.classList.toggle('peek', near && !drag);
});
window.addEventListener('keyup', e => { if (S.panCode && e.code === S.panCode) { S.panCode = null; spaceDown = false; stage.className = 't-' + S.tool; } if (e.key === ' ') { spaceDown = false; stage.className = 't-' + S.tool; } });
window.addEventListener('beforeunload', e => { if (S.editingText) finishText(); saveNow(); if (FS.dir && isDirty()) { e.preventDefault(); e.returnValue = ''; } });
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });

/* ================= boot ================= */
(async function boot() {
  try { await DB.open(); } catch (e) { toast('Storage unavailable: ' + e.message, 6000); }
  renderDock();
  const lastId = LS.get('last', null);
  let nb = lastId && await DB.get('notebooks', lastId).catch(() => null);
  FS.dir = await DB.get('blobs', '__fsroot').catch(() => null);
  if (!nb) nb = newNotebook('Untitled board');
  if (!S.nb?.shared) { await openNotebook(nb); if (!S.nb?.shared) openHome(); }   // a view/share link may already have opened the shared notes
  autoReconnectFolder();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').then(watchForNewVersion).catch(() => {});
  checkForUpdate();
  resizeCanvases(); fitPage();
  if (navigator.storage?.persist) navigator.storage.persist();
})();
initPoll({ where: () => ({ nb: S.nb?.name || '', page: S.nb ? S.pageIdx + 1 : 0 }), toast, beep });
