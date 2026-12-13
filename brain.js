// Brain Dump: active recall. Pick a topic (from a topic bank like PEM, or a page of the open notebook), write everything
// you remember on a blank pad, then compare with the answer side by side and mark yourself. Scores bring weak topics back first.
// Lives in its own overlay; it never touches the notebook's pages or the main canvas.
import { getStroke } from './vendor/perfect-freehand.mjs';

const BANKS = [{ id: 'pem', name: 'PEM', url: './brain/pem.json' }];
let H;            // helpers from app.js: { icon, esc, toast, LS, S, renderPageImage, gotoPage }
let ov, bank = null, src = 'bank', state = { units: new Set(), kinds: new Set(), weak: false, marked: false };
const bankCache = {};
const scoreKey = k => 'bd:' + k;
const getScore = k => H.LS.get(scoreKey(k), null);
const setScore = (k, s) => H.LS.set(scoreKey(k), { s, n: (getScore(k)?.n || 0) + 1, t: Date.now() });

export async function openBrainDump(helpers, startSrc) {
  H = helpers; if (ov) return;
  ov = document.createElement('div'); ov.id = 'bd'; document.body.appendChild(ov);
  ov.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape' && !e.target.closest('textarea,input')) close(); });
  src = startSrc || (H.S.nb && H.LS.get('bdSrc', 'bank') === 'pages' ? 'pages' : 'bank');
  await loadBank(H.LS.get('bdBank', 'pem'));
  home();
}
function close() { ov?.remove(); ov = null; }
async function loadBank(id) {
  const b = BANKS.find(x => x.id === id) || BANKS[0];
  if (!bankCache[b.id]) { const r = await fetch(b.url); bankCache[b.id] = await r.json(); bankCache[b.id].topics.forEach((t, i) => { t.id = i; t.key = b.id + ':' + i; }); }
  bank = bankCache[b.id]; H.LS.set('bdBank', b.id);
}
const el = (html) => { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; };
const pct = s => s == null ? '' : `<span class="bd-score ${s >= 75 ? 'hi' : s >= 40 ? 'mid' : 'lo'}">${Math.round(s)}%</span>`;

/* ---------------- topic lists ---------------- */
function bankTopics() {
  let l = bank.topics.filter(t => (!state.units.size || state.units.has(t.unit)) && (!state.kinds.size || state.kinds.has(t.kind)));
  if (state.weak) l = [...l].sort((a, b) => (getScore(a.key)?.s ?? -1) - (getScore(b.key)?.s ?? -1));
  return l;
}
function pageTopics() {
  const nb = H.S.nb; if (!nb) return [];
  let l = nb.pages.map((p, i) => ({ page: p, i, key: 'nb:' + nb.id + ':' + p.id, title: 'Page ' + (i + 1) })).filter(t => !state.marked || t.page.mark);
  if (state.weak) l = [...l].sort((a, b) => (getScore(a.key)?.s ?? -1) - (getScore(b.key)?.s ?? -1));
  return l;
}
const list = () => src === 'bank' ? bankTopics() : pageTopics();

function frame(title, body, right = '') {
  ov.innerHTML = `<div class="bd-top"><button class="bd-ib" data-close title="Close">${H.icon('x')}</button><b>${title}</b><span class="grow"></span>${right}</div><div class="bd-body">${body}</div>`;
  ov.querySelector('[data-close]').onclick = close;
  ov.querySelector('.bd-body').scrollTop = 0;
}

function home() {
  const nb = H.S.nb, L = list();
  const srcTabs = `<div class="bd-seg">${BANKS.map(b => `<button data-src="bank" data-bank="${b.id}" class="${src === 'bank' && bank.id === b.id ? 'on' : ''}">${H.esc(b.name)} topics</button>`).join('')}
    ${nb ? `<button data-src="pages" class="${src === 'pages' ? 'on' : ''}">This notebook’s pages</button>` : ''}</div>`;
  let filters = '';
  if (src === 'bank') {
    filters = `<div class="bd-lab">Unit</div><div class="bd-chips">${bank.units.map((u, i) => `<button data-u="${i}" class="${state.units.has(u) ? 'on' : ''}">${H.esc(u.split(':')[0])}</button>`).join('')}</div>
      <div class="bd-lab">Type</div><div class="bd-chips">${[['Steps', 'Steps & processes'], ['Lists', 'Lists'], ['PYQ', 'PYQ answers']].map(([k, l]) => `<button data-k="${k}" class="${state.kinds.has(k) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  } else {
    filters = `<div class="bd-note">Each page’s slide is hidden. Write what it says from memory, then reveal it beside your writing.</div>
      <div class="bd-chips"><button data-marked class="${state.marked ? 'on' : ''}">${H.icon('bookmark')}Bookmarked pages only</button></div>`;
  }
  const weakChip = `<button data-weak class="${state.weak ? 'on' : ''}">${H.icon('redo')}Weakest first</button>`;
  let rows = '';
  if (src === 'bank') {
    let lastC = '';
    for (const t of L) {
      const c = t.unit.split(':')[0] + ' · ' + t.chapter;
      if (!state.weak && c !== lastC) { rows += `<div class="bd-chap">${H.esc(c)}</div>`; lastC = c; }
      rows += `<button class="bd-topic" data-t="${t.id}"><span class="tx"><b>${H.esc(t.title)}</b>${t.ref ? `<small>${H.esc(t.ref)}</small>` : ''}</span>${pct(getScore(t.key)?.s)}<span class="bd-tag ${t.kind === 'PYQ' ? 'pyq' : ''}">${t.kind}</span></button>`;
    }
  } else {
    rows = `<div class="bd-pages">${L.map(t => `<button class="bd-pg" data-p="${t.i}"><span>${t.i + 1}</span>${pct(getScore(t.key)?.s)}${t.page.mark ? H.icon('bookmark', 'i mk') : ''}</button>`).join('')}</div>`;
  }
  frame('Brain Dump', `${srcTabs}
    <div class="bd-sub">${src === 'bank' ? H.esc(bank.full || bank.name) + ' · ' : H.esc(nb?.name || '') + ' · '}${L.length} ${src === 'bank' ? 'topics' : 'pages'}</div>
    ${filters}<div class="bd-chips">${weakChip}</div>
    <div class="bd-row"><button class="bd-btn" data-go ${L.length ? '' : 'disabled'}>Start</button><button class="bd-btn alt" data-rand ${L.length ? '' : 'disabled'}>Random</button></div>
    ${L.length ? rows : '<div class="bd-empty">Nothing matches these filters.</div>'}`);
  ov.querySelectorAll('[data-src]').forEach(b => b.onclick = async () => { src = b.dataset.src; H.LS.set('bdSrc', src); if (b.dataset.bank) await loadBank(b.dataset.bank); home(); });
  ov.querySelectorAll('[data-u]').forEach(b => b.onclick = () => { const u = bank.units[+b.dataset.u]; state.units.has(u) ? state.units.delete(u) : state.units.add(u); home(); });
  ov.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const k = b.dataset.k; state.kinds.has(k) ? state.kinds.delete(k) : state.kinds.add(k); home(); });
  ov.querySelector('[data-weak]').onclick = () => { state.weak = !state.weak; home(); };
  ov.querySelector('[data-marked]')?.addEventListener('click', () => { state.marked = !state.marked; home(); });
  ov.querySelector('[data-go]').onclick = () => write(L[0]);
  ov.querySelector('[data-rand]').onclick = () => write(L[Math.floor(Math.random() * L.length)]);
  ov.querySelectorAll('[data-t]').forEach(b => b.onclick = () => write(bank.topics[+b.dataset.t]));
  ov.querySelectorAll('[data-p]').forEach(b => b.onclick = () => write(pageTopics().find(t => t.i === +b.dataset.p)));
}
function next(t, dir = 1) { const L = list(); let i = L.findIndex(x => x.key === t.key); write(L[((i < 0 ? 0 : i + dir) + L.length) % L.length]); }

/* ---------------- the pad ---------------- */
function makePad() {
  const W = 1000; let Hh = 640, tool = 'pen', color = '#1f1d2b', size = 3.2, penSeen = false, cur = null;
  const strokes = [], wrap = el(`<div class="bd-padwrap"><canvas class="base"></canvas><canvas class="live"></canvas></div>`);
  const [base, live] = wrap.querySelectorAll('canvas'), bx = base.getContext('2d'), lx = live.getContext('2d');
  const dpr = Math.min(2, devicePixelRatio || 1);
  const size2 = () => { for (const c of [base, live]) { c.width = W * dpr; c.height = Hh * dpr; } wrap.style.aspectRatio = W + '/' + Hh; bx.setTransform(dpr, 0, 0, dpr, 0, 0); lx.setTransform(dpr, 0, 0, dpr, 0, 0); };
  const path = s => { const o = getStroke(s.pts, { size: s.tool === 'eraser' ? 26 : s.size * 2.2, thinning: s.tool === 'eraser' ? 0 : 0.55, smoothing: 0.5, streamline: 0.45, simulatePressure: !s.pen, last: !!s.done });
    const p = new Path2D(); if (!o.length) return p; p.moveTo(o[0][0], o[0][1]); for (let i = 1; i < o.length; i++) { const [x0, y0] = o[i - 1], [x1, y1] = o[i]; p.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2); } p.closePath(); return p; };
  const paint = (ctx, s) => { ctx.globalCompositeOperation = s.tool === 'eraser' ? 'destination-out' : 'source-over'; ctx.fillStyle = s.tool === 'eraser' ? '#000' : s.color; ctx.fill(path(s)); ctx.globalCompositeOperation = 'source-over'; };
  const redraw = () => { bx.clearRect(0, 0, W, Hh); strokes.forEach(s => paint(bx, s)); };
  const pt = e => { const r = live.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * Hh / r.height, e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5]; };
  size2();
  live.addEventListener('pointerdown', e => {
    if (e.pointerType === 'pen') penSeen = true;
    if (penSeen && e.pointerType === 'touch') return;            // palm rejection once a pen has been used
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault(); live.setPointerCapture(e.pointerId);
    cur = { tool, color, size, pen: e.pointerType === 'pen', id: e.pointerId, pts: [pt(e)] };
  });
  live.addEventListener('pointermove', e => {
    if (!cur || e.pointerId !== cur.id) return; e.preventDefault();
    for (const x of (e.getCoalescedEvents?.() || [e])) cur.pts.push(pt(x));
    lx.clearRect(0, 0, W, Hh); if (cur.tool === 'eraser') { lx.fillStyle = 'rgba(91,91,214,.15)'; lx.fill(path(cur)); } else paint(lx, cur);
  });
  const end = e => { if (!cur || e.pointerId !== cur.id) return; cur.done = true; strokes.push(cur); paint(bx, cur); lx.clearRect(0, 0, W, Hh); cur = null; };
  live.addEventListener('pointerup', end); live.addEventListener('pointercancel', end);
  live.addEventListener('contextmenu', e => e.preventDefault());
  const tools = el(`<div class="bd-tools">
      <button data-tool="pen" class="on">${H.icon('pen')}Pen</button><button data-tool="eraser">${H.icon('eraser')}Eraser</button><span class="sep"></span>
      ${['#1f1d2b', '#2f6fde', '#d6455d', '#1d8a68'].map((c, i) => `<button class="sw${i ? '' : ' on'}" data-c="${c}" style="--c:${c}" aria-label="Colour"></button>`).join('')}<span class="sep"></span>
      ${[[1.8, 'Fine'], [3.2, 'Medium'], [5.5, 'Bold']].map(([v, l], i) => `<button data-s="${v}" class="${i === 1 ? 'on' : ''}" title="${l}"><i style="width:${v * 2}px;height:${v * 2}px"></i></button>`).join('')}<span class="sep"></span>
      <button data-undo>${H.icon('undo')}</button><button data-clear>Clear</button><button data-more>${H.icon('plus')}Space</button></div>`);
  tools.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tool) { tool = b.dataset.tool; tools.querySelectorAll('[data-tool]').forEach(x => x.classList.toggle('on', x === b)); }
    if (b.dataset.c) { color = b.dataset.c; tool = 'pen'; tools.querySelectorAll('[data-c]').forEach(x => x.classList.toggle('on', x === b)); tools.querySelectorAll('[data-tool]').forEach(x => x.classList.toggle('on', x.dataset.tool === 'pen')); }
    if (b.dataset.s) { size = +b.dataset.s; tools.querySelectorAll('[data-s]').forEach(x => x.classList.toggle('on', x === b)); }
    if (b.hasAttribute('data-undo')) { strokes.pop(); redraw(); }
    if (b.hasAttribute('data-clear')) { if (!strokes.length) return; if (b.dataset.sure) { strokes.length = 0; redraw(); b.textContent = 'Clear'; delete b.dataset.sure; } else { b.dataset.sure = 1; b.textContent = 'Tap again'; setTimeout(() => { if (b.isConnected) { b.textContent = 'Clear'; delete b.dataset.sure; } }, 2500); } }
    if (b.hasAttribute('data-more') && Hh < 2600) { Hh += 360; size2(); redraw(); }
  };
  return {
    el: [tools, wrap], hasInk: () => strokes.some(s => s.tool === 'pen'),
    toBlob: () => new Promise(res => { const t = document.createElement('canvas'); t.width = base.width; t.height = base.height; const c = t.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, t.width, t.height); c.drawImage(base, 0, 0); t.toBlob(res, 'image/png'); }),
  };
}

/* ---------------- write, then compare ---------------- */
function topicCard(t) {
  if (t.page) return `<div class="bd-card"><div class="ref">${H.esc(H.S.nb?.name || '')}</div><div class="q">Page ${t.i + 1}: write everything this slide says</div></div>`;
  return `<div class="bd-card">${t.ref ? `<div class="ref">${H.esc(t.ref)}</div>` : ''}<div class="q">${H.esc(t.title)}</div></div>`;
}
function write(t, pad) {
  if (!t) return; pad = pad || makePad();
  const L = list(), idx = L.findIndex(x => x.key === t.key);
  frame('Write it out', `<div class="bd-narrow">${t.page ? '' : `<div class="bd-sub">${H.esc(t.unit.split(':')[0])} · ${H.esc(t.chapter)}</div>`}${topicCard(t)}
      <div class="bd-note">Write or sketch everything you remember.</div><div class="bd-padhost"></div>
      <div class="bd-row"><button class="bd-btn" data-show>Show answer</button><button class="bd-btn alt" data-skip>Skip</button></div></div>`,
    `${idx >= 0 ? `<span class="bd-count">${idx + 1} / ${L.length}</span>` : ''}<button class="bd-ib" data-home title="All topics">${H.icon('list')}</button>`);
  ov.querySelector('.bd-padhost').append(...pad.el);
  ov.querySelector('[data-home]').onclick = home;
  ov.querySelector('[data-skip]').onclick = () => next(t);
  ov.querySelector('[data-show]').onclick = async () => compare(t, pad, pad.hasInk() ? await pad.toBlob() : null);
}
async function compare(t, pad, blob) {
  const url = blob ? URL.createObjectURL(blob) : '';
  const mine = `<div class="bd-col"><div class="bd-lab">What you wrote</div>${url ? `<img class="bd-mine" src="${url}" alt="Your writing">` : '<div class="bd-empty">You didn’t write anything.</div>'}</div>`;
  let ans;
  if (t.page) ans = `<div class="bd-col"><div class="bd-lab">The slide</div><div class="bd-slide"><span class="spin"></span></div>
      <div class="bd-lab" style="margin-top:14px">How well did you remember it?</div>
      <div class="bd-rate">${[['Hard', 20], ['Okay', 60], ['Easy', 100]].map(([l, v]) => `<button data-r="${v}">${l}</button>`).join('')}</div></div>`;
  else ans = `<div class="bd-col"><div class="bd-lab">Key points · tap each: got it, partly, missed</div>
      ${t.items.map((p, i) => { const m = p.match(/^([^:→]{2,60}?)(?::\s+|\s*→\s*)(.*)$/), lab = m && m[1].split(/\s+/).length <= 7;
        return `<button class="bd-pt" data-i="${i}"><span class="n">${i + 1}</span><span class="tx">${lab ? `<b>${H.esc(m[1])}:</b> ${H.esc(m[2])}` : H.esc(p)}</span><span class="st"></span></button>`; }).join('')}
      <div class="bd-total"></div></div>`;
  frame('Compare', `${topicCard(t)}<div class="bd-split">${mine}${ans}</div>
      <div class="bd-row"><button class="bd-btn" data-next>Next topic</button><button class="bd-btn alt" data-back>${H.icon('pen')}Back to pad</button>${url ? `<button class="bd-btn alt" data-png>${H.icon('download')}Save PNG</button>` : ''}</div>`,
    `<button class="bd-ib" data-home title="All topics">${H.icon('list')}</button>`);
  ov.querySelector('[data-home]').onclick = home;
  ov.querySelector('[data-back]').onclick = () => write(t, pad);
  ov.querySelector('[data-next]').onclick = () => next(t);
  ov.querySelector('[data-png]')?.addEventListener('click', () => { const a = document.createElement('a'); a.href = url; a.download = `Brain dump - ${(t.title || 'page').slice(0, 40)}.png`; a.click(); });
  if (t.page) {
    try { const cv = await H.renderPageImage(t.page, Math.min(2, 1800 / Math.max(t.page.w, t.page.h))); cv.className = 'bd-slideimg'; const box = ov?.querySelector('.bd-slide'); if (box) box.replaceChildren(cv); }
    catch { const box = ov?.querySelector('.bd-slide'); if (box) box.textContent = 'This page could not be drawn.'; }
    ov.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { setScore(t.key, +b.dataset.r); ov.querySelectorAll('[data-r]').forEach(x => x.classList.toggle('on', x === b)); H.toast('Saved. ' + (b.dataset.r < 60 ? 'This page will come back first.' : ''), 1400); });
  } else {
    const marks = new Array(t.items.length).fill(null), cyc = [null, 'got', 'part', 'miss'];
    const total = () => { const done = marks.filter(Boolean); const box = ov.querySelector('.bd-total'); if (!done.length) { box.textContent = ''; return; }
      const s = marks.reduce((a, m) => a + (m === 'got' ? 1 : m === 'part' ? 0.5 : 0), 0) / t.items.length * 100;
      box.innerHTML = `${pct(s)} <span>${marks.filter(m => m === 'got').length} got · ${marks.filter(m => m === 'part').length} partly · ${marks.filter(m => m === 'miss').length} missed${done.length < t.items.length ? ` · ${t.items.length - done.length} not marked yet` : ''}</span>`;
      setScore(t.key, s); };
    ov.querySelectorAll('.bd-pt').forEach(b => b.onclick = () => { const i = +b.dataset.i; marks[i] = cyc[(cyc.indexOf(marks[i]) + 1) % cyc.length]; b.className = 'bd-pt ' + (marks[i] || ''); b.querySelector('.st').textContent = { got: 'Got it', part: 'Partly', miss: 'Missed' }[marks[i]] || ''; total(); });
  }
}
