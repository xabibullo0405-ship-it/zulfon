import React,{useCallback,useEffect,useState} from 'react';
import {CalendarDays,RefreshCw,Download} from 'lucide-react';
import {useCloud,todayCloud} from './CloudProvider';
import {ui,getLocale} from './i18n/index.js';
import {dailyReport} from './lib/dailyReport.js';
import {MATERIAL_HEAD,USAGE_HEAD,siteName,place,typeName,statusName} from './lib/dailyText.js';
import {isSupervisor} from './lib/staffRoles';
import {materialError} from './lib/materialError.js';
import {reportBadge} from './Management.jsx';
import {ErrorBox} from './SiteOperations';
const amount=v=>new Intl.NumberFormat(getLocale(),{maximumFractionDigits:3}).format(v/1000);
const shift=(date,days)=>new Date(Date.parse(date+'T00:00:00Z')+days*86400000).toISOString().slice(0,10);
// Read only. data: consumption_data() answer; reports and person come from the cabinet.
export function DailyReportView({data,reports,person,initialDate}){
 const [date,setDate]=useState(initialDate||todayCloud()),[projectId,setProjectId]=useState(''),[busy,setBusy]=useState(''),[error,setError]=useState('');
 const many=data.projects.length>1,own=data.projects.map(p=>p.id);
 const daily=dailyReport({movements:data.movements,items:data.items,workTypes:data.work_types,projects:data.projects,
  reports:data.money?reports:reports.filter(r=>own.includes(r.project)),person,date,projectId:many?projectId:''});
 const run=async kind=>{setBusy(kind);setError('');try{
  if(kind==='pdf'){const {downloadDailyPdf}=await import('./lib/dailyPdf.js');await downloadDailyPdf(daily)}
  else{const {downloadDailyWorkbook}=await import('./lib/dailyXlsx.js');await downloadDailyWorkbook(daily)}
 }catch{setError('Faylni tayyorlab bo‘lmadi. Qayta urinib ko‘ring.')}finally{setBusy('')}};
 return <><div className="filter-row daily-filter">
   <div className="button-row"><button type="button" className="btn" aria-label={ui('Oldingi kun')} onClick={()=>setDate(shift(date,-1))}>‹</button><input type="date" aria-label={ui('Sana')} value={date} max={todayCloud()} onChange={e=>setDate(e.target.value||todayCloud())}/><button type="button" className="btn" aria-label={ui('Keyingi kun')} disabled={date>=todayCloud()} onClick={()=>setDate(shift(date,1))}>›</button></div>
   {many&&<label>{ui('Obyekt')}<select className="select" value={projectId} onChange={e=>setProjectId(e.target.value)}><option value="">{ui('Barcha obyektlar')}</option>{data.projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
   <div className="button-row"><button type="button" className="btn primary" disabled={!!busy||!daily.sites.length} onClick={()=>run('xlsx')}><Download size={15}/>{ui(busy==='xlsx'?'Tayyorlanmoqda...':'Excel yuklab olish')}</button><button type="button" className="btn" disabled={!!busy||!daily.sites.length} onClick={()=>run('pdf')}><Download size={15}/>{ui(busy==='pdf'?'Tayyorlanmoqda...':'PDF yuklab olish')}</button></div></div>
  <ErrorBox error={error}/>
  {!daily.sites.length&&<p className="empty">{ui('Bu kunda material harakati va ish hisoboti yo‘q.')}</p>}
  {daily.sites.map(s=><section className="panel daily-site" key={s.projectId||'none'}><h3>{siteName(s)}</h3>
   {s.materials.length>0&&<><h4>{ui('Materiallar')}</h4><div className="site-table daily-materials"><table><thead><tr>{MATERIAL_HEAD.map((h,i)=><th key={h} className={i>1?'num':''}>{ui(h)}</th>)}</tr></thead><tbody>{s.materials.map(m=><tr key={m.itemId}><td>{m.name}</td><td>{m.unit}</td>{[m.received,m.issued,m.returned,m.used,m.stock].map((v,i)=><td key={i} className="num">{amount(v)}</td>)}</tr>)}</tbody></table></div></>}
   {s.usage.length>0&&<><h4>{ui('Sarf yozuvlari')}</h4><div className="site-table daily-usage"><table><thead><tr>{USAGE_HEAD.map(h=><th key={h}>{ui(h)}</th>)}</tr></thead><tbody>{s.usage.map(u=><tr key={u.id}><td>{u.brigadier}</td><td>{u.material}</td><td>{amount(u.quantity)} {u.unit}</td><td>{place(u)}</td><td>{u.note}</td></tr>)}</tbody></table></div></>}
   <h4>{ui('Ish hisobotlari')} ({s.reports.length})</h4>
   {s.reports.map(r=><article className="daily-work" key={r.id}><div><strong>{r.author}</strong><span className="muted">{typeName(r)} · {r.time}</span><span className={`badge ${reportBadge(r.status)}`}>{statusName(r)}</span></div><p><b>{r.title}</b></p><p className="daily-text">{r.text}</p>{r.photos?.length>0&&<small className="muted">{ui('Rasmlar soni:')} {r.photos.length}</small>}</article>)}
   {!s.reports.length&&<p className="muted">{ui('Ish hisoboti topshirilmagan.')}</p>}</section>)}
  {daily.silent.length>0&&<p className="muted">{ui('Yozuv yo‘q obyektlar:')} {daily.silent.join(', ')}</p>}</>;
}
export function DailyReport(){
 const {me,queryRpc,refresh,reports=[],allPeople=[],directory=[],projects=[],materialsReady}=useCloud();
 const [data,setData]=useState(null),[error,setError]=useState(''),[loading,setLoading]=useState(false);
 const load=useCallback(async()=>{setLoading(true);try{const {data,error}=await queryRpc('consumption_data',{p_project:null});if(error)throw error;setData(data);setError('')}catch(e){setError(materialError(e));setData(null)}finally{setLoading(false)}},[queryRpc]);
 useEffect(()=>{load()},[me.id]);// eslint-disable-line react-hooks/exhaustive-deps
 const person=id=>data?.people.find(p=>p.id===id)?.name||allPeople.find(p=>p.id===id)?.name||directory.find(p=>p.id===id)?.name||(id===me.id?me.name:'')||ui('O‘chirilgan xodim');
 const overseer=['director','admin'].includes(me.app_role)||isSupervisor(me);
 // Without the material tables the work reports are still shown.
 const shown=data||(!loading&&{projects:overseer?projects:projects.filter(p=>p.id===me.project_id),movements:[],items:[],work_types:[],people:[],money:overseer});
 return <section className="consumption daily"><div className="section-heading"><div><h2><CalendarDays size={22}/>{ui('Kunlik hisobot')}</h2><p>{ui('Tanlangan kundagi materiallar va ish hisobotlari, obyektlar bo‘yicha.')}</p></div><button className="btn" disabled={loading} onClick={()=>{load();refresh?.()}}><RefreshCw size={15}/>{ui('Yangilash')}</button></div>
  {materialsReady===false&&<p className="notice">{ui('Material bo‘limlari uchun 202612020001_material_control.sql migratsiyasini bajaring.')}</p>}<ErrorBox error={error}/>{loading&&!data&&<p className="muted">{ui('Ma’lumotlar yuklanmoqda...')}</p>}
  {me.app_role==='employee'&&!overseer&&<p className="muted">{ui('Sizga faqat o‘zingizning va brigadirlarning ish hisobotlari ko‘rinadi.')}</p>}
  {shown&&<DailyReportView data={shown} reports={reports} person={person}/>}</section>;
}
