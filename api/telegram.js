// Webhook bot Telegram. Hanya menerima permintaan yang membawa secret token yang benar.
import { handleUpdate } from '../lib/telegram.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const sec = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!sec || req.headers['x-telegram-bot-api-secret-token'] !== sec) return res.status(401).end();
  try { await handleUpdate(req.body || {}); } catch (e) { console.error(e); }
  res.status(200).json({ ok: true });
}
