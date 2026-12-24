-- Supabase publishes the public schema to the internet through its Data API for the roles anon and authenticated.
-- MediGuard's tables are used only by MediGuard's own API, through app_user, so those two roles get no access at all.
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on all tables in schema public from %I', r);
      execute format('revoke all on all sequences in schema public from %I', r);
      execute format('revoke all on all functions in schema public from %I', r);
      execute format('alter default privileges in schema public revoke all on tables from %I', r);
      execute format('alter default privileges in schema public revoke all on functions from %I', r);
    end if;
  end loop;
end $$;
revoke all on all functions in schema public from public;
