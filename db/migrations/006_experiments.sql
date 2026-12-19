create table experiments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  owner_id uuid not null,
  name text not null check (char_length(name) between 1 and 200),
  status text not null check (status in ('planned', 'reported')),
  dataset_sha256 text,
  code_version text,
  seed bigint,
  metrics jsonb not null default '{}',
  created_at timestamptz not null default now(),
  -- planned work has no results; reported results must be traceable
  check (case status
    when 'planned' then metrics = '{}'::jsonb
    else dataset_sha256 is not null and code_version is not null and seed is not null and metrics <> '{}'::jsonb end)
);
alter table experiments enable row level security;
alter table experiments force row level security;
create policy owner_only on experiments to app_user
  using (owner_id = nullif(current_setting('app.user_id', true), '')::uuid)
  with check (owner_id = nullif(current_setting('app.user_id', true), '')::uuid
    and exists (select 1 from projects p where p.id = project_id and p.owner_id = experiments.owner_id));
-- no update grant: records are not edited after the fact
grant select, insert, delete on experiments to app_user;
