// Warehouse monthly report with prices: what arrived when and at what price, what each material
// cost in total, and what was given to every brigadier (valued at the average purchase price).
// Money in tiyin, quantities in thousandths.
import {monthRange} from './materialReport.js';
const money=v=>Math.round(Number(v||0)*100),qty=v=>Math.round(Number(v||0)*1000);
export function buildPricedReport({movements,costs,label,who,year,month}){
 const {start,end}=monthRange(year,month),costOf=new Map(costs.map(c=>[c.receipt_id,c]));
 const when=m=>new Date(m.created_at).getTime();
 // Weighted average price per unit up to the end of the month, over receipts that have a price.
 const basis=new Map();
 for(const m of movements){if(m.kind!=='receipt'||when(m)>=end)continue;const c=costOf.get(m.id);if(!c)continue;const b=basis.get(m.item_id)||{cost:0,quantity:0};b.cost+=money(c.total);b.quantity+=qty(m.quantity);basis.set(m.item_id,b)}
 const avg=id=>{const b=basis.get(id);return b&&b.quantity?Math.round(b.cost*1000/b.quantity):0};
 const value=(quantity,id)=>Math.round(quantity*avg(id)/1000);
 const receipts=[],materials=new Map();
 for(const m of movements){
  if(m.kind!=='receipt'||when(m)<start||when(m)>=end)continue;
  const c=costOf.get(m.id),item=label(m.item_id),q=qty(m.quantity),total=c?money(c.total):0;
  receipts.push({time:when(m),material:item.name,unit:item.unit,quantity:q,hasCost:!!c,total,unitPrice:c&&q?Math.round(total*1000/q):0,supplier:c?.supplier||'',document:c?.document_ref||''});
  const row=materials.get(m.item_id)||{material:item.name,unit:item.unit,received:0,spent:0,unpriced:0,count:0};
  row.received+=q;row.spent+=total;row.count++;if(!c)row.unpriced+=q;materials.set(m.item_id,row);
 }
 receipts.sort((a,b)=>a.time-b.time);
 const byBrigadier=new Map();
 for(const m of movements){
  if(!m.brigadier_id||!['issue','return','usage'].includes(m.kind)||when(m)<start||when(m)>=end)continue;
  const entry=byBrigadier.get(m.brigadier_id)||{brigadier:who(m.brigadier_id),rows:new Map(),issues:[]};byBrigadier.set(m.brigadier_id,entry);
  const item=label(m.item_id),q=qty(m.quantity),row=entry.rows.get(m.item_id)||{material:item.name,unit:item.unit,unitPrice:avg(m.item_id),issued:0,returned:0,used:0};entry.rows.set(m.item_id,row);
  if(m.kind==='issue'){row.issued+=q;entry.issues.push({time:when(m),material:item.name,unit:item.unit,quantity:q,unitPrice:avg(m.item_id),value:value(q,m.item_id)})}
  else if(m.kind==='return')row.returned+=q;else row.used+=q;
 }
 const brigades=[...byBrigadier.values()].map(b=>{
  const rows=[...b.rows.entries()].map(([id,r])=>({...r,issuedValue:value(r.issued,id),returnedValue:value(r.returned,id),usedValue:value(r.used,id)})).sort((a,c)=>a.material.localeCompare(c.material));
  return {brigadier:b.brigadier,rows,issues:b.issues.sort((a,c)=>a.time-c.time),issuedValue:rows.reduce((s,r)=>s+r.issuedValue,0),usedValue:rows.reduce((s,r)=>s+r.usedValue,0)};
 }).sort((a,b)=>a.brigadier.localeCompare(b.brigadier));
 const list=[...materials.values()].map(r=>({...r,avgPrice:r.received-r.unpriced?Math.round(r.spent*1000/(r.received-r.unpriced)):0})).sort((a,b)=>a.material.localeCompare(b.material));
 return {receipts,materials:list,brigades,totalSpent:receipts.reduce((s,r)=>s+r.total,0),unpricedReceipts:receipts.filter(r=>!r.hasCost).length};
}
