// Technical supervisor: director rights without account management.
import {PGlite} from '@electric-sql/pglite';import {readFile,readdir} from 'node:fs/promises';import assert from 'node:assert/strict';
const db=new PGlite(),source=await readFile('tests/database.mjs','utf8'),blocks=[...source.matchAll(/await db.exec\(`([\s\S]*?)`\);/g)].map(m=>m[1]);
await db.exec(blocks[0]);await db.exec(await readFile('supabase/migrations/202610150001_initial.sql','utf8'));await db.exec(blocks[1]);
const files=(await readdir('supabase/migrations')).filter(f=>f.endsWith('.sql')&&f!=='202610150001_initial.sql').sort();
assert.ok(files.some(f=>/technical_supervisor/.test(f)),'migration present');
for(const file of files)await db.exec(await readFile('supabase/migrations/'+file,'utf8'));
const roles=['Direktor','Texnik nazoratchi','Prorab','Brigadir','Hisobchi','Admin','Технический надзор'];
const ids=roles.map((_,i)=>`99000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`);
const as=async i=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[ids[i]]);await db.exec('set role authenticated')};
for(let i=0;i<roles.length;i++){await db.exec('reset role');await db.query('insert into auth.users(id,raw_app_meta_data) values($1,$2)',[ids[i],{themelio_role:i===0?'director':i===5?'admin':'employee',login:'sup'+i,position:roles[i]}]);await as(i);await db.query("select public.complete_profile($1,'+998901234567','m@example.com','Manzil',null)",['Name '+i])}
const rows=async(sql,args=[])=>(await db.query(sql,args)).rows,one=async(sql,args=[])=>(await rows(sql,args))[0];

// ---------- role is decided by the position ----------
await as(1);assert.equal((await one('select themelio_private.staff_role() r')).r,'supervisor');
await as(6);assert.equal((await one('select themelio_private.staff_role() r')).r,'supervisor','Russian position name');assert.equal((await one('select themelio_private.is_director() r')).r,true);
await as(2);assert.equal((await one('select themelio_private.is_director() r')).r,false);assert.equal((await one('select themelio_private.staff_role() r')).r,'foreman');
await as(0);assert.equal((await one('select themelio_private.is_account_manager() r')).r,true);
await as(1);assert.equal((await one('select themelio_private.is_account_manager() r')).r,false,'Supervisor does not manage accounts');

// ---------- what he can do like the director ----------
const site=(await one("select public.save_site(null,'Nazorat obyekti','Address',2,9,current_date,0) id")).id;
await db.query('select public.assign_employee_project($1,$2)',[ids[2],site]);await db.query('select public.assign_employee_project($1,$2)',[ids[3],site]);
for(const i of [3])await db.query('select public.set_brigadier_blocks($1,$2)',[ids[i],['A blok']]);
const task=(await one("select public.save_task(null,'Tekshiruv','Tavsif',$1,current_date,'Yuqori',0,$2) id",[ids[2],site])).id;assert.ok(task);
assert.equal((await rows('select * from public.members')).length,7,'Reads every account like the director');
await as(3);const report=(await one("select public.submit_report('Brigada hisoboti','Matn','morning',current_date) id")).id;
await as(1);assert.equal((await rows('select * from public.reports where id=$1',[report])).length,1,'Reads reports');
await assert.rejects(db.query("select public.decide_report($1,'accepted',null)",[report]),/prorab/,'Reports are approved by the foreman only');
await assert.rejects(db.query("select public.submit_report('Hisobot','Matn','morning',current_date)"),/hisobot topshirmaydi/,'Supervisor does not file reports');
const cement=(await one("select public.import_norms($1,$2) n",[site,JSON.stringify([{work_type:'Suvoq',material:'Sement',unit:'qop',quantity:100}])])).n;assert.equal(cement,1,'Manages norms');
assert.ok((await one('select public.consumption_data($1) d',[site])).d.items.length>=1,'Reads material control');
await as(4);assert.equal((await rows('select * from public.members')).length>=1,true);
await as(1);assert.equal((await rows('select * from public.projects')).length,1);

// ---------- what he cannot do ----------
await assert.rejects(db.query("select public.set_employee_state($1,'dismissed')",[ids[2]]),/Director access/,'No dismissal');
await assert.rejects(db.query("select public.set_employee_state($1,'deleted')",[ids[3]]),/Director access/,'No deletion');
await as(2);await assert.rejects(db.query("select public.set_employee_state($1,'dismissed')",[ids[3]]),/Director access/);await assert.rejects(db.query("select public.save_site(null,'Hack','A',1,1,current_date,0)"),/Director|huquq|access/i);
await assert.rejects(db.query("update public.members set position='Texnik nazoratchi' where id=$1",[ids[2]]),/permission denied/,'A position cannot be self-assigned');
await as(0);await db.query("select public.set_employee_state($1,'dismissed')",[ids[3]]);assert.equal((await one('select employment_status s from public.members where id=$1',[ids[3]])).s,'dismissed','Director still manages accounts');
await db.query("select public.set_employee_state($1,'employed')",[ids[3]]);

// ---------- losing the job removes the rights ----------
await db.query("select public.set_employee_state($1,'dismissed')",[ids[1]]);
await as(1);await assert.rejects(db.query("select public.save_site(null,'Yana','A',1,1,current_date,0)"));assert.equal((await rows('select * from public.projects')).length,0);
await db.close();console.log('Supervisor SQL passed: role from the position (Uzbek/Russian), director rights without account management, foreman-only report approval, no self-promotion and dismissal removes rights.');
