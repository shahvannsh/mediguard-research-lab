create table audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  project_id uuid not null,
  at timestamptz not null default now()
);
-- RLS with no policy and no grants: API users and Supabase's anon/authenticated roles get nothing.
alter table audit_log enable row level security;
revoke all on audit_log from public;

create function log_project_change() returns trigger
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  insert into public.audit_log (actor_id, action, project_id)
  values (nullif(current_setting('app.user_id', true), '')::uuid, lower(tg_op),
          case when tg_op = 'DELETE' then old.id else new.id end);
  return null;
end $$;

create trigger projects_audit after insert or delete on projects
  for each row execute function log_project_change();
