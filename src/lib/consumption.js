// Usage records and names for the material screens. Quantities are whole thousandths.
import {monthRange} from './materialReport.js';
const milli=v=>Math.round(Number(v||0)*1000);
// One usage may be split over several deliveries: show it once.
export function usageEntries(movements){
 const list=new Map();
 for(const m of movements){
  if(m.kind!=='usage')continue;const id=m.operation_id||m.id;
  const e=list.get(id)||{id,time:new Date(m.created_at).getTime(),projectId:m.project_id,itemId:m.item_id,brigadierId:m.brigadier_id,workTypeId:m.work_type_id||null,block:m.block_label||'',floor:m.floor_label||'',note:m.note||'',quantity:0};
  e.quantity+=milli(m.quantity);list.set(id,e);
 }
 return [...list.values()].sort((a,b)=>b.time-a.time);
}
export function inPeriod(entries,month){
 if(!month)return entries;const {start,end}=monthRange(Number(month.slice(0,4)),Number(month.slice(5,7)));
 return entries.filter(e=>e.time>=start&&e.time<end);
}
export function names(data){
 const find=(list,id)=>(list||[]).find(x=>x.id===id);
 return {project:id=>find(data.projects,id)?.name||'—',item:id=>find(data.items,id)?.name||'—',unit:id=>find(data.items,id)?.unit||'',work:id=>id?find(data.work_types,id)?.name||'—':'',person:id=>find(data.people,id)?.name||'—'};
}
