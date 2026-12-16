// Brigadier blocks: who assigns them, and a brigadier without a block can do nothing but talk.
import {PGlite} from '@electric-sql/pglite';import {readFile,readdir} from 'node:fs/promises';import assert from 'node:assert/strict';
const db=new PGlite(),source=await readFile('tests/database.mjs','utf8'),setup=[...source.matchAll(/await db.exec\(`([\s\S]*?)`\);/g)].map(m=>m[1]);
await db.exec(setup[0]);await db.exec(await readFile('supabase/migrations/202610150001_initial.sql','utf8'));await db.exec(setup[1]);
const files=(await readdir('supabase/migrations')).filter(f=>f.endsWith('.sql')&&f!=='202610150001_initial.sql').sort();
assert.ok(files.some(f=>/brigadier_blocks/.test(f)),'migration present');
for(const file of files)await db.exec(await readFile('supabase/migrations/'+file,'utf8'));
const roles=['Direktor','Texnik nazoratchi','Prorab','Prorab','Brigadir','Brigadir','Omborchi','Hisobchi','Admin','Brigadir'];
const ids=roles.map((_,i)=>`98000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`);
const as=async i=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[ids[i]]);await db.exec('set role authenticated')};
for(let i=0;i<roles.length;i++){await db.exec('reset role');await db.query('insert into auth.users(id,raw_app_meta_data) values($1,$2)',[ids[i],{themelio_role:i===0?'director':i===8?'admin':'employee',login:'blk'+i,position:roles[i]}]);await as(i);await db.query("select public.complete_profile($1,'+998901234567','b@example.com','Address',null)",['Blok '+i])}
const n=k=>`99100000-0000-4000-8000-${String(k).padStart(12,'0')}`,rows=async(sql,args=[])=>(await db.query(sql,args)).rows,one=async(sql,args=[])=>(await rows(sql,args))[0];
const assign=(i,blocks)=>db.query('select public.set_brigadier_blocks($1,$2) n',[ids[i],blocks]);
const LOCKED=/blok biriktirilmagan/,OTHER=/biriktirilgan blokni/;

await as(0);const A=(await one("select public.save_site(null,'A obyekt','Address',3,9,current_date,0) id")).id,B=(await one("select public.save_site(null,'B obyekt','Address',1,5,current_date,0) id")).id;
for(const [i,site] of [[2,A],[3,B],[4,A],[5,B],[6,A]])await db.query('select public.assign_employee_project($1,$2)',[ids[i],site]);
await as(6);const cement=(await one("select public.save_inventory_item(null,'Sement','qop',false) id")).id;
await db.query("select public.move_inventory($1,$2,'receipt',100,null,null,'Kirim')",[n(1),cement]);await db.query("select public.move_inventory($1,$2,'issue',50,$3,null,'Berildi')",[n(2),cement,ids[4]]);
await as(0);const task=(await one("select public.save_task(null,'Vazifa','Tavsif',$1,current_date,'Yuqori',0,$2) id",[ids[4],A])).id;
const work=(await one("select id from public.work_types where name='Suvoq'")).id;
await db.exec('reset role');const photo=`${ids[4]}/${n(50)}/a.jpg`;await db.query("insert into storage.objects(bucket_id,name,metadata) values('worker-passports',$1,$2)",[photo,{mimetype:'image/jpeg',size:1000}]);

// ---------- without a block the brigadier can do nothing ----------
const report=()=>db.query("select public.submit_report('Hisobot','Matn','morning',current_date)");
const worker=()=>db.query("select public.submit_worker_verified($1,'Usta','Suvoqchi','AA1234567','12345678901234',$2)",[n(50),[photo]]);
const request=(id,block)=>db.query("select public.create_request($1,$2,$3,'1-qavat',null,'',$4)",[id,work,block,JSON.stringify([{item_id:cement,quantity:1}])]);
const use=(id,block)=>db.query('select public.consume_material_detailed($1,$2,1,$3,$4)',[id,cement,work,block]);
const progress=v=>db.query('select public.update_task_progress($1,$2)',[task,v]);
await as(4);
await assert.rejects(report(),LOCKED);await assert.rejects(worker(),LOCKED);await assert.rejects(request(n(20),'A blok'),LOCKED);
await assert.rejects(use(n(10),'A blok'),LOCKED);await assert.rejects(db.query("select public.consume_material($1,$2,1,'Sarf')",[n(11),cement]),LOCKED);
await assert.rejects(progress(10),LOCKED);
await db.query("select public.send_message($1,'Menga blok biriktiring')",[ids[2]]);
assert.equal((await rows('select * from public.reports')).length,0,'Nothing was saved');

// ---------- who assigns ----------
for(const i of [4,6,7]){await as(i);await assert.rejects(assign(4,['A blok']),/direktor yoki obyekt prorabi/)}
await as(3);await assert.rejects(assign(4,['A blok']),/Faol brigadirni/,'A foreman of another object cannot');
await as(2);await assert.rejects(assign(4,['D blok']),/bunday blok/,'Only blocks the object has');await assert.rejects(assign(6,['A blok']),/Faol brigadirni/,'Only brigadiers');
assert.equal((await assign(4,['B blok','B blok',' A blok '])).rows[0].n,2,'Duplicates and spaces are cleaned');
await as(0);await assert.rejects(assign(9,['A blok']),/obyektga biriktiring/,'A brigadier without an object');await assert.rejects(assign(4,['B blok','Z blok']),/bunday blok/);
assert.equal((await rows('select * from public.brigadier_blocks')).length,2,'A rejected list changes nothing');
await as(1);await assign(5,['A blok']);
await as(8);await db.query('select public.admin_act($1,$2,$3)',[null,'set_brigadier_blocks',{p_brigadier:ids[4],p_blocks:['A blok','B blok']}]);
assert.ok((await rows("select * from public.admin_audit where action='set_brigadier_blocks'")).length,'Audited');

// ---------- who sees ----------
const seen=async i=>{await as(i);return (await rows('select brigadier_id from public.brigadier_blocks')).map(r=>r.brigadier_id)};
assert.deepEqual([...new Set(await seen(4))],[ids[4]],'Brigadier sees own');assert.deepEqual([...new Set(await seen(2))],[ids[4]],'Foreman sees own object');
assert.equal((await seen(0)).length,3);assert.equal((await seen(1)).length,3);assert.equal((await seen(6)).length,0);
await as(4);await assert.rejects(db.query('insert into public.brigadier_blocks(brigadier_id,project_id,block_label,assigned_by) values($1,$2,$3,$1)',[ids[4],A,'C blok']),/permission denied/);

// ---------- with blocks: everything, but only in those blocks ----------
await report();await worker();await progress(10);
await assert.rejects(request(n(20),'C blok'),OTHER);await assert.rejects(request(n(20),''),OTHER,'The block is required');await request(n(20),'B blok');
await assert.rejects(use(n(10),'C blok'),OTHER);await assert.rejects(use(n(10),''),OTHER);
assert.equal((await rows('select * from public.inventory_movements where operation_id=$1',[n(10)])).length,0,'A refused block keeps the stock');
await use(n(10),'A blok');await db.query("select public.consume_material($1,$2,1,'Sarf')",[n(11),cement]);
await assert.rejects(db.query("select public.classify_usage($1,$2,'C blok','1-qavat')",[n(11),work]),OTHER);await db.query("select public.classify_usage($1,$2,'B blok','1-qavat')",[n(11),work]);
await as(2);await db.query("select public.classify_usage($1,$2,'C blok','1-qavat')",[n(11),work]);

// ---------- removing the blocks or moving the brigadier locks again ----------
await assign(4,[]);await as(4);await assert.rejects(report(),LOCKED);await assert.rejects(progress(20),LOCKED);
await as(2);await assign(4,['A blok']);await as(4);await report();
await as(0);await db.query('select public.assign_employee_project($1,$2)',[ids[4],B]);
await as(4);await assert.rejects(report(),LOCKED,'Blocks of the old object do not count');
await db.close();console.log('Brigadier blocks SQL verified: foreman/director/supervisor assign, block list checked, brigadier without a block is locked out, usage and requests only in own blocks, RLS and audited admin whitelist.');
