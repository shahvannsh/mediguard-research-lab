-- Limits enforced inside the database, so simultaneous requests cannot slip past them.
create function enforce_quota() returns trigger language plpgsql as $$
declare n bigint; lim int;
begin
  perform pg_advisory_xact_lock(hashtext(new.owner_id::text));
  if tg_table_name = 'projects' then
    select count(*) into n from projects where owner_id = new.owner_id; lim := 20;
  elsif tg_table_name = 'files' then
    select count(*) into n from files where project_id = new.project_id;
    if n >= 20 then raise exception 'quota_exceeded: files per project'; end if;
    select coalesce(sum(size), 0) into n from files where owner_id = new.owner_id;
    if n + new.size > 104857600 then raise exception 'quota_exceeded: storage (100 MB)'; end if;
    return new;
  elsif tg_table_name = 'papers' then
    select count(*) into n from papers where project_id = new.project_id; lim := 200;
  else
    select count(*) into n from experiments where project_id = new.project_id; lim := 200;
  end if;
  if n >= lim then raise exception 'quota_exceeded: %', tg_table_name; end if;
  return new;
end $$;
create trigger projects_quota before insert on projects for each row execute function enforce_quota();
create trigger files_quota before insert on files for each row execute function enforce_quota();
create trigger papers_quota before insert on papers for each row execute function enforce_quota();
create trigger experiments_quota before insert on experiments for each row execute function enforce_quota();
