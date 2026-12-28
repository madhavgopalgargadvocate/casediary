// Every statement is safe to run again. Runs on each deploy (scripts/migrate.mjs)
// and when the local test database opens.
export const schema = [
  `create table if not exists cases (
    id integer generated always as identity primary key,
    client_key uuid not null unique,
    name text not null,
    case_date date not null,
    total_amount numeric(14,2) not null check (total_amount >= 0),
    description text not null default '',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    deleted_at timestamptz
  )`,
  `create table if not exists payments (
    id integer generated always as identity primary key,
    client_key uuid not null unique,
    case_id integer not null references cases(id),
    amount numeric(14,2) not null check (amount > 0),
    paid_on date not null,
    note text not null default '',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    deleted_at timestamptz
  )`,
  `create index if not exists payments_case_idx on payments (case_id)`,
  // The day the client promised to pay next. Empty when nothing is promised.
  `alter table cases add column if not exists promised_on date`,
  `create table if not exists login_attempts (
    id bigint generated always as identity primary key,
    ip text not null,
    at timestamptz not null default now()
  )`,
  `create index if not exists login_attempts_at_idx on login_attempts (at)`,
];
