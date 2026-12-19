create table papers (
  project_id uuid not null references projects(id) on delete cascade,
  owner_id uuid not null,
  doi text not null,
  record jsonb not null,
  created_at timestamptz not null default now(),
  primary key (project_id, doi)
);
alter table papers enable row level security;
alter table papers force row level security;
create policy owner_only on papers to app_user
  using (owner_id = nullif(current_setting('app.user_id', true), '')::uuid)
  with check (owner_id = nullif(current_setting('app.user_id', true), '')::uuid
    and exists (select 1 from projects p where p.id = project_id and p.owner_id = papers.owner_id));
grant select, insert, delete on papers to app_user;
