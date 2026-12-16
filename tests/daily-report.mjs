// Daily report: day borders, split usage, stock at the end of the day, then the Excel and PDF files and the screen.
import assert from 'node:assert/strict';import {readFile,mkdir,writeFile,unlink} from 'node:fs/promises';import {pathToFileURL} from 'node:url';import path from 'node:path';
import {PDFDocument} from 'pdf-lib';
import {dailyReport,tashkentDay} from '../src/lib/dailyReport.js';
import {dailyWorkbook} from '../src/lib/dailyXlsx.js';
import {buildDailyPdf} from '../src/lib/dailyPdf.js';

const move=(id,kind,quantity,created_at,extra={})=>({id,operation_id:null,project_id:'p1',item_id:'c',kind,quantity,brigadier_id:kind==='receipt'?null:'b1',work_type_id:null,block_label:'',floor_label:'',note:'',created_at,...extra});
const input={projects:[{id:'p1',name:'A obyekt'},{id:'p2',name:'B obyekt'}],items:[{id:'c',name:'Sement',unit:'qop'}],workTypes:[{id:'w',name:'Suvoq'}],person:id=>({b1:'Ali Brigadir',f:'Prorab Vali'}[id]||'—'),
 movements:[move('1','receipt','100','2026-12-14T08:00:00Z'),move('2','issue','40','2026-12-14T09:00:00Z'),
  move('3','receipt','10','2026-12-15T19:00:00Z'),move('4','issue','5.5','2026-12-16T06:00:00Z'),
  move('5','usage','0.1','2026-12-16T07:00:00Z',{operation_id:'op',work_type_id:'w',block_label:'A blok',floor_label:'2-qavat',note:'Devor'}),move('6','usage','0.2','2026-12-16T07:00:00Z',{operation_id:'op',work_type_id:'w',block_label:'A blok',floor_label:'2-qavat',note:'Devor'}),
  move('7','return','1','2026-12-16T08:00:00Z'),move('8','issue','50','2026-12-16T19:00:00Z')],
 reports:[{id:'r1',person:'f',date:'2026-12-16',time:'18:00',type:'evening',status:'accepted',title:'Kunlik ish',text:'2-qavat suvoqi tugadi.\n'+'uzunsoz'.repeat(60),project:'p1',photos:['a.jpg']},{id:'r2',person:'f',date:'2026-12-15',type:'morning',status:'accepted',title:'Kecha',text:'x',project:'p1',photos:[]}]};
assert.equal(tashkentDay('2026-12-15T19:00:00Z'),'2026-12-16','Midnight follows Tashkent');
const daily=dailyReport({...input,date:'2026-12-16'}),[site]=daily.sites;
assert.equal(daily.sites.length,1);assert.deepEqual(daily.silent,['B obyekt']);
const {received,issued,returned,used,stock}=site.materials[0];
assert.deepEqual([received,issued,returned,used,stock],[10000,5500,1000,300,65500],'100-40+10-5.5+1; the next day is not counted and usage does not touch the warehouse');
assert.equal(site.usage.length,1,'One usage split over two deliveries is one line');assert.equal(site.usage[0].quantity,300);assert.equal(site.usage[0].work,'Suvoq');
assert.deepEqual(site.reports.map(r=>r.title),['Kunlik ish']);assert.equal(site.reports[0].author,'Prorab Vali');
assert.deepEqual(dailyReport({...input,date:'2026-12-16',projectId:'p2'}).sites,[]);assert.deepEqual(dailyReport({...input,date:'2026-12-10'}).sites,[]);
const loose=dailyReport({...input,date:'2026-12-16',reports:[{...input.reports[0],project:''}]});
assert.deepEqual(loose.sites.map(s=>s.projectId),['p1',''],'A report without an object is still listed, after the objects');

const book=dailyWorkbook(daily),sheets=book.worksheets.map(s=>s.name);
assert.deepEqual(sheets,['Materiallar','Sarf yozuvlari','Ish hisobotlari']);
assert.deepEqual(book.worksheets[0].getRow(4).values.slice(1),['A obyekt','Sement','qop',10,5.5,1,0.3,65.5]);
assert.equal(book.worksheets[1].getRow(4).getCell(6).value,'Suvoq · A blok · 2-qavat');assert.ok((await book.xlsx.writeBuffer()).byteLength>1000);

const fonts={fontBytes:await readFile('src/assets/DejaVuSans.ttf'),boldFontBytes:await readFile('src/assets/DejaVuSans-Bold.ttf')};
const pages=async report=>(await PDFDocument.load(await buildDailyPdf({daily:report,...fonts}))).getPageCount();
assert.equal(await pages(daily),1);assert.equal(await pages(dailyReport({...input,date:'2026-12-10'})),1,'An empty day still gives a page');
const big={...daily,sites:[{...site,usage:Array.from({length:200},(_,i)=>({...site.usage[0],id:String(i),note:'Izoh '.repeat(i%40)})),reports:[{...site.reports[0],text:'Uzun matn qatori.\n'.repeat(200)}]}]};
assert.ok(await pages(big)>3,'Long tables and texts continue on new pages');

// The screen.
const {build}=await import('esbuild'),outfile=path.resolve('node_modules/.cache/daily-views-test.mjs');await mkdir(path.dirname(outfile),{recursive:true});
const data={projects:input.projects,items:input.items,work_types:input.workTypes,movements:input.movements,people:[],money:true};
const source=`
import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';import assert from 'node:assert/strict';
import {DailyReportView} from './src/DailyReport.jsx';import {setLanguage} from './src/i18n/index.js';
const data=${JSON.stringify(data)},reports=${JSON.stringify(input.reports)},person=id=>id==='b1'?'Ali Brigadir':'Prorab Vali';
const view=(extra={},day='2026-12-16')=>renderToStaticMarkup(<DailyReportView data={{...data,...extra}} reports={reports} person={person} initialDate={day}/>);
let html=view();
for(const t of ['A obyekt','Sement','Ali Brigadir','Suvoq · A blok · 2-qavat','Kunlik ish','Prorab Vali','Yozuv yo‘q obyektlar:','B obyekt','Excel yuklab olish','PDF yuklab olish'])assert(html.includes(t),'day: '+t);
assert(!html.includes('Kecha'),'Only the chosen day');
assert(view({},'2026-12-10').includes('material harakati va ish hisoboti yo‘q'),'Empty day');
assert(!view({money:false,projects:[{id:'p2',name:'B obyekt'}],movements:[]}).includes('Kunlik ish'),'A foreman never sees another object');
setLanguage('ru');assert(view().includes('Отчёты о работах'),'Russian');
`;
try{const result=await build({stdin:{contents:source,resolveDir:process.cwd(),loader:'jsx'},bundle:true,platform:'node',format:'esm',packages:'external',define:{'import.meta.env':'{}'},write:false});await writeFile(outfile,result.outputFiles[0].contents);await import(pathToFileURL(outfile).href)}finally{await unlink(outfile).catch(()=>{})}
console.log('Daily report verified: Tashkent day borders, split usage, end-of-day stock, object filter, Excel sheets, multi-page PDF and the screen.');
