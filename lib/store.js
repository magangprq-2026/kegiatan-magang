// Lapisan database (Neon Postgres).
import { neon } from '@neondatabase/serverless';

let _sql;
const sql = (...a) => (_sql ??= neon(process.env.DATABASE_URL))(...a);
const j = (o) => JSON.stringify(o);

const neonStore = {
  async all() {
    return sql`select col, id, data from docs order by created_at, id`;
  },
  async get(col, id) {
    const r = await sql`select data from docs where col = ${col} and id = ${id}`;
    return r[0] ? r[0].data : null;
  },
  async count(col) {
    const r = await sql`select count(*)::int as n from docs where col = ${col}`;
    return r[0].n;
  },
  async adminCount() {
    const r = await sql`select count(*)::int as n from docs where col = 'users' and data->>'role' = 'admin'`;
    return r[0].n;
  },
  async findUser(username) {
    const r = await sql`select id, data from docs where col = 'users' and data->>'username' = ${username}`;
    return r[0] || null;
  },
  async fbExists(internId) {
    const r = await sql`select 1 from docs where col = 'fb' and data->>'internId' = ${internId} limit 1`;
    return r.length > 0;
  },
  // --- tautan Telegram (koleksi 'tg' tidak pernah dikirim ke browser) ---
  async tgLinks() {
    return sql`select d.id as uid, d.data->>'chatId' as chat, u.data->>'role' as role, u.data->>'name' as name
               from docs d join docs u on u.col = 'users' and u.id = d.id where d.col = 'tg'`;
  },
  async tgByChat(chat) {
    const r = await sql`select id from docs where col = 'tg' and data->>'chatId' = ${chat}`;
    return r[0] ? r[0].id : null;
  },
  async tgDropChat(chat) {
    await sql`delete from docs where col = 'tg' and data->>'chatId' = ${chat}`;
  },
  async insert(col, id, data) {
    await sql`insert into docs (col, id, data) values (${col}, ${id}, ${j(data)}::jsonb)`;
  },
  // Membuat admin pertama hanya jika belum ada user sama sekali (aman dari balapan)
  async insertFirstUser(id, data) {
    const r = await sql`
      insert into docs (col, id, data)
      select 'users', ${id}, ${j(data)}::jsonb
      where not exists (select 1 from docs where col = 'users')
      returning id`;
    return r.length > 0;
  },
  async merge(col, id, patch) {
    await sql`update docs set data = data || ${j(patch)}::jsonb where col = ${col} and id = ${id}`;
  },
  async renameIntern(internId, name) {
    await sql`update docs set data = data || ${j({ internName: name })}::jsonb
              where col in ('acts', 'fb') and data->>'internId' = ${internId}`;
  },
  async replace(col, id, data) {
    await sql`
      insert into docs (col, id, data) values (${col}, ${id}, ${j(data)}::jsonb)
      on conflict (col, id) do update set data = excluded.data`;
  },
  // Ambil lalu hapus dalam satu langkah (untuk token sekali pakai)
  async take(col, id) {
    const r = await sql`delete from docs where col = ${col} and id = ${id} returning data`;
    return r[0] ? r[0].data : null;
  },
  async remove(col, id) {
    await sql`delete from docs where col = ${col} and id = ${id}`;
  },
};

// globalThis.__TEST_STORE__ hanya dipakai untuk pengujian lokal tanpa database.
export const store = new Proxy({}, {
  get: (_, k) => (globalThis.__TEST_STORE__ || neonStore)[k],
});
