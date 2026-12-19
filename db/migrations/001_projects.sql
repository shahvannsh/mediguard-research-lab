create role app_user nologin;
create table projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  title text not null check (char_length(title) between 1 and 200),
  created_at timestamptz not null default now()
);
create index on projects (owner_id);
alter table projects enable row level security;
alter table projects force row level security;
create policy owner_only on projects to app_user
  using (owner_id = nullif(current_setting('app.user_id', true), '')::uuid)
  with check (owner_id = nullif(current_setting('app.user_id', true), '')::uuid);
grant select, insert, delete on projects to app_user;
