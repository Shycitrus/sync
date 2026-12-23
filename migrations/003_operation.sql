create table if not exists operation_meta (
  id text primary key,
  seq integer not null,
  sale_seq integer not null,
  prices text not null,
  clauses text not null,
  sellers text not null,
  accounts text not null
);

create table if not exists units (
  id text primary key,
  school text not null,
  ceremony_on text not null,
  pending boolean not null default false
);

create unique index if not exists units_school_ceremony on units (school, ceremony_on);

create table if not exists graduates (
  id text primary key,
  unit_id text not null references units (id),
  payload text not null
);

create table if not exists contracts (
  id text primary key,
  number text not null unique,
  seller_id text not null,
  graduate_id text not null,
  unit_id text not null references units (id),
  payload text not null
);

create table if not exists contract_items (
  id text primary key,
  contract_id text not null references contracts (id) on delete cascade,
  stage text not null,
  payload text not null
);

create table if not exists visits (
  id text primary key,
  seller_id text not null,
  payload text not null
);

create table if not exists montages (
  id text primary key,
  sale_id text not null,
  payload text not null
);

create table if not exists production_groups (
  id text primary key,
  payload text not null
);
