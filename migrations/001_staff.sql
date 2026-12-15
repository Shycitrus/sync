create table if not exists staff_credentials (
  email text primary key,
  seller_id text not null,
  name text not null,
  phone text not null default '',
  role text not null,
  salt text not null,
  hash text not null
);

create table if not exists app_secret (
  id text primary key,
  secret text not null
);
