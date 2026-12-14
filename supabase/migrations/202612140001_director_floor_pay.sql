-- Run once after 202612120002_technical_supervisor.sql.
-- The director and the technical supervisor see the floor pay of every brigadier: rate, earned, paid and still owed.
-- Read only: the foreman still records floors, the accountant still sets prices and pays.
begin;
do $$begin
 if to_regclass('public.floor_works') is null or to_regprocedure('themelio_private.is_supervisor()') is null then
  raise exception 'Avval 202612120002_technical_supervisor.sql migratsiyasini bajaring. Hech qanday o‘zgarish kiritilmadi.';
 end if;
end $$;
create policy floor_rates_director_read on public.floor_rates for select to authenticated using(themelio_private.is_director());
create policy floor_works_director_read on public.floor_works for select to authenticated using(themelio_private.is_director());
create policy floor_payments_director_read on public.floor_payments for select to authenticated using(themelio_private.is_director());
commit;
select 'Qavat haqi direktor va texnik nazoratchiga ko‘rinadi' as status;
