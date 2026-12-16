-- Run once after 202612140001_director_floor_pay.sql. Deploy the new frontend first: brigadiers without a block are locked.
-- Blocks are assigned to brigadiers by the director, the technical supervisor or the foreman of the object.
-- A brigadier without a block cannot send reports, record usage, ask for material, add workers or update tasks;
-- usage and requests are accepted only for the brigadier's own blocks.
begin;
do $$begin
 if to_regprocedure('themelio_private.is_supervisor()') is null or to_regclass('public.material_requests') is null then
  raise exception 'Avval 202612140001_director_floor_pay.sql migratsiyasini bajaring. Hech qanday o‘zgarish kiritilmadi.';
 end if;
end $$;

create table public.brigadier_blocks(
 id uuid primary key default gen_random_uuid(),brigadier_id uuid not null references public.members(id),project_id uuid not null references public.projects(id),
 block_label text not null check(length(block_label) between 1 and 40),assigned_by uuid not null references public.members(id),created_at timestamptz not null default now(),
 unique(brigadier_id,project_id,block_label)
);
alter table public.brigadier_blocks enable row level security;
create policy brigadier_blocks_read on public.brigadier_blocks for select to authenticated using(themelio_private.is_director() or (brigadier_id=auth.uid() and themelio_private.is_active()) or (coalesce(themelio_private.staff_role()='foreman',false) and project_id=themelio_private.my_project()));
revoke all on public.brigadier_blocks from public,anon,authenticated;
grant select on public.brigadier_blocks to authenticated;
grant all on public.brigadier_blocks to service_role;

-- A block counts only for the object the brigadier works on now. Without a label: "has any block".
create function themelio_private.has_block(p_member uuid,p_block text default null) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.brigadier_blocks b join public.members m on m.id=b.brigadier_id and m.project_id=b.project_id where b.brigadier_id=p_member and (p_block is null or b.block_label=trim(p_block)));
$$;
revoke all on function themelio_private.has_block(uuid,text) from public;
grant execute on function themelio_private.has_block(uuid,text) to authenticated;

-- Replaces the whole set. An empty list removes every block and locks the brigadier.
create function public.set_brigadier_blocks(p_brigadier uuid,p_blocks text[]) returns integer language plpgsql security definer set search_path='' as $$
declare v_brig public.members;v_total integer;v_label text;v_labels text[];
begin
 select * into v_brig from public.members where id=p_brigadier and app_role='employee' and employment_status='employed' and themelio_private.is_brigadier_position(position) for update;
 if not (themelio_private.is_director() or coalesce(themelio_private.staff_role()='foreman',false)) then raise exception 'Blokni direktor yoki obyekt prorabi biriktiradi';end if;
 if v_brig.id is null or not (themelio_private.is_director() or coalesce(v_brig.project_id=themelio_private.my_project(),false)) then raise exception 'Faol brigadirni tanlang';end if;
 if v_brig.project_id is null then raise exception 'Avval brigadirni obyektga biriktiring';end if;
 select block_count into v_total from public.projects where id=v_brig.project_id;
 v_labels:=coalesce((select array_agg(distinct trim(x)) from unnest(coalesce(p_blocks,'{}'::text[])) x),'{}'::text[]);
 foreach v_label in array v_labels loop
  if not exists(select 1 from generate_series(0,least(coalesce(v_total,0),26)-1) g where chr(65+g)||' blok'=v_label) then raise exception 'Obyektda bunday blok yo‘q: %',v_label;end if;
 end loop;
 delete from public.brigadier_blocks where brigadier_id=p_brigadier;
 insert into public.brigadier_blocks(brigadier_id,project_id,block_label,assigned_by) select p_brigadier,v_brig.project_id,x,themelio_private.work_uid() from unnest(v_labels) x;
 return cardinality(v_labels);
end;
$$;
revoke all on function public.set_brigadier_blocks(uuid,text[]) from public,anon;
grant execute on function public.set_brigadier_blocks(uuid,text[]) to authenticated;

-- The server enforces the lock, whatever the screen shows.
create function themelio_private.block_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare v_missing constant text:='Sizga blok biriktirilmagan. Prorab yoki direktorga murojaat qiling.';v_other constant text:='Faqat o‘zingizga biriktirilgan blokni tanlang';
begin
 if tg_table_name='reports' then
  if themelio_private.is_brigadier(new.author_id) and not themelio_private.has_block(new.author_id) then raise exception '%',v_missing;end if;
 elsif tg_table_name='material_requests' then
  if tg_op='INSERT' then
   if not themelio_private.has_block(new.brigadier_id) then raise exception '%',v_missing;end if;
   if not themelio_private.has_block(new.brigadier_id,new.block_label) then raise exception '%',v_other;end if;
  end if;
 elsif tg_table_name='inventory_movements' then
  if new.kind='usage' then
   if tg_op='INSERT' then
    if not themelio_private.has_block(new.brigadier_id) then raise exception '%',v_missing;end if;
   elsif coalesce(themelio_private.staff_role()='brigadier',false) and new.work_type_id is not null and not themelio_private.has_block(new.brigadier_id,new.block_label) then raise exception '%',v_other;
   end if;
  end if;
 elsif coalesce(themelio_private.staff_role()='brigadier',false) and not themelio_private.has_block(themelio_private.work_uid()) then raise exception '%',v_missing;
 end if;
 return new;
end;
$$;
revoke all on function themelio_private.block_guard() from public;
create trigger themelio_report_b_block before insert on public.reports for each row execute function themelio_private.block_guard();
create trigger block_guard before insert on public.material_requests for each row execute function themelio_private.block_guard();
create trigger block_guard before insert or update of work_type_id,block_label on public.inventory_movements for each row execute function themelio_private.block_guard();
create trigger block_guard before insert or update on public.construction_workers for each row execute function themelio_private.block_guard();
create trigger block_guard before update on public.tasks for each row execute function themelio_private.block_guard();

do $$
declare def text;patched text;
begin
 def:=pg_get_functiondef('public.admin_act(uuid,text,jsonb)'::regprocedure);
 patched:=replace(def,$q$ when 'allocation_labels' then$q$,$q$ when 'set_brigadier_blocks' then 'public.set_brigadier_blocks(uuid,text[])'::regprocedure::oid
 when 'allocation_labels' then$q$);
 if patched=def then raise exception 'admin_act whitelist topilmadi. Hech qanday o‘zgarish kiritilmadi.';end if;
 execute patched;
end $$;
commit;
select 'Brigadirlarga blok biriktirish tayyor' as status;
