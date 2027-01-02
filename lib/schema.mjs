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
  `create table if not exists hearings (
    id integer generated always as identity primary key,
    client_key uuid not null unique,
    case_id integer not null references cases(id),
    hearing_date date not null,
    court text not null default '',
    purpose text not null default '',
    outcome text not null default '',
    closed boolean not null default false,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    deleted_at timestamptz
  )`,
  `create index if not exists hearings_case_idx on hearings (case_id)`,
  // One row. An empty pin_hash means the PIN from APP_PIN is still in use.
  `create table if not exists settings (
    id integer primary key check (id = 1),
    owner_name text,
    pin_hash text,
    session_epoch integer not null default 0
  )`,
  `alter table cases
    add column if not exists client_name text not null default '',
    add column if not exists client_mobile text not null default '',
    add column if not exists case_no text not null default '',
    add column if not exists cnr text not null default ''`,
  // The first number is client_mobile. These two are extra.
  `alter table cases
    add column if not exists client_mobile2 text not null default '',
    add column if not exists client_mobile3 text not null default ''`,
  // Whose numbers they are, in the order of the numbers
  `alter table cases add column if not exists mobile_names jsonb not null default '[]'`,
  `alter table settings
    add column if not exists upi_id text not null default '',
    add column if not exists last_alert_on date`,
  // The last answer from ecourtsindia.com for this case
  `alter table cases
    add column if not exists ecourts_checked_at timestamptz,
    add column if not exists ecourts_next date,
    add column if not exists ecourts_purpose text not null default '',
    add column if not exists ecourts_status text not null default '',
    add column if not exists ecourts_note text not null default ''`,
  // 'ecourts' when the date was filled in from there
  `alter table hearings add column if not exists source text not null default ''`,
  `alter table settings
    add column if not exists auto_check boolean not null default false,
    add column if not exists ecourts_checks integer not null default 0,
    add column if not exists ecourts_note text not null default ''`,
  // The second login, which never sees money
  `alter table settings
    add column if not exists staff_pin_hash text,
    add column if not exists staff_on boolean not null default true,
    add column if not exists staff_epoch integer not null default 0`,
  // The courts to choose from. A case keeps its own court, also before it has a court date.
  `create table if not exists courts (
    id integer generated always as identity primary key,
    name text not null
  )`,
  `create unique index if not exists courts_name_idx on courts (lower(name))`,
  // His own order of the courts in the Diary and on paper. Those without a number come after, A to Z.
  `alter table courts add column if not exists place integer`,
  `alter table cases add column if not exists court text not null default ''`,
  // The files themselves are in private Blob storage. This is the list of them.
  `create table if not exists files (
    id integer generated always as identity primary key,
    client_key uuid not null unique,
    case_id integer not null references cases(id),
    name text not null,
    type text not null,
    size integer not null,
    pathname text not null,
    created_at timestamptz not null default now(),
    deleted_at timestamptz
  )`,
  `create index if not exists files_case_idx on files (case_id)`,
  `create table if not exists push_subscriptions (
    endpoint text primary key,
    p256dh text not null,
    auth text not null,
    created_at timestamptz not null default now()
  )`,
  `alter table push_subscriptions add column if not exists lang text not null default 'en'`,
  // Word files of rulings, kept as plain text to search in. A line can begin with marks, see lib/rulings.ts.
  `create table if not exists rulings (
    id integer generated always as identity primary key,
    client_key uuid not null unique,
    name text not null,
    body text not null,
    entries integer not null,
    created_at timestamptz not null default now(),
    deleted_at timestamptz
  )`,
  `insert into settings (id) values (1) on conflict (id) do nothing`,
  // The purposes to choose from. They start with the usual ones and those he has typed already.
  // That happens once, so one he removes stays away.
  `create table if not exists purposes (
    id integer generated always as identity primary key,
    name text not null
  )`,
  `create unique index if not exists purposes_name_idx on purposes (lower(name))`,
  // An important one. Too many of these on a day turn it orange, then red.
  `alter table purposes add column if not exists star boolean not null default false`,
  // Hindi spellings put right by hand, one English word each
  `create table if not exists spellings (word text primary key, hindi text not null)`,
  // He turns the serial numbers on when he wants to see them
  `alter table settings add column if not exists show_serial boolean not null default false`,
  // He can hide the Rulings tab from his own screens too. Staff never have it.
  `alter table settings add column if not exists show_rulings boolean not null default true`,
  // The points of law the AI gave for a case, and what it was told
  `create table if not exists case_topics (case_id integer primary key references cases(id), asked text not null, topics jsonb not null)`,
  // The kacha diary: his rough notes. He can hide it. Staff never have it.
  `create table if not exists notes (
    id integer generated always as identity primary key,
    client_key uuid not null unique,
    note_date date not null,
    body text not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    deleted_at timestamptz
  )`,
  `alter table settings add column if not exists show_notes boolean not null default true`,
  `alter table settings add column if not exists purposes_begun boolean not null default false`,
  `with begun as (
     update settings set purposes_begun=true where id=1 and not purposes_begun returning id
   )
   insert into purposes (name)
   select first.name from begun, (
     select distinct on (lower(name)) name from (
       select unnest(array['Appearance','Arguments','Evidence','Order','Reply']) as name, 0 as place
       union all select trim(purpose), 1 from hearings where trim(purpose) <> '' and source <> 'ecourts' and deleted_at is null
     ) every_one order by lower(name), place, name
   ) as first
   on conflict do nothing`,
  `create table if not exists login_attempts (
    id bigint generated always as identity primary key,
    ip text not null,
    at timestamptz not null default now()
  )`,
  `create index if not exists login_attempts_at_idx on login_attempts (at)`,
];
