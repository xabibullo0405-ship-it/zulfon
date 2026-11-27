-- Run once after 202611010001_customer_cabinets.sql.
-- Adds: minimum stock levels, block/floor/section labels for project drawings and a
-- read-only finance data function for the director and accountant.
begin;
do $$begin
 if to_regprocedure('public.admin_act(uuid,text,jsonb)') is null or to_regprocedure('public.consume_material(uuid,uuid,numeric,text)') is null or to_regclass('public.customer_accounts') is null then
  raise exception 'Avval 202611010001_customer_cabinets.sql gacha bo‘lgan migratsiyalarni bajaring. Hech qanday o‘zgarish kiritilmadi.';
 end if;
end $$;

-- 1. Minimum stock level per material (0 = no alert).
alter table public.inventory_items add column min_quantity numeric(16,3) not null default 0 check(min_quantity>=0 and min_quantity<10000000000000);
create function public.set_min_quantity(p_item uuid,p_min numeric) returns uuid language plpgsql security definer set search_path='' as $$
begin
 if themelio_private.staff_role() is distinct from 'warehouse' or themelio_private.my_project() is null then raise exception 'Omborchi va biriktirilgan obyekt talab qilinadi';end if;
 if p_min is null or p_min<0 or p_min>=10000000000000 or p_min<>round(p_min,3) then raise exception 'Minimal qoldiq noto‘g‘ri';end if;
 update public.inventory_items set min_quantity=p_min where id=p_item and project_id=themelio_private.my_project();
 if not found then raise exception 'Material topilmadi';end if;
 return p_item;
end;
$$;

-- 2. Drawings can be filed by block, floor and section. Everyone assigned to the project already
-- reads them through RLS (site_doc_read / file_allowed); only the director manages them.
alter table public.project_documents
 add column block_label text not null default '' check(length(block_label)<=40),
 add column floor_label text not null default '' check(length(floor_label)<=40),
 add column section text not null default 'Boshqa' check(section in ('Arxitektura','Konstruksiya','Elektr','Suv va kanalizatsiya','Isitish va shamollatish','Boshqa'));
create function public.add_project_document(p_project uuid,p_name text,p_path text,p_block text,p_floor text,p_section text) returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 if not themelio_private.is_director() then raise exception 'Director access required';end if;
 if length(trim(coalesce(p_name,''))) not between 1 and 200 then raise exception 'Hujjat nomini kiriting';end if;
 if split_part(p_path,'/',1)<>themelio_private.work_uid()::text or split_part(p_path,'/',2)<>p_project::text then raise exception 'Invalid document path';end if;
 if not exists(select 1 from storage.objects where bucket_id='project-documents' and name=p_path and metadata->>'mimetype'='application/pdf' and (metadata->>'size')::bigint between 1 and 10485760) then raise exception 'PDF hujjat topilmadi';end if;
 insert into public.project_documents(project_id,name,path,created_by,block_label,floor_label,section)
 values(p_project,trim(p_name),p_path,themelio_private.work_uid(),left(trim(coalesce(p_block,'')),40),left(trim(coalesce(p_floor,'')),40),coalesce(nullif(trim(p_section),''),'Boshqa'))
 on conflict(path) do update set name=excluded.name,block_label=excluded.block_label,floor_label=excluded.floor_label,section=excluded.section returning id into result;
 return result;
end;
$$;
create function public.update_project_document(p_id uuid,p_name text,p_block text,p_floor text,p_section text) returns uuid language plpgsql security definer set search_path='' as $$
begin
 if not themelio_private.is_director() then raise exception 'Director access required';end if;
 if length(trim(coalesce(p_name,''))) not between 1 and 200 then raise exception 'Hujjat nomini kiriting';end if;
 update public.project_documents set name=trim(p_name),block_label=left(trim(coalesce(p_block,'')),40),floor_label=left(trim(coalesce(p_floor,'')),40),section=coalesce(nullif(trim(p_section),''),'Boshqa') where id=p_id;
 if not found then raise exception 'Hujjat topilmadi';end if;
 return p_id;
end;
$$;

-- 3. One read-only source for monthly finance reports. Table RLS stays strict (payroll and costs
-- are accountant-only); the director gets the same figures through this audited function only.
create function public.finance_data(p_project uuid default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if themelio_private.staff_role() not in ('accountant','director') then raise exception 'Hisobchi yoki direktor huquqi kerak';end if;
 return jsonb_build_object(
  'projects',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name) order by p.name) from public.projects p),'[]'::jsonb),
  'items',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'project_id',i.project_id,'name',i.name,'unit',i.unit,'quantity',i.quantity,'min_quantity',i.min_quantity)) from public.inventory_items i where p_project is null or i.project_id=p_project),'[]'::jsonb),
  'movements',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'project_id',m.project_id,'item_id',m.item_id,'kind',m.kind,'quantity',m.quantity,'brigadier_id',m.brigadier_id,'reference_id',m.reference_id,'operation_id',m.operation_id,'note',m.note,'created_at',m.created_at) order by m.created_at) from public.inventory_movements m where p_project is null or m.project_id=p_project),'[]'::jsonb),
  'costs',coalesce((select jsonb_agg(jsonb_build_object('receipt_id',c.receipt_id,'total',c.total,'paid',c.paid,'supplier',c.supplier,'document_ref',c.document_ref)) from public.receipt_costs c join public.inventory_movements m on m.id=c.receipt_id where p_project is null or m.project_id=p_project),'[]'::jsonb),
  'sales',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'project_id',s.project_id,'unit_label',s.unit_label,'buyer_name',s.buyer_name,'price',s.price,'paid',s.paid,'sold_on',s.sold_on) order by s.sold_on) from public.sales s where p_project is null or s.project_id=p_project),'[]'::jsonb),
  'payroll',coalesce((select jsonb_agg(jsonb_build_object('employee_id',y.employee_id,'month',y.month,'amount',y.amount,'paid',y.paid,'note',y.note)) from public.payroll y join public.members e on e.id=y.employee_id where p_project is null or e.project_id=p_project),'[]'::jsonb),
  'people',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'name',e.name,'position',e.position,'project_id',e.project_id)) from public.members e where e.app_role='employee'),'[]'::jsonb)
 );
end;
$$;

revoke all on function public.set_min_quantity(uuid,numeric),public.add_project_document(uuid,text,text,text,text,text),public.update_project_document(uuid,text,text,text,text),public.finance_data(uuid) from public,anon;
grant execute on function public.set_min_quantity(uuid,numeric),public.add_project_document(uuid,text,text,text,text,text),public.update_project_document(uuid,text,text,text,text),public.finance_data(uuid) to authenticated;

-- 4. Let the owner admin use the new operations on behalf of an account (audited, whitelisted).
-- The current definition is patched instead of copied so earlier whitelist entries stay intact.
do $$
declare def text;patched text;
begin
 def:=pg_get_functiondef('public.admin_act(uuid,text,jsonb)'::regprocedure);
 patched:=replace(def,$q$ when 'allocation_labels' then$q$,$q$ when 'set_min_quantity' then 'public.set_min_quantity(uuid,numeric)'::regprocedure::oid
 when 'add_project_document' then 'public.add_project_document(uuid,text,text,text,text,text)'::regprocedure::oid
 when 'update_project_document' then 'public.update_project_document(uuid,text,text,text,text)'::regprocedure::oid
 when 'finance_data' then 'public.finance_data(uuid)'::regprocedure::oid
 when 'allocation_labels' then$q$);
 if patched=def then raise exception 'admin_act whitelist topilmadi. Hech qanday o‘zgarish kiritilmadi.';end if;
 def:=patched;
 patched:=replace(def,$q$'receipt_ledger') then$q$,$q$'receipt_ledger','finance_data') then$q$);
 if patched=def then raise exception 'admin_act audit ro‘yxati topilmadi. Hech qanday o‘zgarish kiritilmadi.';end if;
 execute patched;
end $$;
commit;
select 'Ko‘rsatkichlar, hujjatlar va moliya tayyor' as status;
