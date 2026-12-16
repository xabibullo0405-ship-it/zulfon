// Server-render the brigadier materials screen: totals for everyone, the usage list for one brigadier, nothing editable.
import {build} from 'esbuild';
import {mkdir,writeFile,unlink} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const outfile=path.resolve('node_modules/.cache/brigade-materials-views-test.mjs');await mkdir(path.dirname(outfile),{recursive:true});
const source=`
import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';import assert from 'node:assert/strict';
import {BrigadeMaterialsView} from './src/BrigadeMaterials.jsx';import {setLanguage} from './src/i18n/index.js';
const move=(id,kind,quantity,brigadier_id,extra={})=>({id,operation_id:null,project_id:'p1',item_id:'c',kind,quantity,brigadier_id,work_type_id:null,block_label:'',floor_label:'',note:'',created_at:'2026-12-02T08:00:00Z',...extra});
const data={projects:[{id:'p1',name:'A obyekt'}],items:[{id:'c',name:'Sement',unit:'qop'}],work_types:[{id:'w',name:'Suvoq'}],people:[{id:'b1',name:'Ali Brigadir'},{id:'b2',name:'Vali Brigadir'}],
 movements:[move('1','issue',60,'b1'),move('2','issue',20,'b2'),move('3','usage',12.5,'b1',{work_type_id:'w',block_label:'A blok',floor_label:'2-qavat',note:'Devor'}),move('4','usage',7,'b2',{note:'Valining sarfi'})]};
let html=renderToStaticMarkup(<BrigadeMaterialsView data={data}/>);
for(const t of ['Ali Brigadir','Vali Brigadir','Sement','Qoldiq','brigadirni tanlang'])assert(html.includes(t),'overview: '+t);
assert(!html.includes('Devor')&&!html.includes('brigade-entries'),'The usage list needs a chosen brigadier');
html=renderToStaticMarkup(<BrigadeMaterialsView data={data} initialBrigadier="b1"/>);
for(const t of ['ishlatgan materiallari','Suvoq','A blok · 2-qavat','Devor'])assert(html.includes(t),'one brigadier: '+t);
assert(/47[.,]5/.test(html),'60 - 12.5 left');assert(!html.includes('Valining sarfi'),'Only the chosen brigadier');
assert(renderToStaticMarkup(<BrigadeMaterialsView data={{...data,movements:[]}}/>).includes('material harakati yo‘q'),'Empty state');
setLanguage('ru');assert(renderToStaticMarkup(<BrigadeMaterialsView data={data}/>).includes('Остаток'),'Russian');
console.log('Brigade materials view verified: totals per brigadier, usage list of one brigadier, empty state and Russian.');
`;
try{const result=await build({stdin:{contents:source,resolveDir:process.cwd(),loader:'jsx'},bundle:true,platform:'node',format:'esm',packages:'external',define:{'import.meta.env':'{}'},write:false});await writeFile(outfile,result.outputFiles[0].contents);await import(pathToFileURL(outfile).href)}finally{await unlink(outfile).catch(()=>{})}
