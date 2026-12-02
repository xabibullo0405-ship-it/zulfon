// Material control calculations. Quantities are whole thousandths and money whole tiyin.
import {monthRange} from './materialReport.js';
const milli=v=>Math.round(Number(v||0)*1000),tiyin=v=>Math.round(Number(v||0)*100);
export const NEAR_PERCENT=80;
export const normState=(planned,used)=>!planned?'unplanned':used>planned?'over':used*100>=planned*NEAR_PERCENT?'near':'ok';
export const overspent=status=>(status||[]).filter(r=>milli(r.used)>milli(r.planned));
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
// Weighted average purchase price per unit, over receipts that have a price.
export function averagePrices(movements,costs){
 const costOf=new Map((costs||[]).map(c=>[c.receipt_id,c])),sums=new Map();
 for(const m of movements){const c=m.kind==='receipt'&&costOf.get(m.id);if(!c)continue;const s=sums.get(m.item_id)||{money:0,quantity:0};s.money+=tiyin(c.total);s.quantity+=milli(m.quantity);sums.set(m.item_id,s)}
 return new Map([...sums].filter(([,s])=>s.quantity).map(([id,s])=>[id,Math.round(s.money*1000/s.quantity)]));
}
// Plan vs actual per object + work type + material, cumulative since the start of the object.
export function planFact({norms,movements,projectId=''}){
 const rows=new Map(),keep=id=>!projectId||id===projectId;
 const row=(p,w,i)=>{const key=p+':'+(w||'')+':'+i;let r=rows.get(key);if(!r){r={key,projectId:p,workTypeId:w||null,itemId:i,planned:0,used:0};rows.set(key,r)}return r};
 for(const n of norms)if(keep(n.project_id))row(n.project_id,n.work_type_id,n.item_id).planned+=milli(n.planned);
 for(const m of movements)if(m.kind==='usage'&&keep(m.project_id))row(m.project_id,m.work_type_id,m.item_id).used+=milli(m.quantity);
 return [...rows.values()].map(r=>({...r,remaining:r.planned-r.used,percent:r.planned?Math.round(r.used*100/r.planned):null,status:r.workTypeId?normState(r.planned,r.used):'unfiled'}));
}
// Per object + material: whole plan against what left the warehouse and what was really used.
export function materialTotals({norms,movements,projectId=''}){
 const rows=new Map(),keep=id=>!projectId||id===projectId;
 const row=(p,i)=>{const key=p+':'+i;let r=rows.get(key);if(!r){r={key,projectId:p,itemId:i,planned:0,issued:0,used:0};rows.set(key,r)}return r};
 for(const n of norms)if(keep(n.project_id))row(n.project_id,n.item_id).planned+=milli(n.planned);
 for(const m of movements){if(!keep(m.project_id)||!['issue','return','usage'].includes(m.kind))continue;const r=row(m.project_id,m.item_id);if(m.kind==='usage')r.used+=milli(m.quantity);else r.issued+=(m.kind==='issue'?1:-1)*milli(m.quantity)}
 return [...rows.values()].map(r=>({...r,held:r.issued-r.used,percent:r.planned?Math.round(r.used*100/r.planned):null,status:normState(r.planned,r.used),overIssued:!!r.planned&&r.issued>r.planned}));
}
export const GROUPS={work:e=>e.workTypeId||'',brigade:e=>e.brigadierId||'',floor:e=>[e.block,e.floor].filter(Boolean).join(' · '),material:e=>e.itemId};
// Usage grouped by work type, brigade, place or material. Units differ, so rows stay per material.
export function analyse(entries,group,prices){
 const rows=new Map();
 for(const e of entries){
  const value=GROUPS[group](e),key=value+'|'+e.projectId+'|'+e.itemId;
  const r=rows.get(key)||{key,group:value,projectId:e.projectId,itemId:e.itemId,quantity:0,count:0};r.quantity+=e.quantity;r.count++;rows.set(key,r);
 }
 return [...rows.values()].map(r=>({...r,value:prices?.has(r.itemId)?Math.round(r.quantity*prices.get(r.itemId)/1000):null}));
}
export function names(data){
 const find=(list,id)=>(list||[]).find(x=>x.id===id);
 return {project:id=>find(data.projects,id)?.name||'—',item:id=>find(data.items,id)?.name||'—',unit:id=>find(data.items,id)?.unit||'',work:id=>id?find(data.work_types,id)?.name||'—':'',person:id=>find(data.people,id)?.name||'—'};
}

// ---------- norm import from a spreadsheet ----------
const clean=v=>String(v??'').trim(),key=v=>clean(v).toLowerCase().replace(/[‘’ʻʼ`´']/g,'').replace(/\s+/g,' ');
export function parseQuantity(value){
 if(typeof value==='number')return Number.isFinite(value)?value:null;
 let s=clean(value).replace(/\s/g,'');if(!s)return null;
 if(s.includes(',')&&s.includes('.'))s=s.lastIndexOf(',')>s.lastIndexOf('.')?s.replaceAll('.','').replace(',','.'):s.replaceAll(',','');else s=s.replace(',','.');
 return /^-?\d+(\.\d+)?$/.test(s)?Number(s):null;
}
const HEADERS={work_type:['ish turi','вид работ','вид работы'],material:['material','материал'],unit:['olchov birligi','olchov','birlik','ед. изм.','ед.изм.','единица','единица измерения'],quantity:['reja miqdori','reja','miqdor','norma','плановое количество','количество','норма','план']};
// matrix: rows of cell values (first sheet). Returns {rows,error}; each row carries its own error.
export function parseNormRows(matrix){
 let head=-1,columns=null;
 for(let i=0;i<Math.min(matrix.length,15)&&head<0;i++){
  const found={};(matrix[i]||[]).forEach((cell,c)=>{for(const [field,list] of Object.entries(HEADERS))if(found[field]===undefined&&list.includes(key(cell))){found[field]=c;break}});
  if(Object.keys(found).length===4){head=i;columns=found}
 }
 if(head<0)return {rows:[],error:'Sarlavha qatori topilmadi: Ish turi, Material, O‘lchov birligi, Reja miqdori. Shablondan foydalaning.'};
 const rows=[],seen=new Set();
 for(let i=head+1;i<matrix.length;i++){
  const cells=matrix[i]||[],work_type=clean(cells[columns.work_type]),material=clean(cells[columns.material]),unit=clean(cells[columns.unit]),raw=cells[columns.quantity];
  if(!work_type&&!material&&!unit&&!clean(raw))continue;
  const quantity=parseQuantity(raw),id=[work_type,material,unit].map(key).join('|');
  let error='';
  if(!work_type||work_type.length>80)error='Ish turini kiriting';else if(!material||material.length>120)error='Material nomini kiriting';else if(!unit||unit.length>30)error='O‘lchov birligini kiriting';
  else if(quantity===null||quantity<0||quantity>=1e13||Math.abs(quantity*1000-Math.round(quantity*1000))>1e-6)error='Miqdor noto‘g‘ri';else if(seen.has(id))error='Takrorlangan qator';
  seen.add(id);rows.push({line:i+1,work_type,material,unit,quantity,error});
 }
 if(!rows.length)return {rows,error:'Faylda norma qatorlari yo‘q.'};
 if(rows.length>1000)return {rows,error:'Bir faylda 1000 tagacha qator yuklanadi.'};
 return {rows,error:''};
}
// What an import will do, so the user sees new materials and unit mistakes before saving.
export function previewNorms(rows,{items,workTypes,norms,projectId}){
 const same=(a,b)=>clean(a).toLowerCase()===clean(b).toLowerCase(),own=items.filter(i=>i.project_id===projectId);
 return rows.map(r=>{
  const item=own.find(i=>same(i.name,r.material)&&same(i.unit,r.unit)),other=!item&&own.find(i=>same(i.name,r.material)),work=workTypes.find(w=>same(w.name,r.work_type));
  const norm=item&&work&&norms.find(n=>n.project_id===projectId&&n.item_id===item.id&&n.work_type_id===work.id);
  const error=r.error||(r.quantity===0&&!item?'O‘chiriladigan norma topilmadi':'');
  return {...r,error,newMaterial:!item,otherUnit:other?other.unit:'',newWork:!work,previous:norm?Number(norm.planned):null};
 });
}
