// Technical supervisor screens: the director's tools without dismissing or deleting employees.
import {build} from 'esbuild';
import {mkdir,writeFile,unlink} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const outfile=path.resolve('node_modules/.cache/supervisor-views-test.mjs');await mkdir(path.dirname(outfile),{recursive:true});
const source=`
import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';import assert from 'node:assert/strict';
import {CloudScope} from './src/CloudProvider.jsx';import {PersonManager} from './src/Management.jsx';import {staffRole,isSupervisor} from './src/lib/staffRoles.js';import {buildAlerts} from './src/lib/alerts.js';import {setLanguage} from './src/i18n/index.js';
const sup={app_role:'employee',position:'Texnik nazoratchi'};
assert.equal(staffRole(sup),'supervisor');assert.equal(staffRole({app_role:'employee',position:' Технический надзор '}),'supervisor');assert.equal(isSupervisor({app_role:'director',position:'Texnik nazoratchi'}),false);assert.equal(isSupervisor({app_role:'employee',position:'Prorab'}),false);assert.equal(staffRole({app_role:'director',position:'Direktor'}),'director');
const person={id:'p',name:'Ali Prorab',role:'Prorab',employment:'employed',phone:'',email:'',address:'',projectId:''};
const view=me=>renderToStaticMarkup(<CloudScope value={{me,projects:[{id:'o',name:'A obyekt',city:'Toshkent'}],rpc:async()=>{}}}><PersonManager person={person} onClose={()=>{}}/></CloudScope>);
let html=view({app_role:'director',position:'Direktor'});for(const t of ['Ishdan bo‘shatish','Profilni o‘chirish','Obyektni saqlash'])assert(html.includes(t),'director: '+t);
html=view(sup);assert(html.includes('Obyektni saqlash'),'Supervisor still assigns the object');assert(!html.includes('Ishdan bo‘shatish')&&!html.includes('Profilni o‘chirish')&&!html.includes('Xodim faoliyatini boshqarish'),'Supervisor cannot dismiss or delete');
const missing=people=>buildAlerts({role:'director',people,today:'2026-12-10'}).find(a=>a.id==='missing')?.count;
assert.equal(missing([{report:false},{report:false,reportDue:false}]),1,'Supervisor is not expected to file a report');assert.equal(missing([{report:false,reportDue:false}]),undefined);
setLanguage('ru');assert(view({app_role:'director',position:'Direktor'}).includes('Объект'),'Russian');
console.log('Supervisor views verified: role from the position (Uzbek/Russian), object assignment kept, dismissal and deletion hidden.');
`;
try{const result=await build({stdin:{contents:source,resolveDir:process.cwd(),loader:'jsx'},bundle:true,platform:'node',format:'esm',packages:'external',define:{'import.meta.env':'{}'},write:false});await writeFile(outfile,result.outputFiles[0].contents);await import(pathToFileURL(outfile).href)}finally{await unlink(outfile).catch(()=>{})}
