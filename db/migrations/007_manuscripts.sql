create table manuscripts (
  project_id uuid primary key references projects(id) on delete cascade,
  owner_id uuid not null,
  sections jsonb not null,
  updated_at timestamptz not null default now()
);
alter table manuscripts enable row level security;
alter table manuscripts force row level security;
create policy owner_only on manuscripts to app_user
  using (owner_id = nullif(current_setting('app.user_id', true), '')::uuid)
  with check (owner_id = nullif(current_setting('app.user_id', true), '')::uuid
    and exists (select 1 from projects p where p.id = project_id and p.owner_id = manuscripts.owner_id));
grant select, insert, update, delete on manuscripts to app_user;
