// Send annotated notebooks to Ritvik's Study Hub (owner only).
// Security does not depend on this file: Study Hub's database only accepts writes from the owner's login.
const OWNER = '30ritvikbansal2006@gmail.com';
const SUPA = { url: 'https://usftvywkxoapbxptuaea.supabase.co', key: 'sb_publishable_bLrcUdG6JTPhYfzpBrnNhw_2NhiqHln' };
let client = null;
async function sb() {
  if (client) return client;
  const m = await import('./vendor/supabase.mjs');
  client = m.createClient(SUPA.url, SUPA.key, { auth: { storageKey: 'inkboard-studyhub-auth', persistSession: true, autoRefreshToken: true, lock: (name, wait, fn) => fn() } });
  return client;
}
export const OWNER_EMAIL = OWNER;
export const isOwner = u => !!u && String(u.email || '').toLowerCase() === OWNER;
export async function session() { const c = await sb(); const { data } = await c.auth.getSession(); return data.session; }
export async function login(email, pw) {
  const c = await sb(), em = String(email).trim().toLowerCase();
  const r = await Promise.race([c.auth.signInWithPassword({ email: em, password: pw }), new Promise((_, no) => setTimeout(() => no(new Error('Study Hub did not answer in 20 seconds. Check the internet and try again.')), 20000))]); if (r.error) throw r.error;
  const a = await c.from('access').select('role').eq('email', em).maybeSingle();
  if (!a.data || a.data.role !== 'owner') { await c.auth.signOut(); throw new Error('Only the Study Hub owner can sync notes.'); }
  return r.data.session;
}
export async function getCfg(k) { const c = await sb(); const r = await c.from('state').select('v').eq('k', k).maybeSingle(); return r.data ? r.data.v : null; }
export async function setCfg(k, v) { const c = await sb(); const r = await c.from('state').upsert({ k, v }); if (r.error) throw r.error; }
export async function logout() { const c = await sb(); await c.auth.signOut(); }
export async function subjects() {
  const c = await sb(); const r = await c.from('state').select('v').eq('k', '__seed').limit(1);
  const v = r.data && r.data[0] && r.data[0].v; return ((v && v.subjects) || []).map(s => ({ code: s.code, name: s.short || s.name || s.code }));
}
// One Study Hub note per notebook: the note id comes from the permanent notebook id, so renames update the same note.
export async function notes(subject) {
  const c = await sb(); const r = await c.from('notes').select('id,name,kind').eq('subject', subject).eq('kind', 'file').order('mtime', { ascending: false });
  return (r.data || []).map(n => ({ id: n.id, name: n.name }));
}
// The PDF is already in Ritvik's Google Drive (gd = file id); here only the Study Hub note entry is written, path 'gdrive:<id>'.
export async function push(nb, file, subject, share, link, gd) {
  const c = await sb(); const { data: { session } } = await c.auth.getSession(); if (!session) throw new Error('Sign in to Study Hub first');
  const path = 'gdrive:' + gd, old = session.user.id + '/ink-' + nb.id + '.pdf';
  const nid = link || 'ink-' + nb.id, name = (nb.shub?.title || nb.name || 'Inkboard').replace(/[\\/:*?"<>|]+/g, '-') + '.pdf';
  // Linked to an existing Study Hub note: keep its title, subject and type; only its file is replaced.
  const f = link ? { path, size: file.size, mtime: Math.floor(Date.now() / 1000) } : { subject, name, kind: 'file', cat: 'annotated', path, size: file.size, mtime: Math.floor(Date.now() / 1000) };
  if (share === 'yes') f.shared = true; else if (share === 'no') f.shared = false;   // anything else: leave the sharing choice as set in Study Hub
  const ex = await c.from('notes').select('id,path').eq('id', nid).maybeSingle();
  if (link && !ex.data) throw new Error('The linked Study Hub note no longer exists. Open Study Hub sync and choose again.');
  // The name in Study Hub is yours: syncing never renames a note, only an explicit new name typed in the sync box does
  if (ex.data) { if (nb.shub?.rename) { f.name = name; if (subject) f.subject = subject; } else { delete f.name; delete f.subject; } }
  const r = ex.data ? await c.from('notes').update(f).eq('id', nid) : await c.from('notes').insert({ id: nid, ...f });
  if (r.error) throw r.error;
  // free the Study Hub storage the old copy used (earlier syncs, or the file a linked note had)
  const prev = ex.data?.path; const drop = [old, prev].filter(x => x && !/^gdrive:/.test(x));
  if (drop.length) await c.storage.from('notes').remove([...new Set(drop)]).catch(() => {});
}
