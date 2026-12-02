// Server-render the material control and request screens for every role.
import {build} from 'esbuild';
import {mkdir,writeFile,unlink} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const outfile=path.resolve('node_modules/.cache/material-views-test.mjs');await mkdir(path.dirname(outfile),{recursive:true});
const source=`
import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';import assert from 'node:assert/strict';
import {CloudScope} from './src/CloudProvider.jsx';import {ConsumptionView,Consumption} from './src/Consumption.jsx';import {Requests} from './src/Requests.jsx';import {UsageFields,recordUsage} from './src/UsageFields.jsx';import {EmployeeCabinet} from './src/EmployeeAccess.jsx';import {setLanguage} from './src/i18n/index.js';
const workTypes=[{id:'w1',name:'Suvoq',archived:false},{id:'w2',name:'Eski ish',archived:true}];
const data={money:true,projects:[{id:'p1',name:'A obyekt',block_count:2,floor_count:3}],items:[{id:'c',project_id:'p1',name:'Sement',unit:'qop',archived:false}],work_types:workTypes,people:[{id:'br',name:'Ali Brigadir'}],norms:[{id:'n',project_id:'p1',work_type_id:'w1',item_id:'c',planned:100}],changes:[{project_id:'p1',work_type_id:'w1',item_id:'c',previous:null,planned:100,changed_by:'Direktor',created_at:'2026-12-01T08:00:00Z'}],
 movements:[{id:'r',project_id:'p1',item_id:'c',kind:'receipt',quantity:500,created_at:'2026-12-01T08:00:00Z'},{id:'u',project_id:'p1',item_id:'c',kind:'usage',quantity:120,brigadier_id:'br',work_type_id:'w1',block_label:'A blok',floor_label:'2-qavat',operation_id:'o',note:'Tashqi devor',created_at:new Date().toISOString()}],costs:[{receipt_id:'r',total:25000000}]};
const view=(me,startTab,extra={})=>renderToStaticMarkup(<ConsumptionView data={{...data,...extra}} me={me} projectId="p1" setProjectId={()=>{}} mutate={async()=>{}} startTab={startTab}/>);
const director={app_role:'director',position:'Direktor'},foreman={app_role:'employee',position:'Prorab'},warehouse={app_role:'employee',position:'Omborchi'},engineer={app_role:'employee',position:'Muhandis'};
let html=view(director,'plan');for(const t of ['Sement','Suvoq','Normadan oshgan','120%','Normalar','Material bo‘yicha jami'])assert(html.includes(t),'plan: '+t);
html=view(director,'analysis');for(const t of ['Guruhlash','Sarflangan material qiymati','6'])assert(html.includes(t),'analysis: '+t);
html=view(foreman,'analysis',{money:false,costs:[]});assert(!html.includes('Qiymat')&&!html.includes('so‘m'),'No money without price rights');
html=view(foreman,'entries');for(const t of ['Ali Brigadir','A blok · 2-qavat','Tashqi devor','O‘zgartirish'])assert(html.includes(t),'entries: '+t);assert(!html.includes('>Normalar<'),'Foreman does not manage norms');
assert(!view(warehouse,'entries').includes('text-btn'),'Warehouse only reads');
for(const me of [director,engineer]){html=view(me,'norms');for(const t of ['Excel yuklash','Shablon (Excel)','Normani saqlash','Norma o‘zgarishlari tarixi'])assert(html.includes(t),'norms: '+t)}
assert(!view(foreman,'norms').includes('Excel yuklash'));
const base={workTypes,projects:data.projects,directory:[{id:'br',name:'Ali Brigadir'}],allocationLabels:[],catalogue:[],inventory:[],materialsReady:true,rpc:async()=>{},normStatus:[{project_id:'p1',work_type_id:'w1',item_id:'c',planned:100,used:90}]};
const request=status=>({id:'q',project_id:'p1',brigadier_id:'br',work_type_id:'w1',block_label:'A blok',floor_label:'3-qavat',status,note:'Tezroq',decision_note:'',needed_on:'2027-01-05',created_at:'2026-12-01T08:00:00Z'});
const line=extra=>[{id:'l',request_id:'q',item_id:'c',requested:20,approved:null,issued:0,...extra}];
const render=(me,extra,node=<Requests/>)=>renderToStaticMarkup(<CloudScope value={{...base,me,...extra}}>{node}</CloudScope>);
html=render({id:'f',app_role:'employee',position:'Prorab',project_id:'p1'},{materialRequests:[request('pending')],requestLines:line(),inventory:[{id:'c',name:'Sement',unit:'qop',quantity:50}]});
for(const t of ['Suvoq · A blok · 3-qavat','Ali Brigadir','Reja: 100','So‘rov normadan oshirib yuboradi','Tasdiqlash','Rad etish'])assert(html.includes(t),'foreman: '+t);assert(!html.includes('Yangi so‘rov'));
html=render({id:'w',app_role:'employee',position:'Omborchi',project_id:'p1'},{materialRequests:[request('approved')],requestLines:line({approved:15,issued:5}),inventory:[{id:'c',name:'Sement',unit:'qop',quantity:4}]});
for(const t of ['Berish','So‘rovni yopish','value="4"','max="4"'])assert(html.includes(t),'warehouse: '+t);assert(!html.includes('Rad etish'));
html=render({id:'br',name:'Ali Brigadir',app_role:'employee',position:'Brigadir',project_id:'p1'},{materialRequests:[request('pending')],requestLines:line(),catalogue:[{id:'c',project_id:'p1',name:'Sement',unit:'qop'}],normStatus:[]});
for(const t of ['Yangi so‘rov','Sement','Bekor qilish'])assert(html.includes(t),'brigadier: '+t);assert(!html.includes('Rad etish')&&!html.includes('Reja:'),'Brigadier sees no norms and cannot approve');
html=render({id:'br',app_role:'employee',position:'Brigadir',project_id:'p1'},{materialRequests:[],requestLines:[],materialsReady:false});assert(html.includes('202612020001_material_control.sql'));
html=renderToStaticMarkup(<UsageFields workTypes={workTypes} project={data.projects[0]}/>);assert(html.includes('name="work"')&&html.includes('B blok')&&!html.includes('Eski ish'),'Archived work types are hidden');
assert(renderToStaticMarkup(<UsageFields workTypes={[]}/>).includes('Qayerda ishlatildi?'),'Old form before the migration');
const calls=[],form=new Map([['work','w1'],['block','A'],['note','']]);recordUsage((n,a)=>calls.push([n,a]),workTypes,{p_id:'1'},form);recordUsage((n,a)=>calls.push([n,a]),[],{p_id:'2'},new Map([['note','x']]));
assert.deepEqual(calls.map(c=>c[0]),['consume_material_detailed','consume_material']);assert.equal(calls[0][1].p_floor,'');
assert(render(foreman,{queryRpc:async()=>({data:null}),me:{id:'f',...foreman}},<Consumption/>).includes('Material nazorati'));
const cabinet=position=>render({id:'s',name:'Sinov',app_role:'employee',position,status:'active',employment_status:'employed',access_area:'operations',project_id:'p1'},{reports:[],tasks:[],workers:[],inventory:[],movements:[],receiptCosts:[],sales:[],materialRequests:[],requestLines:[],documents:[],members:[],operationsReady:true,accountingReady:true},<EmployeeCabinet/>);
const has=(html,t)=>html.includes('>'+t+'<');
html=cabinet('Brigadir');assert(has(html,'So‘rovlarim')&&!has(html,'Material nazorati'));
for(const p of ['Prorab','Omborchi','Muhandis']){html=cabinet(p);assert(has(html,'Material so‘rovlari')&&has(html,'Material nazorati'),p)}
html=cabinet('Hisobchi');assert(has(html,'Material nazorati')&&!has(html,'Material so‘rovlari'));
html=cabinet('Dizayner');assert(!has(html,'Material nazorati')&&!has(html,'Material so‘rovlari'));
setLanguage('ru');html=view(director,'plan');assert(html.includes('План и факт')&&html.includes('Штукатурка')&&html.includes('Превышение нормы'),'Russian');
console.log('Material views verified: plan/analysis/entries/norms by role, request flow for brigadier/foreman/warehouse, usage form fallback, cabinet tabs and Russian labels.');
`;
try{const result=await build({stdin:{contents:source,resolveDir:process.cwd(),loader:'jsx'},bundle:true,platform:'node',format:'esm',packages:'external',define:{'import.meta.env':'{}'},write:false});await writeFile(outfile,result.outputFiles[0].contents);await import(pathToFileURL(outfile).href)}finally{await unlink(outfile).catch(()=>{})}
