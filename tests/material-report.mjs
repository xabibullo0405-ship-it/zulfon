import assert from 'node:assert/strict';
import {buildMonthlyReport,monthRange} from '../src/lib/materialReport.js';
const labels={a:{name:'Sement',unit:'qop'},b:{name:'Armatura',unit:'kg'}},names={one:'Ali',two:'Vali'};
const label=id=>labels[id],who=id=>names[id];
// Month boundaries follow Tashkent time (UTC+5): 2026-11-01 00:00 local is 2026-10-31 19:00 UTC.
assert.equal(new Date(monthRange(2026,11).start).toISOString(),'2026-10-31T19:00:00.000Z');
const m=(id,brigadier_id,item_id,kind,quantity,created_at,extra={})=>({id,brigadier_id,item_id,kind,quantity,created_at,note:'',...extra});
const movements=[
 m('r',null,'a','receipt',999,'2026-09-01T00:00:00Z'),
 m('i0','one','a','issue','10','2026-10-20T08:00:00Z'),            // before November
 m('i1','one','a','issue','5','2026-11-03T08:00:00Z',{note:'2-bosqich'}),
 m('t1','one','a','return','1','2026-11-04T08:00:00Z',{reference_id:'i1'}),
 // One usage split over two deliveries (same operation) must be shown once.
 m('u1','one','a','usage','4','2026-11-10T08:00:00Z',{operation_id:'op',reference_id:'i0',note:'3-qavat devor'}),
 m('u2','one','a','usage','2.5','2026-11-10T08:00:00Z',{operation_id:'op',reference_id:'i1',note:'3-qavat devor'}),
 m('i2','two','b','issue','0.1','2026-11-30T18:59:00Z'),            // last minute of November (Tashkent)
 m('i3','two','b','issue','0.2','2026-11-30T19:00:00Z'),            // already December: excluded
 m('o','two','b','usage','0.1','2026-12-02T08:00:00Z',{operation_id:'o2',reference_id:'i2'}),
];
const report=buildMonthlyReport({movements,label,who,year:2026,month:11});
const one=report.summary.find(r=>r.brigadierId==='one');
assert.deepEqual([one.opening,one.received,one.returned,one.used,one.closing],[10000,5000,1000,6500,7500]);
assert.equal(one.opening+one.received-one.returned-one.used,one.closing);
assert.equal(report.usages.length,1);assert.equal(report.usages[0].quantity,6500);assert.equal(report.usages[0].note,'3-qavat devor');
assert.equal(report.issues.length,2);
const two=report.summary.find(r=>r.brigadierId==='two');
assert.deepEqual([two.received,two.used,two.closing],[100,0,100],'Float drift and month edges');
const total=report.totals.find(t=>t.material==='Sement');assert.equal(total.closing,7500);
assert.equal(buildMonthlyReport({movements:[],label,who,year:2026,month:11}).summary.length,0);
console.log('Material report verified: opening/received/returned/used/closing, split usage merged, Tashkent month edges, totals.');

// Generate real .xlsx files with a stubbed download and read them back.
import ExcelJS from 'exceljs';
const files=[];
globalThis.URL.createObjectURL=blob=>{files.push(blob);return 'blob:x'};globalThis.URL.revokeObjectURL=()=>{};
globalThis.document={createElement:()=>({click(){files[files.length-1].name=this.download}})};
const {downloadBrigadeWorkbook,downloadTotalWorkbook}=await import('../src/lib/materialXlsx.js');
await downloadBrigadeWorkbook(report,2026,11);await downloadTotalWorkbook(report,2026,11);
assert.equal(files.length,2);
assert.equal(files[0].name,'Zulfon-brigadirlar-2026-11.xlsx');assert.equal(files[1].name,'Zulfon-umumiy-2026-11.xlsx');
const read=async blob=>{const w=new ExcelJS.Workbook();await w.xlsx.load(await blob.arrayBuffer());return w};
const brigade=await read(files[0]);
assert.deepEqual(brigade.worksheets.map(s=>s.name),['Ali','Vali']);
const sheet=brigade.getWorksheet('Ali');
const text=sheet.getSheetValues().flat().filter(v=>v!=null);
assert.ok(text.includes('3-qavat devor')&&text.includes(7.5)&&text.includes(6.5),'usage note, remaining and used appear');
const summaryBook=await read(files[1]);
assert.equal(summaryBook.worksheets.length,3);
console.log('Excel verified: one sheet per brigadier, summary workbook, quantities and usage location readable.');
