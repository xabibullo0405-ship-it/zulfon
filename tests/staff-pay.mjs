import {PGlite} from '@electric-sql/pglite';import {readFile,readdir} from 'node:fs/promises';import assert from 'node:assert/strict';
const db=new PGlite(),source=await readFile('tests/database.mjs','utf8'),blocks=[...source.matchAll(/await db.exec\(`([\s\S]*?)`\);/g)].map(m=>m[1]);
await db.exec(blocks[0]);await db.exec(await readFile('supabase/migrations/202610150001_initial.sql','utf8'));await db.exec(blocks[1]);
const files=(await readdir('supabase/migrations')).filter(f=>f.endsWith('.sql')&&f!=='202610150001_initial.sql').sort();
assert.ok(files.some(f=>/staff_pay_tools_cashbook/.test(f)),'migration present');
for(const file of files)await db.exec(await readFile('supabase/migrations/'+file,'utf8'));
const roles=['Direktor','Omborchi','Hisobchi','Brigadir','Brigadir','Prorab','Prorab','Admin','Brigadir','Brigadir','Brigadir'];
const ids=roles.map((_,i)=>`94000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`);
const as=async i=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[ids[i]]);await db.exec('set role authenticated')};
for(let i=0;i<roles.length;i++){await db.exec('reset role');await db.query('insert into auth.users(id,raw_app_meta_data) values($1,$2)',[ids[i],{themelio_role:i===0?'director':i===7?'admin':'employee',login:'pay'+i,position:roles[i]}]);await as(i);await db.query("select public.complete_profile($1,'+998901234567','pay@example.com','Address',null)",['Pay '+i])}
await as(0);const A=(await db.query("select public.save_site(null,'A obyekt','Address',2,9,current_date,0) id")).rows[0].id,B=(await db.query("select public.save_site(null,'B obyekt','Address',1,5,current_date,0) id")).rows[0].id;
for(const i of [1,3,4,5,8,9])await db.query('select public.assign_employee_project($1,$2)',[ids[i],A]);for(const i of [6,10])await db.query('select public.assign_employee_project($1,$2)',[ids[i],B]);
const n=k=>`95000000-0000-4000-8000-${String(k).padStart(12,'0')}`,rows=async(sql,args=[])=>(await db.query(sql,args)).rows;
const deny=(i,sql,args,pattern)=>as(i).then(()=>assert.rejects(db.query(sql,args),pattern));

// ---------- 1. warehouse enters the price, accountant sees it and records payments ----------
await as(1);const item=(await rows("select public.save_inventory_item(null,'Sement','qop',false) id"))[0].id;
await db.query("select public.move_inventory($1,$2,'receipt',100,null,null,'Kirim')",[n(1),item]);
await db.query("select public.set_receipt_price($1,5000000,'Supplier','INV-7')",[n(1)]);
let cost=(await rows('select * from public.receipt_costs'))[0];assert.deepEqual([Number(cost.total),Number(cost.paid),cost.supplier,cost.document_ref],[5000000,0,'Supplier','INV-7'],'Warehouse sees the price it entered');
for(const bad of [0,-5,'NaN',1.001,'1e15'])await assert.rejects(db.query("select public.set_receipt_price($1,$2,'','')",[n(1),bad]),/Narx noto/);
await assert.rejects(db.query("select public.set_receipt_price($1,100,'','')",[n(99)]),/Kirim topilmadi/);
for(const i of [3,5,6]){await as(i);assert.equal((await rows('select * from public.receipt_costs')).length,0,'Only warehouse and accountant read prices');}
await deny(2,"select public.set_receipt_price($1,100,'','')",[n(1)],/Omborchi/);
await as(2);assert.equal((await rows('select * from public.receipt_costs')).length,1);await db.query("select public.save_receipt_cost($1,5000000,2000000,'Supplier','INV-7','')",[n(1)]);
await as(1);await assert.rejects(db.query("select public.set_receipt_price($1,1000000,'','')",[n(1)]),/to‘langan summadan kam/);await db.query("select public.set_receipt_price($1,5500000,'','')",[n(1)]);
cost=(await rows('select * from public.receipt_costs'))[0];assert.deepEqual([Number(cost.total),Number(cost.paid),cost.supplier],[5500000,2000000,'Supplier'],'Price update keeps payments and supplier');
await as(0);assert.equal((await rows('select * from public.receipt_costs')).length,0,'Director reads costs only through the finance function');

// ---------- 2. standing salary, raises, advances ----------
await deny(1,'select public.set_salary($1,100000)',[ids[6]],/Hisobchi/);await deny(0,'select public.set_salary($1,100000)',[ids[6]],/Hisobchi/);
await as(2);await assert.rejects(db.query('select public.set_salary($1,100000)',[ids[3]]),/Brigadirlar oylik olmaydi/);
await assert.rejects(db.query('select public.set_salary($1,-1)',[ids[6]]),/noto/);await assert.rejects(db.query('select public.set_salary($1,100.001)',[ids[6]]),/noto/);await assert.rejects(db.query("select public.set_salary($1,100,'2026-11-15')",[ids[6]]),/birinchi kunini/);
await assert.rejects(db.query("select public.pay_salary($1,$2,'2026-11-01','advance',20000)",[n(10),ids[6]]),/Avval xodimga oylik belgilang/);
await db.query("select public.set_salary($1,100000,'2026-11-01','Boshlang‘ich')",[ids[6]]);
assert.equal(Number((await rows('select amount from public.salary_rates'))[0].amount),100000);
await db.query("select public.pay_salary($1,$2,'2026-11-01','advance',20000,'Premya')",[n(10),ids[6]]);
let pr=(await rows("select * from public.payroll where employee_id=$1",[ids[6]]))[0];assert.deepEqual([Number(pr.amount),Number(pr.paid)],[100000,20000],'Advance reduces what remains of the standing salary');
await db.query("select public.pay_salary($1,$2,'2026-11-01','advance',20000,'Premya')",[n(10),ids[6]]);assert.equal((await rows('select * from public.payroll_entries')).length,1,'Retry is idempotent');assert.equal(Number((await rows('select paid from public.payroll'))[0].paid),20000);
await assert.rejects(db.query("select public.pay_salary($1,$2,'2026-11-01','advance',30000,'Premya')",[n(10),ids[6]]),/conflict/);
await assert.rejects(db.query("select public.pay_salary($1,$2,'2026-11-01','payment',80000.01)",[n(11),ids[6]]),/Qolgan: 80000/);
await assert.rejects(db.query("select public.pay_salary($1,$2,'2026-11-01','bonus',1)",[n(11),ids[6]]),/turi/);
await db.query("select public.pay_salary($1,$2,'2026-11-01','payment',80000)",[n(11),ids[6]]);assert.equal(Number((await rows('select paid from public.payroll'))[0].paid),100000);
// A raise from December does not rewrite November; from November it does.
await db.query("select public.set_salary($1,150000,'2026-12-01','Oshirildi')",[ids[6]]);assert.equal(Number((await rows("select amount from public.payroll where month='2026-11-01'"))[0].amount),100000);
await db.query("select public.pay_salary($1,$2,'2026-12-01','advance',10000)",[n(12),ids[6]]);assert.equal(Number((await rows("select amount from public.payroll where month='2026-12-01'"))[0].amount),150000,'New month picks the raised salary');
await db.query("select public.pay_salary($1,$2,'2026-11-01','advance',1)",[n(13),ids[6]]).then(()=>assert.fail('November is fully paid'),e=>assert.match(e.message,/Qolgan/));
await assert.rejects(db.query("select public.set_salary($1,5000,'2026-11-01')",[ids[6]]),/oshib ketadi/);
await db.query("select public.set_salary($1,120000,'2026-11-01','Oldingi oydan')",[ids[6]]);assert.equal(Number((await rows("select amount from public.payroll where month='2026-11-01'"))[0].amount),120000);
const history=await rows('select * from public.salary_history order by created_at');assert.equal(history.length,3);assert.equal(Number(history[1].previous),100000);
await as(6);assert.equal((await rows('select * from public.payroll')).length,0,'Employees never read payroll');assert.equal((await rows('select * from public.salary_rates')).length,0);
await as(0);assert.equal((await rows('select * from public.salary_rates')).length+(await rows('select * from public.payroll_entries')).length,0);

// ---------- 3. brigadiers are paid per finished floor ----------
await deny(5,'select public.set_floor_rate($1,3000000)',[ids[3]],/Hisobchi/);
await as(5);await assert.rejects(db.query("select public.complete_floor($1,$2,'A blok','2-qavat')",[n(20),ids[3]]),/qavat narxini belgilashi/);
await as(2);await assert.rejects(db.query('select public.set_floor_rate($1,3000000)',[ids[6]]),/brigadirni/);await assert.rejects(db.query('select public.set_floor_rate($1,0)',[ids[3]]),/noto/);await db.query('select public.set_floor_rate($1,3000000)',[ids[3]]);
await as(5);await db.query("select public.complete_floor($1,$2,'A blok','2-qavat')",[n(20),ids[3]]);await db.query("select public.complete_floor($1,$2,'A blok','2-qavat')",[n(20),ids[3]]);assert.equal((await rows('select * from public.floor_works')).length,1,'Retry is idempotent');
await assert.rejects(db.query("select public.complete_floor($1,$2,' a blok','2-QAVAT')",[n(21),ids[3]]),/allaqachon/);
await assert.rejects(db.query("select public.complete_floor($1,$2,'A blok','3-qavat','2999-01-01')",[n(22),ids[3]]),/Kelajak/);
await assert.rejects(db.query("select public.complete_floor($1,$2,'','1-qavat')",[n(22),ids[10]]),/o‘z obyektingiz/);
await assert.rejects(db.query("select public.complete_floor($1,$2,'','1-qavat')",[n(22),ids[6]]),/brigadirni/);
await db.query("select public.complete_floor($1,$2,'A blok','3-qavat')",[n(22),ids[3]]);
await as(2);await db.query('select public.set_floor_rate($1,4000000)',[ids[3]]);
await as(5);await db.query("select public.complete_floor($1,$2,'A blok','4-qavat')",[n(23),ids[3]]);
const amounts=(await rows('select floor_label,amount from public.floor_works order by floor_label')).map(r=>[r.floor_label,Number(r.amount)]);assert.deepEqual(amounts,[['2-qavat',3000000],['3-qavat',3000000],['4-qavat',4000000]],'A rate change never rewrites finished floors');
await as(6);assert.equal((await rows('select * from public.floor_works')).length,0,'Foreman of another object sees nothing');await assert.rejects(db.query('select public.remove_floor_work($1)',[n(20)]),/topilmadi/);
await deny(3,"select public.complete_floor($1,$2,'A','1')",[n(24),ids[3]],/Prorab/);await deny(3,'select public.pay_floor($1,$2,1)',[n(30),n(20)],/Hisobchi/);
await as(2);await db.query("select public.pay_floor($1,$2,1000000,'Birinchi')",[n(30),n(20)]);await db.query("select public.pay_floor($1,$2,1000000,'Birinchi')",[n(30),n(20)]);assert.equal(Number((await rows('select paid from public.floor_works where id=$1',[n(20)]))[0].paid),1000000,'Payment retry is idempotent');
await assert.rejects(db.query('select public.pay_floor($1,$2,2000000.01)',[n(31),n(20)]),/Qolgan: 2000000/);await assert.rejects(db.query('select public.pay_floor($1,$2,1000000)',[n(30),n(21)]),/conflict|topilmadi/);
await as(5);await assert.rejects(db.query('select public.remove_floor_work($1)',[n(20)]),/o‘chirib bo‘lmaydi/);await db.query('select public.remove_floor_work($1)',[n(23)]);assert.equal((await rows('select * from public.floor_works')).length,2,'Unpaid floor can be removed');
await as(3);assert.equal((await rows('select * from public.floor_works')).length,2,'Brigadier reads own floors');assert.equal((await rows('select * from public.floor_rates')).length,1);assert.equal((await rows('select * from public.floor_payments')).length,1);
await as(4);assert.equal((await rows('select * from public.floor_works')).length+(await rows('select * from public.floor_rates')).length+(await rows('select * from public.floor_payments')).length,0,'Other brigadiers see nothing');
await as(0);assert.equal((await rows('select * from public.floor_works')).length,2,'Director reads every floor (read only since 202612140001)');

// ---------- 4. borrowed tools ----------
await deny(2,"select public.save_tool(null,'Bolg‘a')",[],/Omborchi/);
await as(1);const hammer=(await rows("select public.save_tool(null,'Bolg‘a') id"))[0].id;await assert.rejects(db.query("select public.save_tool(null,' bolg‘a ')"),/allaqachon/);
await db.query("select public.move_tool($1,$2,'add',10)",[n(40),hammer]);
for(const [k,i] of [[41,3],[42,4],[43,8],[44,9]])await db.query("select public.move_tool($1,$2,'loan',2,$3,'2 ta')",[n(k),hammer,ids[i]]);
const stock=async()=>{const r=await rows('select * from public.tool_movements where tool_id=$1',[hammer]);const sum=f=>r.filter(f).reduce((s,m)=>s+m.quantity,0);return {available:sum(m=>['add','return'].includes(m.kind))-sum(m=>['loan','write_off'].includes(m.kind))}};
assert.equal((await stock()).available,2,'10 hammers, 8 lent, 2 left in the warehouse');
await assert.rejects(db.query("select public.move_tool($1,$2,'loan',3,$3)",[n(45),hammer,ids[3]]),/Mavjud: 2/);
await assert.rejects(db.query("select public.move_tool($1,$2,'loan',1,$3)",[n(45),hammer,ids[10]]),/Faol brigadirni/);
await assert.rejects(db.query("select public.move_tool($1,$2,'loan',1,$3)",[n(45),hammer,ids[6]]),/Faol brigadirni/);
await assert.rejects(db.query("select public.move_tool($1,$2,'loan',1)",[n(45),hammer]),/Brigadirni/);await assert.rejects(db.query("select public.move_tool($1,$2,'add',1,$3)",[n(45),hammer,ids[3]]),/Brigadirni/);
for(const q of [0,-1,1.5,'abc'])await assert.rejects(db.query("select public.move_tool($1,$2,'add',$3)",[n(46),hammer,q]),/Miqdor|integer|invalid/i);
await db.query("select public.move_tool($1,$2,'loan',2,$3,'2 ta')",[n(41),hammer,ids[3]]);assert.equal((await rows('select * from public.tool_movements where kind=$1',['loan'])).length,4,'Loan retry is idempotent');
await assert.rejects(db.query("select public.move_tool($1,$2,'loan',1,$3)",[n(41),hammer,ids[3]]),/conflict/);
await db.query("select public.move_tool($1,$2,'return',1,$3)",[n(47),hammer,ids[3]]);assert.equal((await stock()).available,3);
await assert.rejects(db.query("select public.move_tool($1,$2,'return',2,$3)",[n(48),hammer,ids[3]]),/Qo‘lida: 1/);
await db.query("select public.move_tool($1,$2,'lost',1,$3,'Singan')",[n(49),hammer,ids[4]]);assert.equal((await stock()).available,3,'A lost tool does not return to the warehouse');
await assert.rejects(db.query("select public.move_tool($1,$2,'write_off',4)",[n(50),hammer]),/Mavjud: 3/);await assert.rejects(db.query("select public.save_tool($1,'Bolg‘a',true)",[hammer]),/hali mavjud/);
for(const i of [3,4]){await as(i);const mine=await rows('select * from public.tool_movements');assert.ok(mine.length>0&&mine.every(m=>m.brigadier_id===ids[i]),'Brigadier sees only own tool movements');assert.equal((await rows('select * from public.tools')).length,1)}
await as(5);assert.equal((await rows('select * from public.tool_movements')).length,7,'Foreman sees the whole object');await as(6);assert.equal((await rows('select * from public.tool_movements')).length+(await rows('select * from public.tools')).length,0,'Other object sees nothing');
await as(6);assert.equal((await rows('select * from public.tools')).length,0);await deny(3,"select public.move_tool($1,$2,'return',1,$3)",[n(51),hammer,ids[3]],/Omborchi/);await as(0);assert.equal((await rows('select * from public.tools')).length,1,'Director can see tools');

// ---------- 5. income/expense book with files ----------
const file=`${ids[2]}/contract.pdf`,photo=`${ids[2]}/receipt.jpg`,other=`${ids[1]}/foreign.pdf`;
await db.exec('reset role');for(const [name,mime] of [[file,'application/pdf'],[photo,'image/jpeg'],[other,'application/pdf'],[`${ids[2]}/script.exe`,'application/x-msdownload'],[`${ids[2]}/unused.pdf`,'application/pdf']])await db.query("insert into storage.objects(bucket_id,name,metadata) values('finance-files',$1,$2)",[name,{mimetype:mime,size:100}]);
await deny(0,"select public.save_cash_entry($1,'income',100,'2026-11-05','Ijara')",[n(60)],/Hisobchi/);await deny(1,"select public.save_cash_entry($1,'income',100,'2026-11-05','Ijara')",[n(60)],/Hisobchi/);
await as(2);
for(const [args,re] of [[['gift',100,'2026-11-05','X'],/Kirim yoki chiqim/],[['income',0,'2026-11-05','X'],/Summa/],[['income',100,'1999-01-01','X'],/Sana/],[['income',100,'2026-11-05',' '],/Turkum/]])await assert.rejects(db.query("select public.save_cash_entry($1,$2,$3,$4,$5)",[n(60),...args]),re);
await assert.rejects(db.query("select public.save_cash_entry($1,'income',100,'2026-11-05','X','',null,'',$2)",[n(60),[other]]),/Fayl/);
await assert.rejects(db.query("select public.save_cash_entry($1,'income',100,'2026-11-05','X','',null,'',$2)",[n(60),[`${ids[2]}/script.exe`]]),/Fayl/);
await assert.rejects(db.query("select public.save_cash_entry($1,'income',100,'2026-11-05','X','',null,'',$2)",[n(60),Array.from({length:6},(_,i)=>`${ids[2]}/f${i}.pdf`)]),/5 ta/);
await db.query("select public.save_cash_entry($1,'income',25000000,'2026-11-05','Ijara','Mijoz MCHJ',$2,'Shartnoma',$3)",[n(60),A,[file,photo]]);await db.query("select public.save_cash_entry($1,'expense',1500000,'2026-11-06','Kommunal')",[n(61)]);
assert.equal((await rows('select * from public.cash_entries')).length,2);
await db.query("select public.save_cash_entry($1,'income',26000000,'2026-11-05','Ijara','Mijoz MCHJ',$2,'Tuzatildi',$3)",[n(60),A,[file]]);const entry=(await rows('select * from public.cash_entries where id=$1',[n(60)]))[0];assert.deepEqual([Number(entry.amount),entry.note,entry.file_paths],[26000000,'Tuzatildi',[file]],'Entries can be corrected');
await as(0);assert.equal((await rows('select * from public.cash_entries')).length,2,'Director reads the book');
assert.equal((await rows("select * from storage.objects where bucket_id='finance-files'")).map(r=>r.name).join(),file,'Director reads only files attached to entries');
for(const i of [1,3,5,6]){await as(i);assert.equal((await rows('select * from public.cash_entries')).length,0);assert.equal((await rows("select * from storage.objects where bucket_id='finance-files'")).length,0,'Other staff cannot read finance files')}
await as(2);assert.equal((await rows("select * from storage.objects where bucket_id='finance-files'")).length,4,'Accountant reads own uploads and attached files');
assert.equal((await rows('delete from storage.objects where name=$1 returning id',[file])).length,0,'Attached file cannot be deleted');assert.equal((await rows('delete from storage.objects where name=$1 returning id',[`${ids[2]}/unused.pdf`])).length,1,'Unused own upload can be removed');
await assert.rejects(db.query("insert into storage.objects(bucket_id,name,metadata) values('finance-files',$1,$2)",[`${ids[1]}/x.pdf`,{mimetype:'application/pdf',size:1}]),/row-level security/);
await as(1);await assert.rejects(db.query("insert into storage.objects(bucket_id,name,metadata) values('finance-files',$1,$2)",[`${ids[1]}/x.pdf`,{mimetype:'application/pdf',size:1}]),/row-level security/);

// ---------- 6. finance_data carries the new figures; owner admin is audited ----------
for(const i of [0,2]){await as(i);const d=(await rows('select public.finance_data(null) d'))[0].d;assert.equal(d.floors.length,2);assert.equal(d.floor_payments.length,1);assert.equal(d.cash.length,2);assert.equal(d.cash[0].files,1);assert.equal(d.payroll.length,2)}
await as(1);await assert.rejects(db.query('select public.finance_data(null)'),/Hisobchi yoki direktor/);
await as(7);
const act=(target,action,args)=>db.query('select public.admin_act($1,$2,$3) r',[ids[target],action,args]);
await act(2,'set_salary',{p_employee:ids[6],p_amount:130000,p_from:'2026-12-01'});await act(2,'pay_salary',{p_id:n(70),p_employee:ids[6],p_month:'2026-12-01',p_kind:'advance',p_amount:5000});await act(2,'set_floor_rate',{p_brigadier:ids[4],p_amount:2000000});
await act(5,'complete_floor',{p_id:n(71),p_brigadier:ids[4],p_block:'B blok',p_floor:'1-qavat'});await act(2,'pay_floor',{p_id:n(72),p_work:n(71),p_amount:100});await act(5,'remove_floor_work',{p_id:n(71)}).catch(()=>{});
await act(1,'save_tool',{p_id:null,p_name:'Parma'});await act(1,'set_receipt_price',{p_receipt:n(1),p_total:5600000});await act(2,'save_cash_entry',{p_id:n(73),p_kind:'expense',p_amount:10,p_date:'2026-11-07',p_category:'Boshqa',p_paths:[]});
const audited=(await rows('select distinct action from public.admin_audit')).map(r=>r.action);for(const a of ['set_salary','pay_salary','set_floor_rate','complete_floor','pay_floor','save_tool','set_receipt_price','save_cash_entry'])assert.ok(audited.includes(a),'Audited: '+a);
await act(1,'move_tool',{p_id:n(74),p_tool:hammer,p_kind:'return',p_quantity:1,p_brigadier:ids[4],p_note:''});
await db.close();console.log('Staff pay SQL verified: warehouse prices shared with accountant, standing salary/raises/advances with history, per-floor brigade pay, borrowed tools ledger, income/expense book with private files, role isolation, idempotency and audited admin whitelist.');
