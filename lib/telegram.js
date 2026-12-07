// Bot Telegram untuk Mentor & Admin.
// - Kegiatan baru dari Peserta Magang dikirim ke mentor (dengan tombol Setujui / Tolak / Catatan)
//   dan ke semua admin yang terhubung (hanya untuk memantau).
// - Akun dihubungkan lewat kode sekali pakai yang dibuat dari dashboard (berlaku 10 menit).
import crypto from 'node:crypto';
import { store } from './store.js';

const TOKEN = () => process.env.TELEGRAM_BOT_TOKEN;
const H = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const newId = () => crypto.randomBytes(12).toString('hex');

export async function tg(method, body) {
  if (!TOKEN()) return { ok: false, description: 'TELEGRAM_BOT_TOKEN belum diisi' };
  try {
    const r = await fetch(`https://api.telegram.org/bot${TOKEN()}/${method}`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(8000),
    });
    const j = await r.json();
    if (!j.ok) console.error('Telegram', method, j.description);
    return j;
  } catch (e) {
    console.error('Telegram', method, e.message);
    return { ok: false, description: e.message };
  }
}

// Alamat dashboard (HTTPS) untuk tombol Mini App. Prioritas: APP_URL -> alamat yang disimpan saat "Aktifkan bot" -> domain produksi Vercel.
export async function appUrl() {
  const norm = (h) => (h ? (/^https?:\/\//.test(h) ? h : 'https://' + h).replace(/\/+$/, '') : '');
  let u = norm(process.env.APP_URL);
  if (!u) { const c = await store.get('cfg', 'host'); u = norm(c && c.host); }
  if (!u) u = norm(process.env.VERCEL_PROJECT_PRODUCTION_URL);
  return u.startsWith('https://') ? u : '';
}
const dashBtn = [{ text: '📊 Buka Dashboard', callback_data: 'd:0' }];

// Tautan masuk sekali pakai (berlaku 5 menit) -> dibuka di browser, langsung masuk tanpa login.
export async function dashLink(uid) {
  const base = await appUrl();
  if (!base) return '';
  const token = crypto.randomBytes(32).toString('hex');
  await store.replace('tglogin', crypto.createHash('sha256').update(token).digest('hex'), { uid, exp: Date.now() + 5 * 60 * 1000 });
  return `${base}/api/tg-login?t=${token}`;
}
async function sendDash(chat, uid) {
  const link = await dashLink(uid);
  if (!link) return tg('sendMessage', { chat_id: chat, text: '❌ Alamat dashboard belum diatur. Minta Admin menekan <b>Aktifkan / perbarui bot</b> di dashboard.', parse_mode: 'HTML' });
  return tg('sendMessage', { chat_id: chat, parse_mode: 'HTML',
    text: '📊 <b>Dashboard Magang</b>\nTekan tombol di bawah. Dashboard terbuka di browser dan Anda <b>tidak perlu login</b>.\n\n<i>Tautan hanya berlaku 5 menit dan satu kali pakai. Jangan diteruskan ke orang lain.</i>',
    reply_markup: { inline_keyboard: [[{ text: '🌐 Buka di Browser', url: link }]] } });
}

const ST = { pending: '⏳ Menunggu persetujuan', approved: '✅ Disetujui', rejected: '❌ Ditolak' };
const bar = (p) => { const n = Math.max(0, Math.min(10, Math.round((+p || 0) / 10))); return '▰'.repeat(n) + '▱'.repeat(10 - n); };

// Isi pesan mengikuti kartu kegiatan di dashboard (dibuat renggang supaya mudah dibaca).
export function actText(a, mentorName) {
  const L = [
    `📝 <b>${H(a.title)}</b>`,
    '',
    `👤 <b>Peserta Magang:</b> ${H(a.internName)}`,
    `🧑‍🏫 <b>Mentor:</b> ${H(mentorName || '-')}`,
    '',
    `📅 <b>Tanggal:</b> ${H(a.date)}`,
    `🕒 <b>Durasi:</b> ${+a.hours || 0} jam`,
    `📊 <b>Progres:</b> ${+a.prog || 0}%`,
    bar(a.prog),
  ];
  const info = [];
  if (a.cat) info.push(`🏷 <b>Kategori:</b> ${H(a.cat)}`);
  if (a.level) info.push(`⚡ <b>Kesulitan:</b> ${H(a.level)}`);
  info.push(`👥 <b>Pengerjaan:</b> ${a.team ? 'Tim' : 'Individu'}`);
  L.push('', ...info);
  if (a.tags && a.tags.length) L.push(a.tags.map((t) => '#' + H(String(t).replace(/\W+/g, '_'))).join(' '));
  L.push('', '📄 <b>Deskripsi kegiatan:</b>', H(a.desc));
  if (a.note) L.push('', '🗒 <b>Catatan tambahan:</b>', `<i>${H(a.note)}</i>`);
  L.push('', `📌 <b>Status:</b> ${ST[a.status] || ST.pending}`);
  if (a.comment) L.push(`💬 <b>Catatan mentor:</b> ${H(a.comment)}`);
  return L.join('\n').slice(0, 4000);
}

const kb = (id) => ({ inline_keyboard: [
  [{ text: '✅ Setujui', callback_data: `a:${id}` }, { text: '❌ Tolak', callback_data: `r:${id}` }],
  [{ text: '📝 Beri / ubah catatan', callback_data: `n:${id}` }],
  dashBtn,
] });

// Foto dikirim sebagai album, video satu per satu. Mengembalikan false jika gagal.
async function sendMedia(chat, media, caption) {
  const imgs = media.filter((m) => m.type !== 'video').slice(0, 10), vids = media.filter((m) => m.type === 'video');
  let ok = true;
  if (imgs.length === 1) ok = (await tg('sendPhoto', { chat_id: chat, photo: imgs[0].url, caption, parse_mode: 'HTML' })).ok && ok;
  else if (imgs.length > 1) ok = (await tg('sendMediaGroup', { chat_id: chat,
    media: imgs.map((m, i) => ({ type: 'photo', media: m.url, ...(i === 0 ? { caption, parse_mode: 'HTML' } : {}) })) })).ok && ok;
  for (let i = 0; i < vids.length; i++)
    ok = (await tg('sendVideo', { chat_id: chat, video: vids[i].url, ...(!imgs.length && i === 0 ? { caption, parse_mode: 'HTML' } : {}) })).ok && ok;
  return ok;
}

export async function notifyNewAct(id, a) {
  if (!TOKEN()) return;
  const [links, mentor] = await Promise.all([store.tgLinks(), store.get('users', a.mentorId)]);
  const targets = links.filter((l) => l.uid === a.mentorId || l.role === 'admin');
  const own = links.find((l) => l.uid === a.internId && l.role === 'intern');
  if (own) await tg('sendMessage', { chat_id: own.chat, parse_mode: 'HTML', disable_web_page_preview: true,
    text: `📨 <b>Kegiatan Anda berhasil dikirim</b>\nMentor <b>${H(mentor && mentor.name)}</b> akan meninjaunya. Anda akan mendapat kabar di sini saat disetujui atau ditolak.\n\n` +
      actText({ ...a, status: 'pending' }, mentor && mentor.name) });
  await Promise.all(targets.map(async (l) => {
    const isMentor = l.uid === a.mentorId, media = a.media || [];
    const okm = media.length ? await sendMedia(l.chat, media, `📎 <b>${H(a.title)}</b> — ${H(a.internName)}`) : true;
    let text = actText({ ...a, status: 'pending' }, mentor && mentor.name);
    if (!okm) text += '\n\n🔗 Bukti:\n' + media.map((m) => H(m.url)).join('\n');
    const head = isMentor ? '🔔 <b>Kegiatan baru menunggu persetujuan Anda</b>' : '👀 <b>Pemantauan: kegiatan baru dikirim</b>';
    await tg('sendMessage', { chat_id: l.chat, text: `${head}\n\n${text}`, parse_mode: 'HTML', disable_web_page_preview: true,
      reply_markup: isMentor ? kb(id) : { inline_keyboard: [dashBtn] } });
  }));
}

// Admin ikut memantau setiap keputusan / catatan mentor.
export async function notifyReviewAdmins(act, patch, mentorName) {
  if (!TOKEN()) return;
  const verb = patch.status === 'approved' ? '✅ menyetujui' : patch.status === 'rejected' ? '❌ menolak' : '💬 memperbarui catatan pada';
  const text = `Mentor <b>${H(mentorName)}</b> ${verb} kegiatan <b>${H(act.title)}</b> (${H(act.internName)})` +
    (patch.comment ? `\n💬 ${H(patch.comment)}` : '');
  const links = await store.tgLinks();
  await Promise.all(links.filter((l) => l.role === 'admin').map((l) => tg('sendMessage', { chat_id: l.chat, text, parse_mode: 'HTML' })));
}

// Peserta Magang menerima kabar saat mentor menyetujui / menolak / memberi catatan pada kegiatannya.
export async function notifyIntern(act, patch, mentorName) {
  if (!TOKEN() || !act || !act.internId) return;
  const link = (await store.tgLinks()).find((l) => l.uid === act.internId);
  if (!link) return;
  const head = patch.status === 'approved' ? '✅ <b>Kegiatan Anda disetujui</b>'
    : patch.status === 'rejected' ? '❌ <b>Kegiatan Anda ditolak</b>'
    : '💬 <b>Mentor memberi catatan pada kegiatan Anda</b>';
  const L = [head, '', `📝 <b>${H(act.title)}</b>`, `📅 ${H(act.date)}`, `🧑‍🏫 <b>Mentor:</b> ${H(mentorName || '-')}`];
  if (patch.status === 'rejected') L.push('', 'Silakan periksa catatan mentor, lalu kirim kegiatan yang sudah diperbaiki.');
  const note = patch.comment ?? act.comment;
  if (note) L.push('', `💬 <b>Catatan mentor:</b>`, H(note));
  await tg('sendMessage', { chat_id: link.chat, text: L.join('\n').slice(0, 4000), parse_mode: 'HTML', disable_web_page_preview: true });
}

export async function createCode(uid) {
  const code = crypto.randomBytes(5).toString('hex').toUpperCase();
  await store.replace('tgcode', code, { uid, exp: Date.now() + 10 * 60 * 1000 });
  return code;
}

const addNotif = (to, text) => store.insert('notifs', newId(), { to, text, ts: Date.now(), read: false });

async function onMessage(m) {
  if (!m.chat || m.chat.type !== 'private') return;
  const chat = String(m.chat.id), text = (m.text || '').trim();
  const say = (t, extra = {}) => tg('sendMessage', { chat_id: chat, text: t, parse_mode: 'HTML', ...extra });

  const st = text.match(/^\/(?:start|link)(?:@\w+)?(?:\s+([A-Za-z0-9]+))?$/i);
  if (st) {
    const code = (st[1] || '').toUpperCase();
    if (!code) {
      const uid = await store.tgByChat(chat);
      return say(uid ? '✅ Akun Anda sudah terhubung. Notifikasi kegiatan akan masuk ke sini.'
        : 'Halo! Untuk menghubungkan akun, buka dashboard, klik nama/foto Anda, pilih <b>Hubungkan Telegram</b>, lalu tekan tombol <b>Buka Telegram</b>.');
    }
    const d = await store.get('tgcode', code);
    if (!d || d.exp < Date.now()) return say('❌ Kode tidak valid atau sudah kedaluwarsa. Buat kode baru dari dashboard.');
    const u = await store.get('users', d.uid);
    if (!u || !['intern', 'mentor', 'admin'].includes(u.role)) return say('❌ Akun tidak dapat dihubungkan.');
    await store.tgDropChat(chat);
    await store.replace('tg', d.uid, { chatId: chat, linkedAt: Date.now() });
    await store.remove('tgcode', code);
    if (u.role === 'intern')
      return say(`✅ Terhubung sebagai <b>${H(u.name)}</b> (Peserta Magang).\n\nAnda akan menerima notifikasi di sini saat kegiatan Anda berhasil dikirim, serta saat mentor menyetujui, menolak, atau memberi catatan.`);
    return say(`✅ Terhubung sebagai <b>${H(u.name)}</b> (${u.role === 'admin' ? 'Admin' : 'Mentor'}).\n\n` +
      (u.role === 'admin' ? 'Anda akan menerima pemantauan setiap kegiatan baru dan keputusan mentor.'
        : 'Setiap kegiatan baru dari Peserta Magang bimbingan Anda akan masuk ke sini lengkap dengan fotonya. Gunakan tombol untuk menyetujui, menolak, atau memberi catatan.') +
      '\n\nTekan <b>Buka Dashboard</b> di bawah (atau ketik /dashboard) untuk membuka dashboard di browser tanpa login.',
      { reply_markup: { inline_keyboard: [dashBtn] } });
  }
  if (/^\/(dashboard|menu)(?:@\w+)?$/i.test(text)) {
    const uid = await store.tgByChat(chat);
    if (!uid) return say('Akun belum terhubung. Buka dashboard, klik nama/foto Anda → <b>Hubungkan Telegram</b>.');
    const du = await store.get('users', uid);
    if (!du || !['mentor', 'admin'].includes(du.role)) return say('Masuk tanpa login hanya untuk Mentor dan Admin. Silakan buka dashboard lewat browser seperti biasa.');
    return sendDash(chat, uid);
  }
  if (/^\/unlink/i.test(text)) { await store.tgDropChat(chat); return say('Akun diputuskan dari bot.'); }
  if (/^\/(bantuan|help)/i.test(text))
    return say('<b>Bantuan</b>\n/dashboard – buka dashboard di browser tanpa login (Mentor &amp; Admin)\n/start KODE – hubungkan akun\n/unlink – putuskan akun\n\nPeserta Magang: notifikasi kegiatan dan keputusan mentor masuk otomatis ke sini.\nMentor: gunakan tombol pada pesan kegiatan. Untuk catatan, tekan <b>Beri / ubah catatan</b> lalu balas pesan yang muncul.');

  // Balasan untuk pesan "Tulis catatan" -> simpan sebagai catatan mentor.
  const rid = ((m.reply_to_message && m.reply_to_message.text) || '').match(/ID kegiatan: ([A-Za-z0-9_-]+)/);
  if (rid && text && !text.startsWith('/')) {
    const uid = await store.tgByChat(chat);
    if (!uid) return say('Akun belum terhubung.');
    const act = await store.get('acts', rid[1]);
    if (!act || act.mentorId !== uid) return say('❌ Anda bukan mentor untuk kegiatan ini.');
    const me = await store.get('users', uid), comment = text.slice(0, 1000);
    await store.merge('acts', rid[1], { comment, reviewedAt: Date.now() });
    await addNotif(act.internId, `Mentor memperbarui catatan pada kegiatan “${act.title}”`);
    await notifyReviewAdmins(act, { comment }, me.name);
    await notifyIntern({ ...act, comment }, { comment }, me.name);
    return say('✅ Catatan disimpan. Peserta Magang sudah diberi notifikasi.');
  }
  return say('Gunakan tombol pada pesan kegiatan untuk menyetujui atau menolak. Ketik /bantuan untuk bantuan.');
}

async function onCallback(cq) {
  const chat = String((cq.message && cq.message.chat && cq.message.chat.id) || ''), [k, id] = String(cq.data || '').split(':');
  const ans = (t, alert = false) => tg('answerCallbackQuery', { callback_query_id: cq.id, text: t, show_alert: alert });
  const uid = await store.tgByChat(chat);
  if (!uid) return ans('Akun belum terhubung', true);
  if (k === 'd') {
    const u = await store.get('users', uid);
    if (!u || !['mentor', 'admin'].includes(u.role)) return ans('Hanya untuk Mentor dan Admin', true);
    await sendDash(chat, uid);
    return ans('Tautan dashboard dikirim');
  }
  const me = await store.get('users', uid), act = id ? await store.get('acts', id) : null;
  if (!me || me.role !== 'mentor' || !act || act.mentorId !== uid) return ans('Anda tidak berwenang untuk kegiatan ini', true);

  if (k === 'n') {
    await tg('sendMessage', { chat_id: chat, parse_mode: 'HTML',
      text: `📝 Tulis catatan untuk <b>${H(act.title)}</b> (${H(act.internName)}).\nBalas (reply) pesan ini dengan catatan Anda.\n\nID kegiatan: ${id}`,
      reply_markup: { force_reply: true, selective: true, input_field_placeholder: 'Tulis catatan untuk Peserta Magang...' } });
    return ans('Balas pesan catatan yang muncul');
  }
  if (k === 'a' || k === 'r') {
    const status = k === 'a' ? 'approved' : 'rejected';
    await store.merge('acts', id, { status, reviewedAt: Date.now() });
    const up = { ...act, status };
    await addNotif(act.internId, `Kegiatan “${act.title}” ${status === 'approved' ? 'disetujui ✔' : 'ditolak ✖'} oleh ${me.name}`);
    await notifyReviewAdmins(up, { status, comment: act.comment }, me.name);
    await notifyIntern(up, { status, comment: act.comment }, me.name);
    await tg('editMessageText', { chat_id: chat, message_id: cq.message.message_id, parse_mode: 'HTML', disable_web_page_preview: true,
      text: '📋 <b>Kegiatan Peserta Magang</b>\n\n' + actText(up, me.name), reply_markup: kb(id) });
    return ans(status === 'approved' ? 'Disetujui ✔' : 'Ditolak ✖');
  }
  return ans('Perintah tidak dikenal');
}

export async function handleUpdate(u) {
  if (u.callback_query) return onCallback(u.callback_query);
  if (u.message) return onMessage(u.message);
}
