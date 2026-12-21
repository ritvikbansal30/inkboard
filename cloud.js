// Inkboard cloud: share notebooks with students, live updates, students' private notes, doubt pins.
// Two backends with the same API:
//   - Firebase (Auth + Firestore), switched on by filling in cloud-config.js
//   - a local mock (localStorage + storage events) used for testing: add ?mockcloud=1&as=email to the URL
import { FIREBASE_CONFIG } from './cloud-config.js';

const CHUNK = 800 * 1024;          // characters / bytes per Firestore document part
const lc = s => (s || '').trim().toLowerCase();

/* ---------------- Firebase backend ---------------- */
async function firebaseCloud(cfg) {
  const V = '10.12.2', base = `https://www.gstatic.com/firebasejs/${V}/`;
  const [{ initializeApp }, A, F] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-firestore.js')]);
  const app = initializeApp(cfg), auth = A.getAuth(app);
  let db;
  try { db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) }); }
  catch { db = F.getFirestore(app); }
  const d = (...p) => F.doc(db, ...p), col = (...p) => F.collection(db, ...p);
  const userOf = u => u && { uid: u.uid, email: lc(u.email), name: u.displayName || (u.email || '').split('@')[0] };

  // finish an email sign-in link if the page was opened from one
  if (A.isSignInWithEmailLink(auth, location.href)) {
    let email = localStorage.getItem('inkboard.signinEmail') || prompt('Confirm the email address you used to sign in');
    if (email) { try { await A.signInWithEmailLink(auth, email, location.href); } catch (e) { alert('Sign-in link failed: ' + e.message); } }
    localStorage.removeItem('inkboard.signinEmail');
    const u = new URL(location.href); ['apiKey', 'oobCode', 'mode', 'lang', 'continueUrl'].forEach(k => u.searchParams.delete(k)); history.replaceState(null, '', u.toString());
  }

  // big strings/bytes are split over several documents so no document passes Firestore's 1 MB limit
  async function writeParts(path, parts, field) {
    for (let i = 0; i < parts.length; i += 8) {
      const b = F.writeBatch(db);
      parts.slice(i, i + 8).forEach((p, k) => b.set(d(...path, String(i + k)), { [field]: p }));
      await b.commit();
    }
  }
  const readParts = async (path, n, field) => { const out = []; for (let i = 0; i < n; i += 6) out.push(...await Promise.all(Array.from({ length: Math.min(6, n - i) }, (_, k) => F.getDoc(d(...path, String(i + k))).then(s => s.data()?.[field])))); return out; };   // six parts at a time: big PDFs arrive much faster

  const pageDoc = (p, i) => { const { items, base: _b, others: _o, ...meta } = p; return { ...JSON.parse(JSON.stringify(meta)), i }; };
  return {
    kind: 'firebase',
    get user() { return userOf(auth.currentUser); },
    onAuth: cb => A.onAuthStateChanged(auth, u => cb(userOf(u))),
    signInGoogle: () => A.signInWithPopup(auth, new A.GoogleAuthProvider()),
    // app sign-in hand-off: Google refuses its sign-in inside apps, so the app opens this site in the real browser,
    // the browser signs in and passes Google's one-time ID token back to the app, which signs in with it
    async googleIdToken() { const r = await A.signInWithPopup(auth, new A.GoogleAuthProvider()); const t = A.GoogleAuthProvider.credentialFromResult(r)?.idToken; if (!t) throw new Error('Google did not return a sign-in token'); return t; },
    signInIdToken: tok => A.signInWithCredential(auth, A.GoogleAuthProvider.credential(tok)),
    async sendEmailLink(email) {
      const url = location.origin + location.pathname + location.hash;
      await A.sendSignInLinkToEmail(auth, email, { url, handleCodeInApp: true });
      localStorage.setItem('inkboard.signinEmail', email);
    },
    signOut: () => A.signOut(auth),
    // password sign-in, for browsers where Google and the mailbox are not signed in
    hasPassword: () => !!auth.currentUser?.providerData.some(x => x.providerId === 'password'),
    async setPassword(pw) {
      const u = auth.currentUser; if (!u) throw new Error('Sign in first');
      if (u.providerData.some(x => x.providerId === 'password')) return A.updatePassword(u, pw);
      return A.linkWithCredential(u, A.EmailAuthProvider.credential(u.email, pw));
    },
    signInPassword: (email, pw) => A.signInWithEmailAndPassword(auth, lc(email), pw),
    resetPassword: email => A.sendPasswordResetEmail(auth, lc(email)),
    // a sign-in link copied from the email (opened on a phone, pasted here)
    async finishLink(link, email) {
      if (!A.isSignInWithEmailLink(auth, link)) throw new Error('That is not an Inkboard sign-in link');
      return A.signInWithEmailLink(auth, lc(email), link);
    },
    // a short-lived Google Drive token (only files Inkboard itself creates): class recordings live in the teacher's own Drive
    async driveToken() {
      const p = new A.GoogleAuthProvider(); p.addScope('https://www.googleapis.com/auth/drive.file');
      const u = auth.currentUser; if (u?.email) p.setCustomParameters({ login_hint: u.email });
      const r = !u ? await A.signInWithPopup(auth, p) : u.providerData.some(x => x.providerId === 'google.com') ? await A.reauthenticateWithPopup(u, p) : await A.linkWithPopup(u, p);
      const t = A.GoogleAuthProvider.credentialFromResult(r)?.accessToken; if (!t) throw new Error('Google Drive access was not given'); return t;
    },

    /* teacher */
    async putMeta(nb, students, roles, extra = {}) {
      const u = this.user;
      if ((extra.cover || '').length > 300000) extra = { ...extra, cover: null };
      await F.setDoc(d('nbs', nb.id), { owner: u.uid, ownerName: u.name, ownerEmail: u.email, name: nb.name, students: students.map(lc), roles: roles || {}, order: nb.pages.map(p => p.id), sources: nb.sources || {}, updated: Date.now(), ...extra });
    },
    // hidden pages are stored too (for your own other devices); the rules only let students read pages with vis == true
    async putPage(nbId, p, i, vis = true, extra = {}) {
      const s = JSON.stringify(p.items), meta = { ...pageDoc(p, i), vis, ...extra }, ref = ['nbs', nbId, 'pages', p.id];
      if (JSON.stringify(meta).length > 400000) delete meta.ocr;   // recognised text of a scanned page can be redone on the other device
      if (s.length <= CHUNK) return F.setDoc(d(...ref), { ...meta, d: s, n: 0, v: Date.now() });
      const parts = []; for (let k = 0; k < s.length; k += CHUNK) parts.push(s.slice(k, k + CHUNK));
      await writeParts([...ref, 'chunks'], parts, 's');
      return F.setDoc(d(...ref), { ...meta, d: '', n: parts.length, v: Date.now() });
    },
    async delPage(nbId, pid) { await F.deleteDoc(d('nbs', nbId, 'pages', pid)); },
    async hasBlob(key) { try { const s = await F.getDoc(d('blobs', key)); return s.exists() && (s.data().n || 0) > 0; } catch { return false; } },   // an upload that stopped half way (n: 0) is not there: send it again
    async putBlob(nbId, key, blob) {
      const u8 = new Uint8Array(await blob.arrayBuffer()), parts = [];
      for (let k = 0; k < u8.length; k += CHUNK) parts.push(F.Bytes.fromUint8Array(u8.slice(k, k + CHUNK)));
      await F.setDoc(d('blobs', key), { nb: nbId, owner: this.user.uid, type: blob.type || 'application/octet-stream', size: u8.length, n: 0 });
      await writeParts(['blobs', key, 'parts'], parts, 'b');
      await F.setDoc(d('blobs', key), { n: parts.length }, { merge: true });
    },
    /* your own notebooks on your other devices */
    async listMine() {
      const u = this.user; if (!u) return [];
      const q = await F.getDocs(F.query(col('nbs'), F.where('owner', '==', u.uid)));
      return q.docs.map(x => ({ id: x.id, ...x.data() }));
    },
    watchMine(cb, err) { const u = this.user; if (!u) return () => {}; return F.onSnapshot(F.query(col('nbs'), F.where('owner', '==', u.uid)), s => cb(s.docs.map(x => ({ id: x.id, ...x.data() }))), err); },
    async getMeta(id) { const s = await F.getDoc(d('nbs', id)); return s.exists() ? { id, ...s.data() } : null; },
    // keep a small "deleted" marker so your other devices remove their copy too; the pages go
    async delNb(id, dev) {
      const u = this.user;
      try { const ps = await F.getDocs(col('nbs', id, 'pages')); await Promise.all(ps.docs.map(x => F.deleteDoc(x.ref))); } catch {}
      await F.setDoc(d('nbs', id), { owner: u.uid, deleted: true, dev: dev || '', at: Date.now(), name: '', students: [], roles: {}, order: [] });
    },
    async touch(id, patch) { await F.updateDoc(d('nbs', id), patch); },
    async unshare(nbId) { await F.updateDoc(d('nbs', nbId), { students: [], linkView: false }); },

    /* student */
    async listShared() {
      const u = this.user; if (!u) return [];
      const q = await F.getDocs(F.query(col('nbs'), F.where('students', 'array-contains', u.email)));
      return q.docs.map(x => ({ id: x.id, ...x.data() })).filter(m => m.owner !== u.uid);   // your own notebooks are not "shared with you"
    },
    watchNotebook: (id, cb, err) => F.onSnapshot(d('nbs', id), s => cb(s.exists() ? { id, ...s.data() } : null), err),
    watchPages(id, cb, err, owner) {
      const c = col('nbs', id, 'pages');
      return F.onSnapshot(owner ? c : F.query(c, F.where('vis', '==', true)), async snap => {
        const pages = await Promise.all(snap.docs.map(async x => {
          const v = x.data(); let s = v.d;
          if (v.n) s = (await readParts(['nbs', id, 'pages', x.id, 'chunks'], v.n, 's')).join('');
          const { d: _d, n: _n, ...meta } = v; return { ...meta, id: x.id, items: s ? JSON.parse(s) : [] };
        }));
        cb(pages, snap.metadata.hasPendingWrites);
      }, err);
    },
    async getBlob(key) {
      const m = (await F.getDoc(d('blobs', key))).data(); if (!m?.n) return null;
      const parts = await readParts(['blobs', key, 'parts'], m.n, 'b');
      return new Blob(parts.map(b => b.toUint8Array()), { type: m.type });
    },
    async loadMine(nbId) {
      const u = this.user, out = {};
      const q = await F.getDocs(F.query(col('nbs', nbId, 'mine'), F.where('uid', '==', u.uid)));
      q.docs.forEach(x => { out[x.data().page] = JSON.parse(x.data().d || '[]'); });
      return out;
    },
    async saveMine(nbId, pid, items) {
      const u = this.user, s = JSON.stringify(items);
      if (s.length > 950000) throw new Error('Your notes on this page are too large to sync');
      await F.setDoc(d('nbs', nbId, 'mine', u.uid + '_' + pid), { uid: u.uid, page: pid, d: s, at: Date.now() });
    },

    /* editors' writing for the whole class: one document per student per page */
    watchShared(nbId, cb) {
      return F.onSnapshot(col('nbs', nbId, 'shared'), s => cb(s.docs.map(x => { const v = x.data(); return { id: x.id, uid: v.uid, name: v.name, page: v.page, items: JSON.parse(v.d || '[]') }; })), () => cb([]));
    },
    async saveShared(nbId, pid, items) {
      const u = this.user, ref = d('nbs', nbId, 'shared', u.uid + '_' + pid);
      if (!items.length) return F.deleteDoc(ref).catch(() => {});
      await F.setDoc(ref, { uid: u.uid, name: u.name, page: pid, d: JSON.stringify(items), at: Date.now() });
    },
    delShared: (nbId, id) => F.deleteDoc(d('nbs', nbId, 'shared', id)),

    /* comment threads (Google Docs style): private doubts to the teacher, or comments for the class */
    watchThreads(nbId, owner, cb) {
      const u = this.user, c = col('nbs', nbId, 'threads');
      if (owner) return F.onSnapshot(c, s => cb(s.docs.map(x => ({ id: x.id, ...x.data() }))), () => cb([]));
      let a = [], b = [];
      const out = () => { const m = new Map(); [...a, ...b].forEach(t => m.set(t.id, t)); cb([...m.values()]); };
      const u1 = F.onSnapshot(F.query(c, F.where('vis', '==', 'class')), s => { a = s.docs.map(x => ({ id: x.id, ...x.data() })); out(); }, () => {});
      const u2 = F.onSnapshot(F.query(c, F.where('uid', '==', u.uid)), s => { b = s.docs.map(x => ({ id: x.id, ...x.data() })); out(); }, () => {});
      return () => { u1(); u2(); };
    },
    addThread(nbId, t) { const u = this.user; return F.addDoc(col('nbs', nbId, 'threads'), { ...t, uid: u.uid, email: u.email, name: u.name, at: Date.now(), resolved: false, msgs: [{ uid: u.uid, name: u.name, text: t.text, at: Date.now() }] }); },
    replyThread(nbId, id, text) { const u = this.user; return F.updateDoc(d('nbs', nbId, 'threads', id), { msgs: F.arrayUnion({ uid: u.uid, name: u.name, text, at: Date.now() }) }); },
    updThread: (nbId, id, patch) => F.updateDoc(d('nbs', nbId, 'threads', id), patch),
    delThread: (nbId, id) => F.deleteDoc(d('nbs', nbId, 'threads', id)),
  };
}

/* ---------------- mock backend (testing only) ---------------- */
function mockCloud(email) {
  const K = 'inkmock.', get = k => JSON.parse(localStorage.getItem(K + k) || 'null'), set = (k, v) => { localStorage.setItem(K + k, JSON.stringify(v)); bump(k); };
  const subs = new Set(), bump = k => subs.forEach(f => f(K + k));
  addEventListener('storage', e => { if (e.key?.startsWith(K)) subs.forEach(f => f(e.key)); });
  const watch = (test, fire) => { const f = key => { if (test(key)) fire(); }; subs.add(f); setTimeout(fire, 0); return () => subs.delete(f); };
  const user = email ? { uid: 'u_' + lc(email).replace(/\W/g, '_'), email: lc(email), name: email.split('@')[0] } : null;
  const b64 = async blob => { const u8 = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s); };
  return {
    kind: 'mock', user,
    onAuth: cb => { cb(user); return () => {}; },
    signInGoogle: async () => { throw new Error('mock: use ?as=email'); }, sendEmailLink: async () => {}, signOut: async () => {},
    hasPassword: () => !!localStorage.getItem(K + 'pw.' + user?.email), setPassword: async pw => localStorage.setItem(K + 'pw.' + user.email, pw), signInPassword: async () => { throw new Error('mock: use ?as=email'); }, resetPassword: async () => {}, finishLink: async () => { throw new Error('mock'); },
    driveToken: async () => 'mock',
    async putMeta(nb, students, roles, extra = {}) { set('nb.' + nb.id, { owner: user.uid, ownerName: user.name, ownerEmail: user.email, name: nb.name, students: students.map(lc), roles: roles || {}, order: nb.pages.map(p => p.id), sources: nb.sources || {}, updated: Date.now(), ...extra }); },
    async putPage(nbId, p, i, vis = true, extra = {}) { const { items, base, others, ...meta } = p; set(`pg.${nbId}.${p.id}`, { ...JSON.parse(JSON.stringify(meta)), i, vis, ...extra, items: JSON.parse(JSON.stringify(items)) }); },
    async listMine() { const out = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(K + 'nb.')) { const m = JSON.parse(localStorage.getItem(k)); if (m.owner === user.uid) out.push({ id: k.slice((K + 'nb.').length), ...m }); } } return out; },
    watchMine(cb) { return watch(k => k.startsWith(K + 'nb.'), async () => cb(await this.listMine())); },
    async getMeta(id) { const m = get('nb.' + id); return m ? { id, ...m } : null; },
    async delNb(id, dev) { for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k.startsWith(`${K}pg.${id}.`)) localStorage.removeItem(k); } set('nb.' + id, { owner: user.uid, deleted: true, dev: dev || '', at: Date.now(), name: '', students: [], roles: {}, order: [] }); },
    async touch(id, patch) { const m = get('nb.' + id); if (m) set('nb.' + id, { ...m, ...patch }); },
    async delPage(nbId, pid) { localStorage.removeItem(`${K}pg.${nbId}.${pid}`); bump(`pg.${nbId}.${pid}`); },
    async hasBlob(key) { return !!get('blob.' + key); },
    async putBlob(nbId, key, blob) { set('blob.' + key, { nb: nbId, type: blob.type, data: await b64(blob) }); },
    async unshare(nbId) { const m = get('nb.' + nbId); if (m) set('nb.' + nbId, { ...m, students: [], linkView: false }); },
    async listShared() { const out = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(K + 'nb.')) { const m = JSON.parse(localStorage.getItem(k)); if (m.students.includes(user.email) && m.owner !== user.uid) out.push({ id: k.slice((K + 'nb.').length), ...m }); } } return out; },
    watchNotebook: (id, cb) => watch(k => k === K + 'nb.' + id, () => { const m = get('nb.' + id); cb(m && (m.linkView || (user && (m.students.includes(user.email) || m.owner === user.uid))) ? { id, ...m } : null); }),
    watchPages: (id, cb, err, owner) => watch(k => k.startsWith(`${K}pg.${id}.`), () => {
      const out = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(`${K}pg.${id}.`)) { const v = JSON.parse(localStorage.getItem(k)); if (owner || v.vis !== false) out.push({ id: k.slice(`${K}pg.${id}.`.length), ...v }); } }
      cb(out, false);
    }),
    async getBlob(key) { const b = get('blob.' + key); if (!b) return null; const s = atob(b.data), u8 = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i); return new Blob([u8], { type: b.type }); },
    async loadMine(nbId) { return get(`mine.${nbId}.${user.uid}`) || {}; },
    async saveMine(nbId, pid, items) { const m = get(`mine.${nbId}.${user.uid}`) || {}; m[pid] = items; set(`mine.${nbId}.${user.uid}`, m); },
    watchShared: (nbId, cb) => watch(k => k === `${K}sh.${nbId}`, () => cb(Object.entries(get('sh.' + nbId) || {}).map(([id, v]) => ({ id, ...v })))),
    async saveShared(nbId, pid, items) { const m = get('sh.' + nbId) || {}, key = user.uid + '_' + pid; if (items.length) m[key] = { uid: user.uid, name: user.name, page: pid, items }; else delete m[key]; set('sh.' + nbId, m); },
    async delShared(nbId, id) { const m = get('sh.' + nbId) || {}; delete m[id]; set('sh.' + nbId, m); },
    watchThreads: (nbId, owner, cb) => watch(k => k === `${K}th.${nbId}`, () => { const all = get('th.' + nbId) || []; cb(owner ? all : all.filter(t => t.vis === 'class' || t.uid === user.uid)); }),
    async addThread(nbId, t) { const all = get('th.' + nbId) || []; all.push({ ...t, id: 't' + Date.now() + Math.random().toString(36).slice(2, 6), uid: user.uid, email: user.email, name: user.name, at: Date.now(), resolved: false, msgs: [{ uid: user.uid, name: user.name, text: t.text, at: Date.now() }] }); set('th.' + nbId, all); },
    async replyThread(nbId, id, text) { set('th.' + nbId, (get('th.' + nbId) || []).map(t => t.id === id ? { ...t, msgs: [...t.msgs, { uid: user.uid, name: user.name, text, at: Date.now() }] } : t)); },
    async updThread(nbId, id, patch) { set('th.' + nbId, (get('th.' + nbId) || []).map(t => t.id === id ? { ...t, ...patch } : t)); },
    async delThread(nbId, id) { set('th.' + nbId, (get('th.' + nbId) || []).filter(t => t.id !== id)); },
  };
}

export async function initCloud() {
  const q = new URLSearchParams(location.search);
  if (q.has('mockcloud')) return mockCloud(q.get('as'));
  if (!FIREBASE_CONFIG?.apiKey) return null;
  try { return await firebaseCloud(FIREBASE_CONFIG); } catch (e) { console.error('Cloud unavailable', e); return null; }
}
