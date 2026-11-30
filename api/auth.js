import { store } from '../lib/store.js';
import { signSession, setSessionCookie, checkPw, hashPw, HASH_RE } from '../lib/auth.js';
import { newId } from '../lib/service.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const str = (v, n) => String(v ?? '').slice(0, n);

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  res.setHeader('Cache-Control', 'no-store');
  const b = req.body || {};
  try {
    if (b.action === 'logout') {
      setSessionCookie(res, '');
      return res.status(200).json({ ok: true });
    }

    if (b.action === 'login') {
      const u = await store.findUser(str(b.username, 40).trim().toLowerCase());
      if (!u || !(await checkPw(b.hash, u.data.hash))) {
        await sleep(500);
        return res.status(401).json({ ok: false, error: 'Username atau kata sandi salah' });
      }
      setSessionCookie(res, signSession(u.id));
      return res.status(200).json({ ok: true, id: u.id });
    }

    if (b.action === 'setup') {
      const name = str(b.name, 100).trim(), username = str(b.username, 40).trim().toLowerCase();
      if (!name || !username || !HASH_RE.test(b.hash || '')) return res.status(400).json({ error: 'Data tidak lengkap' });
      const id = newId();
      const ok = await store.insertFirstUser(id, { name, username, hash: await hashPw(b.hash), role: 'admin', mentorId: '' });
      if (!ok) return res.status(403).json({ error: 'Admin sudah dibuat. Silakan masuk.' });
      setSessionCookie(res, signSession(id));
      return res.status(200).json({ ok: true, id });
    }

    res.status(400).json({ error: 'Aksi tidak dikenal' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Terjadi kesalahan server' });
  }
}
