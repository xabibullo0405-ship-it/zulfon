import React,{useRef,useState} from 'react';
import {Wrench,Plus} from 'lucide-react';
import {useCloud} from './CloudProvider';
import {ui,getLocale} from './i18n/index.js';
import {staffRole} from './lib/staffRoles';
import {toolsOverview,heldBy} from './lib/toolStock.js';
import {Dialog,ErrorBox} from './SiteOperations';
const KINDS={add:'Kirim (omborga qo‘shish)',loan:'Brigadirga berish',return:'Brigadirdan qaytarib olish',lost:'Yo‘qolgan yoki singan',write_off:'Ombordan hisobdan chiqarish'};
const KIND_LABEL={add:'Kirim',loan:'Berildi',return:'Qaytarildi',lost:'Yo‘qolgan / singan',write_off:'Hisobdan chiqarildi'};
const MIGRATION='Asboblar uchun 202611200001_staff_pay_tools_cashbook.sql migratsiyasini bajaring.';
const failure=e=>(e.code==='PGRST202'||e.code==='42P01'||e.message==='Operation not allowed')?MIGRATION:e.message;
// Tools lent for a while (hammers, drills): not consumed, so they are counted and returned.
export function Tools(){
 const {me,tools,toolMovements,directory,rpc,extrasReady}=useCloud();
 const role=staffRole(me),manage=role==='warehouse',brigadier=role==='brigadier';
 const [dialog,setDialog]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),op=useRef(null);
 const overview=toolsOverview(tools,toolMovements);
 const name=id=>directory.find(p=>p.id===id)?.name||ui('Faol bo‘lmagan xodim');
 const brigadiers=directory.filter(p=>staffRole(p)==='brigadier'&&p.project_id===me.project_id);
 const open=(kind,tool)=>{op.current=crypto.randomUUID();setDialog({kind,tool:tool||null});setError('')};
 const submit=async e=>{
  e.preventDefault();const f=new FormData(e.currentTarget);setBusy(true);setError('');
  try{
   if(dialog.kind==='new'){
    const id=await rpc('save_tool',{p_id:null,p_name:f.get('name'),p_archived:false});
    const quantity=Number(f.get('quantity')||0);if(quantity>0)await rpc('move_tool',{p_id:op.current,p_tool:id,p_kind:'add',p_quantity:quantity,p_brigadier:null,p_note:f.get('note')||''});
   }else await rpc('move_tool',{p_id:op.current,p_tool:f.get('tool'),p_kind:f.get('kind'),p_quantity:Number(f.get('quantity')),p_brigadier:['loan','return','lost'].includes(f.get('kind'))?f.get('brigadier'):null,p_note:f.get('note')||''});
   setDialog(null);
  }catch(err){setError(failure(err))}finally{setBusy(false)}
 };
 if(!extrasReady&&!tools.length&&!manage&&!brigadier)return null;
 if(brigadier){
  const mine=heldBy(me.id,tools,toolMovements),history=[...toolMovements].sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at))).slice(0,15);
  const tool=id=>tools.find(t=>t.id===id)?.name||'—';
  return <section className="panel allocation-panel tools-panel"><div className="section-heading"><h3><Wrench size={18}/>{ui('Qo‘limdagi asboblar')}</h3></div>
   <p className="muted">{ui('Omborchi bergan ish qurollari. Ishni tugatgach omborchiga qaytaring.')}</p>
   <div className="site-table"><table><thead><tr><th>{ui('Asbob')}</th><th className="num">{ui('Soni')}</th></tr></thead><tbody>{mine.map(r=><tr key={r.tool.id}><td>{r.tool.name}</td><td className="num">{r.quantity}</td></tr>)}</tbody></table>{!mine.length&&<p className="empty">{ui('Qo‘lingizda asbob yo‘q.')}</p>}</div>
   {history.length>0&&<><h4>{ui('Tarix')}</h4><div className="site-table"><table><thead><tr><th>{ui('Sana')}</th><th>{ui('Asbob')}</th><th>{ui('Amal')}</th><th className="num">{ui('Soni')}</th></tr></thead><tbody>{history.map(m=><tr key={m.id}><td>{new Date(m.created_at).toLocaleDateString(getLocale(),{timeZone:'Asia/Tashkent'})}</td><td>{tool(m.tool_id)}</td><td>{ui(KIND_LABEL[m.kind])}</td><td className="num">{m.quantity}</td></tr>)}</tbody></table></div></>}</section>;
 }
 const recent=[...toolMovements].sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at))).slice(0,12);
 const toolName=id=>tools.find(t=>t.id===id)?.name||'—';
 return <section className="panel allocation-panel tools-panel"><div className="section-heading"><div><h3><Wrench size={18}/>{ui('Asbob-uskunalar')}</h3><p className="muted">{ui('Vaqtincha beriladigan ish qurollari: berilgani va qaytgani hisoblanadi.')}</p></div>
  {manage&&<button className="btn primary" onClick={()=>open('new')}><Plus size={16}/>{ui('Asbob qo‘shish')}</button>}</div>
  {!extrasReady&&<p className="notice">{ui(MIGRATION)}</p>}<ErrorBox error={!dialog?error:''}/>
  <div className="site-table"><table><thead><tr><th>{ui('Asbob')}</th><th className="num">{ui('Jami')}</th><th className="num">{ui('Omborda')}</th><th>{ui('Brigadirlarda')}</th>{manage&&<th>{ui('Amallar')}</th>}</tr></thead><tbody>
   {overview.map(o=><tr key={o.tool.id}><td>{o.tool.name}</td><td className="num">{o.total}</td><td className="num">{o.available}</td><td>{o.holders.length?o.holders.map(h=>name(h.brigadierId)+': '+h.quantity).join(', '):'—'}</td>
    {manage&&<td><div className="button-row"><button className="btn" disabled={o.available<=0} onClick={()=>open('loan',o.tool)}>{ui('Berish')}</button><button className="btn" disabled={!o.holders.length} onClick={()=>open('return',o.tool)}>{ui('Qaytarish')}</button><button className="btn" onClick={()=>open('add',o.tool)}>{ui('Kirim')}</button></div></td>}</tr>)}</tbody></table>
   {!overview.length&&<p className="empty">{ui('Asboblar hali kiritilmagan.')}</p>}</div>
  {recent.length>0&&<><h4>{ui('Oxirgi harakatlar')}</h4><div className="site-table"><table><thead><tr><th>{ui('Sana')}</th><th>{ui('Asbob')}</th><th>{ui('Amal')}</th><th className="num">{ui('Soni')}</th><th>{ui('Brigadir')}</th></tr></thead><tbody>{recent.map(m=><tr key={m.id}><td>{new Date(m.created_at).toLocaleDateString(getLocale(),{timeZone:'Asia/Tashkent'})}</td><td>{toolName(m.tool_id)}</td><td>{ui(KIND_LABEL[m.kind])}</td><td className="num">{m.quantity}</td><td>{m.brigadier_id?name(m.brigadier_id):'—'}</td></tr>)}</tbody></table></div></>}
  {dialog&&<Dialog title={dialog.kind==='new'?'Asbob qo‘shish':'Asbob harakati'} busy={busy} onClose={()=>setDialog(null)}><form onSubmit={submit}><fieldset disabled={busy}>
   {dialog.kind==='new'?<><label>{ui('Asbob nomi')}<input name="name" required maxLength={120} placeholder={ui('Masalan: bolg‘a')}/></label><label>{ui('Omborga kelgan soni')}<input name="quantity" type="number" min="0" step="1" defaultValue="1"/></label></>
   :<><label>{ui('Asbob')}<select name="tool" defaultValue={dialog.tool?.id} required>{overview.filter(o=>!o.tool.archived).map(o=><option key={o.tool.id} value={o.tool.id}>{o.tool.name} — {ui('omborda')} {o.available}</option>)}</select></label>
    <label>{ui('Amal')}<select name="kind" defaultValue={dialog.kind} onChange={e=>setDialog(d=>({...d,kind:e.target.value}))}>{Object.entries(KINDS).map(([k,l])=><option key={k} value={k}>{ui(l)}</option>)}</select></label>
    {['loan','return','lost'].includes(dialog.kind)&&<label>{ui('Brigadir')}<select name="brigadier" required defaultValue="">{<option value="" disabled>{ui('Xodimni tanlang')}</option>}{(dialog.kind==='loan'?brigadiers:[...new Map([...brigadiers,...overview.flatMap(o=>o.holders).map(h=>({id:h.brigadierId,name:name(h.brigadierId)}))].map(b=>[b.id,b])).values()]).map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>}
    <label>{ui('Soni')}<input name="quantity" type="number" min="1" step="1" required defaultValue="1"/></label></>}
   <label>{ui('Izoh')}<textarea name="note" maxLength={1000}/></label><ErrorBox error={error}/><button className="btn primary">{ui(busy?'Saqlanmoqda...':'Saqlash')}</button></fieldset></form></Dialog>}</section>;
}
