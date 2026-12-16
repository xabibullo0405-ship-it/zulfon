// Server-render the brigadier cabinet with and without a block, and the assignment screen.
import {build} from 'esbuild';
import {mkdir,writeFile,unlink} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const outfile=path.resolve('node_modules/.cache/blocks-views-test.mjs');await mkdir(path.dirname(outfile),{recursive:true});
const source=`
import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';import assert from 'node:assert/strict';
import {CloudScope} from './src/CloudProvider.jsx';import {EmployeeCabinet} from './src/EmployeeAccess.jsx';import {BrigadeBlocks} from './src/BrigadeBlocks.jsx';import {PlaceFields} from './src/UsageFields.jsx';
import {blocksOf,projectBlocks,withoutBlocks} from './src/lib/blocks.js';import {buildAlerts} from './src/lib/alerts.js';import {setLanguage} from './src/i18n/index.js';
const project={id:'p1',name:'A obyekt',block_count:3};
const directory=[{id:'b1',name:'Ali Brigadir',position:'Brigadir',project_id:'p1'},{id:'b2',name:'Vali Brigadir',position:'Brigadir',project_id:'p1'},{id:'b3',name:'Boshqa obyekt',position:'Brigadir',project_id:'p2'}];
const rows=[{brigadier_id:'b1',project_id:'p1',block_label:'B blok'},{brigadier_id:'b2',project_id:'old',block_label:'A blok'}];
assert.deepEqual(projectBlocks(project),['A blok','B blok','C blok']);assert.deepEqual(blocksOf(rows,'b1','p1'),['B blok']);
assert.deepEqual(withoutBlocks(directory,rows).map(p=>p.id),['b2','b3'],'Blocks of an old object do not count');
assert.equal(buildAlerts({role:'foreman',unassigned:2,today:'2026-12-16'}).find(a=>a.id==='blocks')?.page,'blocks');
assert.equal(buildAlerts({role:'director',unassigned:1,today:'2026-12-16'}).find(a=>a.id==='blocks')?.page,'people');
const value={me:{id:'b1',name:'Ali',app_role:'employee',position:'Brigadir',status:'active',project_id:'p1'},tasks:[],reports:[],projects:[project],inventory:[],workers:[],movements:[],receiptCosts:[],directory,brigadierBlocks:rows,blocksReady:true,operationsReady:true,schemaReady:true,extrasReady:true,materialsReady:true,messages:[],documents:[],rpc:async()=>{},queryRpc:async()=>({data:[]}),saveProfile:async()=>{},refresh:async()=>{},signOut:()=>{}};
const view=(node,extra={})=>renderToStaticMarkup(<CloudScope value={{...value,...extra}}>{node}</CloudScope>);
let html=view(<EmployeeCabinet/>);
assert(html.includes('B blok')&&!html.includes('Sizga blok biriktirilmagan'),'Assigned brigadier works and sees the block');assert(html.includes('Quruvchilar'));
html=view(<EmployeeCabinet/>,{brigadierBlocks:[]});
assert(html.includes('Sizga blok biriktirilmagan'),'Locked notice');for(const t of ['>Quruvchilar','>So‘rovlar','>Ombor','>Hisobot va topshiriqlar'])assert(!html.includes(t),'Locked tab hidden: '+t);
assert(html.includes('>Chat')&&html.includes('>Chizmalar'),'Chat and drawings stay');
html=view(<EmployeeCabinet/>,{brigadierBlocks:[],blocksReady:false});assert(!html.includes('Sizga blok biriktirilmagan'),'Nobody is locked before the migration');
html=view(<PlaceFields workTypes={[]} project={project} allowed={['B blok']}/>);assert(html.includes('<select name="block" required')&&html.includes('B blok')&&!html.includes('A blok'),'Only assigned blocks');
assert(/<input[^>]*name="block"/.test(view(<PlaceFields workTypes={[]} project={project}/>)),'Others still type the block');
const foreman={id:'f',app_role:'employee',position:'Prorab',status:'active',project_id:'p1'};
html=view(<BrigadeBlocks/>,{me:foreman});
for(const t of ['Ali Brigadir','Vali Brigadir','C blok','Bloklarni saqlash','Blok biriktirilmagan: brigadir'])assert(html.includes(t),'foreman: '+t);
assert(!html.includes('Boshqa obyekt'),'Own object only');assert.equal((html.match(/checked=""/g)||[]).length,1);
assert(view(<BrigadeBlocks/>,{me:foreman,blocksReady:false}).includes('202612160001'),'Migration notice');
setLanguage('ru');assert(view(<BrigadeBlocks/>,{me:foreman}).includes('Блоки бригады'),'Russian');
console.log('Block views verified: locked brigadier keeps only chat and drawings, no lock before the migration, only assigned blocks selectable, foreman assigns in the own object.');
`;
try{const result=await build({stdin:{contents:source,resolveDir:process.cwd(),loader:'jsx'},bundle:true,platform:'node',format:'esm',packages:'external',define:{'import.meta.env':'{}'},write:false});await writeFile(outfile,result.outputFiles[0].contents);await import(pathToFileURL(outfile).href)}finally{await unlink(outfile).catch(()=>{})}
