import {PGlite} from '@electric-sql/pglite';import {readFile,readdir} from 'node:fs/promises';import assert from 'node:assert/strict';
const db=new PGlite(),source=await readFile('tests/database.mjs','utf8'),blocks=[...source.matchAll(/await db.exec\(`([\s\S]*?)`\);/g)].map(m=>m[1]);
await db.exec(blocks[0]);await db.exec(await readFile('supabase/migrations/202610150001_initial.sql','utf8'));await db.exec(blocks[1]);
const files=(await readdir('supabase/migrations')).filter(f=>f.endsWith('.sql')&&f!=='202610150001_initial.sql').sort();
assert.ok(files.some(f=>/dashboard_documents_finance/.test(f)),'migration present');const last=files.at(-1);
for(const file of files){
 await db.exec(await readFile('supabase/migrations/'+file,'utf8'));
}
const ids=Array.from({length:8},(_,i)=>`92000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`),roles=['Direktor','Omborchi','Hisobchi','Brigadir','Prorab','Admin','Sotuvchi','Brigadir'];
const as=async i=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[ids[i]]);await db.exec('set role authenticated')};
for(let i=0;i<8;i++){await db.exec('reset role');await db.query('insert into auth.users(id,raw_app_meta_data) values($1,$2)',[ids[i],{themelio_role:i===0?'director':i===5?'admin':'employee',login:'fin'+i,position:roles[i]}]);await as(i);await db.query("select public.complete_profile($1,'+998901234567','fin@example.com','Address',null)",['Fin '+i])}
await as(0);const site=(await db.query("select public.save_site(null,'A obyekt','Address',2,9,current_date,0) id")).rows[0].id,other=(await db.query("select public.save_site(null,'B obyekt','Address',1,5,current_date,0) id")).rows[0].id;
for(const i of [1,3,4])await db.query('select public.assign_employee_project($1,$2)',[ids[i],site]);await db.query('select public.assign_employee_project($1,$2)',[ids[7],other]);
for(const i of [3,7])await db.query('select public.set_brigadier_blocks($1,$2)',[ids[i],['A blok']]);
const n=k=>`93000000-0000-4000-8000-${String(k).padStart(12,'0')}`;

// --- minimum stock ---
await as(1);const item=(await db.query("select public.save_inventory_item(null,'Sement','qop',false) id")).rows[0].id;
assert.equal(Number((await db.query('select min_quantity from public.inventory_items')).rows[0].min_quantity),0,'Minimum defaults to no alert');
await db.query('select public.set_min_quantity($1,25)',[item]);assert.equal(Number((await db.query('select min_quantity from public.inventory_items')).rows[0].min_quantity),25);
for(const bad of [-1,'NaN',0.0001,'1e20'])await assert.rejects(db.query('select public.set_min_quantity($1,$2)',[item,bad]),/noto‘g‘ri|numeric|out of range/);
for(const i of [0,2,3,4]){await as(i);await assert.rejects(db.query('select public.set_min_quantity($1,1)',[item]),/Omborchi/)}
await as(0);await assert.rejects(db.query("select public.set_min_quantity($1,1)",[item]),/Omborchi/);
await as(1);
await db.query("select public.move_inventory($1,$2,'receipt',100,null,null,'Kirim')",[n(1),item]);
await db.query("select public.move_inventory($1,$2,'issue',40,$3,null,'Brigada')",[n(2),item,ids[3]]);
await as(3);await db.query("select public.consume_material($1,$2,15,'3-qavat devor')",[n(3),item]);

// --- drawings by block / floor / section ---
await db.exec('reset role');const pdf=`${ids[0]}/${site}/plan.pdf`;await db.query("insert into storage.objects(bucket_id,name,metadata) values('project-documents',$1,$2)",[pdf,{mimetype:'application/pdf',size:100}]);
await as(0);const doc=(await db.query("select public.add_project_document($1,'A blok 1-qavat',$2,'A blok','1-qavat','Arxitektura') id",[site,pdf])).rows[0].id;
await assert.rejects(db.query("select public.add_project_document($1,'X',$2,'A','1','Noma''lum')",[site,pdf]),/section|check/);
await assert.rejects(db.query("select public.add_project_document($1,' ',$2,'A','1','Boshqa')",[site,pdf]),/nomini/);
await assert.rejects(db.query("select public.add_project_document($1,'X',$2,'A','1','Boshqa')",[site,ids[0]+'/'+other+'/plan.pdf']),/Invalid document path|PDF/);
await db.query("select public.add_project_document($1,'A blok 1-qavat',$2,'A blok','1-qavat','Arxitektura')",[site,pdf]);assert.equal((await db.query('select * from public.project_documents')).rows.length,1,'Retry is idempotent');
for(const i of [1,3,4]){await as(i);const rows=(await db.query('select * from public.project_documents')).rows;assert.equal(rows.length,1,'Every employee of the object reads drawings');assert.equal(rows[0].block_label,'A blok');assert.equal(rows[0].section,'Arxitektura');
 await assert.rejects(db.query("select public.update_project_document($1,'Hack','','','Boshqa')",[doc]),/Director/);await assert.rejects(db.query("select public.add_project_document($1,'Y',$2,'','','Boshqa')",[site,pdf]),/Director/)}
await as(7);assert.equal((await db.query('select * from public.project_documents')).rows.length,0,'Other object cannot read these drawings');
await as(0);await db.query("select public.update_project_document($1,'A blok 2-qavat',$2,$3,'Elektr')",[doc,'A blok','2-qavat']);const edited=(await db.query('select * from public.project_documents')).rows[0];assert.deepEqual([edited.name,edited.floor_label,edited.section],['A blok 2-qavat','2-qavat','Elektr']);

// --- finance data ---
await as(2);await db.query("select public.save_receipt_cost($1,5000000,2000000,'Supplier','INV-1','')",[n(1)]);await db.query("select public.save_payroll($1,'2026-11-01',4000000,1000000,'Noyabr')",[ids[3]]);
await db.exec('reset role');await db.query("update public.members set access_area='sales' where id=$1",[ids[6]]);await as(6);await db.query("select public.save_sale(null,$1,'12-xonadon','Ali','+998901112233',300000000,100000000,'2026-11-05')",[site]);
const data=async i=>{await as(i);return (await db.query('select public.finance_data($1) data',[null])).rows[0].data};
for(const i of [0,2]){const d=await data(i);
 assert.equal(d.movements.length,3);assert.equal(d.costs.length,1);assert.equal(Number(d.costs[0].total),5000000);assert.equal(d.sales.length,1);assert.equal(Number(d.sales[0].price),300000000);assert.equal(d.payroll.length,1);assert.equal(d.items[0].min_quantity,25);assert.ok(d.people.some(p=>p.id===ids[3]));assert.ok(!JSON.stringify(d).includes('+998'),'Phone numbers are not exposed')}
for(const i of [1,3,4,7]){await as(i);await assert.rejects(db.query('select public.finance_data(null)'),/Hisobchi yoki direktor/)}
await as(0);const scoped=(await db.query('select public.finance_data($1) data',[other])).rows[0].data;assert.equal(scoped.movements.length,0);assert.equal(scoped.sales.length,0);assert.equal(scoped.payroll.length,0);
await as(0);assert.equal((await db.query('select * from public.payroll')).rows.length,0,'Direct payroll table stays accountant-only');
// --- owner admin acts as the account, audited, without auditing read-only data ---
await as(5);const viaAdmin=(await db.query('select public.admin_act($1,$2,$3) r',[ids[0],'finance_data',{p_project:null}])).rows[0].r;assert.equal(viaAdmin.sales.length,1);assert.equal((await db.query("select * from public.admin_audit where action='finance_data'")).rows.length,0,'Read-only finance view is not audited as a change');
await db.query('select public.admin_act($1,$2,$3)',[ids[1],'set_min_quantity',{p_item:item,p_min:10}]);assert.equal((await db.query("select * from public.admin_audit where action='set_min_quantity'")).rows.length,1);
await db.query('select public.admin_act($1,$2,$3)',[ids[0],'update_project_document',{p_id:doc,p_name:'Admin',p_block:'B',p_floor:'1',p_section:'Boshqa'}]);assert.equal((await db.query("select * from public.admin_audit where action='update_project_document'")).rows.length,1);
// Earlier whitelist entries survive the patch.
await db.query('select public.admin_act($1,$2,$3)',[ids[3],'consume_material',{p_id:n(9),p_item:item,p_quantity:1,p_note:'Admin'}]);
await db.close();console.log('Finance SQL verified: minimum stock, block/floor drawings readable by object staff only, director-only management, finance data for director/accountant only, no phone leak, project scope and audited admin whitelist.');
