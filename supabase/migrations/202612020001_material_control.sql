-- Run once after 202611200001_staff_pay_tools_cashbook.sql.
-- Material control: work types, consumption norms per object (plan vs actual), structured usage
-- (work type, block, floor) and material requests: brigadier asks, foreman approves, warehouse issues.
begin;
do $$begin
 if to_regprocedure('public.save_cash_entry(uuid,text,numeric,date,text,text,uuid,text,text[])') is null or to_regprocedure('public.consume_material(uuid,uuid,numeric,text)') is null then
  raise exception 'Avval 202611200001_staff_pay_tools_cashbook.sql migratsiyasini bajaring. Hech qanday o‘zgarish kiritilmadi.';
 end if;
end $$;

create function themelio_private.is_engineer() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.members where id=themelio_private.work_uid() and app_role='employee' and status='active' and employment_status='employed' and lower(trim(position)) in ('muhandis','инженер'));
$$;
create function themelio_private.can_manage_norms(p_project uuid) returns boolean language sql stable security definer set search_path='' as $$
 select themelio_private.is_director() or (themelio_private.is_engineer() and p_project is not distinct from themelio_private.my_project() and p_project is not null);
$$;
-- Director and accountant see every object; foreman, warehouse and engineer only their own. Brigadiers never see norms.
create function themelio_private.can_view_materials(p_project uuid) returns boolean language sql stable security definer set search_path='' as $$
 select themelio_private.is_director() or coalesce(themelio_private.staff_role()='accountant',false)
  or (p_project is not distinct from themelio_private.my_project() and p_project is not null and (coalesce(themelio_private.staff_role() in ('foreman','warehouse'),false) or themelio_private.is_engineer()));
$$;
revoke all on function themelio_private.is_engineer(),themelio_private.can_manage_norms(uuid),themelio_private.can_view_materials(uuid) from public;
grant execute on function themelio_private.is_engineer(),themelio_private.can_manage_norms(uuid),themelio_private.can_view_materials(uuid) to authenticated;

create table public.work_types(id uuid primary key default gen_random_uuid(),name text not null check(length(trim(name)) between 1 and 80),archived boolean not null default false,created_at timestamptz not null default now());
create unique index work_types_name on public.work_types(lower(trim(name)));
insert into public.work_types(name) values('Poydevor'),('Beton quyish'),('G‘isht terish'),('Suvoq'),('Tom yopish'),('Elektr ishlari'),('Santexnika'),('Pardozlash'),('Boshqa');

create table public.material_norms(
 id uuid primary key default gen_random_uuid(),project_id uuid not null references public.projects(id),work_type_id uuid not null references public.work_types(id),item_id uuid not null references public.inventory_items(id),
 planned numeric(16,3) not null check(planned>0 and planned<10000000000000),updated_by uuid not null references public.members(id),created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 unique(project_id,work_type_id,item_id)
);
create table public.norm_changes(
 id uuid primary key default gen_random_uuid(),project_id uuid not null references public.projects(id),work_type_id uuid not null references public.work_types(id),item_id uuid not null references public.inventory_items(id),
 previous numeric(16,3),planned numeric(16,3) not null,changed_by uuid not null references public.members(id),created_at timestamptz not null default now()
);

create table public.material_requests(
 id uuid primary key,project_id uuid not null references public.projects(id),brigadier_id uuid not null references public.members(id),work_type_id uuid not null references public.work_types(id),
 block_label text not null default '' check(length(block_label)<=40),floor_label text not null default '' check(length(floor_label)<=40),needed_on date,note text not null default '' check(length(note)<=1000),
 status text not null default 'pending' check(status in ('pending','approved','rejected','issued','cancelled')),
 decided_by uuid references public.members(id),decided_at timestamptz,decision_note text not null default '' check(length(decision_note)<=1000),created_at timestamptz not null default now()
);
create index material_requests_project on public.material_requests(project_id,status);
create table public.material_request_lines(
 id uuid primary key default gen_random_uuid(),request_id uuid not null references public.material_requests(id),item_id uuid not null references public.inventory_items(id),
 requested numeric(16,3) not null check(requested>0 and requested<10000000000000),approved numeric(16,3) check(approved>=0 and approved<=requested),
 issued numeric(16,3) not null default 0 check(issued>=0 and issued<=coalesce(approved,0)),created_at timestamptz not null default now(),unique(request_id,item_id)
);

alter table public.inventory_movements
 add column work_type_id uuid references public.work_types(id),
 add column block_label text not null default '' check(length(block_label)<=40),
 add column floor_label text not null default '' check(length(floor_label)<=40),
 add column request_line_id uuid references public.material_request_lines(id);
create index inventory_work_type on public.inventory_movements(project_id,work_type_id) where work_type_id is not null;

-- A norm or request is written in the material's unit, so the unit must not change under it.
create function themelio_private.guard_material_unit() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.unit is distinct from old.unit and (exists(select 1 from public.material_norms where item_id=old.id) or exists(select 1 from public.material_request_lines where item_id=old.id)) then
  raise exception 'Bu material bo‘yicha norma yoki so‘rov bor: o‘lchov birligini o‘zgartirib bo‘lmaydi';
 end if;
 return new;
end;
$$;
create trigger material_unit_guard before update on public.inventory_items for each row execute function themelio_private.guard_material_unit();

create function public.save_work_type(p_id uuid,p_name text,p_archived boolean default false) returns uuid language plpgsql security definer set search_path='' as $$
declare v_result uuid;
begin
 if not (themelio_private.is_director() or themelio_private.is_engineer()) then raise exception 'Direktor yoki muhandis huquqi kerak';end if;
 if length(trim(coalesce(p_name,''))) not between 1 and 80 then raise exception 'Ish turi nomini kiriting';end if;
 begin
  if p_id is null then insert into public.work_types(name) values(trim(p_name)) returning id into v_result;
  else update public.work_types set name=trim(p_name),archived=coalesce(p_archived,false) where id=p_id returning id into v_result;
   if v_result is null then raise exception 'Ish turi topilmadi';end if;
  end if;
 exception when unique_violation then raise exception 'Bunday ish turi allaqachon bor';
 end;
 return v_result;
end;
$$;

-- All rows are saved or none. Quantity 0 removes a norm. Unknown work types and materials are created.
create function public.import_norms(p_project uuid,p_rows jsonb) returns integer language plpgsql security definer set search_path='' as $$
declare v_row record;v_work text;v_material text;v_unit text;v_quantity numeric;v_work_id uuid;v_item uuid;v_previous numeric;v_seen text[]:='{}';v_count integer:=0;
begin
 if not exists(select 1 from public.projects where id=p_project) then raise exception 'Obyekt topilmadi';end if;
 if not themelio_private.can_manage_norms(p_project) then raise exception 'Norma kiritish uchun direktor yoki obyekt muhandisi huquqi kerak';end if;
 if p_rows is null or jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows) not between 1 and 1000 then raise exception '1 dan 1000 tagacha norma qatori yuboring';end if;
 perform pg_advisory_xact_lock(hashtext('zulfon-norms:'||p_project::text));
 for v_row in select value,ordinality from jsonb_array_elements(p_rows) with ordinality loop
  v_work:=trim(coalesce(v_row.value->>'work_type',''));v_material:=trim(coalesce(v_row.value->>'material',''));v_unit:=trim(coalesce(v_row.value->>'unit',''));
  if length(v_work) not between 1 and 80 then raise exception '%-qator: ish turini kiriting',v_row.ordinality;end if;
  if length(v_material) not between 1 and 120 or length(v_unit) not between 1 and 30 then raise exception '%-qator: material va o‘lchov birligini kiriting',v_row.ordinality;end if;
  begin v_quantity:=(v_row.value->>'quantity')::numeric;exception when others then v_quantity:=null;end;
  if v_quantity is null or v_quantity<0 or v_quantity>=10000000000000 or v_quantity<>round(v_quantity,3) then raise exception '%-qator: miqdor noto‘g‘ri',v_row.ordinality;end if;
  select id into v_work_id from public.work_types where lower(trim(name))=lower(v_work);
  if v_work_id is null then insert into public.work_types(name) values(v_work) returning id into v_work_id;
  elsif v_quantity>0 then update public.work_types set archived=false where id=v_work_id and archived;end if;
  select id into v_item from public.inventory_items where project_id=p_project and lower(trim(name))=lower(v_material) and lower(trim(unit))=lower(v_unit) order by archived,created_at limit 1;
  if v_item is null then
   if v_quantity=0 then raise exception '%-qator: o‘chiriladigan norma topilmadi',v_row.ordinality;end if;
   insert into public.inventory_items(project_id,name,unit) values(p_project,v_material,v_unit) returning id into v_item;
  end if;
  if (v_work_id::text||v_item::text)=any(v_seen) then raise exception '%-qator: shu ish turi va material takrorlangan',v_row.ordinality;end if;
  v_seen:=v_seen||(v_work_id::text||v_item::text);
  v_previous:=null;
  select planned into v_previous from public.material_norms where project_id=p_project and work_type_id=v_work_id and item_id=v_item;
  if v_quantity=0 then delete from public.material_norms where project_id=p_project and work_type_id=v_work_id and item_id=v_item;
  else
   insert into public.material_norms(project_id,work_type_id,item_id,planned,updated_by) values(p_project,v_work_id,v_item,v_quantity,themelio_private.work_uid())
    on conflict(project_id,work_type_id,item_id) do update set planned=excluded.planned,updated_by=excluded.updated_by,updated_at=now();
  end if;
  if coalesce(v_previous,0)<>v_quantity then insert into public.norm_changes(project_id,work_type_id,item_id,previous,planned,changed_by) values(p_project,v_work_id,v_item,v_previous,v_quantity,themelio_private.work_uid());end if;
  v_count:=v_count+1;
 end loop;
 return v_count;
end;
$$;

-- Usage with its place and work type; balances, locking and retries stay in consume_material.
create function public.consume_material_detailed(p_id uuid,p_item uuid,p_quantity numeric,p_work_type uuid,p_block text default '',p_floor text default '',p_note text default '') returns uuid language plpgsql security definer set search_path='' as $$
declare v_work text;v_block text:=trim(coalesce(p_block,''));v_floor text:=trim(coalesce(p_floor,''));v_note text;
begin
 select name into v_work from public.work_types where id=p_work_type and not archived;
 if v_work is null then raise exception 'Ish turini tanlang';end if;
 if length(v_block)>40 or length(v_floor)>40 then raise exception 'Blok yoki qavat nomi juda uzun';end if;
 if exists(select 1 from public.inventory_movements where operation_id=p_id and work_type_id is not null and (work_type_id<>p_work_type or block_label<>v_block or floor_label<>v_floor)) then raise exception 'Operation ID conflict';end if;
 v_note:=coalesce(nullif(trim(coalesce(p_note,'')),''),concat_ws(' · ',v_work,nullif(v_block,''),nullif(v_floor,'')));
 perform public.consume_material(p_id,p_item,p_quantity,v_note);
 update public.inventory_movements set work_type_id=p_work_type,block_label=v_block,floor_label=v_floor where operation_id=p_id;
 return p_id;
end;
$$;
-- Older free-text usage can be filed under a work type. A brigadier may only fill an empty one.
create function public.classify_usage(p_operation uuid,p_work_type uuid,p_block text default '',p_floor text default '') returns uuid language plpgsql security definer set search_path='' as $$
declare v_use public.inventory_movements;v_block text:=trim(coalesce(p_block,''));v_floor text:=trim(coalesce(p_floor,''));v_role text:=coalesce(themelio_private.staff_role(),'');
begin
 select * into v_use from public.inventory_movements where operation_id=p_operation and kind='usage' limit 1;
 if not found then raise exception 'Sarf yozuvi topilmadi';end if;
 if not (themelio_private.can_manage_norms(v_use.project_id) or (v_role='foreman' and v_use.project_id=themelio_private.my_project()) or (v_role='brigadier' and v_use.brigadier_id=themelio_private.work_uid() and v_use.work_type_id is null)) then raise exception 'Bu yozuvni o‘zgartirishga ruxsat yo‘q';end if;
 if not exists(select 1 from public.work_types where id=p_work_type and not archived) then raise exception 'Ish turini tanlang';end if;
 if length(v_block)>40 or length(v_floor)>40 then raise exception 'Blok yoki qavat nomi juda uzun';end if;
 update public.inventory_movements set work_type_id=p_work_type,block_label=v_block,floor_label=v_floor where operation_id=p_operation and kind='usage';
 return p_operation;
end;
$$;

create function public.create_request(p_id uuid,p_work_type uuid,p_block text,p_floor text,p_needed date,p_note text,p_lines jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare v_site uuid:=themelio_private.my_project();v_who uuid:=themelio_private.work_uid();v_existing public.material_requests;v_line record;v_item uuid;v_quantity numeric;v_seen uuid[]:='{}';
begin
 if themelio_private.staff_role() is distinct from 'brigadier' or v_site is null then raise exception 'Brigadir va biriktirilgan obyekt talab qilinadi';end if;
 if p_id is null or p_lines is null or jsonb_typeof(p_lines)<>'array' or jsonb_array_length(p_lines) not between 1 and 20 then raise exception '1 dan 20 tagacha material tanlang';end if;
 select * into v_existing from public.material_requests where id=p_id;
 if found then
  if v_existing.brigadier_id=v_who and v_existing.work_type_id=p_work_type and (select count(*) from public.material_request_lines where request_id=p_id)=jsonb_array_length(p_lines)
   and not exists(select 1 from jsonb_array_elements(p_lines) e where not exists(select 1 from public.material_request_lines l where l.request_id=p_id and l.item_id=(e->>'item_id')::uuid and l.requested=(e->>'quantity')::numeric)) then return p_id;end if;
  raise exception 'Operation ID conflict';
 end if;
 if not exists(select 1 from public.work_types where id=p_work_type and not archived) then raise exception 'Ish turini tanlang';end if;
 if length(coalesce(p_block,''))>40 or length(coalesce(p_floor,''))>40 or length(coalesce(p_note,''))>1000 then raise exception 'Matn juda uzun';end if;
 if p_needed is not null and p_needed<themelio_private.today() then raise exception 'Kerak bo‘ladigan sana o‘tib ketgan';end if;
 insert into public.material_requests(id,project_id,brigadier_id,work_type_id,block_label,floor_label,needed_on,note) values(p_id,v_site,v_who,p_work_type,trim(coalesce(p_block,'')),trim(coalesce(p_floor,'')),p_needed,trim(coalesce(p_note,'')));
 for v_line in select value from jsonb_array_elements(p_lines) loop
  v_item:=(v_line.value->>'item_id')::uuid;v_quantity:=(v_line.value->>'quantity')::numeric;
  if v_quantity is null or v_quantity<=0 or v_quantity>=10000000000000 or v_quantity<>round(v_quantity,3) then raise exception 'Miqdor noto‘g‘ri';end if;
  if not exists(select 1 from public.inventory_items where id=v_item and project_id=v_site and not archived) then raise exception 'Material topilmadi';end if;
  if v_item=any(v_seen) then raise exception 'Bir material ikki marta tanlangan';end if;
  v_seen:=v_seen||v_item;
  insert into public.material_request_lines(request_id,item_id,requested) values(p_id,v_item,v_quantity);
 end loop;
 return p_id;
end;
$$;
create function public.decide_request(p_id uuid,p_approve boolean,p_lines jsonb default null,p_note text default '') returns uuid language plpgsql security definer set search_path='' as $$
declare v_request public.material_requests;v_line public.material_request_lines;v_amount numeric;v_total numeric:=0;v_target text:=case when p_approve then 'approved' else 'rejected' end;
begin
 if p_approve is null then raise exception 'Qarorni tanlang';end if;
 select * into v_request from public.material_requests where id=p_id for update;
 if not found or not (themelio_private.is_director() or (coalesce(themelio_private.staff_role()='foreman',false) and v_request.project_id=themelio_private.my_project())) then raise exception 'So‘rov topilmadi yoki prorab huquqi kerak';end if;
 if v_request.status=v_target and v_request.decided_by=themelio_private.work_uid() then return p_id;end if;
 if v_request.status<>'pending' then raise exception 'So‘rov allaqachon ko‘rib chiqilgan';end if;
 if length(coalesce(p_note,''))>1000 then raise exception 'Matn juda uzun';end if;
 if p_approve then
  for v_line in select * from public.material_request_lines where request_id=p_id loop
   v_amount:=coalesce((p_lines->>v_line.id::text)::numeric,v_line.requested);
   if v_amount<0 or v_amount>v_line.requested or v_amount<>round(v_amount,3) then raise exception 'Tasdiqlanadigan miqdor so‘ralganidan oshmasligi kerak';end if;
   update public.material_request_lines set approved=v_amount where id=v_line.id;v_total:=v_total+v_amount;
  end loop;
  if v_total=0 then raise exception 'Hech bo‘lmasa bitta material miqdorini tasdiqlang yoki so‘rovni rad eting';end if;
 elsif length(trim(coalesce(p_note,'')))=0 then raise exception 'Rad etish sababini yozing';
 end if;
 update public.material_requests set status=v_target,decided_by=themelio_private.work_uid(),decided_at=now(),decision_note=trim(coalesce(p_note,'')) where id=p_id;
 return p_id;
end;
$$;
create function public.issue_request_line(p_id uuid,p_line uuid,p_quantity numeric) returns uuid language plpgsql security definer set search_path='' as $$
declare v_site uuid:=themelio_private.my_project();v_line public.material_request_lines;v_request public.material_requests;v_existing public.inventory_movements;v_note text;
begin
 if themelio_private.staff_role() is distinct from 'warehouse' or v_site is null then raise exception 'Omborchi va biriktirilgan obyekt talab qilinadi';end if;
 if p_id is null or p_quantity is null or p_quantity<=0 or p_quantity>=10000000000000 or p_quantity<>round(p_quantity,3) then raise exception 'Miqdor noto‘g‘ri';end if;
 select * into v_line from public.material_request_lines where id=p_line;
 if not found then raise exception 'So‘rov topilmadi';end if;
 -- Lock the request first: two clicks cannot issue more than approved.
 select * into v_request from public.material_requests where id=v_line.request_id and project_id=v_site for update;
 if not found then raise exception 'So‘rov topilmadi';end if;
 select * into v_existing from public.inventory_movements where id=p_id;
 if found then
  if v_existing.request_line_id=p_line and v_existing.quantity=p_quantity then return p_id;end if;
  raise exception 'Operation ID conflict';
 end if;
 select * into v_line from public.material_request_lines where id=p_line;
 if v_request.status<>'approved' then raise exception 'Faqat tasdiqlangan so‘rov bo‘yicha berish mumkin';end if;
 if p_quantity>coalesce(v_line.approved,0)-v_line.issued then raise exception 'Tasdiqlangan qoldiqdan ko‘p berib bo‘lmaydi. Qolgan: %',coalesce(v_line.approved,0)-v_line.issued;end if;
 select left('So‘rov bo‘yicha: '||concat_ws(' · ',w.name,nullif(v_request.block_label,''),nullif(v_request.floor_label,'')),1000) into v_note from public.work_types w where w.id=v_request.work_type_id;
 perform public.move_inventory(p_id,v_line.item_id,'issue',p_quantity,v_request.brigadier_id,null,v_note);
 update public.inventory_movements set request_line_id=p_line,work_type_id=v_request.work_type_id,block_label=v_request.block_label,floor_label=v_request.floor_label where id=p_id;
 update public.material_request_lines set issued=issued+p_quantity where id=p_line;
 if not exists(select 1 from public.material_request_lines where request_id=v_request.id and issued<coalesce(approved,0)) then update public.material_requests set status='issued' where id=v_request.id;end if;
 return p_id;
end;
$$;
create function public.close_request(p_id uuid,p_note text) returns uuid language plpgsql security definer set search_path='' as $$
begin
 if themelio_private.staff_role() is distinct from 'warehouse' then raise exception 'Omborchi huquqi kerak';end if;
 if length(trim(coalesce(p_note,''))) not between 1 and 500 then raise exception 'Yopish sababini yozing';end if;
 update public.material_requests set status='issued',decision_note=left(concat_ws(' · ',nullif(decision_note,''),'Yopildi: '||trim(p_note)),1000) where id=p_id and project_id=themelio_private.my_project() and status='approved';
 if not found then raise exception 'Tasdiqlangan so‘rov topilmadi';end if;
 return p_id;
end;
$$;
create function public.cancel_request(p_id uuid) returns uuid language plpgsql security definer set search_path='' as $$
begin
 if themelio_private.staff_role() is distinct from 'brigadier' then raise exception 'Brigadir huquqi kerak';end if;
 update public.material_requests set status='cancelled' where id=p_id and brigadier_id=themelio_private.work_uid() and status in ('pending','cancelled');
 if not found then raise exception 'Faqat kutilayotgan so‘rovni bekor qilish mumkin';end if;
 return p_id;
end;
$$;

-- Plan vs actual per object, work type and material, for the cabinets and notifications.
create function public.norm_status() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('project_id',n.project_id,'work_type_id',n.work_type_id,'item_id',n.item_id,'planned',n.planned,
  'used',coalesce((select sum(m.quantity) from public.inventory_movements m where m.project_id=n.project_id and m.work_type_id=n.work_type_id and m.item_id=n.item_id and m.kind='usage'),0),
  'issued',coalesce((select sum(case m.kind when 'issue' then m.quantity else -m.quantity end) from public.inventory_movements m left join public.inventory_movements r on r.id=m.reference_id where m.project_id=n.project_id and m.item_id=n.item_id and ((m.kind='issue' and m.work_type_id=n.work_type_id) or (m.kind='return' and r.work_type_id=n.work_type_id))),0))),'[]'::jsonb)
 from public.material_norms n where themelio_private.can_view_materials(n.project_id);
$$;
-- Material names without stock figures, so brigadiers can ask for material.
create function public.material_catalogue() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'project_id',i.project_id,'name',i.name,'unit',i.unit) order by i.name),'[]'::jsonb)
 from public.inventory_items i where themelio_private.is_active() and i.project_id=themelio_private.my_project() and not i.archived;
$$;
-- One read-only source for the material control screen. Prices are included only for director and accountant.
create function public.consumption_data(p_project uuid default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_all boolean:=themelio_private.is_director() or coalesce(themelio_private.staff_role()='accountant',false);v_project uuid:=p_project;
begin
 if not v_all then
  v_project:=themelio_private.my_project();
  if v_project is null or not themelio_private.can_view_materials(v_project) or (p_project is not null and p_project<>v_project) then raise exception 'Material nazoratini ko‘rishga ruxsat yo‘q';end if;
 end if;
 return jsonb_build_object(
  'projects',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'block_count',p.block_count,'floor_count',p.floor_count) order by p.name) from public.projects p where v_project is null or p.id=v_project),'[]'::jsonb),
  'items',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'project_id',i.project_id,'name',i.name,'unit',i.unit,'archived',i.archived) order by i.name) from public.inventory_items i where v_project is null or i.project_id=v_project),'[]'::jsonb),
  'work_types',coalesce((select jsonb_agg(jsonb_build_object('id',w.id,'name',w.name,'archived',w.archived) order by w.name) from public.work_types w),'[]'::jsonb),
  'norms',coalesce((select jsonb_agg(jsonb_build_object('id',n.id,'project_id',n.project_id,'work_type_id',n.work_type_id,'item_id',n.item_id,'planned',n.planned)) from public.material_norms n where v_project is null or n.project_id=v_project),'[]'::jsonb),
  'changes',coalesce((select jsonb_agg(to_jsonb(c)) from (select h.project_id,h.work_type_id,h.item_id,h.previous,h.planned,h.created_at,m.name as changed_by from public.norm_changes h join public.members m on m.id=h.changed_by where v_project is null or h.project_id=v_project order by h.created_at desc limit 100) c),'[]'::jsonb),
  'movements',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'project_id',m.project_id,'item_id',m.item_id,'kind',m.kind,'quantity',m.quantity,'brigadier_id',m.brigadier_id,'reference_id',m.reference_id,'operation_id',m.operation_id,'work_type_id',m.work_type_id,'block_label',m.block_label,'floor_label',m.floor_label,'note',m.note,'created_at',m.created_at) order by m.created_at) from public.inventory_movements m where v_project is null or m.project_id=v_project),'[]'::jsonb),
  'people',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'name',e.name)) from public.members e where e.app_role='employee' and (v_project is null or e.project_id=v_project or exists(select 1 from public.inventory_movements m where m.brigadier_id=e.id and m.project_id=v_project))),'[]'::jsonb),
  'costs',case when v_all then coalesce((select jsonb_agg(jsonb_build_object('receipt_id',c.receipt_id,'total',c.total)) from public.receipt_costs c join public.inventory_movements m on m.id=c.receipt_id where v_project is null or m.project_id=v_project),'[]'::jsonb) else '[]'::jsonb end,
  'money',v_all
 );
end;
$$;

alter table public.work_types enable row level security;alter table public.material_norms enable row level security;alter table public.norm_changes enable row level security;
alter table public.material_requests enable row level security;alter table public.material_request_lines enable row level security;
create policy work_types_read on public.work_types for select to authenticated using(themelio_private.is_active() or themelio_private.is_director());
create policy norms_read on public.material_norms for select to authenticated using(themelio_private.can_view_materials(project_id));
create policy norm_changes_read on public.norm_changes for select to authenticated using(themelio_private.can_view_materials(project_id));
create policy requests_read on public.material_requests for select to authenticated using(themelio_private.can_view_materials(project_id) or (coalesce(themelio_private.staff_role()='brigadier',false) and brigadier_id=auth.uid()));
create policy request_lines_read on public.material_request_lines for select to authenticated using(exists(select 1 from public.material_requests r where r.id=request_id));
revoke all on public.work_types,public.material_norms,public.norm_changes,public.material_requests,public.material_request_lines from public,anon,authenticated;
grant select on public.work_types,public.material_norms,public.norm_changes,public.material_requests,public.material_request_lines to authenticated;
grant all on public.work_types,public.material_norms,public.norm_changes,public.material_requests,public.material_request_lines to service_role;
revoke all on function public.save_work_type(uuid,text,boolean),public.import_norms(uuid,jsonb),public.consume_material_detailed(uuid,uuid,numeric,uuid,text,text,text),public.classify_usage(uuid,uuid,text,text),public.create_request(uuid,uuid,text,text,date,text,jsonb),public.decide_request(uuid,boolean,jsonb,text),public.issue_request_line(uuid,uuid,numeric),public.close_request(uuid,text),public.cancel_request(uuid),public.norm_status(),public.material_catalogue(),public.consumption_data(uuid) from public,anon;
grant execute on function public.save_work_type(uuid,text,boolean),public.import_norms(uuid,jsonb),public.consume_material_detailed(uuid,uuid,numeric,uuid,text,text,text),public.classify_usage(uuid,uuid,text,text),public.create_request(uuid,uuid,text,text,date,text,jsonb),public.decide_request(uuid,boolean,jsonb,text),public.issue_request_line(uuid,uuid,numeric),public.close_request(uuid,text),public.cancel_request(uuid),public.norm_status(),public.material_catalogue(),public.consumption_data(uuid) to authenticated;

-- Owner admin may use the new operations on behalf of an account; read-only ones are not audited.
do $$
declare def text;patched text;
begin
 def:=pg_get_functiondef('public.admin_act(uuid,text,jsonb)'::regprocedure);
 patched:=replace(def,$q$ when 'allocation_labels' then$q$,$q$ when 'save_work_type' then 'public.save_work_type(uuid,text,boolean)'::regprocedure::oid
 when 'import_norms' then 'public.import_norms(uuid,jsonb)'::regprocedure::oid
 when 'consume_material_detailed' then 'public.consume_material_detailed(uuid,uuid,numeric,uuid,text,text,text)'::regprocedure::oid
 when 'classify_usage' then 'public.classify_usage(uuid,uuid,text,text)'::regprocedure::oid
 when 'create_request' then 'public.create_request(uuid,uuid,text,text,date,text,jsonb)'::regprocedure::oid
 when 'decide_request' then 'public.decide_request(uuid,boolean,jsonb,text)'::regprocedure::oid
 when 'issue_request_line' then 'public.issue_request_line(uuid,uuid,numeric)'::regprocedure::oid
 when 'close_request' then 'public.close_request(uuid,text)'::regprocedure::oid
 when 'cancel_request' then 'public.cancel_request(uuid)'::regprocedure::oid
 when 'norm_status' then 'public.norm_status()'::regprocedure::oid
 when 'material_catalogue' then 'public.material_catalogue()'::regprocedure::oid
 when 'consumption_data' then 'public.consumption_data(uuid)'::regprocedure::oid
 when 'allocation_labels' then$q$);
 if patched=def then raise exception 'admin_act whitelist topilmadi. Hech qanday o‘zgarish kiritilmadi.';end if;
 def:=patched;
 patched:=replace(def,$q$'receipt_ledger','finance_data') then$q$,$q$'receipt_ledger','finance_data','consumption_data','norm_status','material_catalogue') then$q$);
 if patched=def then raise exception 'admin_act audit ro‘yxati topilmadi. Hech qanday o‘zgarish kiritilmadi.';end if;
 execute patched;
end $$;
commit;
select 'Material nazorati tayyor' as status;
