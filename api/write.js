import { currentUser } from '../lib/auth.js';
import { perform } from '../lib/service.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const me = await currentUser(req);
    if (!me) return res.status(401).json({ error: 'Sesi berakhir. Silakan masuk lagi.' });
    const { op, col, id, data, pw } = req.body || {};
    res.status(200).json(await perform(me, op, col, id, data, pw));
  } catch (e) {
    const s = e.status || 500;
    if (s === 500) console.error(e);
    res.status(s).json({ error: s === 500 ? 'Terjadi kesalahan server' : e.message });
  }
}
