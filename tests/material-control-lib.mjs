import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import {planFact,materialTotals,usageEntries,inPeriod,averagePrices,analyse,overspent,parseQuantity,parseNormRows,previewNorms,normState} from '../src/lib/consumption.js';
import {buildAlerts} from '../src/lib/alerts.js';
import {downloadNormTemplate,readNormFile,downloadConsumption} from '../src/lib/consumptionXlsx.js';

const m=(id,kind,item_id,quantity,extra={})=>({id,kind,item_id,quantity,project_id:'p',brigadier_id:'br',created_at:'2026-11-10T08:00:00Z',...extra});
const movements=[
 m('r','receipt','c',500,{brigadier_id:null,created_at:'2026-11-01T08:00:00Z'}),m('i1','issue','c',60),m('i2','issue','c',70),
 // One usage split over two deliveries.
 m('u1','usage','c','60',{operation_id:'o1',work_type_id:'w1',block_label:'A blok',floor_label:'2-qavat',reference_id:'i1'}),m('u2','usage','c','30',{operation_id:'o1',work_type_id:'w1',block_label:'A blok',floor_label:'2-qavat',reference_id:'i2'}),
 m('u3','usage','c','15.5',{operation_id:'o2',work_type_id:'w1',created_at:'2026-10-31T18:00:00Z'}),m('u4','usage','c',5,{operation_id:'o3',created_at:'2026-10-31T19:00:00Z'}),m('u5','usage','c',9,{operation_id:'o4',work_type_id:'w2'}),m('t','return','c',4,{reference_id:'i2'}),
];
const norms=[{id:'n1',project_id:'p',work_type_id:'w1',item_id:'c',planned:100},{id:'n2',project_id:'p',work_type_id:'w3',item_id:'c',planned:'50'},{id:'x',project_id:'q',work_type_id:'w1',item_id:'z',planned:1}];

assert.deepEqual([normState(100,79),normState(100,80),normState(100,100),normState(100,101),normState(0,5)],['ok','near','near','over','unplanned']);
const plan=planFact({norms,movements,projectId:'p'}),find=w=>plan.find(r=>r.workTypeId===w);
assert.equal(plan.length,4);assert.deepEqual([find('w1').planned,find('w1').used,find('w1').remaining,find('w1').percent,find('w1').status],[100000,105500,-5500,106,'over']);
assert.equal(find('w2').status,'unplanned','Usage without a norm is visible');assert.equal(find('w3').status,'ok');assert.equal(find(null).status,'unfiled','Old free-text usage is shown separately');
const [total]=materialTotals({norms,movements,projectId:'p'});assert.deepEqual([total.planned,total.issued,total.used,total.held],[150000,126000,119500,6500]);assert.equal(total.overIssued,false);
assert.equal(materialTotals({norms:[{project_id:'p',work_type_id:'w1',item_id:'c',planned:100}],movements})[0].overIssued,true,'More left the warehouse than the whole plan');

const entries=usageEntries(movements);assert.equal(entries.length,4);assert.equal(entries.find(e=>e.id==='o1').quantity,90000,'Split usage shown once');
assert.deepEqual(inPeriod(entries,'2026-11').map(e=>e.id).sort(),['o1','o3','o4'],'Month edges follow Tashkent time');assert.equal(inPeriod(entries,'').length,4);
const prices=averagePrices(movements,[{receipt_id:'r',total:25000000}]);assert.equal(prices.get('c'),5000000,'50 000 per unit, in tiyin');
const byWork=analyse(entries,'work',prices).find(r=>r.group==='w1');assert.deepEqual([byWork.quantity,byWork.count,byWork.value],[105500,2,527500000]);
assert.equal(analyse(entries,'floor',null).find(r=>r.group==='A blok · 2-qavat').value,null,'No prices, no money');assert.equal(analyse(entries,'brigade',prices).length,1);
assert.equal(overspent([{planned:100,used:100},{planned:100,used:100.001}]).length,1);

// Alerts for the material flow.
const requests=[{status:'pending'},{status:'approved'},{status:'approved'}],normStatus=[{planned:1,used:2}],ids=options=>buildAlerts({today:'2026-11-10',requests,normStatus,...options}).map(a=>a.id+':'+a.count);
assert.deepEqual(ids({role:'director'}),['overuse:1','requests:1']);assert.deepEqual(ids({role:'foreman'}),['overuse:1','requests:1']);assert.deepEqual(ids({role:'warehouse'}),['overuse:1','requests:2']);
assert.deepEqual(ids({role:'brigadier'}),['requests:2'],'Brigadier never gets norm alerts');assert.deepEqual(ids({role:'employee',engineer:true}),['overuse:1']);assert.deepEqual(ids({role:'employee'}),[]);

// Spreadsheet import.
for(const [input,expected] of [[12,12],['12 000',12000],['12 000,5',12000.5],['1.234,5',1234.5],['1,234.5',1234.5],['0',0],['',null],['abc',null],['1,000,000',null],[NaN,null]])assert.equal(parseQuantity(input),expected,String(input));
assert.match(parseNormRows([['a','b']]).error,/Sarlavha/);
const parsed=parseNormRows([['Smeta'],[],['Ish turi','Material','O\'lchov birligi','Reja miqdori'],['Suvoq','Sement','qop','1 200'],[],['Suvoq','sement','QOP',5],['','Qum','t',1],['Suvoq','Qum','t',-1],['Suvoq','Suv','t',1.0001]]);
assert.equal(parsed.error,'');assert.deepEqual(parsed.rows.map(r=>r.error),['','Takrorlangan qator','Ish turini kiriting','Miqdor noto‘g‘ri','Miqdor noto‘g‘ri']);assert.equal(parsed.rows[0].quantity,1200);assert.equal(parsed.rows[0].line,4);
assert.equal(parseNormRows([['Вид работ','Материал','Ед. изм.','Количество'],['Suvoq','Sement','qop',3]]).rows.length,1,'Russian headers work');
const data={money:true,projects:[{id:'p',name:'A obyekt'}],items:[{id:'c',project_id:'p',name:'Sement',unit:'qop',archived:false}],work_types:[{id:'w1',name:'Suvoq'},{id:'w2',name:'Beton quyish'},{id:'w3',name:'Fasad'}],people:[{id:'br',name:'Ali'}],norms:norms.slice(0,2),movements,costs:[{receipt_id:'r',total:25000000}]};
const preview=previewNorms([{work_type:'suvoq',material:'SEMENT',unit:'qop',quantity:120,error:''},{work_type:'Yangi ish',material:'Sement',unit:'kg',quantity:5,error:''},{work_type:'Suvoq',material:'Yo‘q',unit:'t',quantity:0,error:''}],{items:data.items,workTypes:data.work_types,norms:data.norms,projectId:'p'});
assert.deepEqual([preview[0].newMaterial,preview[0].previous,preview[0].newWork],[false,100,false]);assert.deepEqual([preview[1].newMaterial,preview[1].otherUnit,preview[1].newWork],[true,'qop',true],'A unit mismatch is pointed out');assert.match(preview[2].error,/topilmadi/);

// Real files: template out, filled file back in, full report.
const blobs=[];globalThis.URL.createObjectURL=b=>{blobs.push(b);return 'blob:x'};globalThis.URL.revokeObjectURL=()=>{};globalThis.document={createElement:()=>({click(){blobs.at(-1).name=this.download}})};
await downloadNormTemplate(data,'p');const template=await blobs[0].arrayBuffer();
const asFile=(buffer,name='norma.xlsx')=>({name,size:buffer.byteLength,arrayBuffer:async()=>buffer});
const back=await readNormFile(asFile(template));assert.equal(back.error,'');assert.deepEqual(back.rows.map(r=>[r.work_type,r.material,r.unit,r.quantity]),[['Suvoq','Sement','qop',100],['Fasad','Sement','qop',50]],'The template round-trips');
const edited=new ExcelJS.Workbook();await edited.xlsx.load(template);edited.worksheets[0].addRow(['Beton quyish','Sement','qop',{formula:'2*30',result:60}]);
assert.equal((await readNormFile(asFile(await edited.xlsx.writeBuffer()))).rows.at(-1).quantity,60,'Formula results are read');
assert.match((await readNormFile(asFile(template,'norma.xls'))).error,/xlsx/);assert.match((await readNormFile(asFile(new TextEncoder().encode('not excel').buffer))).error,/o‘qib bo‘lmadi/);assert.match((await readNormFile({name:'a.xlsx',size:6e6})).error,/5 MB/);
await downloadConsumption(data,{projectId:'p'});const report=new ExcelJS.Workbook();await report.xlsx.load(await blobs.at(-1).arrayBuffer());
assert.deepEqual(report.worksheets.map(w=>w.name),['Reja va fakt','Material bo‘yicha','Ish turi','Brigada','Blok - qavat','Sarf yozuvlari']);
const cells=report.getWorksheet('Reja va fakt').getSheetValues().flat().filter(v=>v!=null);assert.ok(cells.includes('Normadan oshgan')&&cells.includes('106%')&&cells.includes(105.5));
assert.ok(report.getWorksheet('Ish turi').getSheetValues().flat().includes(5275000),'Money value of usage in so‘m');
console.log('Material control logic verified: plan vs actual, material totals, analysis and values, alerts, spreadsheet parsing/preview, template round-trip and report workbook.');
