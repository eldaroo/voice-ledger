create table entries (
  id           integer generated always as identity primary key,
  book         text    not null check (book in ('business', 'personal')),
  amount_cents integer not null check (amount_cents <> 0), -- money in > 0, money out < 0
  label        text    not null,
  source       text    not null,                           -- what was said, kept as is
  key          text    not null unique,                    -- the same capture is saved once
  voids_id     integer unique references entries (id),     -- set on a void; one void per entry
  created_at   timestamptz not null default now()
);

-- One row with two ends. A transfer cannot leave one book without reaching the other.
create table transfers (
  id           integer generated always as identity primary key,
  from_book    text    not null check (from_book in ('business', 'personal')),
  to_book      text    not null check (to_book in ('business', 'personal')),
  amount_cents integer not null check (amount_cents > 0),
  label        text    not null,
  source       text    not null,
  key          text    not null unique,
  created_at   timestamptz not null default now(),
  check (from_book <> to_book)
);

create function refuse_change() returns trigger language plpgsql as $$
begin
  raise exception 'the ledger is append-only: void the entry instead';
end $$;

create trigger entries_append_only before update or delete or truncate on entries
  for each statement execute function refuse_change();
create trigger transfers_append_only before update or delete or truncate on transfers
  for each statement execute function refuse_change();
