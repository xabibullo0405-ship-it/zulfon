import React,{useRef,useState} from 'react';
import {useCloud} from './CloudProvider';
import {ui,getLocale} from './i18n/index.js';
import {salaryStatement} from './lib/salary.js';
import {Dialog,ErrorBox} from './SiteOperations';
const MIGRATION='Oyliklar uchun 202611200001_staff_pay_tools_cashbook.sql migratsiyasini bajaring.';
const failure=e=>(e.code==='PGRST202'||e.code==='42P01'||e.message==='Operation not allowed')?MIGRATION:e.message;
const som=v=>v===null||v===undefined?'—':new Intl.NumberFormat(getLocale(),{maximumFractionDigits:2}).format(v/100)+' '+ui('so‘m');
const KIND={advance:'Premya / avans',payment:'Oylik to‘lovi'};
// Salary is set once and stays: each month starts from it. Raises keep a history; a bonus/advance
// handed out during the month is subtracted from what is still owed.
export function Salaries({staff,month}){
 const {payroll,salaryHistory,payrollEntries,rpc,extrasReady}=useCloud();
 const first=month+'-01',[dialog,setDialog]=useState(null),[amount,setAmount]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),op=useRef(null);
 const rows=staff.map(s=>({s,st:salaryStatement({employeeId:s.id,month:first,history:salaryHistory,payroll,entries:payrollEntries})}));
 const sum=k=>rows.reduce((n,r)=>n+(r.st[k]||0),0);
 const open=(kind,r)=>{op.current=crypto.randomUUID();setAmount('');setError('');setDialog({kind,r})};
 const run=async fn=>{setBusy(true);setError('');try{await fn();setDialog(null)}catch(e){setError(failure(e))}finally{setBusy(false)}};
 const entered=Math.round(Number(amount||0)*100);
 return <>{!extrasReady&&<p className="notice">{ui(MIGRATION)}</p>}
  <div className="sales-summary"><span>{ui('Belgilangan oylik')}<strong>{som(sum('amount'))}</strong></span><span>{ui('Premya / avans')}<strong>{som(sum('advance'))}</strong></span><span>{ui('To‘langan (jami)')}<strong>{som(sum('paid'))}</strong></span><span>{ui('Qoldiq')}<strong>{som(sum('amount')-sum('paid'))}</strong></span></div>
  <div className="panel site-table"><table><thead><tr><th>{ui('Xodim')}</th><th>{ui('Lavozim')}</th><th className="num">{ui('Oylik')}</th><th className="num">{ui('Premya / avans')}</th><th className="num">{ui('Oylik to‘lovi')}</th><th className="num">{ui('Qoldiq')}</th><th>{ui('Amallar')}</th></tr></thead><tbody>
   {rows.map(({s,st})=><tr key={s.id}><td>{s.name}{s.employment_status!=='employed'&&<small>{ui('Hisob faol emas')}</small>}</td><td>{ui(s.position)}</td><td className="num">{st.hasRate?som(st.amount):<span className="muted">{ui('Belgilanmagan')}</span>}</td><td className="num">{som(st.advance)}</td><td className="num">{som(st.salaryPaid)}</td>
    <td className="num">{st.remaining===null?'—':st.remaining>0?som(st.remaining):<span className="badge success">{ui('To‘langan')}</span>}</td>
    <td><div className="button-row"><button className="btn" disabled={!extrasReady||s.employment_status!=='employed'} onClick={()=>open('rate',{s,st})}>{ui(st.hasRate?'Oylikni oshirish':'Oylik belgilash')}</button>
     <button className="btn" disabled={!extrasReady||!st.hasRate||!(st.remaining>0)||s.employment_status!=='employed'} onClick={()=>open('advance',{s,st})}>{ui('Premya / avans')}</button>
     <button className="btn primary" disabled={!extrasReady||!st.hasRate||!(st.remaining>0)||s.employment_status!=='employed'} onClick={()=>open('payment',{s,st})}>{ui('To‘lov')}</button>
     <button className="btn" onClick={()=>open('history',{s,st})}>{ui('Tarix')}</button></div></td></tr>)}</tbody></table>
   {!rows.length&&<p className="empty">{ui('Xodimlar topilmadi.')}</p>}</div>
  {dialog?.kind==='rate'&&<Dialog title={dialog.r.st.hasRate?'Oylikni oshirish':'Oylik belgilash'} busy={busy} onClose={()=>setDialog(null)}><h3>{dialog.r.s.name}</h3><p className="muted">{ui('Oylik bir marta belgilanadi va keyingi oylarda o‘zi qoladi.')}</p>
   <form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);run(()=>rpc('set_salary',{p_employee:dialog.r.s.id,p_amount:Number(f.get('amount')),p_from:f.get('from')+'-01',p_note:f.get('note')||''}))}}><fieldset disabled={busy}>
    <label>{ui('Yangi oylik (so‘m)')}<input name="amount" type="number" min="0" step="0.01" required defaultValue={dialog.r.st.amount===null?'':dialog.r.st.amount/100}/></label>
    <label>{ui('Qaysi oydan')}<input name="from" type="month" required defaultValue={month}/></label><label>{ui('Izoh')}<textarea name="note" maxLength={1000} placeholder={ui('Masalan: lavozim oshirildi')}/></label>
    <ErrorBox error={error}/><button className="btn primary">{ui(busy?'Saqlanmoqda...':'Saqlash')}</button></fieldset></form></Dialog>}
  {['advance','payment'].includes(dialog?.kind)&&<Dialog title={KIND[dialog.kind]} busy={busy} onClose={()=>setDialog(null)}><h3>{dialog.r.s.name}</h3>
   <dl className="passport-data"><dt>{ui('Oylik')}</dt><dd>{som(dialog.r.st.amount)}</dd><dt>{ui('Hozirgacha to‘langan')}</dt><dd>{som(dialog.r.st.paid)}</dd><dt>{ui('Qoldiq')}</dt><dd>{som(dialog.r.st.remaining)}</dd>{entered>0&&<><dt>{ui('Shundan keyin qoladi')}</dt><dd><strong className={dialog.r.st.remaining-entered<0?'red-text':''}>{som(dialog.r.st.remaining-entered)}</strong></dd></>}</dl>
   <form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);run(()=>rpc('pay_salary',{p_id:op.current,p_employee:dialog.r.s.id,p_month:first,p_kind:dialog.kind,p_amount:Number(f.get('amount')),p_note:f.get('note')||''}))}}><fieldset disabled={busy}>
    <label>{ui('Summa (so‘m)')}<input name="amount" type="number" min="0.01" step="0.01" required max={dialog.r.st.remaining/100} value={amount} onChange={e=>setAmount(e.target.value)}/></label>
    <label>{ui('Izoh')}<textarea name="note" maxLength={1000}/></label><ErrorBox error={error}/><button className="btn primary">{ui(busy?'Saqlanmoqda...':'Saqlash')}</button></fieldset></form></Dialog>}
  {dialog?.kind==='history'&&<Dialog title="Oylik tarixi" onClose={()=>setDialog(null)}><h3>{dialog.r.s.name}</h3>
   <h4>{ui('Oylik o‘zgarishlari')}</h4><div className="site-table"><table><thead><tr><th>{ui('Oydan')}</th><th className="num">{ui('Oylik')}</th><th className="num">{ui('Oldingi')}</th><th>{ui('Izoh')}</th></tr></thead><tbody>{salaryHistory.filter(h=>h.employee_id===dialog.r.s.id).sort((a,b)=>String(b.effective_month).localeCompare(String(a.effective_month))||String(b.created_at).localeCompare(String(a.created_at))).map(h=><tr key={h.id}><td>{h.effective_month.slice(0,7)}</td><td className="num">{som(Math.round(Number(h.amount)*100))}</td><td className="num">{h.previous===null?'—':som(Math.round(Number(h.previous)*100))}</td><td>{h.note}</td></tr>)}</tbody></table></div>
   <h4>{ui('Shu oydagi to‘lovlar')} ({month})</h4><div className="site-table"><table><thead><tr><th>{ui('Sana')}</th><th>{ui('Turi')}</th><th className="num">{ui('Summa')}</th><th>{ui('Izoh')}</th></tr></thead><tbody>{dialog.r.st.entries.map(en=><tr key={en.id}><td>{new Date(en.created_at).toLocaleDateString(getLocale(),{timeZone:'Asia/Tashkent'})}</td><td>{ui(KIND[en.kind])}</td><td className="num">{som(Math.round(Number(en.amount)*100))}</td><td>{en.note}</td></tr>)}</tbody></table>{!dialog.r.st.entries.length&&<p className="empty">{ui('To‘lovlar hali yo‘q.')}</p>}</div></Dialog>}</>;
}
