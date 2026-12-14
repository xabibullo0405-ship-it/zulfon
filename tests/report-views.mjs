// Server-render the report approval screens: foreman reviews brigadier reports, the director only reads.
import {build} from 'esbuild';
import {mkdir,writeFile,unlink} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const outfile=path.resolve('node_modules/.cache/report-views-test.mjs');await mkdir(path.dirname(outfile),{recursive:true});
const source=`
import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';import assert from 'node:assert/strict';
import {CloudScope} from './src/CloudProvider.jsx';import {CrewReports} from './src/CrewReports.jsx';import {ReportReview} from './src/Management.jsx';import {EmployeeCabinet} from './src/EmployeeAccess.jsx';import {buildAlerts} from './src/lib/alerts.js';import {setLanguage} from './src/i18n/index.js';
const report=(id,person,status,extra={})=>({id,person,title:'Hisobot '+id,text:'Matn '+id,type:'morning',date:'2026-12-10',time:'09:00',status,project:'p1',photos:[],rejectionReason:'',...extra});
const reports=[report('a','br','review'),report('b','br','accepted'),report('c','br','rejected',{rejectionReason:'Rasm yetarli emas'}),report('own','fm','accepted')];
const base={me:{id:'fm',app_role:'employee',position:'Prorab',project_id:'p1'},reports,directory:[{id:'br',name:'Ali Brigadir',position:'Brigadir'},{id:'fm',name:'Vali Prorab',position:'Prorab'}],projects:[{id:'p1',name:'A obyekt'}]};
const render=(node,extra={})=>renderToStaticMarkup(<CloudScope value={{...base,...extra}}>{node}</CloudScope>);
let html=render(<CrewReports/>);
for(const t of ['Brigada hisobotlari','Ali Brigadir','Hisobot a','Ko‘rib chiqish'])assert(html.includes(t),'foreman: '+t);
assert(!html.includes('Hisobot own')&&!html.includes('Hisobot b'),'Own and finished reports are outside the waiting filter');
const review=(canDecide,status='review')=>renderToStaticMarkup(<CloudScope value={{...base,schemaReady:true}}><ReportReview report={report('x','br',status)} person={{name:'Ali Brigadir',role:'Brigadir'}} projectName="A obyekt" onClose={()=>{}} onPdf={()=>{}} canDecide={canDecide}/></CloudScope>);
html=review(true);assert(html.includes('Hisobotni tasdiqlash')&&html.includes('Bekor qilish'),'Foreman can decide');
html=review(false);assert(!html.includes('Hisobotni tasdiqlash')&&!html.includes('Bekor qilish')&&html.includes('Prorab tasdig‘i kutilmoqda'),'Director cannot decide and sees who is waiting');
assert(!review(true,'accepted').includes('Hisobotni tasdiqlash'),'Finished reports have no buttons');
const cabinet=(position,extra={})=>render(<EmployeeCabinet/>,{me:{id:'s',name:'Sinov',app_role:'employee',position,status:'active',employment_status:'employed',access_area:'operations',project_id:'p1'},tasks:[],workers:[],inventory:[],movements:[],receiptCosts:[],sales:[],materialRequests:[],requestLines:[],documents:[],members:[],operationsReady:true,accountingReady:true,...extra});
const has=(h,t)=>h.includes('>'+t+'<');
assert(has(cabinet('Prorab'),'Brigada hisobotlari'),'Foreman tab');
for(const p of ['Brigadir','Omborchi','Hisobchi','Muhandis'])assert(!has(cabinet(p),'Brigada hisobotlari'),p+' has no review tab');
html=cabinet('Brigadir',{reports:[report('mine','s','review'),report('other','br','accepted')]});assert(html.includes('Hisobot mine')&&!html.includes('Hisobot other'),'Employee sees only own reports in My reports');
const alerts=role=>buildAlerts({role,reports,today:'2026-12-10'}).map(a=>a.id);
assert(alerts('foreman').includes('crew')&&!alerts('director').includes('crew'),'Foreman is asked to approve');assert(alerts('director').includes('review')&&!alerts('director').find(a=>false),'Director is only informed');
assert.equal(buildAlerts({role:'director',reports,today:'2026-12-10'}).find(a=>a.id==='review').level,'info');
setLanguage('ru');html=render(<CrewReports/>);assert(html.includes('Отчёты бригады')&&html.includes('Ожидают подтверждения'),'Russian');
console.log('Report views verified: foreman review tab, director read-only dialog, own-report list, alerts and Russian labels.');
`;
try{const result=await build({stdin:{contents:source,resolveDir:process.cwd(),loader:'jsx'},bundle:true,platform:'node',format:'esm',packages:'external',define:{'import.meta.env':'{}'},write:false});await writeFile(outfile,result.outputFiles[0].contents);await import(pathToFileURL(outfile).href)}finally{await unlink(outfile).catch(()=>{})}
