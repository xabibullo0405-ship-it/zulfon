// Server-render the new screens with realistic data to catch runtime errors the build cannot see.
import {build} from 'esbuild';
import {mkdir,writeFile,unlink} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const outfile=path.resolve('node_modules/.cache/new-views-test.mjs');await mkdir(path.dirname(outfile),{recursive:true});
const source=`
import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';import assert from 'node:assert/strict';
import {CloudScope} from './src/CloudProvider.jsx';import {Dashboard} from './src/Dashboard.jsx';import {Drawings} from './src/Drawings.jsx';import {FinanceReport} from './src/Finance.jsx';import {AlertsBell,AlertList} from './src/Alerts.jsx';import {Warehouse} from './src/SiteOperations.jsx';import {OfflineBanner} from './src/Offline.jsx';import {setLanguage} from './src/i18n/index.js';
const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tashkent'}).format(new Date());
const projects=[{id:'p1',name:'Zulfon Residence',city:'Toshkent',block_count:2,floor_count:9,progress:40,planned_finish:'2999-01-01'}];
const documents=[{id:'d1',project_id:'p1',name:'Reja A1',path:'x/p1/a.pdf',block_label:'A blok',floor_label:'1-qavat',section:'Arxitektura'},{id:'d2',project_id:'p1',name:'Elektr B',path:'x/p1/b.pdf',block_label:'B blok',floor_label:'2-qavat',section:'Elektr'},{id:'d3',project_id:'p1',name:'Eski hujjat',path:'x/p1/c.pdf',block_label:'',floor_label:'',section:'Boshqa'}];
const inventory=[{id:'i1',project_id:'p1',name:'Sement',unit:'qop',quantity:5,min_quantity:10,archived:false}];
const tasks=[{id:1,status:'late',progress:10,due:'2000-01-01',projectId:'p1',title:'Kechikkan'}];
const base={projects,documents,inventory,tasks,reports:[{id:'r',status:'review',project:'p1',date:today}],people:[{id:'w',report:false}],sales:[{price:100,paid:40}],movements:[],directory:[],allocationLabels:[],operationsReady:true,rpc:async()=>{},queryRpc:async()=>({data:null,error:null})};
const scope=(me,extra,node)=>renderToStaticMarkup(<CloudScope value={{...base,me,...extra}}>{node}</CloudScope>);
const director={id:'d',app_role:'director',position:'Direktor'};
let html=scope(director,{},<Dashboard onNavigate={()=>{}}/>);
for(const text of ['Zulfon Residence','40%','60','Kam qolgan materiallar','Muddati o‘tgan topshiriqlar','Tekshirilishi kerak hisobotlar'])assert(html.includes(text),'Dashboard: '+text);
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
console.log('New views verified: dashboard KPIs, role-based drawings library, finance screen, low-stock badge/notice, alerts and Russian labels.');
`;
try{const result=await build({stdin:{contents:source,resolveDir:process.cwd(),loader:'jsx'},bundle:true,platform:'node',format:'esm',packages:'external',define:{'import.meta.env':'{}'},write:false});await writeFile(outfile,result.outputFiles[0].contents);await import(pathToFileURL(outfile).href)}finally{await unlink(outfile).catch(()=>{})}
