// Concrete report: monthly totals, Excel and PDF files, and what each role sees on the screen.
import assert from 'node:assert/strict';import {readFile,mkdir,writeFile,unlink} from 'node:fs/promises';import {pathToFileURL} from 'node:url';import path from 'node:path';
import {PDFDocument} from 'pdf-lib';
import {concreteReport} from '../src/lib/concrete.js';
import {concreteWorkbook,buildConcretePdf} from '../src/lib/concreteFiles.js';
const pour=(id,poured_on,volume,extra={})=>({id,project_id:'p1',poured_on,block_label:'A blok',floor_label:'2-qavat',part:'Plita (yopma)',grade:'M300',volume,brigadier_name:'Ali',supplier:'Zavod',truck:'01A123BC',note:'',created_by_name:'Vali',...extra});
const input={projects:[{id:'p1',name:'A obyekt',block_count:2,floor_count:9},{id:'p2',name:'B obyekt',block_count:1}],
 pours:[pour('1','2026-12-01','0.1'),pour('2','2026-12-15','0.2'),pour('3','2026-12-10',40,{floor_label:'',part:'Poydevor',grade:'M200',note:'Poydevor quyildi'}),pour('4','2026-11-30',7),pour('5','2026-12-02',5,{project_id:'p2'})],
 costs:[{pour_id:'1',total:100000},{pour_id:'3',total:'24000000.50'}]};
const report=concreteReport({...input,month:'2026-12'});
assert.equal(report.volume,45300);assert.equal(report.total,2410000050);assert.equal(report.unpriced,2);
assert.deepEqual(report.entries.map(e=>e.id),['2','3','5','1'],'Newest first, only the month');
const slab=report.parts.find(p=>p.projectId==='p1'&&p.part==='Plita (yopma)');assert.deepEqual([slab.volume,slab.count,slab.unpriced],[300,2,1],'0.1 + 0.2 without drift');
assert.deepEqual(report.grades.map(g=>[g.grade,g.volume]),[['M200',40000],['M300',5300]]);
assert.equal(concreteReport(input).volume,52300,'Whole time');assert.equal(concreteReport({...input,month:'2026-12',projectId:'p2'}).volume,5000);assert.deepEqual(concreteReport({...input,month:'2026-01'}).entries,[]);

const priced=await concreteWorkbook(report,true),plain=await concreteWorkbook(report,false);
assert.deepEqual(priced.worksheets.map(s=>s.name),['Bino qismlari bo‘yicha','Marka bo‘yicha','Barcha yozuvlar']);
assert.ok(priced.worksheets[2].getRow(3).values.includes('Summa (so‘m)'));assert.ok(!plain.worksheets.some(s=>s.getRow(3).values.includes('Summa (so‘m)')),'No prices in the foreman file');
assert.ok((await priced.xlsx.writeBuffer()).byteLength>1000);
const fonts={fontBytes:await readFile('src/assets/DejaVuSans.ttf'),boldFontBytes:await readFile('src/assets/DejaVuSans-Bold.ttf')};
const pages=async(r,money)=>(await PDFDocument.load(await buildConcretePdf({report:r,money,...fonts}))).getPageCount();
assert.equal(await pages(report,true),1);assert.equal(await pages(report,false),1);assert.equal(await pages(concreteReport({...input,month:'2026-01'}),true),1);
assert.ok(await pages(concreteReport({...input,pours:Array.from({length:150},(_,i)=>pour(String(i),'2026-12-01',1,{floor_label:i+'-qavat'}))}),true)>2);

// ---------- the screen ----------
const {build}=await import('esbuild'),outfile=path.resolve('node_modules/.cache/concrete-views-test.mjs');await mkdir(path.dirname(outfile),{recursive:true});
const now=new Date(Date.now()+5*3600*1000).toISOString().slice(0,10);
const value={projects:input.projects,directory:[],concretePours:[pour('a',now,12.5),pour('b',now,3,{project_id:'p2',part:'Ustun'})],concreteCosts:[{pour_id:'a',total:7000000}],concreteReady:true,rpc:async()=>{}};
const source=`
import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';import assert from 'node:assert/strict';
import {CloudScope} from './src/CloudProvider.jsx';import {Concrete} from './src/Concrete.jsx';import {setLanguage} from './src/i18n/index.js';
const value={...${JSON.stringify(value)},rpc:async()=>{}};
const view=(me,extra={})=>renderToStaticMarkup(<CloudScope value={{...value,...extra,me}}><Concrete/></CloudScope>);
const foreman={id:'f',app_role:'employee',position:'Prorab',project_id:'p1'},accountant={id:'h',app_role:'employee',position:'Hisobchi'},director={id:'d',app_role:'director',position:'Direktor'};
let html=view(foreman);
for(const t of ['Beton kiritish','Bekor qilish','Jami quyilgan','Plita (yopma)','Excel yuklab olish','PDF yuklab olish'])assert(html.includes(t),'foreman: '+t);
for(const t of ['Summa','so‘m','Narx kiritish','Ustun'])assert(!html.includes(t),'foreman must not see: '+t);
html=view(accountant);assert(html.includes('Narx kiritish')&&html.includes('Narxni o‘zgartirish')&&html.includes('Jami summa')&&html.includes('Ustun'),'accountant prices');assert(!html.includes('Beton kiritish')&&!html.includes('Bekor qilish'));
for(const me of [director,{id:'s',app_role:'employee',position:'Texnik nazoratchi'}]){html=view(me);assert(html.includes('Jami summa')&&html.includes('B obyekt'),'overseer reads');for(const t of ['Beton kiritish','Bekor qilish','Narx kiritish','Narxni o‘zgartirish'])assert(!html.includes(t),'overseer cannot: '+t)}
assert(view(director,{concreteReady:false}).includes('202612160002'),'Migration notice');
setLanguage('ru');assert(view(director).includes('Контроль бетона'),'Russian');
`;
try{const result=await build({stdin:{contents:source,resolveDir:process.cwd(),loader:'jsx'},bundle:true,platform:'node',format:'esm',packages:'external',define:{'import.meta.env':'{}'},write:false});await writeFile(outfile,result.outputFiles[0].contents);await import(pathToFileURL(outfile).href)}finally{await unlink(outfile).catch(()=>{})}
console.log('Concrete report verified: monthly totals by building part and grade, Excel and PDF with prices only for money roles, and the foreman/accountant/director screens.');
