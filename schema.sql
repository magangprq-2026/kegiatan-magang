-- Jalankan SEKALI di Neon > SQL Editor
-- Satu tabel "docs" menyimpan semua data aplikasi (users, acts, drafts, ann, fb, notifs)
-- sebagai dokumen JSON, sama seperti struktur data aplikasi aslinya.

create table if not exists docs (
  col        text        not null,
  id         text        not null,
  data       jsonb       not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  primary key (col, id)
);

create index if not exists docs_col_created_idx on docs (col, created_at);

-- Username tidak boleh kembar
create unique index if not exists docs_users_username_uq
  on docs ((data->>'username')) where col = 'users';
