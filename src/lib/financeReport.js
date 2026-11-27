// Monthly finance report built from the rows returned by public.finance_data().
// Money is summed in tiyin (0.01) and quantities in thousandths so totals never drift.
import {buildMonthlyReport,monthRange} from './materialReport.js';
const money=v=>Math.round(Number(v||0)*100),qty=v=>Math.round(Number(v||0)*1000);
const pad=n=>String(n).padStart(2,'0');
export function buildFinanceReport({data,year,month,projectId=''}){
 const {start,end}=monthRange(year,month),prefix=`${year}-${pad(month)}`;
 const inProject=id=>!projectId||id===projectId;
 const projects=new Map((data.projects||[]).map(p=>[p.id,p.name]));
 const items=new Map((data.items||[]).filter(i=>inProject(i.project_id)).map(i=>[i.id,i]));
 const people=new Map((data.people||[]).map(p=>[p.id,p]));
 const movements=(data.movements||[]).filter(m=>inProject(m.project_id)&&items.has(m.item_id));
 const costs=new Map((data.costs||[]).map(c=>[c.receipt_id,c]));
 const when=m=>new Date(m.created_at).getTime();
 const personName=id=>people.get(id)?.name||'—';
 const projectName=id=>projects.get(id)||'—';

 const sales=(data.sales||[]).filter(s=>inProject(s.project_id));
 const monthSales=sales.filter(s=>String(s.sold_on).startsWith(prefix)).map(s=>({date:s.sold_on,project:projectName(s.project_id),unit:s.unit_label,buyer:s.buyer_name,price:money(s.price),paid:money(s.paid),debt:money(s.price)-money(s.paid)}));

 const receipts=movements.filter(m=>m.kind==='receipt'&&when(m)>=start&&when(m)<end).map(m=>{
  const item=items.get(m.item_id),cost=costs.get(m.id);
  return {time:when(m),project:projectName(m.project_id),material:item.name,unit:item.unit,quantity:qty(m.quantity),hasCost:!!cost,total:cost?money(cost.total):0,paid:cost?money(cost.paid):0,debt:cost?money(cost.total)-money(cost.paid):0,supplier:cost?.supplier||'',document:cost?.document_ref||'',note:m.note||''};
 }).sort((a,b)=>a.time-b.time);
 const allCosted=movements.filter(m=>m.kind==='receipt'&&costs.has(m.id));
 const supplierDebt=allCosted.reduce((s,m)=>s+money(costs.get(m.id).total)-money(costs.get(m.id).paid),0);

 const payroll=(data.payroll||[]).filter(p=>String(p.month).startsWith(prefix)&&inProject(people.get(p.employee_id)?.project_id)).map(p=>({employee:personName(p.employee_id),position:people.get(p.employee_id)?.position||'',project:projectName(people.get(p.employee_id)?.project_id),amount:money(p.amount),paid:money(p.paid),debt:money(p.amount)-money(p.paid),note:p.note||''}))
  .sort((a,b)=>a.employee.localeCompare(b.employee));

 // Per project + material: month flows and balances at the end of the month.
 const rows=new Map();
 for(const m of movements){
  const t=when(m);if(t>=end)continue;
  const key=m.item_id,row=rows.get(key)||{item:items.get(key),received:0,cost:0,costedQuantity:0,issued:0,returned:0,used:0,warehouseEnd:0,brigadeEnd:0};rows.set(key,row);
  const q=qty(m.quantity),current=t>=start;
  if(m.kind==='receipt'){row.warehouseEnd+=q;if(current){row.received+=q;const c=costs.get(m.id);if(c){row.cost+=money(c.total);row.costedQuantity+=q}}}
  else if(m.kind==='issue'){row.warehouseEnd-=q;row.brigadeEnd+=q;if(current)row.issued+=q}
  else if(m.kind==='return'){row.warehouseEnd+=q;row.brigadeEnd-=q;if(current)row.returned+=q}
  else if(m.kind==='usage'){row.brigadeEnd-=q;if(current)row.used+=q}
 }
 const materials=[...rows.values()].filter(r=>r.received||r.issued||r.returned||r.used||r.warehouseEnd||r.brigadeEnd).map(r=>({project:projectName(r.item.project_id),material:r.item.name,unit:r.item.unit,received:r.received,cost:r.cost,
  // Average price only over receipts that have a recorded cost.
  avgPrice:r.costedQuantity?Math.round(r.cost*1000/r.costedQuantity):0,issued:r.issued,returned:r.returned,used:r.used,warehouseEnd:r.warehouseEnd,brigadeEnd:r.brigadeEnd,minQuantity:qty(r.item.min_quantity)}))
  .sort((a,b)=>a.project.localeCompare(b.project)||a.material.localeCompare(b.material));

 // Brigadiers are paid per finished floor: accrued when the floor is finished, paid by installments.
 const floorsAll=(data.floors||[]).filter(w=>inProject(w.project_id)),floorIds=new Set(floorsAll.map(w=>w.id));
 const floors=floorsAll.filter(w=>String(w.completed_on).startsWith(prefix)).map(w=>({date:w.completed_on,brigadier:personName(w.brigadier_id),project:projectName(w.project_id),floor:[w.block_label,w.floor_label].filter(Boolean).join(' · '),amount:money(w.amount),paid:money(w.paid),debt:money(w.amount)-money(w.paid)}));
 const floorPaidInMonth=(data.floor_payments||[]).filter(f=>floorIds.has(f.work_id)&&new Date(f.created_at).getTime()>=start&&new Date(f.created_at).getTime()<end).reduce((s,f)=>s+money(f.amount),0);
 // The accountant's income/expense book is shown next to the figures, never mixed into them.
 const cash=(data.cash||[]).filter(c=>inProject(c.project_id)||(!projectId)).filter(c=>String(c.entry_date).startsWith(prefix)).map(c=>({date:c.entry_date,kind:c.kind,category:c.category,counterparty:c.counterparty,project:c.project_id?projectName(c.project_id):'',amount:money(c.amount),note:c.note,files:c.files||0}));
 const brigade=buildMonthlyReport({movements:movements.filter(m=>m.brigadier_id),label:id=>items.get(id)||{name:'—',unit:''},who:personName,year,month});
 const sum=(list,f)=>list.reduce((s,x)=>s+f(x),0);
 const summary={
  salesTotal:sum(monthSales,s=>s.price),salesPaid:sum(monthSales,s=>s.paid),salesDebt:sum(monthSales,s=>s.debt),
  materialsCost:sum(receipts,r=>r.total),materialsPaid:sum(receipts,r=>r.paid),materialsDebt:sum(receipts,r=>r.debt),
  payrollAccrued:sum(payroll,p=>p.amount),payrollPaid:sum(payroll,p=>p.paid),payrollDebt:sum(payroll,p=>p.debt),
  receivables:sum(sales,s=>money(s.price)-money(s.paid)),supplierDebt,uncostedReceipts:receipts.filter(r=>!r.hasCost).length,
 };
 summary.floorAccrued=sum(floors,f=>f.amount);summary.floorPaid=floorPaidInMonth;summary.floorDebt=floorsAll.reduce((s,w)=>s+money(w.amount)-money(w.paid),0);
 summary.bookIncome=sum(cash.filter(c=>c.kind==='income'),c=>c.amount);summary.bookExpense=sum(cash.filter(c=>c.kind==='expense'),c=>c.amount);summary.bookNet=summary.bookIncome-summary.bookExpense;
 summary.expenses=summary.materialsCost+summary.payrollAccrued+summary.floorAccrued;
 summary.accrualResult=summary.salesTotal-summary.expenses;
 summary.cashResult=summary.salesPaid-summary.materialsPaid-summary.payrollPaid-summary.floorPaid;
 return {year,month,projectName:projectId?projectName(projectId):'',summary,sales:monthSales,receipts,materials,payroll,floors,cash,brigade};
}
