const tashkentMonth=v=>new Date(new Date(v).getTime()+5*3600*1000).toISOString().slice(0,7);
// Per brigadier and material: taken, returned, used (inside the month, or ever) and what is left at the end of it.
// Returns thousandths. month is 'YYYY-MM' in Tashkent time; '' means the whole time.
export function brigadeMaterials(movements,{projectId='',brigadierId='',month=''}={}){
 const rows=new Map();
 for(const m of movements){
  if(!m.brigadier_id||!['issue','return','usage'].includes(m.kind)||projectId&&m.project_id!==projectId||brigadierId&&m.brigadier_id!==brigadierId)continue;
  const at=month?tashkentMonth(m.created_at):'';if(at>month)continue;
  const key=m.brigadier_id+':'+m.item_id;let row=rows.get(key);
  if(!row){row={key,brigadierId:m.brigadier_id,itemId:m.item_id,projectId:m.project_id,issued:0,returned:0,used:0,left:0};rows.set(key,row)}
  const quantity=Math.round(Number(m.quantity)*1000);row.left+=(m.kind==='issue'?1:-1)*quantity;
  if(at===month)row[m.kind==='issue'?'issued':m.kind==='return'?'returned':'used']+=quantity;
 }
 return [...rows.values()].filter(r=>r.issued||r.returned||r.used||r.left);
}
// Quantities are stored at 0.001 precision. Work in thousandths to avoid float drift.
export function brigadeBalances(movements){
 const result=new Map();
 for(const m of movements){
  if(!m.brigadier_id||!['issue','return','usage'].includes(m.kind))continue;
  const key=m.brigadier_id+':'+m.item_id;
  const row=result.get(key)||{brigadierId:m.brigadier_id,itemId:m.item_id,quantity:0};
  row.quantity+=(m.kind==='issue'?1:-1)*Math.round(Number(m.quantity)*1000);result.set(key,row);
 }
 return [...result.values()].filter(r=>r.quantity>0).map(r=>({...r,quantity:r.quantity/1000}));
}
