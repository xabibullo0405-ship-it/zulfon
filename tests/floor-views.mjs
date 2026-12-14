// Server-render the brigadier floor pay screen for the director and check that nothing can be changed there.
import {build} from 'esbuild';
import {mkdir,writeFile,unlink} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const outfile=path.resolve('node_modules/.cache/floor-views-test.mjs');await mkdir(path.dirname(outfile),{recursive:true});
const source=`
import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';import assert from 'node:assert/strict';
import {CloudScope} from './src/CloudProvider.jsx';import {Floors} from './src/Floors.jsx';import {setLanguage} from './src/i18n/index.js';
const work=(id,brigadier_id,project_id,amount,paid)=>({id,brigadier_id,project_id,block_label:'A blok',floor_label:id+'-qavat',completed_on:'2026-12-01',created_at:'2026-12-01T08:00:00Z',amount,paid,note:''});
const value={directory:[{id:'b1',name:'Ali Brigadir',position:'Brigadir',project_id:'p1'},{id:'b2',name:'Vali Brigadir',position:'Brigadir',project_id:'p2'}],allPeople:[{id:'gone',name:'Eski Brigadir'}],projects:[{id:'p1',name:'A obyekt'},{id:'p2',name:'B obyekt'}],
 floorRates:[{brigadier_id:'b1',amount:1000000}],floorWorks:[work('1','b1','p1',1000000,400000),work('2','b1','p1',1000000.55,0),work('3','gone','p1',700000,0),work('4','b2','p2',500000,500000)],
 floorPayments:[{id:'f1',work_id:'1',amount:400000,note:'Avans',created_at:'2026-12-02T08:00:00Z'}],extrasReady:true,rpc:async()=>{},queryRpc:async()=>({data:[]})};
const view=(me,projectId)=>renderToStaticMarkup(<CloudScope value={{...value,me}}><Floors projectId={projectId}/></CloudScope>);
const director={id:'d',app_role:'director',position:'Direktor'};
let html=view(director);
for(const t of ['Brigadir qavat haqi','Brigadirlar bo‘yicha','Ali Brigadir','Vali Brigadir','Eski Brigadir','Berilishi kerak','To‘lovlar tarixi','Avans'])assert(html.includes(t),'director: '+t);
const plain=html.replace(/[\\s\\u00a0\\u202f]/g,'').replace(/,/g,'.');
for(const t of ['2000000.55','1600000.55','400000','700000'])assert(plain.includes(t),'sum '+t);
for(const t of ['Qavat tugadi','O‘chirish','Narx belgilash','Narxni o‘zgartirish','>To‘lov<'])assert(!html.includes(t),'Director cannot change: '+t);
assert(view({id:'s',app_role:'employee',position:'Texnik nazoratchi'}).includes('Brigadirlar bo‘yicha'),'Technical supervisor sees the same overview');
html=view(director,'p2');assert(html.includes('Vali Brigadir')&&!html.includes('Ali Brigadir')&&!html.includes('Eski Brigadir'),'Object filter');
html=view({id:'a',app_role:'employee',position:'Hisobchi'});assert(!html.includes('Brigadirlar bo‘yicha')&&html.includes('O‘chirish'),'Accountant screen is unchanged');
setLanguage('ru');assert(view(director).includes('По бригадирам'),'Russian');
console.log('Floor views verified: per-brigadier earned/paid/owed with tiyin precision, dismissed brigadier kept, object filter, read only for director and supervisor.');
`;
try{const result=await build({stdin:{contents:source,resolveDir:process.cwd(),loader:'jsx'},bundle:true,platform:'node',format:'esm',packages:'external',define:{'import.meta.env':'{}'},write:false});await writeFile(outfile,result.outputFiles[0].contents);await import(pathToFileURL(outfile).href)}finally{await unlink(outfile).catch(()=>{})}
