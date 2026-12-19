create table files (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  owner_id uuid not null,
  name text not null check (char_length(name) between 1 and 200),
  size int not null check (size > 0),
  sha256 text not null,
  created_at timestamptz not null default now()
);
create index on files (project_id);
alter table files enable row level security;
alter table files force row level security;
create policy owner_only on files to app_user
  using (owner_id = nullif(current_setting('app.user_id', true), '')::uuid)
  with check (owner_id = nullif(current_setting('app.user_id', true), '')::uuid
    and exists (select 1 from projects p where p.id = project_id and p.owner_id = files.owner_id));
grant select, insert, delete on files to app_user;

create function log_file_change() returns trigger
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  insert into public.audit_log (actor_id, action, project_id)
  values (nullif(current_setting('app.user_id', true), '')::uuid, 'file_' || lower(tg_op),
          case when tg_op = 'DELETE' then old.project_id else new.project_id end);
  return null;
end $$;
create trigger files_audit after insert or delete on files for each row execute function log_file_change();
