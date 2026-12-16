// Concrete report: volumes in thousandths of m³, money in tiyin. month is 'YYYY-MM'; '' means the whole time.
const milli=v=>Math.round(Number(v)*1000),tiyin=v=>Math.round(Number(v)*100);
export const PARTS=['Poydevor','Plita (yopma)','Ustun','Devor','Rigel / to‘sin','Zina','Styajka'];
export const GRADES=['M100','M150','M200','M250','M300','M350','M400','M450','M500'];
export function concreteReport({pours=[],costs=[],projects=[],month='',projectId=''}){
 const price=new Map(costs.map(c=>[c.pour_id,tiyin(c.total)])),site=id=>projects.find(p=>p.id===id)?.name||'—';
 const entries=pours.filter(p=>(!month||p.poured_on.slice(0,7)===month)&&(!projectId||p.project_id===projectId))
  .map(p=>({id:p.id,projectId:p.project_id,project:site(p.project_id),date:p.poured_on,block:p.block_label,floor:p.floor_label,part:p.part,grade:p.grade,volume:milli(p.volume),brigadier:p.brigadier_name,supplier:p.supplier,truck:p.truck,note:p.note,author:p.created_by_name,total:price.has(p.id)?price.get(p.id):null}))
  .sort((a,b)=>b.date.localeCompare(a.date)||a.project.localeCompare(b.project)||a.block.localeCompare(b.block));
 const group=(keyOf,base)=>{const map=new Map();for(const e of entries){const key=JSON.stringify(keyOf(e));let row=map.get(key);if(!row){row={key,...base(e),volume:0,count:0,total:0,unpriced:0};map.set(key,row)}row.volume+=e.volume;row.count++;if(e.total===null)row.unpriced++;else row.total+=e.total}return [...map.values()]};
 const floorOrder=f=>/^Yerto/i.test(f)?0:parseInt(f,10)||999;
 return {month,entries,
  volume:entries.reduce((s,e)=>s+e.volume,0),total:entries.reduce((s,e)=>s+(e.total||0),0),unpriced:entries.filter(e=>e.total===null).length,
  parts:group(e=>[e.projectId,e.block,e.floor,e.part],e=>({projectId:e.projectId,project:e.project,block:e.block,floor:e.floor,part:e.part}))
   .sort((a,b)=>a.project.localeCompare(b.project)||a.block.localeCompare(b.block)||floorOrder(a.floor)-floorOrder(b.floor)||a.part.localeCompare(b.part)),
  grades:group(e=>[e.grade,e.supplier],e=>({grade:e.grade,supplier:e.supplier})).sort((a,b)=>a.grade.localeCompare(b.grade)||a.supplier.localeCompare(b.supplier))};
}
