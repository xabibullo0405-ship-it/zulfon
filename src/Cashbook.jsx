import React,{useRef,useState} from 'react';
import {BookOpen,Plus,Paperclip} from 'lucide-react';
import {useCloud,todayCloud} from './CloudProvider';
import {ui,getLocale} from './i18n/index.js';
import {staffRole} from './lib/staffRoles';
import {uploadSiteFile,openSiteFile} from './lib/siteFiles';
import {Dialog,ErrorBox} from './SiteOperations';
const MIGRATION='Kirim/chiqim uchun 202611200001_staff_pay_tools_cashbook.sql migratsiyasini bajaring.';
const CATEGORIES=['Shartnoma','Ijara','Kommunal xizmatlar','Transport','Soliq','Bank xizmati','Jihoz','Boshqa'];
const money=n=>new Intl.NumberFormat(getLocale(),{maximumFractionDigits:2}).format(Number(n||0))+' '+ui('so‘m');
const extension=file=>file.type==='application/pdf'?'pdf':file.type==='image/png'?'png':'jpg';
// Everything the company receives or spends outside the warehouse and sales flows,
// with the supporting documents (contracts, receipts). The accountant writes, the director reads.
export function Cashbook(){
 const {me,cashEntries,projects,rpc,extrasReady}=useCloud();
 const manage=staffRole(me)==='accountant';
 const [month,setMonth]=useState(todayCloud().slice(0,7)),[kind,setKind]=useState(''),[dialog,setDialog]=useState(null),[files,setFiles]=useState([]),[kept,setKept]=useState([]),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const op=useRef(null),uploaded=useRef(new Map());
 const rows=cashEntries.filter(e=>String(e.entry_date).startsWith(month)&&(!kind||e.kind===kind)).sort((a,b)=>String(b.entry_date).localeCompare(String(a.entry_date))||String(b.created_at).localeCompare(String(a.created_at)));
 const total=k=>rows.filter(e=>e.kind===k).reduce((s,e)=>s+Math.round(Number(e.amount)*100),0)/100;
 const project=id=>projects.find(p=>p.id===id)?.name||'—';
 const open=entry=>{op.current=entry?.id||crypto.randomUUID();uploaded.current=new Map();setFiles([]);setKept(entry?.file_paths||[]);setError('');setDialog({entry:entry||null})};
 const save=async e=>{
  e.preventDefault();const f=new FormData(e.currentTarget);setBusy(true);setError('');
  try{
   if(kept.length+files.length>5)throw new Error('Eng ko‘pi bilan 5 ta fayl biriktiring.');
   const paths=[...kept];
   for(const file of files){let path=uploaded.current.get(file);if(!path){path=`${me.id}/${crypto.randomUUID()}.${extension(file)}`;await uploadSiteFile('finance-files',path,file);uploaded.current.set(file,path)}paths.push(path)}
   await rpc('save_cash_entry',{p_id:op.current,p_kind:f.get('kind'),p_amount:Number(f.get('amount')),p_date:f.get('date'),p_category:f.get('category'),p_counterparty:f.get('counterparty')||'',p_project:f.get('project')||null,p_note:f.get('note')||'',p_paths:paths});
   setDialog(null);
  }catch(err){setError((err.code==='PGRST202'||err.code==='42P01'||err.message==='Operation not allowed')?MIGRATION:err.message)}finally{setBusy(false)}
 };
 const download=async(path,index)=>{setError('');try{await openSiteFile('finance-files',path,'Zulfon-hujjat-'+(index+1)+'.'+path.split('.').pop())}catch(err){setError(err.message)}};
 return <section className="cashbook"><div className="section-heading"><div><h2><BookOpen size={22}/>{ui('Kirim / chiqim')}</h2><p>{ui(manage?'Kompaniyaning har oydagi qo‘shimcha kirim va chiqimlarini shartnoma yoki chek bilan birga yozib boring.':'Hisobchi kiritgan kirim va chiqimlar.')}</p></div>
  {manage&&<button className="btn primary" disabled={!extrasReady} onClick={()=>open(null)}><Plus size={16}/>{ui('Yangi yozuv')}</button>}</div>
  {!extrasReady&&<p className="notice">{ui(MIGRATION)}</p>}<ErrorBox error={!dialog?error:''}/>
  <div className="filter-row"><label>{ui('Oy')}<input type="month" value={month} required onChange={e=>e.target.value&&setMonth(e.target.value)}/></label><select className="select" aria-label={ui('Turi')} value={kind} onChange={e=>setKind(e.target.value)}><option value="">{ui('Kirim va chiqim')}</option><option value="income">{ui('Kirim')}</option><option value="expense">{ui('Chiqim')}</option></select></div>
  <div className="sales-summary"><span>{ui('Kirim')}<strong>{money(total('income'))}</strong></span><span>{ui('Chiqim')}<strong>{money(total('expense'))}</strong></span><span>{ui('Farq')}<strong>{money(total('income')-total('expense'))}</strong></span></div>
  <div className="panel site-table"><table><thead><tr><th>{ui('Sana')}</th><th>{ui('Turi')}</th><th>{ui('Turkum')}</th><th>{ui('Kimdan / kimga')}</th><th>{ui('Obyekt')}</th><th className="num">{ui('Summa')}</th><th>{ui('Fayllar')}</th>{manage&&<th>{ui('Amallar')}</th>}</tr></thead><tbody>
   {rows.map(r=><tr key={r.id}><td>{new Date(r.entry_date+'T12:00:00').toLocaleDateString(getLocale())}</td><td><span className={`badge ${r.kind==='income'?'success':'warning'}`}>{ui(r.kind==='income'?'Kirim':'Chiqim')}</span></td><td>{r.category}{r.note&&<small>{r.note}</small>}</td><td>{r.counterparty||'—'}</td><td>{r.project_id?project(r.project_id):'—'}</td><td className="num">{money(r.amount)}</td>
    <td>{(r.file_paths||[]).map((p,i)=><button key={p} className="text-btn" onClick={()=>download(p,i)}><Paperclip size={13}/>{i+1}</button>)}{!(r.file_paths||[]).length&&'—'}</td>{manage&&<td><button className="btn" onClick={()=>open(r)}>{ui('Tahrirlash')}</button></td>}</tr>)}</tbody></table>
   {!rows.length&&<p className="empty">{ui('Bu oyda yozuvlar yo‘q.')}</p>}</div>
  {dialog&&<Dialog title={dialog.entry?'Yozuvni tahrirlash':'Yangi kirim/chiqim'} busy={busy} onClose={()=>setDialog(null)}><form onSubmit={save}><fieldset disabled={busy}>
   <label>{ui('Turi')}<select name="kind" defaultValue={dialog.entry?.kind||'expense'}><option value="income">{ui('Kirim')}</option><option value="expense">{ui('Chiqim')}</option></select></label>
   <label>{ui('Summa (so‘m)')}<input name="amount" type="number" min="0.01" step="0.01" required defaultValue={dialog.entry?.amount||''}/></label>
   <label>{ui('Sana')}<input name="date" type="date" required defaultValue={dialog.entry?.entry_date||todayCloud()}/></label>
   <label>{ui('Turkum')}<input name="category" list="cash-categories" required maxLength={60} defaultValue={dialog.entry?.category||''}/></label><datalist id="cash-categories">{CATEGORIES.map(c=><option key={c} value={ui(c)}/>)}</datalist>
   <label>{ui('Kimdan / kimga')}<input name="counterparty" maxLength={160} defaultValue={dialog.entry?.counterparty||''}/></label>
   <label>{ui('Obyekt (ixtiyoriy)')}<select name="project" defaultValue={dialog.entry?.project_id||''}><option value="">{ui('Umumiy')}</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
   <label>{ui('Izoh')}<textarea name="note" maxLength={1000} defaultValue={dialog.entry?.note||''}/></label>
   {kept.length>0&&<div><span className="muted">{ui('Biriktirilgan fayllar')}</span>{kept.map((p,i)=><label key={p} className="checkbox-label"><input type="checkbox" checked onChange={()=>setKept(k=>k.filter(x=>x!==p))}/>{ui('Fayl')} {i+1}</label>)}</div>}
   <label>{ui('Fayl yuklash (shartnoma, chek)')}<input type="file" multiple accept="application/pdf,image/jpeg,image/png" onChange={e=>{setFiles(Array.from(e.target.files||[]));uploaded.current=new Map()}}/></label><p className="muted">{ui('PDF, JPEG yoki PNG, har biri 10 MB gacha, jami 5 tagacha.')}</p>
   <ErrorBox error={error}/><button className="btn primary">{ui(busy?'Saqlanmoqda...':'Saqlash')}</button></fieldset></form></Dialog>}</section>;
}
