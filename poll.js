// Class poll for an offline classroom: students call out answers, the teacher taps them in, a timer runs,
// and at the end the board reveals the right answer and who got it. Every poll is kept for the dashboard.
const LSK = { roster: 'inkboard.roster', polls: 'inkboard.polls' };
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

let ctx = { where: () => ({ nb: '', page: 0 }) };
export function initPoll(o) { ctx = { ...ctx, ...o }; }

function el(html) { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }
function close() { document.querySelector('.poll-wrap')?.remove(); clearInterval(P?.tick); P = null; }
let P = null;

// ---------------- roster ----------------
function editRoster(after) {
  const w = el(`<div class="poll-wrap"><div class="poll-card narrow"><div class="poll-head"><b>Your students</b><button class="poll-x" data-x>✕</button></div>
    <p class="poll-sub">One name per line. Paste a whole list from WhatsApp or Excel.</p>
    <textarea class="poll-roster" rows="14" placeholder="Aarav\nDiya\nKabir">${esc(load(LSK.roster, []).join('\n'))}</textarea>
    <div class="poll-row"><span class="poll-grow"></span><button class="pbtn primary" data-ok>Save</button></div></div></div>`);
  document.body.appendChild(w);
  w.querySelector('[data-x]').onclick = () => w.remove();
  w.querySelector('[data-ok]').onclick = () => {
    const names = [...new Set(w.querySelector('textarea').value.split(/[\n,]+/).map(s => s.trim()).filter(Boolean))];
    save(LSK.roster, names); w.remove(); after?.();
  };
}

// ---------------- a poll ----------------
export function openPoll() {
  close();
  const roster = load(LSK.roster, []);
  if (!roster.length) return editRoster(openPoll);
  const where = ctx.where(), n = load(LSK.polls, []).length + 1;
  P = { id: Date.now().toString(36), at: Date.now(), nb: where.nb, page: where.page, q: `Q${n}`, opts: 4, correct: null, answers: {}, secs: 60, left: 60, running: false, revealed: false, brush: null, tick: 0 };
  const w = el(`<div class="poll-wrap side"><div class="poll-card">
    <div class="poll-head" data-grip><input class="poll-q" value="${esc(P.q)}" title="Name this question"><span class="poll-timer" data-time>1:00</span>
      <button class="poll-x" data-min title="Make smaller / bigger">–</button><button class="poll-x" data-x title="Close">✕</button></div>
    <div class="poll-ctl">
      <span class="poll-lbl">Options</span><div class="poll-seg" data-opts>${[2, 3, 4, 5].map(k => `<button data-k="${k}">${k}</button>`).join('')}</div>
      <span class="poll-lbl">Time</span><div class="poll-seg" data-secs>${[30, 60, 90, 120, 180].map(s => `<button data-s="${s}">${s < 60 ? s + 's' : s / 60 + 'm'}</button>`).join('')}</div>
      <span class="poll-grow"></span><button class="pbtn" data-roster>Students</button><button class="pbtn" data-dash>Dashboard</button>
    </div>
    <div class="poll-brushes" data-brushes></div>
    <p class="poll-sub" data-hint>Tap a letter, then tap every student who said it. Tap a student again to clear.</p>
    <div class="poll-grid" data-grid></div>
    <div class="poll-result" data-result hidden></div>
    <div class="poll-row"><span class="poll-count" data-count></span><span class="poll-grow"></span>
      <span class="poll-lbl">Right answer</span><div class="poll-seg" data-correct></div>
      <button class="pbtn" data-start>Start timer</button><button class="pbtn primary" data-reveal>Reveal</button></div>
  </div></div>`);
  document.body.appendChild(w);
  const $ = s => w.querySelector(s);
  const fmt = s => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;
  const draw = () => {
    const L = LETTERS.slice(0, P.opts);
    w.querySelectorAll('[data-opts] button').forEach(b => b.classList.toggle('on', +b.dataset.k === P.opts));
    w.querySelectorAll('[data-secs] button').forEach(b => b.classList.toggle('on', +b.dataset.s === P.secs));
    $('[data-time]').textContent = fmt(P.left); $('[data-time]').classList.toggle('low', P.running && P.left <= 10);
    $('[data-brushes]').innerHTML = L.map(l => `<button class="poll-brush b${l}${P.brush === l ? ' on' : ''}" data-b="${l}">${l}</button>`).join('');
    $('[data-correct]').innerHTML = L.map(l => `<button data-c="${l}" class="${P.correct === l ? 'on' : ''}">${l}</button>`).join('');
    $('[data-grid]').innerHTML = roster.map(name => {
      const a = P.answers[name], cls = !a ? '' : P.revealed ? (a === P.correct ? ' right' : ' wrong') : ' got';
      return `<button class="poll-stu${cls}" data-n="${esc(name)}"><span>${esc(name)}</span><b>${a ? (P.revealed ? a : '✓') : ''}</b></button>`;
    }).join('');
    const got = Object.keys(P.answers).length;
    $('[data-count]').textContent = `${got} of ${roster.length} answered`;
    $('[data-start]').textContent = P.running ? 'Pause' : P.left < P.secs ? 'Resume' : 'Start timer';
    $('[data-hint]').hidden = P.revealed;
    const res = $('[data-result]'); res.hidden = !P.revealed;
    if (P.revealed) {
      const counts = Object.fromEntries(L.map(l => [l, 0])); for (const a of Object.values(P.answers)) if (a in counts) counts[a]++;
      const right = P.correct ? counts[P.correct] : 0, pct = got ? Math.round(100 * right / got) : 0, max = Math.max(1, ...Object.values(counts));
      res.innerHTML = `<div class="poll-big">${P.correct ? `Answer: <b>${P.correct}</b> · ${right}/${got} right (${pct}%)` : 'Pick the right answer below to mark it'}</div>
        <div class="poll-bars">${L.map(l => `<div class="poll-bar${l === P.correct ? ' ok' : ''}"><i style="height:${Math.round(100 * counts[l] / max)}%"></i><b>${counts[l]}</b><span>${l}</span></div>`).join('')}</div>`;
    }
  };
  const stop = () => { P.running = false; clearInterval(P.tick); };
  const reveal = () => { stop(); P.revealed = true; if (P.correct) record(); draw(); };
  const record = () => {   // keep it for the dashboard (replaces this poll's earlier record if you re-mark it)
    const all = load(LSK.polls, []).filter(x => x.id !== P.id);
    all.push({ id: P.id, at: P.at, nb: P.nb, page: P.page, q: $('.poll-q').value.trim() || P.q, opts: P.opts, correct: P.correct, answers: { ...P.answers } });
    save(LSK.polls, all);
  };
  w.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.x !== undefined) return close();
    if (b.dataset.min !== undefined) { w.classList.toggle('mini'); b.textContent = w.classList.contains('mini') ? '+' : '–'; return; }
    if (b.dataset.k) { P.opts = +b.dataset.k; for (const [n, a] of Object.entries(P.answers)) if (LETTERS.indexOf(a) >= P.opts) delete P.answers[n]; if (P.brush && LETTERS.indexOf(P.brush) >= P.opts) P.brush = null; }
    else if (b.dataset.s) { P.secs = +b.dataset.s; if (!P.running) P.left = P.secs; }
    else if (b.dataset.b) P.brush = P.brush === b.dataset.b ? null : b.dataset.b;
    else if (b.dataset.n) {
      const n = b.dataset.n;
      if (P.answers[n] && (!P.brush || P.answers[n] === P.brush)) delete P.answers[n];
      else if (P.brush) P.answers[n] = P.brush;
      else { ctx.toast?.('Tap a letter first, then the students who said it', 2500); return; }
      if (P.revealed && P.correct) record();
    }
    else if (b.dataset.c) { P.correct = P.correct === b.dataset.c ? null : b.dataset.c; if (P.revealed && P.correct) record(); }
    else if (b.dataset.start !== undefined) {
      if (P.running) stop();
      else { if (P.left <= 0) P.left = P.secs; P.running = true; P.revealed = false;
        P.tick = setInterval(() => { P.left--; if (P.left <= 0) { P.left = 0; reveal(); ctx.beep?.(); } else draw(); }, 1000); }
    }
    else if (b.dataset.reveal !== undefined) reveal();
    else if (b.dataset.roster !== undefined) { stop(); w.remove(); return editRoster(openPoll); }
    else if (b.dataset.dash !== undefined) return openDashboard();
    draw();
  });
  { const card = w.querySelector('.poll-card'), grip = w.querySelector('[data-grip]'); let d = null;
    grip.addEventListener('pointerdown', e => { if (e.target.closest('button,input')) return; const r = card.getBoundingClientRect(); d = { dx: e.clientX - r.left, dy: e.clientY - r.top }; grip.setPointerCapture(e.pointerId); });
    grip.addEventListener('pointermove', e => { if (!d) return; card.style.left = Math.max(0, Math.min(innerWidth - 80, e.clientX - d.dx)) + 'px'; card.style.top = Math.max(0, Math.min(innerHeight - 40, e.clientY - d.dy)) + 'px'; card.style.right = 'auto'; });
    grip.addEventListener('pointerup', () => { d = null; }); }
  // keyboard: A–F picks a letter, Space starts/pauses, Enter reveals
  w.addEventListener('keydown', e => e.stopPropagation());
  w.tabIndex = -1; w.focus();
  w.onkeydown = e => { if (e.target.matches('input,textarea')) return; const k = e.key.toUpperCase();
    if (LETTERS.slice(0, P.opts).includes(k)) { P.brush = P.brush === k ? null : k; draw(); }
    else if (e.key === ' ') { e.preventDefault(); $('[data-start]').click(); }
    else if (e.key === 'Enter') reveal(); else if (e.key === 'Escape') close(); };
  draw();
}

// ---------------- dashboard ----------------
export function openDashboard() {
  document.querySelector('.poll-dash')?.remove();
  const polls = load(LSK.polls, []).filter(p => p.correct).sort((a, b) => a.at - b.at), roster = load(LSK.roster, []);
  const names = [...new Set([...roster, ...polls.flatMap(p => Object.keys(p.answers))])];
  const stat = names.map(n => {
    let asked = 0, right = 0, answered = 0;
    for (const p of polls) { asked++; const a = p.answers[n]; if (a) { answered++; if (a === p.correct) right++; } }
    return { n, asked, answered, right, pct: answered ? Math.round(100 * right / answered) : 0 };
  }).sort((a, b) => b.right - a.right || b.pct - a.pct);
  const day = t => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const w = el(`<div class="poll-wrap poll-dash"><div class="poll-card wide">
    <div class="poll-head"><b>Class dashboard</b><span class="poll-sub">${polls.length} polls · ${names.length} students</span><button class="poll-x" data-x>✕</button></div>
    ${polls.length ? `<div class="poll-dgrid">
      <div><div class="poll-lbl">Leaderboard</div><table class="poll-t"><tr><th>#</th><th>Student</th><th>Right</th><th>Answered</th><th>Score</th></tr>
        ${stat.map((s, i) => `<tr><td>${i + 1}</td><td>${esc(s.n)}</td><td>${s.right}</td><td>${s.answered}/${s.asked}</td><td><span class="poll-pct" style="--p:${s.pct}%">${s.pct}%</span></td></tr>`).join('')}</table></div>
      <div><div class="poll-lbl">Polls</div><table class="poll-t"><tr><th>When</th><th>Question</th><th>Ans</th><th>Right</th><th></th></tr>
        ${polls.slice().reverse().map(p => { const got = Object.keys(p.answers).length, r = Object.values(p.answers).filter(a => a === p.correct).length;
          return `<tr><td>${day(p.at)}</td><td>${esc(p.q)}${p.nb ? `<small> · ${esc(p.nb)}${p.page ? ' p' + p.page : ''}</small>` : ''}</td><td>${p.correct}</td><td>${r}/${got}</td><td><button class="poll-del" data-del="${p.id}" title="Delete this poll">✕</button></td></tr>`; }).join('')}</table></div>
    </div>` : '<p class="poll-sub">No polls yet. Run one and reveal the answer; it shows up here.</p>'}
    <div class="poll-row"><button class="pbtn" data-csv>Download as spreadsheet (CSV)</button><span class="poll-grow"></span><button class="pbtn" data-clear>Clear all polls</button></div>
  </div></div>`);
  document.body.appendChild(w);
  w.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.x !== undefined) return w.remove();
    if (b.dataset.del) { save(LSK.polls, load(LSK.polls, []).filter(p => p.id !== b.dataset.del)); return openDashboard(); }
    if (b.dataset.clear !== undefined) { if (confirm('Delete every saved poll? Your student list stays.')) { save(LSK.polls, []); openDashboard(); } return; }
    if (b.dataset.csv !== undefined) {
      const head = ['Student', 'Right', 'Answered', 'Score %', ...polls.map(p => `${p.q} (${day(p.at)}, ans ${p.correct})`)];
      const rows = stat.map(s => [s.n, s.right, s.answered, s.pct, ...polls.map(p => p.answers[s.n] ? p.answers[s.n] + (p.answers[s.n] === p.correct ? ' ✓' : ' ✗') : '')]);
      const csv = [head, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' })); a.download = 'class-polls.csv'; a.click();
    }
  });
}
