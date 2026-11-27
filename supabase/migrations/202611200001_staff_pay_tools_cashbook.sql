-- Run once after 202611100001_dashboard_documents_finance.sql.
-- Adds: warehouse-entered receipt prices, standing salaries with raises and advances,
-- per-floor pay for brigadiers, borrowed tools, and an accountant income/expense book with files.
begin;
do $$begin
 if to_regprocedure('public.finance_data(uuid)') is null or to_regprocedure('public.admin_act(uuid,text,jsonb)') is null then
  raise exception 'Avval 202611100001_dashboard_documents_finance.sql migratsiyasini bajaring. Hech qanday o‘zgarish kiritilmadi.';
 end if;
end $$;

create function themelio_private.is_brigadier_position(p text) returns boolean language sql immutable set search_path='' as $$
 select lower(trim(coalesce(p,''))) in ('brigadir','brigadar','brigada boshlig‘i','brigada boshlig''i','бригадир');
$$;
create function themelio_private.today() returns date language sql stable set search_path='' as $$
 select (now() at time zone 'Asia/Tashkent')::date;
$$;

-- 1. Warehouse enters the price when material arrives; the accountant sees it and records payments.
create policy costs_warehouse_read on public.receipt_costs for select to authenticated using(
 themelio_private.staff_role()='warehouse' and exists(select 1 from public.inventory_movements m where m.id=receipt_id and m.project_id=themelio_private.my_project()));
create function public.set_receipt_price(p_receipt uuid,p_total numeric,p_supplier text default '',p_document text default '') returns uuid language plpgsql security definer set search_path='' as $$
declare site uuid:=themelio_private.my_project();cost public.receipt_costs;
begin
 if themelio_private.staff_role() is distinct from 'warehouse' or site is null then raise exception 'Omborchi va biriktirilgan obyekt talab qilinadi';end if;
 if not exists(select 1 from public.inventory_movements where id=p_receipt and kind='receipt' and project_id=site) then raise exception 'Kirim topilmadi';end if;
 if p_total is null or p_total<=0 or p_total>=100000000000000 or p_total<>round(p_total,2) then raise exception 'Narx noto‘g‘ri';end if;
 if length(coalesce(p_supplier,''))>160 or length(coalesce(p_document,''))>120 then raise exception 'Yetkazib beruvchi yoki hujjat raqami juda uzun';end if;
 select * into cost from public.receipt_costs where receipt_id=p_receipt for update;
 if found then
  if p_total<cost.paid then raise exception 'Narx to‘langan summadan kam bo‘lishi mumkin emas';end if;
  update public.receipt_costs set total=p_total,supplier=case when trim(coalesce(p_supplier,''))<>'' then trim(p_supplier) else supplier end,document_ref=case when trim(coalesce(p_document,''))<>'' then trim(p_document) else document_ref end,updated_by=themelio_private.work_uid(),updated_at=now() where receipt_id=p_receipt;
 else
  insert into public.receipt_costs(receipt_id,total,paid,supplier,document_ref,updated_by) values(p_receipt,p_total,0,trim(coalesce(p_supplier,'')),trim(coalesce(p_document,'')),themelio_private.work_uid());
 end if;
 return p_receipt;
end;
$$;

-- 2. Standing salaries: set once, raise later (history kept), advances/payments reduce the balance.
create table public.salary_rates(employee_id uuid primary key references public.members(id),amount numeric(16,2) not null check(amount>=0 and amount<100000000000000),updated_by uuid not null references public.members(id),updated_at timestamptz not null default now());
create table public.salary_history(id uuid primary key default gen_random_uuid(),employee_id uuid not null references public.members(id),amount numeric(16,2) not null,previous numeric(16,2),effective_month date not null check(extract(day from effective_month)=1),note text not null default '' check(length(note)<=1000),created_by uuid not null references public.members(id),created_at timestamptz not null default now());
create table public.payroll_entries(id uuid primary key,employee_id uuid not null references public.members(id),month date not null check(extract(day from month)=1),kind text not null check(kind in ('advance','payment')),amount numeric(16,2) not null check(amount>0 and amount<100000000000000),note text not null default '' check(length(note)<=1000),created_by uuid not null references public.members(id),created_at timestamptz not null default now());
create index salary_history_employee on public.salary_history(employee_id,effective_month);
create index payroll_entries_employee on public.payroll_entries(employee_id,month);
create function public.set_salary(p_employee uuid,p_amount numeric,p_from date default null,p_note text default '') returns uuid language plpgsql security definer set search_path='' as $$
declare from_month date:=coalesce(p_from,date_trunc('month',themelio_private.today())::date);emp public.members;previous numeric;
begin
 if themelio_private.staff_role() is distinct from 'accountant' then raise exception 'Hisobchi huquqi kerak';end if;
 select * into emp from public.members where id=p_employee and app_role='employee' and status='active' and employment_status='employed';
 if not found then raise exception 'Faol xodimni tanlang';end if;
 if themelio_private.is_brigadier_position(emp.position) then raise exception 'Brigadirlar oylik olmaydi. Qavat narxini belgilang.';end if;
 if p_amount is null or p_amount<0 or p_amount>=100000000000000 or p_amount<>round(p_amount,2) then raise exception 'Oylik miqdori noto‘g‘ri';end if;
 if extract(day from from_month)<>1 then raise exception 'Oyning birinchi kunini tanlang';end if;
 if length(coalesce(p_note,''))>1000 then raise exception 'Izoh juda uzun';end if;
 if exists(select 1 from public.payroll where employee_id=p_employee and month>=from_month and paid>p_amount) then raise exception 'To‘langan summa yangi oylikdan oshib ketadi';end if;
 select amount into previous from public.salary_rates where employee_id=p_employee for update;
 insert into public.salary_rates(employee_id,amount,updated_by) values(p_employee,p_amount,themelio_private.work_uid())
  on conflict(employee_id) do update set amount=excluded.amount,updated_by=excluded.updated_by,updated_at=now();
 insert into public.salary_history(employee_id,amount,previous,effective_month,note,created_by) values(p_employee,p_amount,previous,from_month,trim(coalesce(p_note,'')),themelio_private.work_uid());
 update public.payroll set amount=p_amount,updated_by=themelio_private.work_uid(),updated_at=now() where employee_id=p_employee and month>=from_month;
 return p_employee;
end;
$$;
create function public.pay_salary(p_id uuid,p_employee uuid,p_month date,p_kind text,p_amount numeric,p_note text default '') returns uuid language plpgsql security definer set search_path='' as $$
declare emp public.members;pr public.payroll;existing public.payroll_entries;base numeric;
begin
 if themelio_private.staff_role() is distinct from 'accountant' then raise exception 'Hisobchi huquqi kerak';end if;
 if p_id is null or p_kind is null or p_kind not in ('advance','payment') then raise exception 'To‘lov turi noto‘g‘ri';end if;
 if p_month is null or extract(day from p_month)<>1 then raise exception 'Oyni tanlang';end if;
 if p_amount is null or p_amount<=0 or p_amount>=100000000000000 or p_amount<>round(p_amount,2) then raise exception 'To‘lov miqdori noto‘g‘ri';end if;
 if length(coalesce(p_note,''))>1000 then raise exception 'Izoh juda uzun';end if;
 select * into existing from public.payroll_entries where id=p_id;
 if found then
  if existing.employee_id=p_employee and existing.month=p_month and existing.kind=p_kind and existing.amount=p_amount then return p_id;end if;
  raise exception 'Operation ID conflict';
 end if;
 select * into emp from public.members where id=p_employee and app_role='employee' and status='active' and employment_status='employed';
 if not found then raise exception 'Faol xodimni tanlang';end if;
 if themelio_private.is_brigadier_position(emp.position) then raise exception 'Brigadirlar oylik olmaydi. Qavat narxini belgilang.';end if;
 select * into pr from public.payroll where employee_id=p_employee and month=p_month for update;
 if not found then
  select amount into base from public.salary_history where employee_id=p_employee and effective_month<=p_month order by effective_month desc,created_at desc limit 1;
  if base is null then raise exception 'Avval xodimga oylik belgilang';end if;
  insert into public.payroll(employee_id,month,amount,paid,note,updated_by) values(p_employee,p_month,base,0,'',themelio_private.work_uid()) returning * into pr;
 end if;
 if pr.paid+p_amount>pr.amount then raise exception 'To‘lov oylikdan oshmasligi kerak. Qolgan: %',pr.amount-pr.paid;end if;
 update public.payroll set paid=paid+p_amount,updated_by=themelio_private.work_uid(),updated_at=now() where id=pr.id;
 insert into public.payroll_entries(id,employee_id,month,kind,amount,note,created_by) values(p_id,p_employee,p_month,p_kind,p_amount,trim(coalesce(p_note,'')),themelio_private.work_uid());
 return p_id;
end;
$$;

-- 3. Brigadiers are paid per finished floor: the foreman records the floor, the accountant sets the rate and pays.
create table public.floor_rates(brigadier_id uuid primary key references public.members(id),amount numeric(16,2) not null check(amount>0 and amount<100000000000000),updated_by uuid not null references public.members(id),updated_at timestamptz not null default now());
create table public.floor_works(
 id uuid primary key,brigadier_id uuid not null references public.members(id),project_id uuid not null references public.projects(id),
 block_label text not null default '' check(length(block_label)<=40),floor_label text not null check(length(trim(floor_label)) between 1 and 40),
 completed_on date not null,amount numeric(16,2) not null check(amount>0 and amount<100000000000000),paid numeric(16,2) not null default 0 check(paid>=0 and paid<=amount),
 note text not null default '' check(length(note)<=1000),created_by uuid not null references public.members(id),created_at timestamptz not null default now()
);
create unique index floor_works_unique on public.floor_works(brigadier_id,project_id,lower(trim(block_label)),lower(trim(floor_label)));
create table public.floor_payments(id uuid primary key,work_id uuid not null references public.floor_works(id),amount numeric(16,2) not null check(amount>0),note text not null default '' check(length(note)<=1000),created_by uuid not null references public.members(id),created_at timestamptz not null default now());
create function public.set_floor_rate(p_brigadier uuid,p_amount numeric) returns uuid language plpgsql security definer set search_path='' as $$
begin
 if themelio_private.staff_role() is distinct from 'accountant' then raise exception 'Hisobchi huquqi kerak';end if;
 if not exists(select 1 from public.members where id=p_brigadier and app_role='employee' and status='active' and employment_status='employed' and themelio_private.is_brigadier_position(position)) then raise exception 'Faol brigadirni tanlang';end if;
 if p_amount is null or p_amount<=0 or p_amount>=100000000000000 or p_amount<>round(p_amount,2) then raise exception 'Qavat narxi noto‘g‘ri';end if;
 insert into public.floor_rates(brigadier_id,amount,updated_by) values(p_brigadier,p_amount,themelio_private.work_uid()) on conflict(brigadier_id) do update set amount=excluded.amount,updated_by=excluded.updated_by,updated_at=now();
 return p_brigadier;
end;
$$;
create function public.complete_floor(p_id uuid,p_brigadier uuid,p_block text,p_floor text,p_date date default null,p_note text default '') returns uuid language plpgsql security definer set search_path='' as $$
declare role text:=themelio_private.staff_role();brig public.members;rate numeric;existing public.floor_works;day date:=coalesce(p_date,themelio_private.today());
begin
 if role not in ('accountant','foreman') then raise exception 'Prorab yoki hisobchi huquqi kerak';end if;
 if p_id is null then raise exception 'Operation ID kerak';end if;
 if length(trim(coalesce(p_floor,''))) not between 1 and 40 or length(coalesce(p_block,''))>40 then raise exception 'Qavat nomini kiriting';end if;
 if day>themelio_private.today() then raise exception 'Kelajak sanasini kiritib bo‘lmaydi';end if;
 if length(coalesce(p_note,''))>1000 then raise exception 'Izoh juda uzun';end if;
 select * into brig from public.members where id=p_brigadier and app_role='employee' and status='active' and employment_status='employed' and themelio_private.is_brigadier_position(position);
 if not found or brig.project_id is null then raise exception 'Obyektga biriktirilgan faol brigadirni tanlang';end if;
 if role='foreman' and brig.project_id is distinct from themelio_private.my_project() then raise exception 'Faqat o‘z obyektingiz brigadirini tanlang';end if;
 select * into existing from public.floor_works where id=p_id;
 if found then
  if existing.brigadier_id=p_brigadier and lower(trim(existing.floor_label))=lower(trim(p_floor)) and lower(trim(existing.block_label))=lower(trim(coalesce(p_block,''))) then return p_id;end if;
  raise exception 'Operation ID conflict';
 end if;
 select amount into rate from public.floor_rates where brigadier_id=p_brigadier;
 if rate is null then raise exception 'Hisobchi avval brigadir uchun qavat narxini belgilashi kerak';end if;
 begin
  insert into public.floor_works(id,brigadier_id,project_id,block_label,floor_label,completed_on,amount,note,created_by) values(p_id,p_brigadier,brig.project_id,trim(coalesce(p_block,'')),trim(p_floor),day,rate,trim(coalesce(p_note,'')),themelio_private.work_uid());
 exception when unique_violation then raise exception 'Bu qavat shu brigadir uchun allaqachon kiritilgan';
 end;
 return p_id;
end;
$$;
create function public.pay_floor(p_id uuid,p_work uuid,p_amount numeric,p_note text default '') returns uuid language plpgsql security definer set search_path='' as $$
declare work public.floor_works;existing public.floor_payments;
begin
 if themelio_private.staff_role() is distinct from 'accountant' then raise exception 'Hisobchi huquqi kerak';end if;
 if p_id is null or p_amount is null or p_amount<=0 or p_amount>=100000000000000 or p_amount<>round(p_amount,2) then raise exception 'To‘lov miqdori noto‘g‘ri';end if;
 if length(coalesce(p_note,''))>1000 then raise exception 'Izoh juda uzun';end if;
 select * into existing from public.floor_payments where id=p_id;
 if found then
  if existing.work_id=p_work and existing.amount=p_amount then return p_id;end if;
  raise exception 'Operation ID conflict';
 end if;
 select * into work from public.floor_works where id=p_work for update;
 if not found then raise exception 'Qavat topilmadi';end if;
 if work.paid+p_amount>work.amount then raise exception 'To‘lov qavat narxidan oshmasligi kerak. Qolgan: %',work.amount-work.paid;end if;
 update public.floor_works set paid=paid+p_amount where id=p_work;
 insert into public.floor_payments(id,work_id,amount,note,created_by) values(p_id,p_work,p_amount,trim(coalesce(p_note,'')),themelio_private.work_uid());
 return p_id;
end;
$$;
create function public.remove_floor_work(p_id uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare role text:=themelio_private.staff_role();work public.floor_works;
begin
 if role not in ('accountant','foreman') then raise exception 'Prorab yoki hisobchi huquqi kerak';end if;
 select * into work from public.floor_works where id=p_id for update;
 if not found or role='foreman' and work.project_id is distinct from themelio_private.my_project() then raise exception 'Qavat topilmadi';end if;
 if work.paid>0 or exists(select 1 from public.floor_payments where work_id=p_id) then raise exception 'To‘lov kiritilgan qavatni o‘chirib bo‘lmaydi';end if;
 delete from public.floor_works where id=p_id;
 return p_id;
end;
$$;

-- 4. Borrowed tools (not consumed): hammers, drills... lent to brigadiers and returned.
create table public.tools(id uuid primary key default gen_random_uuid(),project_id uuid not null references public.projects(id),name text not null check(length(trim(name)) between 1 and 120),archived boolean not null default false,created_at timestamptz not null default now());
create unique index tools_name on public.tools(project_id,lower(trim(name)));
create table public.tool_movements(
 id uuid primary key,tool_id uuid not null references public.tools(id),project_id uuid not null references public.projects(id),
 kind text not null check(kind in ('add','loan','return','lost','write_off')),quantity integer not null check(quantity>0 and quantity<1000000),
 brigadier_id uuid references public.members(id),note text not null default '' check(length(note)<=1000),created_by uuid not null references public.members(id),created_at timestamptz not null default now(),
 check((kind in ('loan','return','lost'))=(brigadier_id is not null))
);
create index tool_movements_tool on public.tool_movements(tool_id);
create index tool_movements_brigadier on public.tool_movements(brigadier_id) where brigadier_id is not null;
create function public.save_tool(p_id uuid,p_name text,p_archived boolean default false) returns uuid language plpgsql security definer set search_path='' as $$
declare site uuid:=themelio_private.my_project();result uuid;
begin
 if themelio_private.staff_role() is distinct from 'warehouse' or site is null then raise exception 'Omborchi va biriktirilgan obyekt talab qilinadi';end if;
 if length(trim(coalesce(p_name,''))) not between 1 and 120 then raise exception 'Asbob nomini kiriting';end if;
 begin
  if p_id is null then insert into public.tools(project_id,name) values(site,trim(p_name)) returning id into result;
  else
   perform 1 from public.tools where id=p_id and project_id=site for update;
   if not found then raise exception 'Asbob topilmadi';end if;
   if p_archived and coalesce((select sum(case kind when 'add' then quantity when 'lost' then -quantity when 'write_off' then -quantity else 0 end) from public.tool_movements where tool_id=p_id),0)<>0 then raise exception 'Asbob hali mavjud. Avval hisobdan chiqaring.';end if;
   update public.tools set name=trim(p_name),archived=coalesce(p_archived,false) where id=p_id returning id into result;
  end if;
 exception when unique_violation then raise exception 'Bunday asbob allaqachon bor';
 end;
 return result;
end;
$$;
create function public.move_tool(p_id uuid,p_tool uuid,p_kind text,p_quantity integer,p_brigadier uuid default null,p_note text default '') returns uuid language plpgsql security definer set search_path='' as $$
declare site uuid:=themelio_private.my_project();tool public.tools;existing public.tool_movements;available integer;held integer;
begin
 if themelio_private.staff_role() is distinct from 'warehouse' or site is null then raise exception 'Omborchi va biriktirilgan obyekt talab qilinadi';end if;
 if p_id is null or p_kind is null or p_kind not in ('add','loan','return','lost','write_off') or p_quantity is null or p_quantity<=0 or p_quantity>=1000000 then raise exception 'Miqdor noto‘g‘ri';end if;
 if length(coalesce(p_note,''))>1000 then raise exception 'Izoh juda uzun';end if;
 if (p_kind in ('loan','return','lost'))<>(p_brigadier is not null) then raise exception 'Brigadirni to‘g‘ri tanlang';end if;
 select * into tool from public.tools where id=p_tool and project_id=site for update;
 if not found then raise exception 'Asbob topilmadi';end if;
 select * into existing from public.tool_movements where id=p_id;
 if found then
  if existing.tool_id=p_tool and existing.kind=p_kind and existing.quantity=p_quantity and existing.brigadier_id is not distinct from p_brigadier then return p_id;end if;
  raise exception 'Operation ID conflict';
 end if;
 if tool.archived and p_kind in ('add','loan') then raise exception 'Asbob arxivda';end if;
 select coalesce(sum(case kind when 'add' then quantity when 'return' then quantity when 'loan' then -quantity when 'write_off' then -quantity else 0 end),0) into available from public.tool_movements where tool_id=p_tool;
 if p_kind='loan' and not exists(select 1 from public.members where id=p_brigadier and app_role='employee' and status='active' and employment_status='employed' and project_id=site and themelio_private.is_brigadier_position(position)) then raise exception 'Faol brigadirni tanlang';end if;
 if p_kind in ('loan','write_off') and p_quantity>available then raise exception 'Omborda yetarli asbob yo‘q. Mavjud: %',available;end if;
 if p_kind in ('return','lost') then
  select coalesce(sum(case kind when 'loan' then quantity else -quantity end),0) into held from public.tool_movements where tool_id=p_tool and brigadier_id=p_brigadier;
  if p_quantity>held then raise exception 'Brigadirda bunday miqdor yo‘q. Qo‘lida: %',held;end if;
 end if;
 insert into public.tool_movements(id,tool_id,project_id,kind,quantity,brigadier_id,note,created_by) values(p_id,p_tool,site,p_kind,p_quantity,p_brigadier,trim(coalesce(p_note,'')),themelio_private.work_uid());
 return p_id;
end;
$$;

-- 5. Income/expense book kept by the accountant (files such as contracts are attached).
create table public.cash_entries(
 id uuid primary key,kind text not null check(kind in ('income','expense')),amount numeric(16,2) not null check(amount>0 and amount<100000000000000),
 entry_date date not null,category text not null check(length(trim(category)) between 1 and 60),counterparty text not null default '' check(length(counterparty)<=160),
 project_id uuid references public.projects(id),note text not null default '' check(length(note)<=1000),file_paths text[] not null default '{}' check(cardinality(file_paths)<=5),
 created_by uuid not null references public.members(id),created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create index cash_entries_date on public.cash_entries(entry_date);
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('finance-files','finance-files',false,10485760,array['application/pdf','image/jpeg','image/png']) on conflict(id) do nothing;
create function themelio_private.finance_file_allowed(p_path text,p_action text) returns boolean language plpgsql stable security definer set search_path='' as $$
begin
 if not themelio_private.is_active() and not themelio_private.is_admin() then return false;end if;
 if p_action='insert' then return themelio_private.staff_role()='accountant' and split_part(p_path,'/',1)=themelio_private.work_uid()::text and split_part(p_path,'/',2)<>'' and split_part(p_path,'/',3)='';end if;
 if p_action='read' then return themelio_private.staff_role() in ('accountant','director') and (split_part(p_path,'/',1)=themelio_private.work_uid()::text or exists(select 1 from public.cash_entries where p_path=any(file_paths)));end if;
 if p_action='delete' then return themelio_private.staff_role()='accountant' and split_part(p_path,'/',1)=themelio_private.work_uid()::text and not exists(select 1 from public.cash_entries where p_path=any(file_paths));end if;
 return false;
end;
$$;
revoke all on function themelio_private.finance_file_allowed(text,text) from public;
grant execute on function themelio_private.finance_file_allowed(text,text) to authenticated;
create policy finance_files_read on storage.objects for select to authenticated using(bucket_id='finance-files' and themelio_private.finance_file_allowed(name,'read'));
create policy finance_files_insert on storage.objects for insert to authenticated with check(bucket_id='finance-files' and themelio_private.finance_file_allowed(name,'insert'));
create policy finance_files_delete on storage.objects for delete to authenticated using(bucket_id='finance-files' and themelio_private.finance_file_allowed(name,'delete'));
create policy finance_files_read_guard on storage.objects as restrictive for select to authenticated using(bucket_id<>'finance-files' or themelio_private.finance_file_allowed(name,'read'));
create policy finance_files_insert_guard on storage.objects as restrictive for insert to authenticated with check(bucket_id<>'finance-files' or themelio_private.finance_file_allowed(name,'insert'));
create policy finance_files_delete_guard on storage.objects as restrictive for delete to authenticated using(bucket_id<>'finance-files' or themelio_private.finance_file_allowed(name,'delete'));
create policy finance_files_no_update on storage.objects as restrictive for update to authenticated using(bucket_id<>'finance-files') with check(bucket_id<>'finance-files');
create policy finance_files_no_anon on storage.objects as restrictive for all to anon using(bucket_id<>'finance-files') with check(bucket_id<>'finance-files');
create function public.save_cash_entry(p_id uuid,p_kind text,p_amount numeric,p_date date,p_category text,p_counterparty text default '',p_project uuid default null,p_note text default '',p_paths text[] default '{}') returns uuid language plpgsql security definer set search_path='' as $$
declare existing public.cash_entries;had boolean;path text;paths text[]:=coalesce(p_paths,'{}');
begin
 if themelio_private.staff_role() is distinct from 'accountant' then raise exception 'Hisobchi huquqi kerak';end if;
 if p_id is null or p_kind is null or p_kind not in ('income','expense') then raise exception 'Kirim yoki chiqimni tanlang';end if;
 if p_amount is null or p_amount<=0 or p_amount>=100000000000000 or p_amount<>round(p_amount,2) then raise exception 'Summa noto‘g‘ri';end if;
 if p_date is null or p_date<date '2000-01-01' or p_date>themelio_private.today()+31 then raise exception 'Sana noto‘g‘ri';end if;
 if length(trim(coalesce(p_category,''))) not between 1 and 60 then raise exception 'Turkumni kiriting';end if;
 if length(coalesce(p_counterparty,''))>160 or length(coalesce(p_note,''))>1000 then raise exception 'Matn juda uzun';end if;
 if p_project is not null and not exists(select 1 from public.projects where id=p_project) then raise exception 'Obyekt topilmadi';end if;
 if cardinality(paths)>5 then raise exception 'Eng ko‘pi bilan 5 ta fayl biriktiring';end if;
 select * into existing from public.cash_entries where id=p_id for update;had:=found;
 foreach path in array paths loop
  if had and path=any(existing.file_paths) then continue;end if;
  if split_part(path,'/',1)<>themelio_private.work_uid()::text or not exists(select 1 from storage.objects where bucket_id='finance-files' and name=path and metadata->>'mimetype' in ('application/pdf','image/jpeg','image/png') and (metadata->>'size')::bigint between 1 and 10485760) then raise exception 'Fayl topilmadi yoki ruxsat etilmagan';end if;
 end loop;
if had then
  update public.cash_entries set kind=p_kind,amount=p_amount,entry_date=p_date,category=trim(p_category),counterparty=trim(coalesce(p_counterparty,'')),project_id=p_project,note=trim(coalesce(p_note,'')),file_paths=paths,updated_at=now() where id=p_id;
 else
  insert into public.cash_entries(id,kind,amount,entry_date,category,counterparty,project_id,note,file_paths,created_by) values(p_id,p_kind,p_amount,p_date,trim(p_category),trim(coalesce(p_counterparty,'')),p_project,trim(coalesce(p_note,'')),paths,themelio_private.work_uid());
 end if;
 return p_id;
end;
$$;

-- 6. Access: every new table is RLS-protected; reads only through these policies, writes only through the functions.
alter table public.salary_rates enable row level security;alter table public.salary_history enable row level security;alter table public.payroll_entries enable row level security;
alter table public.floor_rates enable row level security;alter table public.floor_works enable row level security;alter table public.floor_payments enable row level security;
alter table public.tools enable row level security;alter table public.tool_movements enable row level security;alter table public.cash_entries enable row level security;
create policy accountant_read on public.salary_rates for select to authenticated using(themelio_private.staff_role()='accountant');
create policy accountant_read on public.salary_history for select to authenticated using(themelio_private.staff_role()='accountant');
create policy accountant_read on public.payroll_entries for select to authenticated using(themelio_private.staff_role()='accountant');
create policy owner_read on public.salary_rates for select to authenticated using(themelio_private.is_admin());
create policy owner_read on public.salary_history for select to authenticated using(themelio_private.is_admin());
create policy owner_read on public.payroll_entries for select to authenticated using(themelio_private.is_admin());
create policy floor_rates_read on public.floor_rates for select to authenticated using(themelio_private.staff_role()='accountant' or (themelio_private.staff_role()='brigadier' and brigadier_id=auth.uid()) or themelio_private.is_admin());
create policy floor_works_read on public.floor_works for select to authenticated using(themelio_private.staff_role()='accountant' or (themelio_private.staff_role()='foreman' and project_id=themelio_private.my_project()) or (themelio_private.staff_role()='brigadier' and brigadier_id=auth.uid()) or themelio_private.is_admin());
create policy floor_payments_read on public.floor_payments for select to authenticated using(themelio_private.staff_role()='accountant' or themelio_private.is_admin() or (themelio_private.staff_role()='brigadier' and exists(select 1 from public.floor_works w where w.id=work_id and w.brigadier_id=auth.uid())));
create policy tools_read on public.tools for select to authenticated using(themelio_private.is_director() or (project_id=themelio_private.my_project() and themelio_private.staff_role() in ('warehouse','foreman','brigadier')));
create policy tool_movements_read on public.tool_movements for select to authenticated using(themelio_private.is_director() or (project_id=themelio_private.my_project() and (themelio_private.staff_role() in ('warehouse','foreman') or (themelio_private.staff_role()='brigadier' and brigadier_id=auth.uid()))));
create policy cash_read on public.cash_entries for select to authenticated using(themelio_private.staff_role() in ('accountant','director') or themelio_private.is_admin());
revoke all on public.salary_rates,public.salary_history,public.payroll_entries,public.floor_rates,public.floor_works,public.floor_payments,public.tools,public.tool_movements,public.cash_entries from public,anon,authenticated;
grant select on public.salary_rates,public.salary_history,public.payroll_entries,public.floor_rates,public.floor_works,public.floor_payments,public.tools,public.tool_movements,public.cash_entries to authenticated;
grant all on public.salary_rates,public.salary_history,public.payroll_entries,public.floor_rates,public.floor_works,public.floor_payments,public.tools,public.tool_movements,public.cash_entries to service_role;
revoke all on function public.set_receipt_price(uuid,numeric,text,text),public.set_salary(uuid,numeric,date,text),public.pay_salary(uuid,uuid,date,text,numeric,text),public.set_floor_rate(uuid,numeric),public.complete_floor(uuid,uuid,text,text,date,text),public.pay_floor(uuid,uuid,numeric,text),public.remove_floor_work(uuid),public.save_tool(uuid,text,boolean),public.move_tool(uuid,uuid,text,integer,uuid,text),public.save_cash_entry(uuid,text,numeric,date,text,text,uuid,text,text[]) from public,anon;
grant execute on function public.set_receipt_price(uuid,numeric,text,text),public.set_salary(uuid,numeric,date,text),public.pay_salary(uuid,uuid,date,text,numeric,text),public.set_floor_rate(uuid,numeric),public.complete_floor(uuid,uuid,text,text,date,text),public.pay_floor(uuid,uuid,numeric,text),public.remove_floor_work(uuid),public.save_tool(uuid,text,boolean),public.move_tool(uuid,uuid,text,integer,uuid,text),public.save_cash_entry(uuid,text,numeric,date,text,text,uuid,text,text[]) to authenticated;

-- 7. The finance report also sees brigade floor pay and the income/expense book.
create or replace function public.finance_data(p_project uuid default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if themelio_private.staff_role() not in ('accountant','director') then raise exception 'Hisobchi yoki direktor huquqi kerak';end if;
 return jsonb_build_object(
  'projects',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name) order by p.name) from public.projects p),'[]'::jsonb),
  'items',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'project_id',i.project_id,'name',i.name,'unit',i.unit,'quantity',i.quantity,'min_quantity',i.min_quantity)) from public.inventory_items i where p_project is null or i.project_id=p_project),'[]'::jsonb),
  'movements',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'project_id',m.project_id,'item_id',m.item_id,'kind',m.kind,'quantity',m.quantity,'brigadier_id',m.brigadier_id,'reference_id',m.reference_id,'operation_id',m.operation_id,'note',m.note,'created_at',m.created_at) order by m.created_at) from public.inventory_movements m where p_project is null or m.project_id=p_project),'[]'::jsonb),
  'costs',coalesce((select jsonb_agg(jsonb_build_object('receipt_id',c.receipt_id,'total',c.total,'paid',c.paid,'supplier',c.supplier,'document_ref',c.document_ref)) from public.receipt_costs c join public.inventory_movements m on m.id=c.receipt_id where p_project is null or m.project_id=p_project),'[]'::jsonb),
  'sales',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'project_id',s.project_id,'unit_label',s.unit_label,'buyer_name',s.buyer_name,'price',s.price,'paid',s.paid,'sold_on',s.sold_on) order by s.sold_on) from public.sales s where p_project is null or s.project_id=p_project),'[]'::jsonb),
  'payroll',coalesce((select jsonb_agg(jsonb_build_object('employee_id',y.employee_id,'month',y.month,'amount',y.amount,'paid',y.paid,'note',y.note)) from public.payroll y join public.members e on e.id=y.employee_id where p_project is null or e.project_id=p_project),'[]'::jsonb),
  'people',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'name',e.name,'position',e.position,'project_id',e.project_id)) from public.members e where e.app_role='employee'),'[]'::jsonb),
  'floors',coalesce((select jsonb_agg(jsonb_build_object('id',w.id,'brigadier_id',w.brigadier_id,'project_id',w.project_id,'block_label',w.block_label,'floor_label',w.floor_label,'completed_on',w.completed_on,'amount',w.amount,'paid',w.paid) order by w.completed_on) from public.floor_works w where p_project is null or w.project_id=p_project),'[]'::jsonb),
  'floor_payments',coalesce((select jsonb_agg(jsonb_build_object('work_id',fp.work_id,'amount',fp.amount,'created_at',fp.created_at)) from public.floor_payments fp join public.floor_works w on w.id=fp.work_id where p_project is null or w.project_id=p_project),'[]'::jsonb),
  'cash',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'kind',c.kind,'amount',c.amount,'entry_date',c.entry_date,'category',c.category,'counterparty',c.counterparty,'project_id',c.project_id,'note',c.note,'files',cardinality(c.file_paths)) order by c.entry_date) from public.cash_entries c where p_project is null or c.project_id=p_project),'[]'::jsonb)
 );
end;
$$;

-- 8. Owner admin may use the new operations on behalf of an account (audited, whitelisted).
do $$
declare def text;patched text;
begin
 def:=pg_get_functiondef('public.admin_act(uuid,text,jsonb)'::regprocedure);
 patched:=replace(def,$q$ when 'allocation_labels' then$q$,$q$ when 'set_receipt_price' then 'public.set_receipt_price(uuid,numeric,text,text)'::regprocedure::oid
 when 'set_salary' then 'public.set_salary(uuid,numeric,date,text)'::regprocedure::oid
 when 'pay_salary' then 'public.pay_salary(uuid,uuid,date,text,numeric,text)'::regprocedure::oid
 when 'set_floor_rate' then 'public.set_floor_rate(uuid,numeric)'::regprocedure::oid
 when 'complete_floor' then 'public.complete_floor(uuid,uuid,text,text,date,text)'::regprocedure::oid
 when 'pay_floor' then 'public.pay_floor(uuid,uuid,numeric,text)'::regprocedure::oid
 when 'remove_floor_work' then 'public.remove_floor_work(uuid)'::regprocedure::oid
 when 'save_tool' then 'public.save_tool(uuid,text,boolean)'::regprocedure::oid
 when 'move_tool' then 'public.move_tool(uuid,uuid,text,integer,uuid,text)'::regprocedure::oid
 when 'save_cash_entry' then 'public.save_cash_entry(uuid,text,numeric,date,text,text,uuid,text,text[])'::regprocedure::oid
 when 'allocation_labels' then$q$);
 if patched=def then raise exception 'admin_act whitelist topilmadi. Hech qanday o‘zgarish kiritilmadi.';end if;
 execute patched;
end $$;
commit;
select 'Oylik, qavat to‘lovi, asboblar va kirim/chiqim tayyor' as status;
