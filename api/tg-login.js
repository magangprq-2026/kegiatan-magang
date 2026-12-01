// Masuk otomatis dari tautan "Buka Dashboard" di bot Telegram.
// GET  -> halaman kecil yang menukar token lewat JavaScript (agar pratinjau tautan oleh bot/crawler tidak menghabiskan token).
// POST -> memeriksa token sekali pakai (5 menit), memasang cookie sesi, lalu browser diarahkan ke dashboard.
import crypto from 'node:crypto';
import { store } from '../lib/store.js';
import { signSession, setSessionCookie } from '../lib/auth.js';

const PAGE = (t) => `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><title>Membuka dashboard…</title>
<style>body{font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#f6f6f8;color:#2a1418;text-align:center}
a,button{background:#e60012;color:#fff;border:0;border-radius:99px;padding:12px 22px;font:600 15px system-ui;text-decoration:none;cursor:pointer}p{color:#7a6a6e}</style></head>
<body><div><h2 id="m">Membuka dashboard…</h2><p id="s">Mohon tunggu sebentar.</p><button id="b" style="display:none" onclick="go()">Coba lagi</button></div>
<script>
var T=${JSON.stringify(t)};
function go(){document.getElementById('b').style.display='none';
fetch('/api/tg-login',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify({t:T})})
.then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||'Gagal');})})
.then(function(){location.replace('/')})
.catch(function(e){document.getElementById('m').textContent='Tautan tidak dapat dipakai';document.getElementById('s').textContent=e.message+'. Minta tautan baru lewat bot Telegram (/dashboard).';});}
go();
</script><noscript><p>Aktifkan JavaScript untuk melanjutkan.</p></noscript></body></html>`;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  const valid = (t) => typeof t === 'string' && /^[0-9a-f]{64}$/.test(t);
  try {
    if (req.method === 'GET') {
      const t = String((req.query || {}).t || '');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.status(200).send(PAGE(valid(t) ? t : ''));
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    const t = (req.body || {}).t;
    if (!valid(t)) return res.status(400).json({ error: 'Tautan tidak valid' });
    const d = await store.take('tglogin', crypto.createHash('sha256').update(t).digest('hex'));
    if (!d || d.exp < Date.now()) return res.status(401).json({ error: 'Tautan sudah dipakai atau kedaluwarsa' });
    const u = await store.get('users', d.uid);
    if (!u || !['mentor', 'admin'].includes(u.role)) return res.status(403).json({ error: 'Akun tidak berhak' });
    setSessionCookie(res, signSession(d.uid));
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Terjadi kesalahan server' });
  }
}
