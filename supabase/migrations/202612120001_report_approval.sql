-- Run once after 202612020001_material_control.sql.
-- Report approval moves from the director to the foreman: a brigadier's report is reviewed by the foreman of the same object,
-- every other report (foreman, warehouse, accountant...) is accepted at once and nobody approves it. The director only reads.
begin;
do $$begin
 if to_regprocedure('public.import_norms(uuid,jsonb)') is null then
  raise exception 'Avval 202612020001_material_control.sql migratsiyasini bajaring. Hech qanday o‘zgarish kiritilmadi.';
 end if;
end $$;

create function themelio_private.is_brigadier(p_member uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.members where id=p_member and app_role='employee' and status='active' and employment_status='employed' and lower(trim(position)) in ('brigadir','brigadar','brigada boshlig‘i','brigada boshlig''i','бригадир'));
$$;
create function themelio_private.project_has_foreman(p_project uuid) returns boolean language sql stable security definer set search_path='' as $$
 select p_project is not null and exists(select 1 from public.members where project_id=p_project and app_role='employee' and status='active' and employment_status='employed' and lower(trim(position)) in ('prorab','прораб'));
$$;
-- The foreman of an object reviews only the reports of brigadiers of that same object.
create function themelio_private.can_review_report(p_author uuid,p_project uuid) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(themelio_private.staff_role()='foreman',false) and p_project is not null and p_project is not distinct from themelio_private.my_project() and themelio_private.is_brigadier(p_author);
$$;
revoke all on function themelio_private.is_brigadier(uuid),themelio_private.project_has_foreman(uuid),themelio_private.can_review_report(uuid,uuid) from public;
grant execute on function themelio_private.is_brigadier(uuid),themelio_private.project_has_foreman(uuid),themelio_private.can_review_report(uuid,uuid) to authenticated;

-- Runs after themelio_report_project, so the object is already known. An object without a foreman cannot leave a report waiting forever.
create function themelio_private.report_start_status() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if themelio_private.is_brigadier(new.author_id) and themelio_private.project_has_foreman(new.project_id) then new.status:='review';
 else new.status:='accepted';
 end if;
 return new;
end;
$$;
revoke all on function themelio_private.report_start_status() from public;
create trigger themelio_report_status before insert on public.reports for each row execute function themelio_private.report_start_status();

create or replace function public.decide_report(p_id uuid,p_decision text,p_reason text default null) returns void language plpgsql security definer set search_path='' as $$
declare target public.reports;
begin
 if p_decision is null or p_decision not in ('accepted','rejected') then raise exception 'Invalid decision';end if;
 if p_decision='rejected' and (p_reason is null or length(trim(p_reason)) not between 1 and 2000) then raise exception 'Bekor qilish sababini yozing (1–2000 belgi)';end if;
 select * into target from public.reports where id=p_id for update;
 if not found or not themelio_private.can_review_report(target.author_id,target.project_id) then raise exception 'Brigadir hisobotini faqat shu obyekt prorabi ko‘rib chiqadi';end if;
 if target.status<>'review' then raise exception 'Hisobot allaqachon ko‘rib chiqilgan';end if;
 update public.reports set status=p_decision,rejection_reason=case when p_decision='rejected' then trim(p_reason) else null end,reviewed_by=themelio_private.work_uid(),reviewed_at=now() where id=p_id;
end;
$$;

create policy report_foreman_read on public.reports for select to authenticated using(themelio_private.can_review_report(author_id,project_id));
create policy report_foreman_photo_read on storage.objects for select to authenticated using(bucket_id='report-photos' and exists(select 1 from public.reports r where name=any(r.photo_paths) and themelio_private.can_review_report(r.author_id,r.project_id)));
drop policy report_photo_read_guard on storage.objects;
create policy report_photo_read_guard on storage.objects as restrictive for select to authenticated using(bucket_id<>'report-photos' or
 ((storage.foldername(name))[1]=auth.uid()::text and themelio_private.is_active()) or
 (themelio_private.is_director() and exists(select 1 from public.reports where name=any(photo_paths))) or themelio_private.customer_photo_allowed(name) or
 exists(select 1 from public.reports r where name=any(r.photo_paths) and themelio_private.can_review_report(r.author_id,r.project_id)));

-- Reports that were waiting for the director and now have nobody to review them are accepted.
update public.reports r set status='accepted' where r.status='review' and not (themelio_private.is_brigadier(r.author_id) and themelio_private.project_has_foreman(r.project_id));
commit;
select 'Hisobot tasdiqlash prorabga o‘tdi' as status;
