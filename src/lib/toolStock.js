// Borrowed tools are counted in whole pieces. One ledger per tool: add / loan / return / lost / write_off.
// available = pieces in the warehouse; holders = who has how many; total = pieces that still exist.
export function toolStock(movements){
 let available=0,total=0;const held=new Map();
 const hold=(id,q)=>held.set(id,(held.get(id)||0)+q);
 for(const m of movements){
  const q=Number(m.quantity);
  if(m.kind==='add'){available+=q;total+=q}
  else if(m.kind==='loan'){available-=q;hold(m.brigadier_id,q)}
  else if(m.kind==='return'){available+=q;hold(m.brigadier_id,-q)}
  else if(m.kind==='lost'){hold(m.brigadier_id,-q);total-=q}
  else if(m.kind==='write_off'){available-=q;total-=q}
 }
 return {available,total,holders:[...held].filter(([,q])=>q>0).map(([brigadierId,quantity])=>({brigadierId,quantity}))};
}
export function toolsOverview(tools,movements){
 return tools.map(tool=>({tool,...toolStock(movements.filter(m=>m.tool_id===tool.id))})).sort((a,b)=>a.tool.name.localeCompare(b.tool.name));
}
// What one brigadier currently holds, from his own movements.
export function heldBy(brigadierId,tools,movements){
 return toolsOverview(tools,movements).map(o=>({tool:o.tool,quantity:o.holders.find(h=>h.brigadierId===brigadierId)?.quantity||0})).filter(r=>r.quantity>0);
}
