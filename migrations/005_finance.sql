create table if not exists installments (
  id text primary key,
  contract_id text not null,
  number integer not null,
  due_on text not null,
  amount_cents integer not null,
  payload text not null
);

create unique index if not exists installments_contract_number on installments (contract_id, number);

create table if not exists ledger_entries (
  id text primary key,
  contract_id text not null,
  installment_id text not null,
  seller_id text not null,
  kind text not null,
  amount_cents integer not null,
  entry_on text not null,
  payload text not null
);

create table if not exists settlements (
  id text primary key,
  seller_id text not null,
  number text not null unique,
  status text not null,
  payload text not null
);

create table if not exists settlement_lines (
  id text primary key,
  settlement_id text not null,
  entry_id text not null,
  amount_cents integer not null,
  payload text not null
);

create unique index if not exists settlement_lines_entry on settlement_lines (entry_id);
