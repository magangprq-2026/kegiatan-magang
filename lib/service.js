// Aturan akses: siapa boleh membaca / menulis apa. Semua dicek di server.
import crypto from 'node:crypto';
import { store } from './store.js';
import { hashPw, checkPw, HASH_RE } from './auth.js';
import { notifyNewAct, notifyReviewAdmins, notifyIntern } from './telegram.js';

// Notifikasi Telegram bersifat tambahan: gagal / lambat tidak boleh membatalkan penyimpanan data.
const bg = async (fn) => {
  try { await Promise.race([fn(), new Promise((r) => setTimeout(r, 8000))]); }
  catch (e) { console.error('telegram', e.message); }
};

export const COLS = ['users', 'acts', 'drafts', 'ann', 'fb', 'notifs'];
const ROLES = ['intern', 'mentor', 'admin'];
const LV = ['Mudah', 'Sedang', 'Sulit'];
const DKEYS = ['title', 'date', 'hours', 'prog', 'cat', 'mentor', 'desc', 'tags', 'level', 'team', 'note'];

export const err = (status, message) => Object.assign(new Error(message), { status });
const need = (c, m = 'Anda tidak punya izin untuk tindakan ini') => { if (!c) throw err(403, m); };
const str = (v, max) => String(v ?? '').slice(0, max);
const num = (v, min, max) => { const n = +v; return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min; };
const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : '');
const url = (v) => (/^https:\/\/[^\s"'<>]{1,500}$/.test(v || '') ? v : '');
const newId = () => crypto.randomBytes(12).toString('hex');
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => k in o).map((k) => [k, o[k]]));

/* ---------- membaca ---------- */
export function visible(me, col, id, d) {
  switch (col) {
    case 'users': case 'ann': return true;
    case 'acts': case 'fb':
      return me.role === 'admin' || (me.role === 'mentor' ? d.mentorId === me.id : d.internId === me.id);
    case 'drafts': return id === me.id;
    case 'notifs': return d.to === me.id;
    default: return false;
  }
}

/* ---------- menulis ---------- */
async function add(me, col, d) {
  const admin = me.role === 'admin', intern = me.role === 'intern';
  switch (col) {
    case 'users': {
      need(admin);
      const username = str(d.username, 40).trim().toLowerCase(), name = str(d.name, 100).trim();
      if (!username || !name) throw err(400, 'Nama dan username wajib diisi');
      if (!HASH_RE.test(d.hash || '')) throw err(400, 'Sandi tidak valid');
      if (!ROLES.includes(d.role)) throw err(400, 'Peran tidak valid');
      const i = d.role === 'intern';
      return { name, username, hash: await hashPw(d.hash), role: d.role,
        mentorId: i ? str(d.mentorId, 64) : '', pStart: i ? day(d.pStart) : '', pEnd: i ? day(d.pEnd) : '' };
    }
    case 'acts': {
      need(intern, 'Hanya Peserta Magang yang dapat menambah kegiatan');
      const mentorId = str(d.mentorId, 64), m = await store.get('users', mentorId);
      if (!m || m.role !== 'mentor') throw err(400, 'Mentor tidak valid');
      const title = str(d.title, 150).trim(), desc = str(d.desc, 1000).trim(), date = day(d.date);
      if (!title || !desc || !date) throw err(400, 'Judul, deskripsi, dan tanggal wajib diisi');
      if ((me.pStart && date < me.pStart) || (me.pEnd && date > me.pEnd)) throw err(400, 'Tanggal di luar periode magang');
      return {
        internId: me.id, internName: me.name, mentorId, title, desc, date,
        hours: num(d.hours, 0.5, 24), prog: num(d.prog, 0, 100), cat: str(d.cat, 60),
        tags: (Array.isArray(d.tags) ? d.tags : []).slice(0, 10).map((t) => str(t, 40)),
        level: LV.includes(d.level) ? d.level : 'Sedang', team: !!d.team, note: str(d.note, 500),
        media: (Array.isArray(d.media) ? d.media : []).slice(0, 5)
          .filter((x) => url(x && x.url)).map((x) => ({ url: x.url, type: x.type === 'video' ? 'video' : 'image' })),
        status: 'pending', comment: '', ts: Date.now(),
      };
    }
    case 'ann':
      need(admin);
      return { title: str(d.title, 150).trim(), body: str(d.body, 2000).trim(), ts: Date.now(),
        ...(url(d.photo) ? { photo: d.photo } : {}) };
    case 'fb':
      need(intern);
      if (await store.fbExists(me.id)) throw err(409, 'Pesan & kesan sudah pernah dikirim');
      return { internId: me.id, internName: me.name, mentorId: str(me.mentorId, 64),
        pesan: str(d.pesan, 3000), kesan: str(d.kesan, 3000), didapat: str(d.didapat, 3000), ts: Date.now() };
    case 'notifs': {
      const to = str(d.to, 64);
      need(to && (await store.get('users', to)), 'Penerima tidak ditemukan');
      return { to, text: str(d.text, 300), ts: Date.now(), read: false };
    }
    default: throw err(403, 'Tidak diizinkan');
  }
}

async function update(me, col, id, cur, d) {
  switch (col) {
    case 'users': {
      const admin = me.role === 'admin';
      const keys = [...(admin ? ['role', 'mentorId', 'pStart', 'pEnd', 'hash', 'name', 'username'] : []), ...(id === me.id ? ['photo'] : [])];
      need(keys.length && Object.keys(d).every((x) => keys.includes(x)));
      const p = pick(d, keys);
      if ('hash' in p) { if (!HASH_RE.test(p.hash || '')) throw err(400, 'Sandi tidak valid'); p.hash = await hashPw(p.hash); }
      if ('role' in p) {
        if (!ROLES.includes(p.role)) throw err(400, 'Peran tidak valid');
        if (cur.role === 'admin' && p.role !== 'admin' && (await store.adminCount()) <= 1) throw err(400, 'Minimal harus ada satu Admin');
      }
      if ('name' in p) p.name = str(p.name, 100).trim() || cur.name;
      if ('username' in p) {
        p.username = str(p.username, 40).trim().toLowerCase();
        if (!p.username || /\s/.test(p.username)) throw err(400, 'Username tidak valid');
        if (p.username !== cur.username) {
          const other = await store.findUser(p.username);
          if (other && other.id !== id) throw err(409, 'Username sudah dipakai');
        }
      }
      if ('mentorId' in p) p.mentorId = str(p.mentorId, 64);
      if ('pStart' in p) p.pStart = day(p.pStart);
      if ('pEnd' in p) p.pEnd = day(p.pEnd);
      if ('photo' in p) p.photo = p.photo === '' ? '' : url(p.photo);
      return p;
    }
    case 'acts':
      if (me.role === 'mentor' && cur.mentorId === me.id) {
        const p = { reviewedAt: Date.now() };
        if ('status' in d) { need(['approved', 'rejected'].includes(d.status), 'Status tidak valid'); p.status = d.status; }
        if ('comment' in d) p.comment = str(d.comment, 1000);
        return p;
      }
      if (me.role === 'intern' && cur.internId === me.id && cur.status !== 'approved' && 'prog' in d) return { prog: num(d.prog, 0, 100) };
      throw err(403, 'Anda tidak punya izin untuk tindakan ini');
    case 'ann': {
      need(me.role === 'admin');
      need(Object.keys(d).length && Object.keys(d).every((k) => ['title', 'body', 'photo'].includes(k)));
      const p = { editedAt: Date.now() };
      if ('title' in d) { p.title = str(d.title, 150).trim(); if (!p.title) throw err(400, 'Judul wajib diisi'); }
      if ('body' in d) { p.body = str(d.body, 2000).trim(); if (!p.body) throw err(400, 'Isi pengumuman wajib diisi'); }
      if ('photo' in d) {
        if (d.photo !== '' && !url(d.photo)) throw err(400, 'Alamat foto tidak valid');
        p.photo = d.photo; // '' = hapus foto
      }
      return p;
    }
    case 'notifs':
      need(cur.to === me.id);
      return { read: true };
    default: throw err(403, 'Tidak diizinkan');
  }
}

function set(me, col, id, d) {
  need(col === 'drafts' && id === me.id && me.role === 'intern');
  const out = { savedAt: Date.now() };
  for (const k of DKEYS) {
    const v = d[k];
    out[k] = typeof v === 'number' ? v : typeof v === 'boolean' ? v : str(v, 1500);
  }
  out.files = (Array.isArray(d.files) ? d.files : []).slice(0, 5)
    .filter((x) => url(x && x.url)).map((x) => ({ url: x.url, name: str(x.name, 120), type: x.type === 'video' ? 'video' : 'image' }));
  return out;
}

function canDelete(me, col, id) {
  if (col === 'users') return me.role === 'admin' && id !== me.id;
  if (col === 'ann' || col === 'acts') return me.role === 'admin';
  if (col === 'drafts') return id === me.id;
  return false;
}

// Mengelola akun (tambah / ubah / hapus) mewajibkan Admin memasukkan ulang kata sandinya.
async function reauth(me, pw) {
  if (await checkPw(pw, me.hash)) return;
  await new Promise((r) => setTimeout(r, 700));
  throw err(403, 'Kata sandi salah');
}

export async function perform(me, op, col, id, data, pw) {
  if (!COLS.includes(col)) throw err(400, 'Koleksi tidak dikenal');
  if (data !== undefined && (typeof data !== 'object' || data === null || Array.isArray(data) || JSON.stringify(data).length > 30000))
    throw err(400, 'Data tidak valid');

  if (op === 'add') {
    if (col === 'users' && me.role === 'admin') await reauth(me, pw);
    const clean = await add(me, col, data || {});
    const nid = newId();
    try { await store.insert(col, nid, clean); }
    catch (e) { if (e.code === '23505') throw err(409, 'Username sudah dipakai'); throw e; }
    if (col === 'acts') await bg(() => notifyNewAct(nid, clean));
    return { id: nid };
  }
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) throw err(400, 'ID tidak valid');

  if (op === 'update') {
    const cur = await store.get(col, id);
    if (!cur) throw err(404, 'Data tidak ditemukan');
    if (col === 'users' && me.role === 'admin' && !(id === me.id && Object.keys(data || {}).every((k) => k === 'photo'))) await reauth(me, pw);
    const patch = await update(me, col, id, cur, data || {});
    try { await store.merge(col, id, patch); }
    catch (e) { if (e.code === '23505') throw err(409, 'Username sudah dipakai'); throw e; }
    // nama peserta disalin ke kegiatan & pesan-kesan: ikut diperbarui agar konsisten
    if (col === 'users' && 'name' in patch && patch.name !== cur.name && cur.role === 'intern') await store.renameIntern(id, patch.name);
    if (col === 'acts' && me.role === 'mentor' && ('status' in patch || 'comment' in patch))
      await bg(() => Promise.all([notifyReviewAdmins({ ...cur, ...patch }, patch, me.name), notifyIntern({ ...cur, ...patch }, patch, me.name)]));
    return { ok: true };
  }
  if (op === 'set') { await store.replace(col, id, set(me, col, id, data || {})); return { ok: true }; }
  if (op === 'delete') {
    need(canDelete(me, col, id));
    if (col === 'users') await reauth(me, pw);
    const gone = col === 'acts' ? await store.get('acts', id) : null;
    if (col === 'acts' && !gone) throw err(404, 'Data tidak ditemukan');
    await store.remove(col, id);
    if (gone) await store.insert('notifs', newId(), { to: gone.internId, text: `Kegiatan “${gone.title}” dihapus oleh ${me.name}`, ts: Date.now(), read: false });
    return { ok: true };
  }
  throw err(400, 'Operasi tidak dikenal');
}

export { newId };
