// Real browser + real migrations: Supabase HTTP calls are answered by PGlite running every SQL
// migration, so RLS and the functions are exercised end to end. Needs a dev server (BASE_URL).
import {PGlite} from '@electric-sql/pglite';
import {chromium} from 'playwright';
import ExcelJS from 'exceljs';
import {readFile,readdir,mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const base=process.env.BASE_URL||'http://localhost:3000',api='https://pumkmcpekrbshcvfojim.supabase.co',shots=process.env.SCREENSHOTS||'';
const db=new PGlite(),source=await readFile('tests/database.mjs','utf8'),blocks=[...source.matchAll(/await db.exec\(`([\s\S]*?)`\);/g)].map(m=>m[1]);
await db.exec(blocks[0]);await db.exec(await readFile('supabase/migrations/202610150001_initial.sql','utf8'));await db.exec(blocks[1]);
for(const file of (await readdir('supabase/migrations')).filter(f=>f.endsWith('.sql')&&f!=='202610150001_initial.sql').sort())await db.exec(await readFile('supabase/migrations/'+file,'utf8'));
const people={direktor:'Direktor',ombor:'Omborchi',brigadir:'Brigadir',prorab:'Prorab',hisobchi:'Hisobchi'},ids={};let n=0;
// One database connection: requests are answered one at a time, each as its own user.
let queue=Promise.resolve();
const asUser=(id,fn)=>{const run=queue.then(async()=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('set role authenticated');return fn()});queue=run.catch(()=>{});return run};
for(const [login,position] of Object.entries(people)){ids[login]=`98000000-0000-4000-8000-${String(++n).padStart(12,'0')}`;await db.exec('reset role');await db.query('insert into auth.users(id,raw_app_meta_data) values($1,$2)',[ids[login],{themelio_role:login==='direktor'?'director':'employee',login,position}]);await asUser(ids[login],()=>db.query("select public.complete_profile($1,'+998901234567','e2e@example.com','Manzil',null)",[position+' Sinov']))}
const site=await asUser(ids.direktor,async()=>(await db.query("select public.save_site(null,'Sinov obyekt','Manzil',2,9,current_date+300,10) id")).rows[0].id);
for(const login of ['ombor','brigadir','prorab'])await asUser(ids.direktor,()=>db.query('select public.assign_employee_project($1,$2)',[ids[login],site]));
await asUser(ids.ombor,async()=>{const item=(await db.query("select public.save_inventory_item(null,'Sement','qop',false) id")).rows[0].id,receipt='99000000-0000-4000-8000-000000000001';await db.query("select public.move_inventory($1,$2,'receipt',200,null,null,'Kirim')",[receipt,item]);await db.query('select public.set_receipt_price($1,10000000)',[receipt])});

const signatures=new Map();
async function callRpc(name,args){
 let sig=signatures.get(name);
 if(!sig){await db.exec('reset role');const r=(await db.query("select p.proretset,p.proargnames names,array(select format_type(t,null) from unnest(p.proargtypes) t) types from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname=$1",[name])).rows[0];if(!r)return null;sig=r;signatures.set(name,sig)}
 return sig;
}
async function rest(userId,url,method,body){
 const path=url.pathname;
 if(path.startsWith('/rest/v1/rpc/')){
  const name=path.split('/').pop(),sig=await callRpc(name,body);
  if(!sig)return [404,{code:'PGRST202',message:'Function not found'}];
  const keys=Object.keys(body||{}),values=keys.map(k=>{const type=sig.types[sig.names.indexOf(k)];return type==='jsonb'&&body[k]!==null?JSON.stringify(body[k]):body[k]});
  const list=keys.map((k,i)=>`${k} => $${i+1}`).join(',');
  return asUser(userId,async()=>{const sql=sig.proretset?`select coalesce(json_agg(x),'[]') r from public.${name}(${list}) x`:`select to_json(public.${name}(${list})) r`;return [200,(await db.query(sql,values)).rows[0].r]});
 }
 const table=path.split('/').pop(),order=(url.searchParams.get('order')||'').split(',').filter(Boolean).map(o=>{const [column,direction]=o.split('.');assert.match(column,/^[a-z_]+$/);return column+(direction==='desc'?' desc':' asc')});
 assert.match(table,/^[a-z_]+$/);
 const sql=`select coalesce(json_agg(t),'[]') r from (select * from public.${table}${order.length?' order by '+order.join(','):''} offset ${Number(url.searchParams.get('offset')||0)} limit ${Number(url.searchParams.get('limit')||1000)}) t`;
 return asUser(userId,async()=>[200,(await db.query(sql)).rows[0].r]);
}
const jwt=id=>[{alg:'HS256',typ:'JWT'},{sub:id,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.fixture';
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_PATH||undefined});
const errors=[],failures=[];
async function open(login,viewport={width:1440,height:1000}){
 const context=await browser.newContext({viewport,serviceWorkers:'block',acceptDownloads:true});
 await context.routeWebSocket('**',ws=>ws.close());
 await context.route(api+'/**',async route=>{
  const request=route.request(),url=new URL(request.url()),send=(status,body)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
  try{
   const body=request.postData()?JSON.parse(request.postData()):{};
   if(url.pathname==='/auth/v1/token'){const name=String(body.email).split('@')[0];return send(200,{access_token:jwt(ids[name]),refresh_token:'r',token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,user:{id:ids[name],email:body.email,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}}})}
   const userId=JSON.parse(Buffer.from(request.headers().authorization.split('.')[1],'base64url')).sub;
   const [status,result]=await rest(userId,url,request.method(),body);return send(status,result);
  }catch(e){failures.push(url.pathname+': '+e.message);return send(400,{message:e.message,code:e.code})}
 });
 const page=await context.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(login+': '+e.message));page.on('dialog',d=>d.accept());
 await page.goto(base);await page.getByRole('textbox',{name:'Login',exact:true}).fill(login);await page.getByLabel('Parol',{exact:true}).fill('x-password');await page.getByRole('button',{name:'Kabinetga kirish',exact:true}).click();
 return page;
}
const shot=async(page,name)=>{if(shots){await mkdir(shots,{recursive:true});await page.screenshot({path:`${shots}/${name}.png`,fullPage:true})}};
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const tab=(page,name)=>page.locator('.employee-navigation').getByRole('button',{name,exact:true});
const one=async sql=>{await queue;await db.exec('reset role');return (await db.query(sql)).rows[0]};
try{
 // Director uploads the estimate from Excel.
 const director=await open('direktor');
 await director.locator('.nav-item').filter({hasText:'Material nazorati'}).click();
 await director.getByRole('combobox',{name:'Obyekt',exact:true}).last().selectOption(site).catch(()=>{});
 await director.locator('.consumption .tabs').getByRole('button',{name:'Normalar',exact:true}).click();
 const book=new ExcelJS.Workbook(),sheet=book.addWorksheet('Norma');
 sheet.addRow(['Ish turi','Material','O‘lchov birligi','Reja miqdori']);sheet.addRow(['Suvoq','Sement','qop',100]);sheet.addRow(['Beton quyish','Armatura','kg',500]);
 await director.locator('.norm-panel input[type=file]').setInputFiles({name:'smeta.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(await book.xlsx.writeBuffer())});
 await director.getByRole('dialog').getByText('Yangi material yaratiladi').waitFor();await shot(director,'1-excel-preview');
 await button(director,'Tasdiqlab yuklash').click();await director.getByRole('dialog').waitFor({state:'hidden'});
 assert.equal(Number((await one('select count(*) c from public.material_norms')).c),2);
 // A brigadier without a block is locked until the foreman assigns one.
 const brigadier=await open('brigadir',{width:390,height:844});
 await brigadier.getByRole('heading',{name:'Sizga blok biriktirilmagan',exact:true}).waitFor();assert.equal(await tab(brigadier,'Ombor').count(),0);await shot(brigadier,'2-locked-mobile');
 const foreman=await open('prorab',{width:820,height:1100});
 await tab(foreman,'Brigada bloklari').click();await foreman.getByRole('checkbox',{name:'A blok'}).check();await shot(foreman,'2-assign-tablet');await button(foreman,'Bloklarni saqlash').click();await foreman.getByText('Bloklar saqlandi.').waitFor();
 // Brigadier asks for more cement than the plan allows.
 await brigadier.reload();
 await tab(brigadier,'So‘rovlarim').click();await button(brigadier,'Yangi so‘rov').click();
 const form=brigadier.getByRole('dialog');
 await form.locator('select[name=work]').selectOption({label:'Suvoq'});await form.locator('select[name=block]').selectOption('A blok');await form.locator('input[name=floor]').fill('2-qavat');
 await form.locator('.request-row select').selectOption({label:'Sement (qop)'});await form.locator('.request-row input').fill('120');await shot(brigadier,'2-request-mobile');
 await button(brigadier,'Prorabga yuborish').click();await brigadier.getByRole('dialog').waitFor({state:'hidden'});
 // Foreman sees the plan next to the request and approves less.
 await foreman.reload();
 await tab(foreman,'Material so‘rovlari').click();await foreman.getByText('So‘rov normadan oshirib yuboradi').waitFor();
 await foreman.getByRole('spinbutton',{name:'Tasdiqlayman Sement',exact:true}).fill('110');await shot(foreman,'3-approval-tablet');
 await button(foreman,'Tasdiqlash').click();await foreman.getByText('Bu holatda so‘rovlar yo‘q.').waitFor();
 // Warehouse issues against the approved request.
 const warehouse=await open('ombor');
 await tab(warehouse,'Material so‘rovlari').click();await shot(warehouse,'4-warehouse-issue');
 await warehouse.locator('.issue-form').getByRole('button',{name:'Berish',exact:true}).click();await warehouse.getByText('Bu holatda so‘rovlar yo‘q.').waitFor();
 assert.equal(Number((await one("select quantity from public.inventory_items where name='Sement'")).quantity),90);
 // Brigadier records usage with work type and place.
 await brigadier.reload();await tab(brigadier,'Ombor').click();await button(brigadier,'Ishlatildi').click();
 const use=brigadier.getByRole('dialog');await use.locator('input[name=quantity]').fill('105');await use.locator('select[name=work]').selectOption({label:'Suvoq'});assert.deepEqual(await use.locator('select[name=block] option:not([disabled])').allTextContents(),['A blok'],'Only the assigned block');await use.locator('select[name=block]').selectOption('A blok');await use.locator('input[name=floor]').fill('2-qavat');
 await button(brigadier,'Sarfni tasdiqlash').click();await brigadier.getByRole('dialog').waitFor({state:'hidden'});
 assert.equal((await one("select note from public.inventory_movements where kind='usage'")).note,'Suvoq · A blok · 2-qavat');
 // Director and foreman see what the brigadier took, used and still holds.
 await director.reload();await director.locator('.nav-item').filter({hasText:'Brigada materiallari'}).click();
 await director.locator('.brigade-summary').getByRole('button',{name:'Brigadir Sinov',exact:true}).first().click();await director.locator('.brigade-entries').getByRole('cell',{name:'A blok · 2-qavat',exact:true}).waitFor();await shot(director,'4-brigade-materials');
 await foreman.reload();await tab(foreman,'Brigada materiallari').click();await foreman.locator('.brigade-summary td').getByText('105',{exact:true}).waitFor();await shot(foreman,'4-brigade-materials-tablet');
 // Daily report: the day's materials and work reports, as a screen, an Excel file and a PDF.
 await asUser(ids.prorab,()=>db.query("select public.submit_report('Kun yakuni','Suvoq ishlari bajarildi','evening',(now() at time zone 'Asia/Tashkent')::date)"));
 await director.reload();await director.locator('.nav-item').filter({hasText:'Kunlik hisobot'}).click();
 await director.locator('.daily-work').getByText('Suvoq ishlari bajarildi').waitFor();await director.locator('.daily-usage').getByRole('cell',{name:'105 qop',exact:true}).waitFor();await shot(director,'4-daily');
 for(const [name,file] of [['Excel yuklab olish',/kunlik.*\.xlsx$/],['PDF yuklab olish',/kunlik.*\.pdf$/]]){const got=director.waitForEvent('download');await director.locator('.daily').getByRole('button',{name,exact:true}).click();assert.match((await got).suggestedFilename(),file)}
 await foreman.reload();await tab(foreman,'Kunlik hisobot').click();await foreman.locator('.daily-work').getByText('Kun yakuni').waitFor();await shot(foreman,'4-daily-tablet');
 // Concrete: the foreman records a pour, the accountant prices it, the director reads and downloads the month.
 await foreman.reload();await tab(foreman,'Beton nazorati').click();await button(foreman,'Beton kiritish').click();
 const pour=foreman.getByRole('dialog');await pour.locator('select[name=block]').selectOption('A blok');await pour.locator('input[name=floor]').fill('3-qavat');await pour.locator('input[name=part]').fill('Plita (yopma)');await pour.locator('input[name=volume]').fill('24.5');await pour.locator('input[name=grade]').fill('M300');await pour.locator('select[name=brigadier]').selectOption({label:'Brigadir Sinov'});await pour.locator('input[name=supplier]').fill('Toshkent beton');await pour.locator('input[name=truck]').fill('01A123BC');
 await shot(foreman,'4-concrete-form');await pour.getByRole('button',{name:'Saqlash',exact:true}).click();await pour.waitFor({state:'hidden'});await foreman.locator('.concrete-entries').getByRole('cell',{name:'Toshkent beton · 01A123BC'}).waitFor();await shot(foreman,'4-concrete-foreman');
 const accountant=await open('hisobchi');await tab(accountant,'Beton nazorati').click();await button(accountant,'Narx kiritish').click();const cost=accountant.getByRole('dialog');await cost.locator('input[name=total]').fill('14700000');await cost.getByRole('button',{name:'Saqlash',exact:true}).click();await cost.waitFor({state:'hidden'});await button(accountant,'Narxni o‘zgartirish').waitFor();
 await director.reload();await director.locator('.nav-item').filter({hasText:'Beton nazorati'}).click();await director.locator('.concrete-total').getByText(/14\D700\D000/).waitFor();await director.locator('.concrete-parts').getByRole('cell',{name:'Plita (yopma)',exact:true}).waitFor();await shot(director,'4-concrete-director');
 for(const [name,file] of [['Excel yuklab olish',/beton.*\.xlsx$/],['PDF yuklab olish',/beton.*\.pdf$/]]){const got=director.waitForEvent('download');await director.locator('.concrete').getByRole('button',{name,exact:true}).click();assert.match((await got).suggestedFilename(),file)}
 // Director sees the overspend, the money value and downloads the report.
 await director.reload();await director.locator('.kpi-card').filter({hasText:'Normadan oshgan materiallar'}).locator('.stat-value').filter({hasText:'1'}).waitFor();await shot(director,'5-dashboard');
 await director.locator('.nav-item').filter({hasText:'Material nazorati'}).click();await director.locator('.consumption .badge.danger').filter({hasText:'Normadan oshgan'}).waitFor();await director.getByText('105%').first().waitFor();await shot(director,'6-plan-fact');
 await director.locator('.consumption .tabs').getByRole('button',{name:'Sarf tahlili',exact:true}).click();await director.getByText(/5\D250\D000/).first().waitFor();await shot(director,'7-analysis');
 const download=director.waitForEvent('download');await director.locator('.consumption').getByRole('button',{name:'Excel yuklab olish',exact:true}).click();assert.match((await download).suggestedFilename(),/material-nazorati.*\.xlsx$/);
 await director.setViewportSize({width:390,height:844});await director.waitForTimeout(600);await shot(director,'8-analysis-mobile');
 const overflow=await brigadier.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);assert.ok(overflow<=1,'Brigadier phone view has no horizontal page scroll: '+overflow);
 assert.deepEqual(errors,[],'No page errors');
 console.log('Material control browser flow passed on real migrations: Excel estimate upload, brigadier request, foreman approval with plan context, warehouse issue, structured usage, dashboard overspend, plan/analysis with value and report download.');
}catch(e){console.error('Server-side failures:',failures.slice(-8),'Page errors:',errors);throw e}finally{await browser.close();await db.close()}
