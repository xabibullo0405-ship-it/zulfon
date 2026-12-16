// One day of every object: material movements, usage details and the work reports filed that day.
// Quantities are thousandths. date is 'YYYY-MM-DD' in Tashkent time.
export const tashkentDay=v=>new Date(new Date(v).getTime()+5*3600*1000).toISOString().slice(0,10);
const milli=v=>Math.round(Number(v)*1000),FIELD={receipt:'received',issue:'issued',return:'returned',usage:'used'},STOCK={receipt:1,issue:-1,return:1,usage:0};
export function dailyReport({movements=[],items=[],workTypes=[],projects=[],reports=[],person=()=>'—',date,projectId=''}){
 const item=new Map(items.map(i=>[i.id,i])),work=new Map(workTypes.map(w=>[w.id,w.name])),stock=new Map(),sites=new Map();
 const site=id=>{let s=sites.get(id);if(!s){s={projectId:id,name:projects.find(p=>p.id===id)?.name||'',materials:new Map(),usage:new Map(),reports:[]};sites.set(id,s)}return s};
 for(const m of movements){
  if(projectId&&m.project_id!==projectId)continue;const day=tashkentDay(m.created_at);if(day>date)continue;
  const quantity=milli(m.quantity);stock.set(m.item_id,(stock.get(m.item_id)||0)+STOCK[m.kind]*quantity);
  if(day!==date)continue;const s=site(m.project_id);
  let row=s.materials.get(m.item_id);if(!row){row={itemId:m.item_id,name:item.get(m.item_id)?.name||'—',unit:item.get(m.item_id)?.unit||'',received:0,issued:0,returned:0,used:0,stock:0};s.materials.set(m.item_id,row)}
  row[FIELD[m.kind]]+=quantity;
  if(m.kind!=='usage')continue;
  // One usage can be split over several deliveries: count it once.
  const id=m.operation_id||m.id;let use=s.usage.get(id);
  if(!use){use={id,time:m.created_at,brigadier:person(m.brigadier_id),material:row.name,unit:row.unit,work:work.get(m.work_type_id)||'',block:m.block_label||'',floor:m.floor_label||'',note:m.note||'',quantity:0};s.usage.set(id,use)}
  use.quantity+=quantity;
 }
 for(const r of reports)if(r.date===date&&(!projectId||r.project===projectId))site(r.project||'').reports.push({...r,author:person(r.person)});
 const list=[...sites.values()].map(s=>({...s,materials:[...s.materials.values()].map(r=>({...r,stock:stock.get(r.itemId)||0})).sort((a,b)=>a.name.localeCompare(b.name)),
  usage:[...s.usage.values()].sort((a,b)=>a.brigadier.localeCompare(b.brigadier)||a.material.localeCompare(b.material)),reports:s.reports.sort((a,b)=>a.author.localeCompare(b.author))}));
 return {date,sites:list.sort((a,b)=>(a.name||'￿').localeCompare(b.name||'￿')),
  silent:projects.filter(p=>(!projectId||p.id===projectId)&&!sites.has(p.id)).map(p=>p.name)};
}
