// Masuk otomatis dari menu bot Telegram (Mini App). Identitas dibuktikan oleh tanda tangan Telegram (initData),
// lalu dicocokkan dengan akun Mentor/Admin yang sudah dihubungkan ke bot. Tidak ada sandi / token yang dikirim lewat URL.
import { store } from '../lib/store.js';
import { signSession, setSessionCookie, verifyWebAppData } from '../lib/auth.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const u = verifyWebAppData((req.body || {}).initData, process.env.TELEGRAM_BOT_TOKEN);
    if (!u) return res.status(401).json({ error: 'Data Telegram tidak valid atau sudah kedaluwarsa' });
    const uid = await store.tgByChat(String(u.id));
    const me = uid && (await store.get('users', uid));
    if (!me || !['mentor', 'admin'].includes(me.role))
      return res.status(403).json({ error: 'Akun Telegram ini belum dihubungkan. Hubungkan dulu dari dashboard.' });
    setSessionCookie(res, signSession(uid));
    res.status(200).json({ ok: true, id: uid });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Terjadi kesalahan server' });
  }
}
