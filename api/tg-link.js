// Dipanggil dari dashboard: status koneksi, buat kode, putuskan, dan (admin) aktifkan webhook.
import { currentUser } from '../lib/auth.js';
import { store } from '../lib/store.js';
import { createCode, tg, appUrl } from '../lib/telegram.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const me = await currentUser(req);
    if (!me) return res.status(401).json({ error: 'Sesi berakhir. Silakan masuk lagi.' });
    if (!['mentor', 'admin'].includes(me.role)) return res.status(403).json({ error: 'Hanya untuk Mentor dan Admin' });
    const a = (req.body || {}).action, bot = process.env.TELEGRAM_BOT_USERNAME || '';
    const enabled = !!(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_WEBHOOK_SECRET && bot);

    if (a === 'status') return res.status(200).json({ enabled, linked: !!(await store.get('tg', me.id)), bot });
    if (!enabled) return res.status(400).json({ error: 'Bot Telegram belum diatur di server (lihat README)' });

    if (a === 'code') {
      const code = await createCode(me.id);
      return res.status(200).json({ code, url: `https://t.me/${bot}?start=${code}` });
    }
    if (a === 'unlink') { await store.remove('tg', me.id); return res.status(200).json({ ok: true }); }
    if (a === 'setup') {
      if (me.role !== 'admin') return res.status(403).json({ error: 'Hanya Admin' });
      const host = req.headers['x-forwarded-host'] || req.headers.host;
      const r = await tg('setWebhook', { url: `https://${host}/api/telegram`, secret_token: process.env.TELEGRAM_WEBHOOK_SECRET,
        allowed_updates: ['message', 'callback_query'], drop_pending_updates: true });
      if (!r.ok) return res.status(400).json({ error: 'Gagal mengaktifkan bot: ' + (r.description || 'periksa token') });
      // Simpan alamat dashboard untuk tombol Mini App, lalu pasang tombol menu "Dashboard" di semua chat bot.
      await store.replace('cfg', 'host', { host: `https://${host}` });
      const url = (await appUrl()) || `https://${host}`;
      await tg('setChatMenuButton', { menu_button: { type: 'web_app', text: '📊 Dashboard', web_app: { url } } });
      await tg('setMyCommands', { commands: [
        { command: 'dashboard', description: 'Buka dashboard (tanpa login)' },
        { command: 'start', description: 'Hubungkan akun' }, { command: 'unlink', description: 'Putuskan akun' }, { command: 'bantuan', description: 'Bantuan' } ] });
      return res.status(200).json({ ok: true });
    }
    res.status(400).json({ error: 'Aksi tidak dikenal' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Terjadi kesalahan server' });
  }
}
