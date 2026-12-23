create table if not exists dropbox_account (
  id text primary key,
  refresh_token text not null,
  connected_by text not null,
  connected_at timestamptz not null default now()
);
