-- Run once after 202612120001_report_approval.sql.
-- Technical supervisor ("Texnik nazoratchi"): the employee right below the director. He has the director's cabinet and rights
-- (objects, reports, tasks, warehouse, finance, drawings...) except account management: he cannot create accounts,
-- reset passwords, dismiss or delete employees. The account stays an ordinary employee account; the position decides the role.
begin;
do $$begin
 if to_regprocedure('themelio_private.can_review_report(uuid,uuid)') is null then
  raise exception 'Avval 202612120001_report_approval.sql migratsiyasini bajaring. Hech qanday o‘zgarish kiritilmadi.';
 end if;
end $$;

create function themelio_private.is_supervisor_member(p_member uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.members where id=p_member and app_role='employee' and employment_status='employed' and lower(trim(position)) in ('texnik nazoratchi','технический надзор','технический контролёр','технадзор'));
$$;
create function themelio_private.is_supervisor() returns boolean language sql stable security definer set search_path='' as $$
 select themelio_private.is_supervisor_member(themelio_private.work_uid());
$$;
-- The old meaning of is_director(): the director (and the owner admin). Only they manage accounts.
create function themelio_private.is_account_manager() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.members where id=themelio_private.work_uid() and app_role in ('director','admin') and employment_status='employed');
$$;
revoke all on function themelio_private.is_supervisor_member(uuid),themelio_private.is_supervisor(),themelio_private.is_account_manager() from public;
grant execute on function themelio_private.is_supervisor_member(uuid),themelio_private.is_supervisor(),themelio_private.is_account_manager() to authenticated;
-- Every director right (RLS, storage, operations) now also covers the supervisor.
create or replace function themelio_private.is_director() returns boolean language sql stable security definer set search_path='' as $$
 select themelio_private.is_account_manager() or themelio_private.is_supervisor();
$$;

-- The supervisor does not file daily reports: the server refuses them, not only the screen.
create function themelio_private.no_supervisor_reports() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if themelio_private.is_supervisor_member(new.author_id) then raise exception 'Texnik nazoratchi hisobot topshirmaydi';end if;
 return new;
end;
$$;
revoke all on function themelio_private.no_supervisor_reports() from public;
create trigger themelio_report_a_supervisor before insert on public.reports for each row execute function themelio_private.no_supervisor_reports();

do $$
declare def text;patched text;
begin
 def:=pg_get_functiondef('themelio_private.staff_role()'::regprocedure);
 patched:=replace(def,$q$ when lower(trim(position)) in ('hisobchi','бухгалтер') then 'accountant'$q$,$q$ when lower(trim(position)) in ('texnik nazoratchi','технический надзор','технический контролёр','технадзор') then 'supervisor'
 when lower(trim(position)) in ('hisobchi','бухгалтер') then 'accountant'$q$);
 if patched=def then raise exception 'staff_role topilmadi. Hech qanday o‘zgarish kiritilmadi.';end if;
 execute patched;
 def:=pg_get_functiondef('public.set_employee_state(uuid,text)'::regprocedure);
 patched:=replace(def,'themelio_private.is_director()','themelio_private.is_account_manager()');
 if patched=def then raise exception 'set_employee_state topilmadi. Hech qanday o‘zgarish kiritilmadi.';end if;
 execute patched;
end $$;
commit;
select 'Texnik nazoratchi roli tayyor' as status;
