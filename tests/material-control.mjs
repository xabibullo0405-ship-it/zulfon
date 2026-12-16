import {PGlite} from '@electric-sql/pglite';import {readFile,readdir} from 'node:fs/promises';import assert from 'node:assert/strict';
const db=new PGlite(),source=await readFile('tests/database.mjs','utf8'),blocks=[...source.matchAll(/await db.exec\(`([\s\S]*?)`\);/g)].map(m=>m[1]);
await db.exec(blocks[0]);await db.exec(await readFile('supabase/migrations/202610150001_initial.sql','utf8'));await db.exec(blocks[1]);
const files=(await readdir('supabase/migrations')).filter(f=>f.endsWith('.sql')&&f!=='202610150001_initial.sql').sort();
assert.ok(files.some(f=>/material_control/.test(f)),'migration present');
for(const file of files)await db.exec(await readFile('supabase/migrations/'+file,'utf8'));
const roles=['Direktor','Omborchi','Hisobchi','Brigadir','Brigadir','Prorab','Prorab','Admin','Muhandis','Brigadir'];
const ids=roles.map((_,i)=>`96000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`);
const as=async i=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[ids[i]]);await db.exec('set role authenticated')};
for(let i=0;i<roles.length;i++){await db.exec('reset role');await db.query('insert into auth.users(id,raw_app_meta_data) values($1,$2)',[ids[i],{themelio_role:i===0?'director':i===7?'admin':'employee',login:'mat'+i,position:roles[i]}]);await as(i);await db.query("select public.complete_profile($1,'+998901234567','mat@example.com','Address',null)",['Mat '+i])}
await as(0);const A=(await db.query("select public.save_site(null,'A obyekt','Address',2,9,current_date,0) id")).rows[0].id,B=(await db.query("select public.save_site(null,'B obyekt','Address',1,5,current_date,0) id")).rows[0].id;
for(const i of [1,3,4,5,8])await db.query('select public.assign_employee_project($1,$2)',[ids[i],A]);for(const i of [6,9])await db.query('select public.assign_employee_project($1,$2)',[ids[i],B]);
for(const i of [9])await db.query('select public.set_brigadier_blocks($1,$2)',[ids[i],['A blok']]);
for(const i of [3,4])await db.query('select public.set_brigadier_blocks($1,$2)',[ids[i],['A blok','B blok']]);
const n=k=>`97000000-0000-4000-8000-${String(k).padStart(12,'0')}`,rows=async(sql,args=[])=>(await db.query(sql,args)).rows;
const deny=async(i,sql,args,pattern)=>{await as(i);await assert.rejects(db.query(sql,args),pattern)};
const one=async(sql,args=[])=>(await rows(sql,args))[0];
const type=async name=>(await one('select id from public.work_types where name=$1',[name])).id;

// ---------- work types and norms ----------
await as(3);assert.equal((await rows('select * from public.work_types')).length,9,'Default work types are ready for everyone');
await deny(3,"select public.save_work_type(null,'Fasad')",[],/huquqi/);await deny(1,"select public.save_work_type(null,'Fasad')",[],/huquqi/);
await as(1);const cement=(await one("select public.save_inventory_item(null,'Sement','qop',false) id")).id;
const importRows=(project,list)=>db.query('select public.import_norms($1,$2) n',[project,JSON.stringify(list)]);
const base=[{work_type:'G‘isht terish',material:'G‘isht',unit:'dona',quantity:10000},{work_type:'Suvoq',material:' sement ',unit:'QOP',quantity:'100'},{work_type:'Fasad',material:'Sement',unit:'qop',quantity:20}];
for(const i of [1,2,3,5]){await as(i);await assert.rejects(importRows(A,base),/direktor yoki obyekt muhandisi/)}
await as(8);assert.equal((await importRows(A,base)).rows[0].n,3);await assert.rejects(importRows(B,base),/direktor yoki obyekt muhandisi/);
assert.equal((await rows('select * from public.material_norms')).length,3);await as(0);
assert.equal((await rows('select * from public.inventory_items where project_id=$1',[A])).length,2,'Existing material matched ignoring case; only the new one was created');
const brick=(await one("select id from public.inventory_items where name='G‘isht'")).id;
await as(8);
for(const [list,re] of [[[base[0],{work_type:'Suvoq',material:'Sement',unit:'qop',quantity:-1}],/2-qator: miqdor/],[[{...base[0],quantity:'NaN'}],/1-qator: miqdor/],[[{...base[0],quantity:'abc'}],/1-qator: miqdor/],[[{...base[0],quantity:1.0001}],/miqdor/],[[{...base[0],work_type:' '}],/ish turini/],[[{...base[0],unit:''}],/o‘lchov/],[[base[0],{...base[0],quantity:5}],/2-qator: shu ish turi/],[[{work_type:'Suvoq',material:'Yo‘q narsa',unit:'kg',quantity:0}],/topilmadi/],[[],/1 dan 1000/]])await assert.rejects(importRows(A,list),re);
await assert.rejects(importRows(A,[{...base[0],quantity:555},{...base[1],quantity:-5}]),/2-qator/);assert.equal(Number((await one('select planned from public.material_norms where item_id=$1',[brick])).planned),10000,'A failed import changes nothing');
await importRows(A,[{...base[0],quantity:12000}]);await importRows(A,[{...base[2],quantity:0}]);assert.equal((await rows('select * from public.material_norms')).length,2,'Zero removes a norm');
assert.equal((await rows('select * from public.norm_changes')).length,5,'Every norm change is remembered');
await as(0);await importRows(B,[{work_type:'Suvoq',material:'Qum',unit:'tonna',quantity:7}]);assert.equal((await rows('select * from public.material_norms')).length,3);
await as(5);assert.equal((await rows('select * from public.material_norms')).length,2,'Foreman reads norms of own object');
await as(6);assert.equal((await rows('select * from public.material_norms')).length,1);await as(2);assert.equal((await rows('select * from public.material_norms')).length,3);
for(const i of [3,4,9]){await as(i);assert.equal((await rows('select * from public.material_norms')).length+(await rows('select * from public.norm_changes')).length,0,'Brigadiers never see norms');assert.deepEqual((await one('select public.norm_status() d')).d,[])}
await as(8);await assert.rejects(db.query("insert into public.material_norms(project_id,work_type_id,item_id,planned,updated_by) select project_id,work_type_id,item_id,1,updated_by from public.material_norms limit 1"),/permission denied/);
await deny(1,"select public.save_inventory_item($1,'Sement','kg',false)",[cement],/o‘lchov birligini/);

// ---------- structured usage ----------
const plaster=await type('Suvoq'),masonry=await type('G‘isht terish');
await as(1);await db.query("select public.move_inventory($1,$2,'receipt',500,null,null,'Kirim')",[n(1),cement]);await db.query('select public.set_receipt_price($1,25000000)',[n(1)]);
await db.query("select public.move_inventory($1,$2,'issue',60,$3,null,'1')",[n(2),cement,ids[3]]);await db.query("select public.move_inventory($1,$2,'issue',70,$3,null,'2')",[n(3),cement,ids[3]]);
const use=(id,qty,work,block='A blok',floor='2-qavat',note='')=>db.query('select public.consume_material_detailed($1,$2,$3,$4,$5,$6,$7)',[id,cement,qty,work,block,floor,note]);
await as(3);await assert.rejects(use(n(10),1,n(999)),/Ish turini/);await assert.rejects(use(n(10),131,plaster),/qoldiqdan/);
await use(n(10),90,plaster);let parts=await rows('select * from public.inventory_movements where operation_id=$1',[n(10)]);
assert.equal(parts.length,2,'Spans two deliveries');assert.ok(parts.every(p=>p.work_type_id===plaster&&p.block_label==='A blok'&&p.floor_label==='2-qavat'&&p.note==='Suvoq · A blok · 2-qavat'));
await use(n(10),90,plaster);assert.equal((await rows('select * from public.inventory_movements where operation_id=$1',[n(10)])).length,2,'Retry is safe');
await assert.rejects(use(n(10),90,masonry),/conflict/);await use(n(11),15,plaster,'A blok','3-qavat','Tashqi devor');
await deny(5,'select public.consume_material_detailed($1,$2,1,$3)',[n(12),cement,plaster],/Brigadir/);
// Older free-text usage can be filed afterwards.
await as(3);await db.query("select public.consume_material($1,$2,5,'Eski usul')",[n(13),cement]);assert.equal((await one('select work_type_id from public.inventory_movements where operation_id=$1',[n(13)])).work_type_id,null);
await deny(4,'select public.classify_usage($1,$2)',[n(13),plaster],/ruxsat/);await deny(6,'select public.classify_usage($1,$2)',[n(13),plaster],/ruxsat/);await deny(1,'select public.classify_usage($1,$2)',[n(13),plaster],/ruxsat/);
await as(3);await db.query("select public.classify_usage($1,$2,'B blok','1-qavat')",[n(13),masonry]);await assert.rejects(db.query('select public.classify_usage($1,$2)',[n(13),plaster]),/ruxsat/,'A brigadier cannot move usage to another work type later');
await as(5);await db.query('select public.classify_usage($1,$2)',[n(13),plaster]);
const status=async i=>{await as(i);return (await one('select public.norm_status() d')).d};
let row=(await status(5)).find(r=>r.work_type_id===plaster);assert.deepEqual([Number(row.planned),Number(row.used)],[100,110],'Plan vs actual: 90 + 15 + 5 used against 100 planned');
assert.equal((await status(6)).length,1);assert.equal((await status(0)).length,3);

// ---------- material requests ----------
const lines=l=>JSON.stringify(l),request=(id,list,needed=null,work=plaster)=>db.query("select public.create_request($1,$2,'A blok','4-qavat',$3,'Tezroq',$4)",[id,work,needed,lines(list)]);
const two=[{item_id:cement,quantity:50},{item_id:brick,quantity:1000}];
for(const i of [1,5,8,0]){await as(i);await assert.rejects(request(n(20),two),/Brigadir/)}
await as(3);
for(const [list,re] of [[[],/1 dan 20/],[[{item_id:cement,quantity:0}],/Miqdor/],[[{item_id:cement,quantity:1},{item_id:cement,quantity:2}],/ikki marta/],[[{item_id:n(998),quantity:1}],/Material topilmadi/]])await assert.rejects(request(n(20),list),re);
await assert.rejects(request(n(20),two,'2000-01-01'),/o‘tib ketgan/);assert.equal((await rows('select * from public.material_requests')).length,0,'Failed requests leave nothing');
await request(n(20),two);await request(n(20),two);assert.equal((await rows('select * from public.material_requests')).length,1,'Retry is safe');await assert.rejects(request(n(20),[{item_id:cement,quantity:1}]),/conflict/);
const line=async item=>(await one('select * from public.material_request_lines where request_id=$1 and item_id=$2',[n(20),item]));
const cementLine=(await line(cement)).id,brickLine=(await line(brick)).id;
await as(4);assert.equal((await rows('select * from public.material_requests')).length+(await rows('select * from public.material_request_lines')).length,0,'Other brigadier sees nothing');
await as(6);assert.equal((await rows('select * from public.material_requests')).length+(await rows('select * from public.material_request_lines')).length,0,'Other object sees nothing');
for(const i of [0,1,2,5,8]){await as(i);assert.equal((await rows('select * from public.material_request_lines')).length,2)}
await deny(1,'select public.issue_request_line($1,$2,1)',[n(30),cementLine],/tasdiqlangan/);
for(const i of [1,3,6,8]){await as(i);await assert.rejects(db.query('select public.decide_request($1,true)',[n(20)]),/prorab huquqi/)}
await as(5);await assert.rejects(db.query('select public.decide_request($1,false)',[n(20)]),/sababini/);
await assert.rejects(db.query('select public.decide_request($1,true,$2)',[n(20),JSON.stringify({[cementLine]:51})]),/oshmasligi/);
await assert.rejects(db.query('select public.decide_request($1,true,$2)',[n(20),JSON.stringify({[cementLine]:0,[brickLine]:0})]),/Hech bo/);
await db.query("select public.decide_request($1,true,$2,'40 qop yetadi')",[n(20),JSON.stringify({[cementLine]:40,[brickLine]:800})]);await db.query('select public.decide_request($1,true)',[n(20)]);
assert.equal(Number((await line(cement)).approved),40,'Retry keeps the first decision');await assert.rejects(db.query("select public.decide_request($1,false,null,'Yo‘q')",[n(20)]),/allaqachon/);
await deny(3,'select public.cancel_request($1)',[n(20)],/kutilayotgan/);
await deny(5,'select public.issue_request_line($1,$2,1)',[n(30),cementLine],/Omborchi/);
await as(1);await assert.rejects(db.query('select public.issue_request_line($1,$2,41)',[n(30),cementLine]),/Qolgan: 40/);
await assert.rejects(db.query('select public.issue_request_line($1,$2,800)',[n(31),brickLine]),/yetarli/,'Cannot issue what is not in stock');assert.equal(Number((await line(brick)).issued),0);
await db.query('select public.issue_request_line($1,$2,30)',[n(30),cementLine]);await db.query('select public.issue_request_line($1,$2,30)',[n(30),cementLine]);assert.equal(Number((await line(cement)).issued),30,'Retry issues once');
await assert.rejects(db.query('select public.issue_request_line($1,$2,5)',[n(30),cementLine]),/conflict/);
assert.equal(Number((await one('select quantity from public.inventory_items where id=$1',[cement])).quantity),340,'500 - 130 - 30');
const issued=await one('select * from public.inventory_movements where id=$1',[n(30)]);assert.deepEqual([issued.kind,issued.brigadier_id,issued.work_type_id,issued.request_line_id],['issue',ids[3],plaster,cementLine]);
await db.query('select public.issue_request_line($1,$2,10)',[n(32),cementLine]);assert.equal((await one('select status from public.material_requests where id=$1',[n(20)])).status,'approved','Bricks still open');
await assert.rejects(db.query("select public.close_request($1,' ')",[n(20)]),/sababini/);await db.query("select public.close_request($1,'G‘isht yo‘q')",[n(20)]);
const closed=await one('select * from public.material_requests where id=$1',[n(20)]);assert.equal(closed.status,'issued');assert.match(closed.decision_note,/40 qop yetadi · Yopildi: G‘isht yo‘q/);
await as(3);await request(n(21),[{item_id:cement,quantity:5}]);await db.query('select public.cancel_request($1)',[n(21)]);await db.query('select public.cancel_request($1)',[n(21)]);
await request(n(22),[{item_id:cement,quantity:5}]);const l22=(await one('select id from public.material_request_lines where request_id=$1',[n(22)])).id;
await as(5);await db.query('select public.decide_request($1,true)',[n(22)]);await as(1);await db.query('select public.issue_request_line($1,$2,5)',[n(33),l22]);assert.equal((await one('select status from public.material_requests where id=$1',[n(22)])).status,'issued','Fully issued request closes itself');
row=(await status(5)).find(r=>r.work_type_id===plaster);assert.equal(Number(row.issued),45,'Issued for this work type through requests');

// ---------- read-only sources ----------
const data=async(i,project=null)=>{await as(i);return (await one('select public.consumption_data($1) d',[project])).d};
let d=await data(0);assert.equal(d.money,true);assert.equal(d.costs.length,1);assert.equal(d.projects.length,2);assert.equal(d.norms.length,3);assert.ok(d.movements.some(m=>m.work_type_id===plaster));assert.ok(d.changes.length>=5&&d.changes[0].changed_by);
assert.equal((await data(2)).money,true);assert.equal((await data(0,B)).norms.length,1);
for(const i of [1,5,8]){d=await data(i);assert.equal(d.money,false);assert.deepEqual(d.costs,[],'Prices stay with director and accountant');assert.equal(d.projects.length,1);assert.equal(d.norms.length,2)}
await deny(5,'select public.consumption_data($1)',[B],/ruxsat/);await deny(3,'select public.consumption_data(null)',[],/ruxsat/);
await as(3);const catalogue=(await one('select public.material_catalogue() d')).d;assert.equal(catalogue.length,2);assert.ok(catalogue.every(c=>!('quantity' in c)),'Catalogue never shows stock');

// ---------- owner admin ----------
await as(7);const act=(target,action,args)=>db.query('select public.admin_act($1,$2,$3) r',[target===null?null:ids[target],action,args]);
assert.equal((await act(null,'consumption_data',{p_project:null})).rows[0].r.money,true);await act(null,'norm_status',{});
await act(0,'import_norms',{p_project:A,p_rows:[{work_type:'Beton quyish',material:'Sement',unit:'qop',quantity:5}]});await act(0,'save_work_type',{p_id:null,p_name:'Admin ishi'});
await act(3,'create_request',{p_id:n(40),p_work_type:plaster,p_block:'A blok',p_floor:'',p_needed:null,p_note:'',p_lines:[{item_id:cement,quantity:2}]});await act(5,'decide_request',{p_id:n(40),p_approve:true,p_lines:null,p_note:''});
const l40=(await rows('select id from public.material_request_lines where request_id=$1',[n(40)]))[0].id;await act(1,'issue_request_line',{p_id:n(41),p_line:l40,p_quantity:1});await act(1,'close_request',{p_id:n(40),p_note:'Admin'});
await act(3,'consume_material_detailed',{p_id:n(42),p_item:cement,p_quantity:1,p_work_type:plaster,p_block:'A blok',p_floor:'',p_note:''});
const audited=(await rows('select distinct action from public.admin_audit')).map(r=>r.action);
for(const a of ['import_norms','save_work_type','create_request','decide_request','issue_request_line','close_request','consume_material_detailed'])assert.ok(audited.includes(a),'Audited: '+a);
assert.ok(!audited.includes('consumption_data')&&!audited.includes('norm_status'),'Reading is not audited');
await db.close();console.log('Material control SQL verified: work types, atomic norm import with history, private norms, structured usage and filing of old records, plan vs actual, brigadier-foreman-warehouse request flow, role isolation, retries and audited admin whitelist.');
