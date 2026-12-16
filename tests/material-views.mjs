// Server-render the material request screens, the usage form and the cabinet tabs for every role.
import {build} from 'esbuild';
import {mkdir,writeFile,unlink} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const outfile=path.resolve('node_modules/.cache/material-views-test.mjs');await mkdir(path.dirname(outfile),{recursive:true});
const source=`
import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';import assert from 'node:assert/strict';
import {CloudScope} from './src/CloudProvider.jsx';import {Requests} from './src/Requests.jsx';import {UsageFields,recordUsage} from './src/UsageFields.jsx';import {EmployeeCabinet} from './src/EmployeeAccess.jsx';import {setLanguage} from './src/i18n/index.js';
const workTypes=[{id:'w1',name:'Suvoq',archived:false},{id:'w2',name:'Eski ish',archived:true}],projects=[{id:'p1',name:'A obyekt',block_count:2,floor_count:3}];
const base={workTypes,projects,directory:[{id:'br',name:'Ali Brigadir'}],allocationLabels:[],catalogue:[],inventory:[],materialsReady:true,rpc:async()=>{}};
const request=status=>({id:'q',project_id:'p1',brigadier_id:'br',work_type_id:'w1',block_label:'A blok',floor_label:'3-qavat',status,note:'Tezroq',decision_note:'',needed_on:'2027-01-05',created_at:'2026-12-01T08:00:00Z'});
const line=extra=>[{id:'l',request_id:'q',item_id:'c',requested:20,approved:null,issued:0,...extra}];
const render=(me,extra,node=<Requests/>)=>renderToStaticMarkup(<CloudScope value={{...base,me,...extra}}>{node}</CloudScope>);
let html=render({id:'f',app_role:'employee',position:'Prorab',project_id:'p1'},{materialRequests:[request('pending')],requestLines:line(),inventory:[{id:'c',name:'Sement',unit:'qop',quantity:50}]});
for(const t of ['Suvoq · A blok · 3-qavat','Ali Brigadir','Tasdiqlash','Rad etish'])assert(html.includes(t),'foreman: '+t);assert(!html.includes('Yangi so‘rov'));
html=render({id:'w',app_role:'employee',position:'Omborchi',project_id:'p1'},{materialRequests:[request('approved')],requestLines:line({approved:15,issued:5}),inventory:[{id:'c',name:'Sement',unit:'qop',quantity:4}]});
for(const t of ['Berish','So‘rovni yopish','value="4"','max="4"'])assert(html.includes(t),'warehouse: '+t);assert(!html.includes('Rad etish'));
html=render({id:'br',name:'Ali Brigadir',app_role:'employee',position:'Brigadir',project_id:'p1'},{materialRequests:[request('pending')],requestLines:line(),catalogue:[{id:'c',project_id:'p1',name:'Sement',unit:'qop'}]});
for(const t of ['Yangi so‘rov','Sement','Bekor qilish'])assert(html.includes(t),'brigadier: '+t);assert(!html.includes('Rad etish'),'Brigadier cannot approve');
html=render({id:'br',app_role:'employee',position:'Brigadir',project_id:'p1'},{materialRequests:[],requestLines:[],materialsReady:false});assert(html.includes('202612020001_material_control.sql'));
html=renderToStaticMarkup(<UsageFields workTypes={workTypes} project={projects[0]}/>);assert(html.includes('name="work"')&&html.includes('B blok')&&!html.includes('Eski ish'),'Archived work types are hidden');
assert(renderToStaticMarkup(<UsageFields workTypes={[]}/>).includes('Qayerda ishlatildi?'),'Old form before the migration');
const calls=[],form=new Map([['work','w1'],['block','A'],['note','']]);recordUsage((n,a)=>calls.push([n,a]),workTypes,{p_id:'1'},form);recordUsage((n,a)=>calls.push([n,a]),[],{p_id:'2'},new Map([['note','x']]));
assert.deepEqual(calls.map(c=>c[0]),['consume_material_detailed','consume_material']);assert.equal(calls[0][1].p_floor,'');
const cabinet=position=>render({id:'s',name:'Sinov',app_role:'employee',position,status:'active',employment_status:'employed',access_area:'operations',project_id:'p1'},{reports:[],tasks:[],workers:[],inventory:[],movements:[],receiptCosts:[],sales:[],materialRequests:[],requestLines:[],documents:[],members:[],operationsReady:true,accountingReady:true},<EmployeeCabinet/>);
const has=(html,t)=>html.includes('>'+t+'<');
html=cabinet('Brigadir');assert(has(html,'So‘rovlarim')&&!has(html,'Material nazorati'));
for(const p of ['Prorab','Omborchi','Muhandis']){html=cabinet(p);assert(has(html,'Material so‘rovlari')&&!has(html,'Material nazorati'),p)}
html=cabinet('Hisobchi');assert(!has(html,'Material nazorati')&&!has(html,'Material so‘rovlari')&&has(html,'Brigada materiallari'));
html=cabinet('Dizayner');assert(!has(html,'Material nazorati')&&!has(html,'Material so‘rovlari'));
setLanguage('ru');assert(render({id:'f',app_role:'employee',position:'Prorab',project_id:'p1'},{materialRequests:[request('pending')],requestLines:line()}).includes('Штукатурка'),'Russian');
console.log('Material views verified: request flow for brigadier/foreman/warehouse, usage form fallback, cabinet tabs without the removed material control section, Russian labels.');
`;
try{const result=await build({stdin:{contents:source,resolveDir:process.cwd(),loader:'jsx'},bundle:true,platform:'node',format:'esm',packages:'external',define:{'import.meta.env':'{}'},write:false});await writeFile(outfile,result.outputFiles[0].contents);await import(pathToFileURL(outfile).href)}finally{await unlink(outfile).catch(()=>{})}
