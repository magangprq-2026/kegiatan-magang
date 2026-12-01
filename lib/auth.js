import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { store } from './store.js';

const scrypt = promisify(crypto.scrypt);
const WEEK = 7 * 24 * 3600 * 1000;

const secret = () => {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error('SESSION_SECRET belum diatur (minimal 16 karakter)');
  return s;
};
const mac = (body) => crypto.createHmac('sha256', secret()).update(body).digest('base64url');

export function signSession(uid) {
  const body = Buffer.from(JSON.stringify({ uid, exp: Date.now() + WEEK })).toString('base64url');
  return `${body}.${mac(body)}`;
}

function readSession(token) {
  if (!token || typeof token !== 'string') return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const a = Buffer.from(sig), b = Buffer.from(mac(body));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    return p.exp > Date.now() ? p : null;
  } catch { return null; }
}

export function setSessionCookie(res, token) {
  const age = token ? WEEK / 1000 : 0;
  res.setHeader('Set-Cookie',
    `sid=${encodeURIComponent(token || '')}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${age}`);
}

export async function currentUser(req) {
  const m = (req.headers.cookie || '').match(/(?:^|;\s*)sid=([^;]+)/);
  const p = readSession(m && decodeURIComponent(m[1]));
  if (!p) return null;
  const data = await store.get('users', p.uid);
  return data ? { id: p.uid, ...data } : null;
}

// Browser mengirim SHA-256 dari sandi; server menyimpannya lagi dengan scrypt + salt.
export const HASH_RE = /^[0-9a-f]{64}$/;

export async function hashPw(clientHash) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(clientHash, salt, 32);
  return `s1$${salt.toString('hex')}$${key.toString('hex')}`;
}

export async function checkPw(clientHash, stored) {
  if (!HASH_RE.test(clientHash || '') || typeof stored !== 'string') return false;
  const [v, salt, key] = stored.split('$');
  if (v !== 's1' || !salt || !key) return false;
  const k = await scrypt(clientHash, Buffer.from(salt, 'hex'), 32);
  const want = Buffer.from(key, 'hex');
  return k.length === want.length && crypto.timingSafeEqual(k, want);
}

// Verifikasi data peluncuran Telegram Mini App (initData) sesuai dokumentasi resmi Telegram.
// Mengembalikan objek user Telegram bila tanda tangan sah dan belum kedaluwarsa (24 jam), selain itu null.
export function verifyWebAppData(initData, botToken, maxAgeSec = 24 * 3600) {
  if (!initData || typeof initData !== 'string' || !botToken || initData.length > 4096) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash || !/^[0-9a-f]{64}$/.test(hash)) return null;
  params.delete('hash');
  const check = [...params.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => `${k}=${v}`).join('\n');
  const key = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const calc = crypto.createHmac('sha256', key).update(check).digest();
  const want = Buffer.from(hash, 'hex');
  if (calc.length !== want.length || !crypto.timingSafeEqual(calc, want)) return null;
  const age = Date.now() / 1000 - Number(params.get('auth_date'));
  if (!(age >= -60 && age <= maxAgeSec)) return null;
  try { const u = JSON.parse(params.get('user') || ''); return u && u.id ? u : null; } catch { return null; }
}
