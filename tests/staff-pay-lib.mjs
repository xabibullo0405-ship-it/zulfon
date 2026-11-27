import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import {toolStock,toolsOverview,heldBy} from '../src/lib/toolStock.js';
import {rateForMonth,salaryStatement} from '../src/lib/salary.js';
import {buildPricedReport} from '../src/lib/materialCostReport.js';
import {buildFinanceReport} from '../src/lib/financeReport.js';

// --- tools: 10 hammers, 2 each to 4 brigadiers, 2 left in the warehouse ---
const m=(kind,quantity,brigadier_id=null,tool_id='h')=>({kind,quantity,brigadier_id,tool_id});
const ledger=[m('add',10),m('loan',2,'a'),m('loan',2,'b'),m('loan',2,'c'),m('loan',2,'d')];
let s=toolStock(ledger);assert.equal(s.available,2);assert.equal(s.total,10);assert.deepEqual(s.holders.map(h=>h.quantity),[2,2,2,2]);
s=toolStock([...ledger,m('return',1,'a'),m('lost',2,'b'),m('write_off',1)]);
assert.equal(s.available,2,'2 + 1 returned - 1 written off');assert.equal(s.total,7,'10 - 2 lost - 1 written off');assert.deepEqual(s.holders.map(h=>[h.brigadierId,h.quantity]),[['a',1],['c',2],['d',2]],'Fully returned or lost holdings disappear');
const tools=[{id:'h',name:'Bolg‘a'},{id:'p',name:'Parma'}];
assert.deepEqual(heldBy('c',tools,[...ledger,m('add',3,null,'p'),m('loan',1,'c','p')]).map(r=>[r.tool.name,r.quantity]),[['Bolg‘a',2],['Parma',1]]);
assert.equal(toolsOverview(tools,ledger)[0].tool.name,'Bolg‘a');assert.equal(toolsOverview([],[]).length,0);

// --- salary: set once, raises keep history, advance reduces what remains ---
const history=[{employee_id:'e',effective_month:'2026-01-01',amount:100000,created_at:'1'},{employee_id:'e',effective_month:'2026-12-01',amount:150000,created_at:'2'},{employee_id:'x',effective_month:'2026-01-01',amount:1,created_at:'3'}];
assert.equal(rateForMonth(history,'e','2026-11-01'),10000000);assert.equal(rateForMonth(history,'e','2026-12-01'),15000000,'Raise applies from its month');assert.equal(rateForMonth(history,'e','2025-12-01'),null);
const entries=[{id:1,employee_id:'e',month:'2026-11-01',kind:'advance',amount:20000,created_at:'1'},{id:2,employee_id:'e',month:'2026-11-01',kind:'payment',amount:30000,created_at:'2'}];
let st=salaryStatement({employeeId:'e',month:'2026-11-01',history,payroll:[],entries:[]});assert.deepEqual([st.amount,st.paid,st.remaining,st.hasRate],[10000000,0,10000000,true],'A month without a row starts from the standing salary');
st=salaryStatement({employeeId:'e',month:'2026-11-01',history,payroll:[{employee_id:'e',month:'2026-11-01',amount:100000,paid:50000}],entries});
assert.deepEqual([st.amount,st.advance,st.salaryPaid,st.paid,st.remaining],[10000000,2000000,3000000,5000000,5000000],'100 000 salary, 20 000 advance and 30 000 paid leave 50 000');
st=salaryStatement({employeeId:'e',month:'2026-11-01',history,payroll:[{employee_id:'e',month:'2026-11-01',amount:90000,paid:0}],entries:[]});assert.equal(st.amount,9000000,'A month row keeps the salary it started with');
st=salaryStatement({employeeId:'nobody',month:'2026-11-01',history,payroll:[],entries:[]});assert.deepEqual([st.hasRate,st.remaining],[false,null]);

// --- priced warehouse report ---
const items={i1:{name:'Sement',unit:'qop'},i2:{name:'Armatura',unit:'kg'}},label=id=>items[id],who=id=>({a:'Ali',b:'Vali'}[id]);
const mv=(id,kind,item_id,quantity,created_at,extra={})=>({id,kind,item_id,quantity,created_at,brigadier_id:null,...extra});
const movements=[
 mv('r0','receipt','i1',100,'2026-10-05T08:00:00Z'),mv('r1','receipt','i1',100,'2026-11-02T08:00:00Z'),mv('r2','receipt','i1',50,'2026-11-03T08:00:00Z'),mv('r3','receipt','i2',10,'2026-11-04T08:00:00Z'),
 mv('s1','issue','i1',40,'2026-11-05T08:00:00Z',{brigadier_id:'a'}),mv('s2','issue','i1',10,'2026-11-06T08:00:00Z',{brigadier_id:'b'}),mv('t1','return','i1',5,'2026-11-07T08:00:00Z',{brigadier_id:'a',reference_id:'s1'}),
 mv('u1','usage','i1',20,'2026-11-08T08:00:00Z',{brigadier_id:'a',reference_id:'s1',operation_id:'o'}),mv('r9','receipt','i1',999,'2026-12-02T08:00:00Z'),
];
const costs=[{receipt_id:'r0',total:1000000,paid:0,supplier:'Old'},{receipt_id:'r1',total:1200000,paid:0,supplier:'Y',document_ref:'INV-1'},{receipt_id:'r3',total:50000,paid:0,supplier:'Z'}];
const priced=buildPricedReport({movements,costs,label,who,year:2026,month:11});
assert.equal(priced.receipts.length,3);assert.equal(priced.totalSpent,(1200000+50000)*100,'Spending counts only receipts of the month');assert.equal(priced.unpricedReceipts,1,'Receipt r2 has no price');
const cement=priced.materials.find(x=>x.material==='Sement');assert.deepEqual([cement.received,cement.spent,cement.unpriced,cement.count],[150000,120000000,50000,2]);assert.equal(cement.avgPrice,12000*100,'Average over priced receipts only (12 000 per unit)');
// Weighted average at month end: (1 000 000 + 1 200 000) / 200 = 11 000 per bag.
const ali=priced.brigades.find(b=>b.brigadier==='Ali'),row=ali.rows[0];assert.equal(row.unitPrice,1100000);assert.deepEqual([row.issued,row.returned,row.used],[40000,5000,20000]);assert.equal(row.issuedValue,40*1100000);assert.equal(ali.usedValue,20*1100000);assert.equal(ali.issues.length,1);
assert.equal(priced.brigades.length,2);assert.equal(buildPricedReport({movements:[],costs:[],label,who,year:2026,month:11}).receipts.length,0);
const blobs=[];globalThis.URL.createObjectURL=b=>{blobs.push(b);return 'blob:x'};globalThis.URL.revokeObjectURL=()=>{};globalThis.document={createElement:()=>({click(){blobs.at(-1).name=this.download}})};
const {downloadPricedTotal,downloadPricedBrigades}=await import('../src/lib/materialCostXlsx.js');await downloadPricedTotal(priced,2026,11);await downloadPricedBrigades(priced,2026,11);
const read=async b=>{const w=new ExcelJS.Workbook();await w.xlsx.load(await b.arrayBuffer());return w};
const total=await read(blobs[0]);assert.equal(blobs[0].name,'Zulfon-narxlar-umumiy-2026-11.xlsx');assert.deepEqual(total.worksheets.map(w=>w.name),['Kirimlar','Material bo‘yicha','Brigadirlar kesimi']);
const cells=total.getWorksheet('Kirimlar').getSheetValues().flat().filter(v=>v!=null);assert.ok(cells.includes('INV-1')&&cells.includes(12000)&&cells.includes('Narx kiritilmagan'),'Dates, prices and missing prices are visible');
const per=await read(blobs[1]);assert.deepEqual(per.worksheets.map(w=>w.name),['Ali','Vali']);assert.ok(per.getWorksheet('Ali').getSheetValues().flat().includes(11000),'Brigadier sheet shows unit price');

// --- finance report: floors and the income/expense book ---
const data={projects:[{id:'p',name:'A'}],items:[],movements:[],costs:[],sales:[],payroll:[],people:[{id:'br',name:'Ali',position:'Brigadir',project_id:'p'}],
 floors:[{id:'w1',brigadier_id:'br',project_id:'p',block_label:'A blok',floor_label:'2-qavat',completed_on:'2026-11-10',amount:3000000,paid:1000000},{id:'w0',brigadier_id:'br',project_id:'p',block_label:'A blok',floor_label:'1-qavat',completed_on:'2026-10-10',amount:3000000,paid:3000000}],
 floor_payments:[{work_id:'w1',amount:1000000,created_at:'2026-11-12T08:00:00Z'},{work_id:'w0',amount:3000000,created_at:'2026-10-12T08:00:00Z'}],
 cash:[{id:'c1',kind:'income',amount:25000000,entry_date:'2026-11-05',category:'Ijara',counterparty:'X',project_id:null,note:'',files:1},{id:'c2',kind:'expense',amount:1500000,entry_date:'2026-11-06',category:'Kommunal',counterparty:'',project_id:'p',note:'',files:0},{id:'c3',kind:'expense',amount:9,entry_date:'2026-10-06',category:'Eski',counterparty:'',project_id:null,note:'',files:0}]};
const fin=buildFinanceReport({data,year:2026,month:11}).summary;
assert.deepEqual([fin.floorAccrued,fin.floorPaid,fin.floorDebt],[300000000,100000000,200000000],'Floors finished this month; payments made this month; all-time debt');
assert.equal(fin.expenses,300000000,'Floor pay is an expense');assert.equal(fin.cashResult,-100000000,'Cash result subtracts what was paid out');
assert.deepEqual([fin.bookIncome,fin.bookExpense,fin.bookNet],[2500000000,150000000,2350000000],'Book entries of the month only, kept apart from the figures above');
const scoped=buildFinanceReport({data,year:2026,month:11,projectId:'p'});assert.equal(scoped.cash.length,1);assert.equal(scoped.floors.length,1);
console.log('Staff pay logic verified: tool ledger, standing salary with advances, priced warehouse report/Excel, floor pay and income/expense book in the finance report.');
