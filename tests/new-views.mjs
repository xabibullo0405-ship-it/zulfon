// Server-render the new screens with realistic data to catch runtime errors the build cannot see.
import {build} from 'esbuild';
import {mkdir,writeFile,unlink} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const outfile=path.resolve('node_modules/.cache/new-views-test.mjs');await mkdir(path.dirname(outfile),{recursive:true});
const source=`
import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';import assert from 'node:assert/strict';
import {CloudScope} from './src/CloudProvider.jsx';import {Dashboard} from './src/Dashboard.jsx';import {Drawings} from './src/Drawings.jsx';import {FinanceReport} from './src/Finance.jsx';import {AlertsBell,AlertList} from './src/Alerts.jsx';import {Warehouse} from './src/SiteOperations.jsx';import {OfflineBanner} from './src/Offline.jsx';import {Tools} from './src/Tools.jsx';import {Floors} from './src/Floors.jsx';import {Salaries} from './src/Salaries.jsx';import {Cashbook} from './src/Cashbook.jsx';import {EmployeeCabinet} from './src/EmployeeAccess.jsx';import {setLanguage} from './src/i18n/index.js';
const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tashkent'}).format(new Date()),todayMonth=today.slice(0,7);
const projects=[{id:'p1',name:'Zulfon Residence',city:'Toshkent',block_count:2,floor_count:9,progress:40,planned_finish:'2999-01-01'}];
const documents=[{id:'d1',project_id:'p1',name:'Reja A1',path:'x/p1/a.pdf',block_label:'A blok',floor_label:'1-qavat',section:'Arxitektura'},{id:'d2',project_id:'p1',name:'Elektr B',path:'x/p1/b.pdf',block_label:'B blok',floor_label:'2-qavat',section:'Elektr'},{id:'d3',project_id:'p1',name:'Eski hujjat',path:'x/p1/c.pdf',block_label:'',floor_label:'',section:'Boshqa'}];
const inventory=[{id:'i1',project_id:'p1',name:'Sement',unit:'qop',quantity:5,min_quantity:10,archived:false}];
const tasks=[{id:1,status:'late',progress:10,due:'2000-01-01',projectId:'p1',title:'Kechikkan'}];
const base={projects,documents,inventory,tasks,reports:[{id:'r',status:'review',project:'p1',date:today}],people:[{id:'w',report:false}],sales:[{price:100,paid:40}],movements:[],receiptCosts:[],tools:[],toolMovements:[],floorWorks:[],floorRates:[],floorPayments:[],salaryHistory:[],payrollEntries:[],payroll:[],cashEntries:[],extrasReady:true,directory:[],allocationLabels:[],operationsReady:true,rpc:async()=>{},queryRpc:async()=>({data:null,error:null})};
const scope=(me,extra,node)=>renderToStaticMarkup(<CloudScope value={{...base,me,...extra}}>{node}</CloudScope>);
const director={id:'d',app_role:'director',position:'Direktor'};
let html=scope(director,{},<Dashboard onNavigate={()=>{}}/>);
for(const text of ['Zulfon Residence','40%','60','Kam qolgan materiallar','Muddati o‘tgan topshiriqlar','Prorab tasdig‘ini kutayotgan hisobotlar'])assert(html.includes(text),'Dashboard: '+text);
html=scope(director,{},<Drawings manage/>);
for(const text of ['Reja A1','Elektr B','Eski hujjat','Chizma qo‘shish','Barcha bloklar','A blok','B blok','Blok/qavat belgilanmagan'])assert(html.includes(text),'Drawings(director): '+text);
html=scope({id:'e',app_role:'employee',position:'Brigadir',project_id:'p1'},{},<Drawings/>);
assert(html.includes('Reja A1')&&!html.includes('Chizma qo‘shish')&&!html.includes('O‘chirish'),'Employees view drawings but cannot manage them');
html=scope({id:'e',app_role:'employee',position:'Brigadir',project_id:null},{documents:[]},<Drawings/>);assert(html.includes('Direktor profilingizga obyekt biriktirishi kerak.'));
html=scope(director,{},<FinanceReport/>);assert(html.includes('Moliyaviy hisobot')&&html.includes('Excel yuklab olish')&&html.includes('Barcha obyektlar'));
html=scope({id:'w',app_role:'employee',position:'Omborchi',project_id:'p1'},{},<Warehouse/>);assert(html.includes('Kam qoldi')&&html.includes('ta materialning qoldig‘i minimal darajaga yetgan'),'Low stock badge and notice');
html=scope({id:'b',app_role:'employee',position:'Brigadir',project_id:'p1'},{},<Warehouse/>);assert(!html.includes('minimal darajaga'),'Brigadier gets no stock notice');
html=renderToStaticMarkup(<AlertsBell alerts={[{id:'a',level:'danger',title:'Kam qolgan materiallar',count:2,text:'Omborda qoldiq minimal darajaga yetgan.',page:'warehouse'}]} onPick={()=>{}}/>);assert(html.includes('>1<'));
assert(renderToStaticMarkup(<AlertList alerts={[]} onPick={()=>{}}/>).includes('Yangi bildirishnomalar yo‘q'));
assert.equal(renderToStaticMarkup(<OfflineBanner/>),'');
setLanguage('ru');html=scope(director,{},<Dashboard onNavigate={()=>{}}/>);assert(html.includes('Материалы на исходе')&&html.includes('Просроченные задания'),'Russian dashboard');
html=scope(director,{},<Drawings manage/>);assert(html.includes('Добавить чертёж')&&html.includes('Архитектура'),'Russian drawings');

// ---- staff pay, tools, cash book ----
setLanguage('uz');
const toolList=[{id:'t1',project_id:'p1',name:'Bolg‘a',archived:false}],toolLedger=[{id:'m1',tool_id:'t1',project_id:'p1',kind:'add',quantity:10,created_at:'2026-11-01T08:00:00Z'},{id:'m2',tool_id:'t1',project_id:'p1',kind:'loan',quantity:2,brigadier_id:'br',created_at:'2026-11-02T08:00:00Z'}];
const directory=[{id:'br',name:'Ali Brigadir',position:'Brigadir',app_role:'employee',project_id:'p1'}];
html=scope({id:'w',app_role:'employee',position:'Omborchi',project_id:'p1'},{tools:toolList,toolMovements:toolLedger,directory},<Tools/>);
for(const text of ['Bolg‘a','Asbob qo‘shish','Ali Brigadir: 2','Berish','Qaytarish'])assert(html.includes(text),'Tools(warehouse): '+text+' :: '+html.slice(0,600));
html=scope({id:'f',app_role:'employee',position:'Prorab',project_id:'p1'},{tools:toolList,toolMovements:toolLedger,directory},<Tools/>);assert(html.includes('Bolg‘a')&&!html.includes('Asbob qo‘shish'),'Foreman reads tools but cannot change them');
html=scope({id:'br',app_role:'employee',position:'Brigadir',project_id:'p1'},{tools:toolList,toolMovements:toolLedger.slice(1),directory},<Tools/>);assert(html.includes('Qo‘limdagi asboblar')&&html.includes('Bolg‘a')&&html.includes('>2<')&&!html.includes('Asbob qo‘shish'),'Brigadier sees what he holds');
html=scope({id:'br',app_role:'employee',position:'Brigadir',project_id:'p1'},{tools:[],toolMovements:[],directory},<Tools/>);assert(html.includes('Qo‘lingizda asbob yo‘q.'));
const works=[{id:'w1',brigadier_id:'br',project_id:'p1',block_label:'A blok',floor_label:'2-qavat',completed_on:'2026-11-10',amount:3000000,paid:1000000,note:'',created_at:'2026-11-10T08:00:00Z'}];
html=scope({id:'f',app_role:'employee',position:'Prorab',project_id:'p1'},{floorWorks:works.map(w=>({...w,paid:0})),floorRates:[],directory},<Floors/>);for(const text of ['Qavat tugadi','A blok · 2-qavat','Ali Brigadir','O‘chirish'])assert(html.includes(text),'Floors(foreman): '+text);assert(!html.includes('To‘lov</button>'),'Foreman does not pay');
html=scope({id:'br',app_role:'employee',position:'Brigadir',project_id:'p1'},{floorWorks:works,floorRates:[{brigadier_id:'br',amount:3000000}],directory},<Floors/>);assert(html.includes('Qavatlarim')&&html.includes('A blok · 2-qavat')&&!html.includes('Qavat tugadi')&&!html.includes('O‘chirish'),'Brigadier reads only');
html=scope({id:'a',app_role:'employee',position:'Hisobchi'},{floorWorks:works,floorRates:[],directory},<Floors/>);assert(html.includes('Qavat narxi')&&html.includes('To‘lov')&&html.includes('Qavat tugadi'),'Accountant sets rates and pays');
const staff=[{id:'e1',name:'Vali Xodim',position:'Muhandis',employment_status:'employed'},{id:'e2',name:'Sami Xodim',position:'Omborchi',employment_status:'employed'}];
const salaryHistory=[{id:'h',employee_id:'e1',effective_month:'2026-01-01',amount:100000,previous:null,created_at:'1',note:''}],payrollEntries=[{id:'x',employee_id:'e1',month:'2026-11-01',kind:'advance',amount:20000,created_at:'2'}];
html=scope({id:'a',app_role:'employee',position:'Hisobchi'},{salaryHistory,payrollEntries,payroll:[{employee_id:'e1',month:'2026-11-01',amount:100000,paid:20000}]},<Salaries staff={staff} month="2026-11"/>);
for(const text of ['Vali Xodim','Oylikni oshirish','Oylik belgilash','Premya / avans','Belgilanmagan'])assert(html.includes(text),'Salaries: '+text);assert(/80[\s\u00a0\u202f,.]?000/.test(html),'Remaining 80 000 after a 20 000 advance');
const book=[{id:'c1',kind:'income',amount:25000000,entry_date:todayMonth+'-05',category:'Ijara',counterparty:'Mijoz MCHJ',project_id:null,note:'Shartnoma',file_paths:['a/b.pdf'],created_at:'1'}];
html=scope({id:'a',app_role:'employee',position:'Hisobchi'},{cashEntries:book},<Cashbook/>);for(const text of ['Yangi yozuv','Ijara','Mijoz MCHJ','Tahrirlash'])assert(html.includes(text),'Cashbook(accountant): '+text);
html=scope(director,{cashEntries:book},<Cashbook/>);assert(html.includes('Ijara')&&!html.includes('Yangi yozuv')&&!html.includes('Tahrirlash'),'Director reads the book only');
// Cabinet tabs: the seller loses reports and drawings, the accountant gains the new sections.
const cabinet=(position,access)=>scope({id:'s',name:'Sinov',app_role:'employee',position,status:'active',employment_status:'employed',access_area:access,project_id:'p1'},{reports:[],tasks:[],workers:[],inventory:[],movements:[],saveProfile:()=>{},refresh:()=>{},signOut:()=>{},accountingReady:true},<EmployeeCabinet/>);
html=cabinet('Sotuvchi','sales');assert(!html.includes('>Chizmalar<')&&!html.includes('>Hisobotlar<')&&html.includes('>Sotuvlar<')&&html.includes('>Mijozlar<'),'Seller cabinet has no reports or drawings tabs');
html=cabinet('Muhandis','operations');assert(html.includes('>Chizmalar<')&&html.includes('>Hisobotlar<'),'Others keep both');
html=cabinet('Hisobchi','operations');for(const text of ['Brigadir qavatlari','Kirim / chiqim','Xodimlar va oyliklar','Ombor xarajatlari'])assert(html.includes('>'+text+'<'),'Accountant tab: '+text);
html=cabinet('Prorab','operations');assert(html.includes('>Qavatlar<'),'Foreman tab');html=cabinet('Brigadir','operations');assert(html.includes('>Qavatlarim<'),'Brigadier tab');
setLanguage('ru');html=scope({id:'w',app_role:'employee',position:'Omborchi',project_id:'p1'},{tools:toolList,toolMovements:toolLedger,directory},<Tools/>);assert(html.includes('Инструменты и оборудование')&&html.includes('Выдать'),'Russian tools');setLanguage('uz');
console.log('New views verified: dashboard KPIs, role-based drawings library, finance screen, low-stock badge/notice, alerts, tools, floor pay, salaries, cash book, role tabs and Russian labels.');
`;
try{const result=await build({stdin:{contents:source,resolveDir:process.cwd(),loader:'jsx'},bundle:true,platform:'node',format:'esm',packages:'external',define:{'import.meta.env':'{}'},write:false});await writeFile(outfile,result.outputFiles[0].contents);await import(pathToFileURL(outfile).href)}finally{await unlink(outfile).catch(()=>{})}
