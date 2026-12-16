-- Run once after 202612140001_director_floor_pay.sql.
-- Concrete control: the foreman records what was poured, where and when; the accountant adds the price;
-- director and technical supervisor read. Records are cancelled, never deleted.
begin;
do $$begin
 if to_regprocedure('themelio_private.is_supervisor()') is null then
  raise exception 'Avval 202612120002_technical_supervisor.sql migratsiyasini bajaring. Hech qanday o‘zgarish kiritilmadi.';
 end if;
end $$;

create table public.concrete_pours(
 id uuid primary key,project_id uuid not null references public.projects(id),poured_on date not null,
 block_label text not null check(length(block_label) between 1 and 40),floor_label text not null default '' check(length(floor_label)<=40),
 part text not null check(length(part) between 1 and 80),grade text not null default '' check(length(grade)<=20),
 volume numeric(12,3) not null check(volume>0),
 brigadier_id uuid references public.members(id),brigadier_name text not null default '',
 supplier text not null default '' check(length(supplier)<=160),truck text not null default '' check(length(truck)<=120),note text not null default '' check(length(note)<=1000),
 created_by uuid not null references public.members(id),created_by_name text not null default '',created_at timestamptz not null default now(),
 cancelled_at timestamptz,cancelled_by uuid references public.members(id)
);
create index concrete_pours_site on public.concrete_pours(project_id,poured_on);
create table public.concrete_costs(
 pour_id uuid primary key references public.concrete_pours(id),total numeric(16,2) not null check(total>0),
 updated_by uuid not null references public.members(id),updated_at timestamptz not null default now()
);
alter table public.concrete_pours enable row level security;alter table public.concrete_costs enable row level security;
create policy concrete_pours_read on public.concrete_pours for select to authenticated using(cancelled_at is null and (themelio_private.is_director() or coalesce(themelio_private.staff_role()='accountant',false) or (coalesce(themelio_private.staff_role()='foreman',false) and project_id=themelio_private.my_project())));
-- Prices stay with director and accountant.
create policy concrete_costs_read on public.concrete_costs for select to authenticated using(themelio_private.is_director() or coalesce(themelio_private.staff_role()='accountant',false));
revoke all on public.concrete_pours,public.concrete_costs from public,anon,authenticated;
grant select on public.concrete_pours,public.concrete_costs to authenticated;
grant all on public.concrete_pours,public.concrete_costs to service_role;

create function public.add_concrete(p_id uuid,p_date date,p_block text,p_floor text,p_part text,p_volume numeric,p_grade text default '',p_brigadier uuid default null,p_supplier text default '',p_truck text default '',p_note text default '') returns uuid language plpgsql security definer set search_path='' as $$
declare v_site uuid:=themelio_private.my_project();v_who uuid:=themelio_private.work_uid();v_total integer;v_brig public.members;v_old public.concrete_pours;
 v_block text:=trim(coalesce(p_block,''));v_floor text:=trim(coalesce(p_floor,''));v_part text:=trim(coalesce(p_part,''));v_grade text:=upper(trim(coalesce(p_grade,'')));
begin
 if themelio_private.staff_role() is distinct from 'foreman' or v_site is null then raise exception 'Betonni obyekt prorabi kiritadi';end if;
 if p_id is null then raise exception 'ID kerak';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_id::text,0));
 select * into v_old from public.concrete_pours where id=p_id;
 if found then
  if v_old.project_id=v_site and v_old.poured_on=p_date and v_old.block_label=v_block and v_old.floor_label=v_floor and v_old.part=v_part and v_old.volume=p_volume then return p_id;end if;
  raise exception 'Operation ID conflict';
 end if;
 if p_date is null or p_date>(now() at time zone 'Asia/Tashkent')::date then raise exception 'Kelajak sanani kiritib bo‘lmaydi';end if;
 if p_volume is null or p_volume::text='NaN' or p_volume<=0 or p_volume>100000 or p_volume<>round(p_volume,3) then raise exception 'Beton hajmini m³ da to‘g‘ri kiriting';end if;
 select block_count into v_total from public.projects where id=v_site;
 if not exists(select 1 from generate_series(0,least(coalesce(v_total,0),26)-1) g where chr(65+g)||' blok'=v_block) then raise exception 'Obyektda bunday blok yo‘q: %',v_block;end if;
 if v_part='' then raise exception 'Binoning qaysi qismi ekanini kiriting';end if;
 if length(v_part)>80 or length(v_floor)>40 or length(v_grade)>20 or length(coalesce(p_supplier,''))>160 or length(coalesce(p_truck,''))>120 or length(coalesce(p_note,''))>1000 then raise exception 'Matn juda uzun';end if;
 if p_brigadier is not null then
  select * into v_brig from public.members where id=p_brigadier and project_id=v_site and themelio_private.is_brigadier_position(position);
  if v_brig.id is null then raise exception 'Shu obyekt brigadirini tanlang';end if;
 end if;
 insert into public.concrete_pours(id,project_id,poured_on,block_label,floor_label,part,grade,volume,brigadier_id,brigadier_name,supplier,truck,note,created_by,created_by_name)
 values(p_id,v_site,p_date,v_block,v_floor,v_part,v_grade,p_volume,p_brigadier,coalesce(v_brig.name,''),trim(coalesce(p_supplier,'')),trim(coalesce(p_truck,'')),trim(coalesce(p_note,'')),v_who,coalesce((select name from public.members where id=v_who),''));
 return p_id;
end;
$$;

-- A priced record is locked: the accountant removes the price first.
create function public.cancel_concrete(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare v_row public.concrete_pours;
begin
 if themelio_private.staff_role() is distinct from 'foreman' then raise exception 'Betonni obyekt prorabi kiritadi';end if;
 select * into v_row from public.concrete_pours where id=p_id and project_id=themelio_private.my_project() for update;
 if v_row.id is null then raise exception 'Yozuv topilmadi';end if;
 if v_row.cancelled_at is not null then return;end if;
 if exists(select 1 from public.concrete_costs where pour_id=p_id) then raise exception 'Narx kiritilgan: avval hisobchi narxni olib tashlashi kerak';end if;
 update public.concrete_pours set cancelled_at=now(),cancelled_by=themelio_private.work_uid() where id=p_id;
end;
$$;

-- Total price of one record; null removes it.
create function public.set_concrete_price(p_pour uuid,p_total numeric) returns void language plpgsql security definer set search_path='' as $$
begin
 if themelio_private.staff_role() is distinct from 'accountant' then raise exception 'Narxni hisobchi kiritadi';end if;
 perform 1 from public.concrete_pours where id=p_pour and cancelled_at is null for update;
 if not found then raise exception 'Yozuv topilmadi';end if;
 if p_total is null then delete from public.concrete_costs where pour_id=p_pour;return;end if;
 if p_total::text='NaN' or p_total<=0 or p_total>100000000000 or p_total<>round(p_total,2) then raise exception 'Summani to‘g‘ri kiriting';end if;
 insert into public.concrete_costs(pour_id,total,updated_by) values(p_pour,p_total,themelio_private.work_uid())
 on conflict(pour_id) do update set total=excluded.total,updated_by=excluded.updated_by,updated_at=now();
end;
$$;
revoke all on function public.add_concrete(uuid,date,text,text,text,numeric,text,uuid,text,text,text),public.cancel_concrete(uuid),public.set_concrete_price(uuid,numeric) from public,anon;
grant execute on function public.add_concrete(uuid,date,text,text,text,numeric,text,uuid,text,text,text),public.cancel_concrete(uuid),public.set_concrete_price(uuid,numeric) to authenticated;

do $$
declare def text;patched text;
begin
 def:=pg_get_functiondef('public.admin_act(uuid,text,jsonb)'::regprocedure);
 patched:=replace(def,$q$ when 'allocation_labels' then$q$,$q$ when 'add_concrete' then 'public.add_concrete(uuid,date,text,text,text,numeric,text,uuid,text,text,text)'::regprocedure::oid
 when 'cancel_concrete' then 'public.cancel_concrete(uuid)'::regprocedure::oid
 when 'set_concrete_price' then 'public.set_concrete_price(uuid,numeric)'::regprocedure::oid
 when 'allocation_labels' then$q$);
 if patched=def then raise exception 'admin_act whitelist topilmadi. Hech qanday o‘zgarish kiritilmadi.';end if;
 execute patched;
end $$;
commit;
select 'Beton nazorati tayyor' as status;
