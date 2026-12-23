create table if not exists support_tickets (
  id text primary key,
  number text not null unique,
  contract_id text not null,
  owner_id text not null,
  status text not null,
  payload text not null
);

create table if not exists ticket_events (
  id text primary key,
  ticket_id text not null,
  payload text not null
);
