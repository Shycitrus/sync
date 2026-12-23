create table if not exists albums (
  id text primary key,
  unit_id text not null,
  graduate_id text not null,
  number text not null unique,
  payload text not null
);

create table if not exists stock_batches (
  id text primary key,
  number text not null unique,
  seller_id text not null,
  status text not null,
  payload text not null
);

create table if not exists stock_movements (
  id text primary key,
  album_id text not null,
  batch_id text not null,
  payload text not null
);
