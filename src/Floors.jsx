import React,{useEffect,useRef,useState} from 'react';
import {Layers,Plus} from 'lucide-react';
import {useCloud,todayCloud} from './CloudProvider';
import {ui,getLocale} from './i18n/index.js';
import {staffRole} from './lib/staffRoles';
import {Dialog,ErrorBox} from './SiteOperations';
const MIGRATION='Qavat to‘lovlari uchun 202611200001_staff_pay_tools_cashbook.sql migratsiyasini bajaring.';
const failure=e=>(e.code==='PGRST202'||e.code==='42P01'||e.message==='Operation not allowed')?MIGRATION:e.message;
const money=n=>new Intl.NumberFormat(getLocale(),{maximumFractionDigits:2}).format(Number(n||0))+' '+ui('so‘m');
const floorSuggestions=n=>['Yerto‘la',...Array.from({length:Math.min(Number(n)||0,60)},(_,i)=>`${i+1}-qavat`),'Tom'];
// Brigadiers do not get a salary: each finished floor earns a fixed amount.
// The foreman records the floor, the accountant sets the price and pays.
export function Floors(){
 const {me,directory,floorRates,floorWorks,projects,rpc,queryRpc,extrasReady}=useCloud();
 const role=staffRole(me),accountant=role==='accountant',foreman=role==='foreman',brigadier=role==='brigadier';
 const [brigadiers,setBrigadiers]=useState([]),[filter,setFilter]=useState(''),[dialog,setDialog]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),op=useRef(null);
 useEffect(()=>{
  if(accountant){let current=true;queryRpc('brigade_headcounts').then(({data})=>{if(current)setBrigadiers((data||[]).map(b=>({id:b.brigadier_id,name:b.name,project_id:b.project_id,project_name:b.project_name})))});return()=>{current=false}}
  setBrigadiers(directory.filter(p=>staffRole(p)==='brigadier'&&(!foreman||p.project_id===me.project_id)).map(p=>({id:p.id,name:p.name,project_id:p.project_id})));
 },[accountant,foreman,directory,me.project_id]);
 const name=id=>brigadiers.find(b=>b.id===id)?.name||directory.find(p=>p.id===id)?.name||(id===me.id?me.name:ui('Faol bo‘lmagan xodim'));
 const rate=id=>floorRates.find(r=>r.brigadier_id===id)?.amount;
 const works=floorWorks.filter(w=>!filter||w.brigadier_id===filter).sort((a,b)=>String(b.completed_on).localeCompare(String(a.completed_on))||String(b.created_at).localeCompare(String(a.created_at)));
 const sum=k=>works.reduce((s,w)=>s+Math.round(Number(w[k])*100),0)/100;
 const project=projects.find(p=>p.id===(foreman?me.project_id:dialog?.brigadier?.project_id));
 const open=(kind,data={})=>{op.current=crypto.randomUUID();setDialog({kind,...data});setError('')};
 const run=async fn=>{setBusy(true);setError('');try{await fn();setDialog(null)}catch(e){setError(failure(e))}finally{setBusy(false)}};
 const remove=w=>{if(!window.confirm(ui('Qavat yozuvi o‘chirilsinmi?')))return;run(()=>rpc('remove_floor_work',{p_id:w.id}))};
 return <section className="floors-workspace"><div className="section-heading"><div><h2><Layers size={22}/>{ui(brigadier?'Qavatlarim':'Brigadir qavat to‘lovlari')}</h2><p>{ui(brigadier?'Tugatgan har bir qavatingiz uchun haq to‘lanadi.':'Brigadirlar oylik olmaydi: tugatilgan har bir qavat uchun belgilangan narx to‘lanadi.')}</p></div>
  {(foreman||accountant)&&<button className="btn primary" disabled={!extrasReady||!brigadiers.length} onClick={()=>open('complete')}><Plus size={16}/>{ui('Qavat tugadi')}</button>}</div>
  {!extrasReady&&<p className="notice">{ui(MIGRATION)}</p>}<ErrorBox error={!dialog?error:''}/>
  {brigadier&&<div className="sales-summary"><span>{ui('1 qavat uchun')}<strong>{rate(me.id)!==undefined?money(rate(me.id)):ui('Belgilanmagan')}</strong></span><span>{ui('Hisoblangan')}<strong>{money(sum('amount'))}</strong></span><span>{ui('To‘langan')}<strong>{money(sum('paid'))}</strong></span><span>{ui('Qoldiq')}<strong>{money(sum('amount')-sum('paid'))}</strong></span></div>}
  {accountant&&<div className="panel site-table"><h3>{ui('Qavat narxi')}</h3><table><thead><tr><th>{ui('Brigadir')}</th><th>{ui('Obyekt')}</th><th className="num">{ui('1 qavat uchun')}</th><th>{ui('Amallar')}</th></tr></thead><tbody>
   {brigadiers.map(b=><tr key={b.id}><td>{b.name}</td><td>{b.project_name||'—'}</td><td className="num">{rate(b.id)!==undefined?money(rate(b.id)):ui('Belgilanmagan')}</td><td><button className="btn" disabled={!extrasReady} onClick={()=>open('rate',{brigadier:b})}>{ui(rate(b.id)!==undefined?'Narxni o‘zgartirish':'Narx belgilash')}</button></td></tr>)}</tbody></table>{!brigadiers.length&&<p className="empty">{ui('Brigadirlar hali yo‘q.')}</p>}</div>}
  {!brigadier&&<div className="filter-row"><select className="select" aria-label={ui('Brigadir')} value={filter} onChange={e=>setFilter(e.target.value)}><option value="">{ui('Barcha brigadirlar')}</option>{brigadiers.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></div>}
  {!brigadier&&<div className="sales-summary"><span>{ui('Hisoblangan')}<strong>{money(sum('amount'))}</strong></span><span>{ui('To‘langan')}<strong>{money(sum('paid'))}</strong></span><span>{ui('Qoldiq')}<strong>{money(sum('amount')-sum('paid'))}</strong></span></div>}
  <div className="panel site-table"><table><thead><tr><th>{ui('Sana')}</th>{!brigadier&&<th>{ui('Brigadir')}</th>}<th>{ui('Blok / qavat')}</th><th className="num">{ui('Summa')}</th><th className="num">{ui('To‘langan')}</th><th className="num">{ui('Qoldiq')}</th>{!brigadier&&<th>{ui('Amallar')}</th>}</tr></thead><tbody>
   {works.map(w=>{const left=Math.round((Number(w.amount)-Number(w.paid))*100)/100;return <tr key={w.id}><td>{new Date(w.completed_on+'T12:00:00').toLocaleDateString(getLocale())}</td>{!brigadier&&<td>{name(w.brigadier_id)}</td>}<td>{[w.block_label,w.floor_label].filter(Boolean).join(' · ')}{w.note&&<small>{w.note}</small>}</td><td className="num">{money(w.amount)}</td><td className="num">{money(w.paid)}</td><td className="num">{left>0?money(left):<span className="badge success">{ui('To‘langan')}</span>}</td>
    {!brigadier&&<td><div className="button-row">{accountant&&left>0&&<button className="btn primary" onClick={()=>open('pay',{work:w})}>{ui('To‘lov')}</button>}{Number(w.paid)===0&&<button className="btn danger-button" disabled={busy} onClick={()=>remove(w)}>{ui('O‘chirish')}</button>}</div></td>}</tr>})}</tbody></table>
   {!works.length&&<p className="empty">{ui('Tugatilgan qavatlar hali kiritilmagan.')}</p>}</div>
  {dialog?.kind==='rate'&&<Dialog title="Qavat narxi" busy={busy} onClose={()=>setDialog(null)}><p>{dialog.brigadier.name}</p><form onSubmit={e=>{e.preventDefault();const amount=Number(new FormData(e.currentTarget).get('amount'));run(()=>rpc('set_floor_rate',{p_brigadier:dialog.brigadier.id,p_amount:amount}))}}><fieldset disabled={busy}><label>{ui('1 qavat uchun (so‘m)')}<input name="amount" type="number" min="0.01" step="0.01" required defaultValue={rate(dialog.brigadier.id)||''}/></label><p className="muted">{ui('Yangi narx faqat keyin tugatiladigan qavatlarga qo‘llanadi. Kiritilgan qavatlar o‘zgarmaydi.')}</p><ErrorBox error={error}/><button className="btn primary">{ui('Saqlash')}</button></fieldset></form></Dialog>}
  {dialog?.kind==='complete'&&<Dialog title="Qavat tugadi" busy={busy} onClose={()=>setDialog(null)}><form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);run(()=>rpc('complete_floor',{p_id:op.current,p_brigadier:f.get('brigadier'),p_block:f.get('block')||'',p_floor:f.get('floor'),p_date:f.get('date')||null,p_note:f.get('note')||''}))}}><fieldset disabled={busy}>
   <label>{ui('Brigadir')}<select name="brigadier" required defaultValue="" onChange={e=>setDialog(d=>({...d,brigadier:brigadiers.find(b=>b.id===e.target.value)}))}><option value="" disabled>{ui('Xodimni tanlang')}</option>{brigadiers.map(b=><option key={b.id} value={b.id}>{b.name}{rate(b.id)===undefined?' — '+ui('narx belgilanmagan'):''}</option>)}</select></label>
   <label>{ui('Blok')}<input name="block" list="floor-block-options" maxLength={40} placeholder={ui('Masalan: A blok')}/></label><label>{ui('Qavat')}<input name="floor" list="floor-floor-options" required maxLength={40} placeholder={ui('Masalan: 2-qavat')}/></label>
   <datalist id="floor-block-options">{Array.from({length:Math.min(Number(project?.block_count)||0,26)},(_,i)=><option key={i} value={`${String.fromCharCode(65+i)} blok`}/>)}</datalist><datalist id="floor-floor-options">{floorSuggestions(project?.floor_count).map(f=><option key={f} value={f}/>)}</datalist>
   <label>{ui('Tugagan sana')}<input name="date" type="date" max={todayCloud()} defaultValue={todayCloud()}/></label><label>{ui('Izoh')}<textarea name="note" maxLength={1000}/></label>
   <ErrorBox error={error}/><button className="btn primary">{ui(busy?'Saqlanmoqda...':'Qavat tugatilganini tasdiqlash')}</button></fieldset></form></Dialog>}
  {dialog?.kind==='pay'&&<Dialog title="Qavat uchun to‘lov" busy={busy} onClose={()=>setDialog(null)}><p>{name(dialog.work.brigadier_id)} · {[dialog.work.block_label,dialog.work.floor_label].filter(Boolean).join(' · ')}</p><p className="muted">{ui('Qoldiq')}: {money(Number(dialog.work.amount)-Number(dialog.work.paid))}</p><form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);run(()=>rpc('pay_floor',{p_id:op.current,p_work:dialog.work.id,p_amount:Number(f.get('amount')),p_note:f.get('note')||''}))}}><fieldset disabled={busy}><label>{ui('To‘lov summasi (so‘m)')}<input name="amount" type="number" min="0.01" step="0.01" required max={Number(dialog.work.amount)-Number(dialog.work.paid)} defaultValue={Number(dialog.work.amount)-Number(dialog.work.paid)}/></label><label>{ui('Izoh')}<textarea name="note" maxLength={1000}/></label><ErrorBox error={error}/><button className="btn primary">{ui(busy?'Saqlanmoqda...':'To‘lovni saqlash')}</button></fieldset></form></Dialog>}</section>;
}
