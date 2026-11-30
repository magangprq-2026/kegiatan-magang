import { currentUser } from '../lib/auth.js';
import { store } from '../lib/store.js';
import { visible } from '../lib/service.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const me = await currentUser(req);
    if (!me) return res.status(200).json({ auth: false, setup: (await store.count('users')) === 0 });

    const data = { users: [], acts: [], drafts: [], ann: [], fb: [], notifs: [] };
    for (const r of await store.all()) {
      if (!data[r.col] || !visible(me, r.col, r.id, r.data)) continue;
      const { hash, ...d } = r.data; // sandi tidak pernah dikirim ke browser
      data[r.col].push({ id: r.id, ...d });
    }
    res.status(200).json({ auth: true, me: me.id, data });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Terjadi kesalahan server' });
  }
}
