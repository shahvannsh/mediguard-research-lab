-- Daily (UTC) counters for features that cost money or CPU.
create table usage (
  owner_id uuid not null,
  day date not null default current_date,
  kind text not null check (kind in ('scan', 'assist', 'search')),
  n int not null default 0,
  primary key (owner_id, day, kind)
);
alter table usage enable row level security;
alter table usage force row level security;
create policy owner_only on usage to app_user
  using (owner_id = nullif(current_setting('app.user_id', true), '')::uuid)
  with check (owner_id = nullif(current_setting('app.user_id', true), '')::uuid);
grant select, insert, update on usage to app_user;
