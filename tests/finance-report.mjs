import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import {buildFinanceReport} from '../src/lib/financeReport.js';
import {buildAlerts,lowStock} from '../src/lib/alerts.js';
const A='a',B='b',item1='i1',item2='i2';
const data={
 projects:[{id:A,name:'A obyekt'},{id:B,name:'B obyekt'}],
 items:[{id:item1,project_id:A,name:'Sement',unit:'qop',quantity:60,min_quantity:70},{id:item2,project_id:B,name:'Armatura',unit:'kg',quantity:5,min_quantity:0}],
 people:[{id:'br',name:'Ali',position:'Brigadir',project_id:A},{id:'ac',name:'Vali',position:'Hisobchi',project_id:B}],
 movements:[
  {id:'r0',project_id:A,item_id:item1,kind:'receipt',quantity:50,created_at:'2026-10-10T08:00:00Z'},            // before November
  {id:'r1',project_id:A,item_id:item1,kind:'receipt',quantity:100,created_at:'2026-11-02T08:00:00Z'},
  {id:'r2',project_id:A,item_id:item1,kind:'receipt',quantity:10,created_at:'2026-11-03T08:00:00Z'},            // no cost recorded
  {id:'i1',project_id:A,item_id:item1,kind:'issue',quantity:40,brigadier_id:'br',created_at:'2026-11-04T08:00:00Z'},
  {id:'u1',project_id:A,item_id:item1,kind:'usage',quantity:15,brigadier_id:'br',reference_id:'i1',operation_id:'op',note:'3-qavat',created_at:'2026-11-10T08:00:00Z'},
  {id:'r3',project_id:B,item_id:item2,kind:'receipt',quantity:5,created_at:'2026-11-05T08:00:00Z'},
  {id:'r4',project_id:A,item_id:item1,kind:'receipt',quantity:999,created_at:'2026-12-01T08:00:00Z'},            // December: excluded
 ],
 costs:[{receipt_id:'r0',total:1000000,paid:1000000,supplier:'X'},{receipt_id:'r1',total:5000000.5,paid:2000000,supplier:'Y',document_ref:'INV-1'},{receipt_id:'r3',total:100000,paid:0,supplier:'Z'}],
 sales:[{id:'s1',project_id:A,unit_label:'12',buyer_name:'Ali',price:300000000,paid:100000000,sold_on:'2026-11-05'},{id:'s2',project_id:A,unit_label:'13',buyer_name:'Vali',price:200000000,paid:200000000,sold_on:'2026-10-20'}],
 payroll:[{employee_id:'br',month:'2026-11-01',amount:4000000,paid:1000000,note:''},{employee_id:'br',month:'2026-10-01',amount:9,paid:9,note:''}],
};
const all=buildFinanceReport({data,year:2026,month:11}),s=all.summary;
assert.equal(s.salesTotal,300000000*100);assert.equal(s.salesPaid,100000000*100);assert.equal(s.salesDebt,200000000*100);
assert.equal(s.materialsCost,Math.round((5000000.5+100000)*100),'Costs of receipts inside the month only; money in tiyin');
assert.equal(s.materialsPaid,2000000*100);assert.equal(s.materialsDebt,Math.round((3000000.5+100000)*100));
assert.equal(s.payrollAccrued,4000000*100);assert.equal(s.payrollDebt,3000000*100);
assert.equal(s.expenses,s.materialsCost+s.payrollAccrued);assert.equal(s.accrualResult,s.salesTotal-s.expenses);assert.equal(s.cashResult,s.salesPaid-s.materialsPaid-s.payrollPaid);
assert.equal(s.receivables,200000000*100,'All-time customer debt');assert.equal(s.supplierDebt,Math.round((3000000.5+100000)*100),'All-time supplier debt (R0 is fully paid)');
assert.equal(s.uncostedReceipts,1,'Receipt without cost is flagged');
assert.equal(all.receipts.length,3);assert.equal(all.sales.length,1);assert.equal(all.payroll.length,1);
const sement=all.materials.find(m=>m.material==='Sement');
assert.deepEqual([sement.received,sement.issued,sement.used],[110000,40000,15000]);
assert.equal(sement.warehouseEnd,(50+100+10-40)*1000,'Stock at end of month ignores December receipt');assert.equal(sement.brigadeEnd,25000);
assert.equal(sement.avgPrice,Math.round(5000000.5*100/ (100)),'Average price over costed receipts only (per unit, tiyin)');
assert.equal(all.brigade.summary.length,1);assert.equal(all.brigade.usages[0].note,'3-qavat');
// Project scope keeps only that object's rows.
const scoped=buildFinanceReport({data,year:2026,month:11,projectId:B});assert.equal(scoped.summary.salesTotal,0);assert.equal(scoped.summary.materialsCost,100000*100);assert.equal(scoped.materials.length,1);assert.equal(scoped.payroll.length,0);
// Empty month never crashes.
assert.equal(buildFinanceReport({data:{},year:2026,month:1}).summary.expenses,0);

// Alerts
assert.deepEqual(lowStock(data.items).map(i=>i.id),[item1],'Stock at or below minimum; 0 minimum means no alert');
const today='2026-11-10',tasks=[{status:'late',progress:10,due:'2026-11-08'},{status:'progress',progress:50,due:'2026-11-11'},{status:'progress',progress:50,due:'2026-11-30'},{status:'done',progress:100,due:'2026-11-01'}];
const dir=buildAlerts({role:'director',tasks,reports:[{status:'review'},{status:'accepted'}],inventory:data.items,people:[{report:false},{report:true}],today});
assert.deepEqual(dir.map(a=>[a.id,a.count]),[['overdue',1],['stock',1],['review',1],['soon',1],['missing',1]]);
const worker=buildAlerts({role:'brigadier',tasks,reports:[{status:'rejected'}],inventory:data.items,today});assert.deepEqual(worker.map(a=>a.id),['overdue','rejected','soon'],'Brigadier never sees stock alerts');
assert.ok(buildAlerts({role:'warehouse',tasks:[],reports:[],inventory:data.items,today}).some(a=>a.id==='stock'));
assert.deepEqual(buildAlerts({role:'foreman',tasks:[],reports:[],inventory:[],workers:[{status:'pending'},{status:'approved'}],today}).map(a=>[a.id,a.count]),[['workers',1]]);
assert.equal(buildAlerts({role:'director',today}).length,0);

// Real workbook
const blobs=[];globalThis.URL.createObjectURL=b=>{blobs.push(b);return 'blob:x'};globalThis.URL.revokeObjectURL=()=>{};globalThis.document={createElement:()=>({click(){blobs.at(-1).name=this.download}})};
const {downloadFinanceWorkbook}=await import('../src/lib/financeXlsx.js');await downloadFinanceWorkbook(all);
const wb=new ExcelJS.Workbook();await wb.xlsx.load(await blobs[0].arrayBuffer());
assert.equal(blobs[0].name,'Zulfon-moliya-2026-11.xlsx');assert.equal(wb.worksheets.length,7);
const flat=wb.getWorksheet('Xulosa').getSheetValues().flat().filter(v=>typeof v==='number');assert.ok(flat.includes(3000000)&&flat.includes(s.accrualResult/100),'Summary sheet carries sales and result in so‘m');
console.log('Finance report verified: monthly sales/materials/payroll, tiyin precision, debts, month-end stock, project scope, alerts by role and a 7-sheet Excel file.');
