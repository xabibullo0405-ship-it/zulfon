// Monthly brigade material report. Quantities have 0.001 precision: sum thousandths, never floats.
// Uzbekistan has no daylight saving, so month boundaries are fixed at UTC+5 (Asia/Tashkent).
const OFFSET_MS=5*3600*1000;
const thousandths=v=>Math.round(Number(v)*1000);
export function monthRange(year,month){
 return {start:Date.UTC(year,month-1,1)-OFFSET_MS,end:Date.UTC(year,month,1)-OFFSET_MS};
}
export function buildMonthlyReport({movements,label,who,year,month}){
 const {start,end}=monthRange(year,month);
 const rows=new Map(),issues=[],usages=new Map();
 for(const m of movements){
  if(!m.brigadier_id||!['issue','return','usage'].includes(m.kind))continue;
  const time=new Date(m.created_at).getTime(),q=thousandths(m.quantity);
  if(time>=end)continue;
  const key=m.brigadier_id+':'+m.item_id;
  const row=rows.get(key)||{brigadierId:m.brigadier_id,itemId:m.item_id,opening:0,received:0,returned:0,used:0};
  rows.set(key,row);
  if(time<start){row.opening+=m.kind==='issue'?q:-q;continue}
  if(m.kind==='issue'){row.received+=q;issues.push({time,brigadierId:m.brigadier_id,itemId:m.item_id,quantity:q,note:m.note||''})}
  else if(m.kind==='return')row.returned+=q;
  else{
   row.used+=q;
   // One usage may be split over several deliveries; show it once per operation.
   const id=m.operation_id||m.id,u=usages.get(id)||{time,brigadierId:m.brigadier_id,itemId:m.item_id,quantity:0,note:m.note||''};
   u.quantity+=q;usages.set(id,u);
  }
 }
 const summary=[...rows.values()].filter(r=>r.opening||r.received||r.returned||r.used)
  .map(r=>({...r,closing:r.opening+r.received-r.returned-r.used}))
  .map(r=>({...r,brigadier:who(r.brigadierId),material:label(r.itemId).name,unit:label(r.itemId).unit}));
 const byName=(a,b)=>a.brigadier.localeCompare(b.brigadier)||a.material.localeCompare(b.material);
 summary.sort(byName);
 const decorate=e=>({...e,brigadier:who(e.brigadierId),material:label(e.itemId).name,unit:label(e.itemId).unit});
 const detail=list=>list.map(decorate).sort((a,b)=>a.time-b.time||a.material.localeCompare(b.material));
 const totals=new Map();
 for(const r of summary){
  const key=r.material+'\u0000'+r.unit,t=totals.get(key)||{material:r.material,unit:r.unit,opening:0,received:0,returned:0,used:0,closing:0};
  for(const f of ['opening','received','returned','used','closing'])t[f]+=r[f];
  totals.set(key,t);
 }
 return {summary,totals:[...totals.values()].sort((a,b)=>a.material.localeCompare(b.material)),issues:detail(issues),usages:detail([...usages.values()])};
}
