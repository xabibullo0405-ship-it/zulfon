// Director and technical supervisor see brigadier floor pay (read only).
import {PGlite} from '@electric-sql/pglite';import {readFile,readdir} from 'node:fs/promises';import assert from 'node:assert/strict';
const db=new PGlite(),source=await readFile('tests/database.mjs','utf8'),blocks=[...source.matchAll(/await db.exec\(`([\s\S]*?)`\);/g)].map(m=>m[1]);
await db.exec(blocks[0]);await db.exec(await readFile('supabase/migrations/202610150001_initial.sql','utf8'));await db.exec(blocks[1]);
const files=(await readdir('supabase/migrations')).filter(f=>f.endsWith('.sql')&&f!=='202610150001_initial.sql').sort();
assert.ok(files.some(f=>/director_floor_pay/.test(f)),'migration present');
for(const file of files)await db.exec(await readFile('supabase/migrations/'+file,'utf8'));
const roles=['Direktor','Texnik nazoratchi','Hisobchi','Prorab','Brigadir','Brigadir','Omborchi','Prorab','Admin'];
const ids=roles.map((_,i)=>`9a000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`);
const as=async i=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[ids[i]]);await db.exec('set role authenticated')};
for(let i=0;i<roles.length;i++){await db.exec('reset role');await db.query('insert into auth.users(id,raw_app_meta_data) values($1,$2)',[ids[i],{themelio_role:i===0?'director':i===8?'admin':'employee',login:'floor'+i,position:roles[i]}]);await as(i);await db.query("select public.complete_profile($1,'+998901234567','m@example.com','Manzil',null)",['Name '+i])}
const rows=async(sql,args=[])=>(await db.query(sql,args)).rows,n=k=>`9b000000-0000-4000-8000-${String(k).padStart(12,'0')}`;
await as(0);const site=async name=>(await rows("select public.save_site(null,$1,'Address',2,9,current_date,0) id",[name]))[0].id;
const a=await site('A obyekt'),b=await site('B obyekt');
for(const i of [3,4,6])await db.query('select public.assign_employee_project($1,$2)',[ids[i],a]);for(const i of [5,7])await db.query('select public.assign_employee_project($1,$2)',[ids[i],b]);
await as(2);for(const i of [4,5])await db.query('select public.set_floor_rate($1,1000000)',[ids[i]]);
await as(3);await db.query("select public.complete_floor($1,$2,'A blok','1-qavat')",[n(1),ids[4]]);await db.query("select public.complete_floor($1,$2,'A blok','2-qavat')",[n(2),ids[4]]);
await as(7);await db.query("select public.complete_floor($1,$2,'','1-qavat')",[n(3),ids[5]]);
await as(2);await db.query("select public.pay_floor($1,$2,400000,'Avans')",[n(4),n(1)]);

// ---------- director and supervisor read everything ----------
for(const i of [0,1]){await as(i);
 const works=await rows('select brigadier_id,sum(amount)::float earned,sum(paid)::float paid from public.floor_works group by brigadier_id order by brigadier_id');
 assert.deepEqual(works,[{brigadier_id:ids[4],earned:2000000,paid:400000},{brigadier_id:ids[5],earned:1000000,paid:0}],'Earned and paid per brigadier');
 assert.equal((await rows('select * from public.floor_rates')).length,2);assert.equal((await rows('select * from public.floor_payments')).length,1);
}
// ---------- but cannot change anything ----------
for(const i of [0,1]){await as(i);
 await assert.rejects(db.query('select public.set_floor_rate($1,5)',[ids[4]]),/Hisobchi/);await assert.rejects(db.query("select public.pay_floor($1,$2,1,'')",[n(10+i),n(2)]),/Hisobchi/);
 await assert.rejects(db.query("select public.complete_floor($1,$2,'A blok','3-qavat')",[n(20+i),ids[4]]),/Prorab yoki hisobchi/);await assert.rejects(db.query('select public.remove_floor_work($1)',[n(2)]),/Prorab yoki hisobchi/);
 await assert.rejects(db.query('delete from public.floor_works'),/permission denied/);
}
// ---------- other roles are unchanged ----------
await as(3);assert.equal((await rows('select * from public.floor_works')).length,2,'Foreman: own object');assert.equal((await rows('select * from public.floor_rates')).length,0);assert.equal((await rows('select * from public.floor_payments')).length,0);
await as(4);assert.equal((await rows('select * from public.floor_works')).length,2);assert.equal((await rows('select * from public.floor_rates')).length,1);
await as(6);for(const t of ['floor_works','floor_rates','floor_payments'])assert.equal((await rows('select * from public.'+t)).length,0,'Warehouse sees no floor pay');
await db.close();console.log('Floor overview SQL passed: director and supervisor read every brigadier rate, floor and payment, change nothing; other roles keep their limits.');
