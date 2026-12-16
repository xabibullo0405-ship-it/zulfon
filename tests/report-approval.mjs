// Report approval: the foreman reviews brigadier reports of the same object; other reports are accepted at once; the director only reads.
import {PGlite} from '@electric-sql/pglite';import {readFile,readdir} from 'node:fs/promises';import assert from 'node:assert/strict';
const db=new PGlite(),source=await readFile('tests/database.mjs','utf8'),blocks=[...source.matchAll(/await db.exec\(`([\s\S]*?)`\);/g)].map(m=>m[1]);
await db.exec(blocks[0]);await db.exec(await readFile('supabase/migrations/202610150001_initial.sql','utf8'));await db.exec(blocks[1]);
const files=(await readdir('supabase/migrations')).filter(f=>f.endsWith('.sql')&&f!=='202610150001_initial.sql').sort();
assert.ok(files.some(f=>/report_approval/.test(f)),'migration present');
for(const file of files)await db.exec(await readFile('supabase/migrations/'+file,'utf8'));
const roles=['Direktor','Prorab','Brigadir','Brigadir','Omborchi','Prorab','Brigadir','Admin'];
const ids=roles.map((_,i)=>`98000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`);
const as=async i=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[ids[i]]);await db.exec('set role authenticated')};
for(let i=0;i<roles.length;i++){await db.exec('reset role');await db.query('insert into auth.users(id,raw_app_meta_data) values($1,$2)',[ids[i],{themelio_role:i===0?'director':i===7?'admin':'employee',login:'rep'+i,position:roles[i]}]);await as(i);await db.query("select public.complete_profile($1,'+998901234567','m@example.com','Manzil',null)",['Name '+i])}
await as(0);const site=async name=>(await db.query("select public.save_site(null,$1,'Address',1,5,current_date,0) id",[name])).rows[0].id;
const sa=await site('A obyekt'),sb=await site('B obyekt'),sc=await site('C obyekt (prorabsiz)');
for(const i of [1,2,4])await db.query('select public.assign_employee_project($1,$2)',[ids[i],sa]);
for(const i of [5,6])await db.query('select public.assign_employee_project($1,$2)',[ids[i],sb]);
await db.query('select public.assign_employee_project($1,$2)',[ids[3],sc]);
for(const i of [2,3,6])await db.query('select public.set_brigadier_blocks($1,$2)',[ids[i],['A blok']]);
const rows=async(sql,args=[])=>(await db.query(sql,args)).rows;
const send=async(i,title)=>{await as(i);return (await db.query("select public.submit_report($1,'Ishlar bajarildi','morning',current_date) id",[title])).rows[0].id};
const status=async id=>{await db.exec('reset role');return (await rows('select status from public.reports where id=$1',[id]))[0].status};

// ---------- who needs approval ----------
const brig=await send(2,'Brigadir A'),foreman=await send(1,'Prorab A'),store=await send(4,'Omborchi A'),noForeman=await send(3,'Brigadir C'),otherBrig=await send(6,'Brigadir B');
assert.equal(await status(brig),'review','A brigadier report waits for the foreman');
assert.equal(await status(otherBrig),'review');
for(const id of [foreman,store])assert.equal(await status(id),'accepted','Foreman and warehouse reports need nobody');
assert.equal(await status(noForeman),'accepted','An object without a foreman does not leave reports waiting');

// ---------- who can decide ----------
await as(0);await assert.rejects(db.query("select public.decide_report($1,'accepted',null)",[brig]),/prorab/);await assert.rejects(db.query('select public.review_report($1)',[brig]),/prorab/);
await as(5);await assert.rejects(db.query("select public.decide_report($1,'accepted',null)",[brig]),/prorab/,'Foreman of another object');
for(const i of [2,3,4]){await as(i);await assert.rejects(db.query("select public.decide_report($1,'accepted',null)",[brig]),/prorab/)}
await as(1);for(const id of [foreman,store])await assert.rejects(db.query("select public.decide_report($1,'rejected','x')",[id]),/prorab/,'Only brigadier reports are reviewed');
await assert.rejects(db.query("select public.decide_report($1,'rejected','  ')",[brig]),/sababini/);await assert.rejects(db.query("select public.decide_report($1,'maybe',null)",[brig]),/Invalid/);
await db.query("select public.decide_report($1,'rejected','Rasmlarni aniqlashtiring')",[brig]);
assert.equal(await status(brig),'rejected');
await as(1);assert.equal((await rows('select rejection_reason,reviewed_by from public.reports where id=$1',[brig]))[0].rejection_reason,'Rasmlarni aniqlashtiring');
await assert.rejects(db.query("select public.decide_report($1,'accepted',null)",[brig]),/allaqachon/);
const second=await send(2,'Ikkinchi');await as(1);await db.query('select public.review_report($1)',[second]);assert.equal(await status(second),'accepted');
// ---------- who can read ----------
await as(1);const seen=(await rows('select title from public.reports order by title')).map(r=>r.title);
assert.deepEqual(seen,['Brigadir A','Ikkinchi','Prorab A'],'Foreman sees own and brigadier reports of the same object only');
await as(5);assert.deepEqual((await rows('select title from public.reports order by title')).map(r=>r.title),['Brigadir B'],'Another foreman sees only its own object');
await as(2);assert.deepEqual((await rows('select title from public.reports order by title')).map(r=>r.title),['Brigadir A','Ikkinchi'],'Brigadier reads only own reports');
await as(4);assert.deepEqual((await rows('select title from public.reports')).map(r=>r.title),['Omborchi A'],'Warehouse does not see brigadier reports');
await as(0);assert.equal((await rows('select * from public.reports')).length,6,'Director reads everything');

// ---------- photos ----------
await db.exec('reset role');const photoId=crypto.randomUUID(),path=ids[2]+'/'+photoId+'/camera.jpg';
await db.query("insert into storage.objects(bucket_id,name,metadata) values('report-photos',$1,'{\"mimetype\":\"image/jpeg\",\"size\":100}')",[path]);
await as(2);await db.query("select public.submit_report_with_photos($1,'Rasmli','Matn','morning',current_date,$2)",[photoId,[path]]);
const visible=async i=>{await as(i);return (await rows("select name from storage.objects where bucket_id='report-photos'")).length};
assert.equal(await visible(1),1,'Foreman of the same object sees the brigadier photo');assert.equal(await visible(5),0);assert.equal(await visible(4),0);assert.equal(await visible(3),0);assert.equal(await visible(0),1);assert.equal(await visible(2),1);

// ---------- old waiting reports ----------
await db.exec('reset role');
const old=crypto.randomUUID();await db.query("alter table public.reports disable trigger themelio_report_status");
await db.query("insert into public.reports(id,author_id,title,body,report_type,report_date,project_id,status) values($1,$2,'Eski','Matn','morning',current_date,$3,'review')",[old,ids[4],sa]);
await db.query("alter table public.reports enable trigger themelio_report_status");
await db.query("update public.reports r set status='accepted' where r.status='review' and not (themelio_private.is_brigadier(r.author_id) and themelio_private.project_has_foreman(r.project_id))");
assert.equal(await status(old),'accepted');
await db.close();console.log('Report approval passed: only brigadier reports wait for the foreman of the same object, nobody else approves, the director reads, photos follow the same boundary.');
