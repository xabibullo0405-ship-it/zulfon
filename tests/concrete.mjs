// Concrete control SQL: the foreman records, the accountant prices, director and supervisor read.
import {PGlite} from '@electric-sql/pglite';import {readFile,readdir} from 'node:fs/promises';import assert from 'node:assert/strict';
const db=new PGlite(),source=await readFile('tests/database.mjs','utf8'),setup=[...source.matchAll(/await db.exec\(`([\s\S]*?)`\);/g)].map(m=>m[1]);
await db.exec(setup[0]);await db.exec(await readFile('supabase/migrations/202610150001_initial.sql','utf8'));await db.exec(setup[1]);
const files=(await readdir('supabase/migrations')).filter(f=>f.endsWith('.sql')&&f!=='202610150001_initial.sql').sort();
assert.ok(files.some(f=>/concrete_control/.test(f)),'migration present');
for(const file of files)await db.exec(await readFile('supabase/migrations/'+file,'utf8'));
const roles=['Direktor','Texnik nazoratchi','Prorab','Prorab','Brigadir','Brigadir','Hisobchi','Omborchi','Admin'];
const ids=roles.map((_,i)=>`99200000-0000-4000-8000-${String(i+1).padStart(12,'0')}`);
const as=async i=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[ids[i]]);await db.exec('set role authenticated')};
for(let i=0;i<roles.length;i++){await db.exec('reset role');await db.query('insert into auth.users(id,raw_app_meta_data) values($1,$2)',[ids[i],{themelio_role:i===0?'director':i===8?'admin':'employee',login:'con'+i,position:roles[i]}]);await as(i);await db.query("select public.complete_profile($1,'+998901234567','c@example.com','Address',null)",['Beton '+i])}
const n=k=>`99300000-0000-4000-8000-${String(k).padStart(12,'0')}`,rows=async(sql,args=[])=>(await db.query(sql,args)).rows,one=async(sql,args=[])=>(await rows(sql,args))[0];
await as(0);const A=(await one("select public.save_site(null,'A obyekt','Address',2,9,current_date,0) id")).id,B=(await one("select public.save_site(null,'B obyekt','Address',1,5,current_date,0) id")).id;
for(const [i,site] of [[2,A],[3,B],[4,A],[5,B],[6,A],[7,A]])await db.query('select public.assign_employee_project($1,$2)',[ids[i],site]);

const today=(await one("select ((now() at time zone 'Asia/Tashkent')::date)::text d")).d;
const add=(id,{date=today,block='A blok',floor='2-qavat',part='Plita (yopma)',volume=24.5,grade='m300',brigadier=ids[4],supplier='Zavod',truck='01A123BC',note=''}={})=>db.query('select public.add_concrete($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) id',[id,date,block,floor,part,volume,grade,brigadier,supplier,truck,note]);
await as(2);await add(n(1));await add(n(1));
assert.equal((await rows('select * from public.concrete_pours')).length,1,'Retry is safe');
await assert.rejects(add(n(1),{volume:30}),/conflict/);
const saved=await one('select * from public.concrete_pours');assert.deepEqual([saved.grade,Number(saved.volume),saved.brigadier_name,saved.created_by_name],['M300',24.5,'Beton 4','Beton 2']);
for(const [change,re] of [[{date:'2999-01-01'},/Kelajak/],[{volume:0},/hajmini/],[{volume:-1},/hajmini/],[{volume:'NaN'},/hajmini/],[{volume:1.0001},/hajmini/],[{block:'C blok'},/bunday blok/],[{block:''},/bunday blok/],[{part:' '},/qaysi qismi/],[{brigadier:ids[5]},/obyekt brigadirini/],[{brigadier:ids[6]},/obyekt brigadirini/],[{note:'x'.repeat(1001)},/Matn/]])await assert.rejects(add(n(2),change),re);
await add(n(2),{floor:'',part:'Poydevor',volume:100,grade:'',brigadier:null,supplier:'',truck:''});
for(const i of [0,1,4,6,7]){await as(i);await assert.rejects(add(n(9)),/prorabi/)}

// ---------- who sees ----------
const count=async(i,table='concrete_pours')=>{await as(i);return (await rows(`select * from public.${table}`)).length};
for(const i of [0,1,2,6,8])assert.equal(await count(i),2,'role '+i);
for(const i of [3,4,7])assert.equal(await count(i),0,'role '+i);
await as(2);await assert.rejects(db.query("insert into public.concrete_pours(id,project_id,poured_on,block_label,part,volume,created_by) values($1,$2,current_date,'A blok','X',1,$3)",[n(8),A,ids[2]]),/permission denied/);
await assert.rejects(db.query('update public.concrete_pours set volume=1'),/permission denied/);await assert.rejects(db.query('delete from public.concrete_pours'),/permission denied/);

// ---------- price ----------
const price=(id,total)=>db.query('select public.set_concrete_price($1,$2)',[id,total]);
for(const i of [0,1,2]){await as(i);await assert.rejects(price(n(1),1000),/hisobchi/)}
await as(6);for(const bad of [0,-5,'NaN',1.001])await assert.rejects(price(n(1),bad),/Summani/);await assert.rejects(price(n(99),1),/topilmadi/);
await price(n(1),15000000);await price(n(1),16000000);assert.equal(Number((await one('select total from public.concrete_costs')).total),16000000);
assert.equal(await count(0,'concrete_costs'),1);assert.equal(await count(1,'concrete_costs'),1);assert.equal(await count(2,'concrete_costs'),0,'The foreman never sees prices');

// ---------- cancelling ----------
const cancel=id=>db.query('select public.cancel_concrete($1)',[id]);
await as(3);await assert.rejects(cancel(n(1)),/topilmadi/,'Another object');await as(6);await assert.rejects(cancel(n(1)),/prorabi/);
await as(2);await assert.rejects(cancel(n(1)),/Narx kiritilgan/);
await as(6);await price(n(1),null);await as(2);await cancel(n(1));await cancel(n(1));
assert.equal(await count(2),1);assert.equal(await count(0),1,'Cancelled records leave every list');
await db.exec('reset role');assert.equal((await rows('select * from public.concrete_pours')).length,2,'but stay in the database');
await as(6);await assert.rejects(price(n(1),5),/topilmadi/);

// ---------- owner admin ----------
await as(8);const act=(i,action,args)=>db.query('select public.admin_act($1,$2,$3)',[ids[i],action,args]);
await act(2,'add_concrete',{p_id:n(3),p_date:today,p_block:'B blok',p_floor:'1-qavat',p_part:'Ustun',p_volume:3});
await act(6,'set_concrete_price',{p_pour:n(3),p_total:900000});await act(6,'set_concrete_price',{p_pour:n(3),p_total:null});await act(2,'cancel_concrete',{p_id:n(3)});
const audited=(await rows('select distinct action from public.admin_audit')).map(r=>r.action);
for(const a of ['add_concrete','set_concrete_price','cancel_concrete'])assert.ok(audited.includes(a),'Audited: '+a);
await db.close();console.log('Concrete SQL verified: only the foreman records in the own object, validation and retries, role isolation, prices by the accountant and hidden from the foreman, priced records locked, cancelled records kept, audited admin whitelist.');
