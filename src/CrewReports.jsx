import {ui} from './i18n/index.js';
import React,{useState} from 'react';
import {ClipboardList,Eye} from 'lucide-react';
import {useCloud} from './CloudProvider';
import {ReportReview,ModalFrame,reportBadge,reportLabel} from './Management.jsx';
import {downloadReportsPdf} from './lib/exportPdf.js';
// Foreman: reports of the brigadiers of the same object. The foreman accepts or returns them; the director only reads.
export function CrewReports(){
 const {me,reports,directory=[],projects=[]}=useCloud();const [open,setOpen]=useState(null),[filter,setFilter]=useState('review');
 const person=id=>{const d=directory.find(x=>x.id===id);return {name:d?.name||'—',role:d?.position||''}},projectName=id=>projects.find(p=>p.id===id)?.name||'Obyekt biriktirilmagan';
 const crew=reports.filter(r=>r.person!==me.id),waiting=crew.filter(r=>r.status==='review').length;
 const rows=crew.filter(r=>filter==='all'||r.status===filter).sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time));
 const current=open&&reports.find(r=>r.id===open);
 return <section className="panel"><div className="section-heading"><div><h2>{ui('Brigada hisobotlari')} <span className="number-chip">{ui(waiting)}</span></h2><p>{ui('Brigadirlar hisobotini ko‘rib chiqing: tasdiqlang yoki sabab yozib qaytaring. Sizning hisobotingizni hech kim tasdiqlamaydi.')}</p></div></div>
 <div className="tabs">{[['review','Tasdiq kutayotgan'],['accepted','Qabul qilingan'],['rejected','Qaytarilgan'],['all','Hammasi']].map(([id,label])=><button key={id} className={filter===id?'active':''} onClick={()=>setFilter(id)}>{ui(label)}</button>)}</div>
 {rows.length?rows.map(r=><article className="employee-task" key={r.id}><h3>{r.title}</h3><p><strong>{person(r.person).name}</strong> · {r.date} · {r.time}</p><p>{r.text}</p><span className={`badge ${reportBadge(r.status)}`}>{ui(reportLabel(r.status))}</span>{r.rejectionReason&&<p className="rejection-reason"><strong>{ui('Bekor qilish sababi:')}</strong> {r.rejectionReason}</p>}<div className="button-row"><button className="btn" onClick={()=>setOpen(r.id)}><Eye size={15}/>{ui(r.status==='review'?'Ko‘rib chiqish':'Ko‘rish')}</button></div></article>):<div className="empty"><ClipboardList size={30}/><h3>{ui(filter==='review'?'Tasdiq kutayotgan hisobot yo‘q':'Hisobotlar topilmadi')}</h3><p>{ui('Brigadirlar hisobot yuborganda shu yerda ko‘rinadi.')}</p></div>}
 {current&&<ModalFrame title="Brigadir hisoboti" onClose={()=>setOpen(null)}><ReportReview canDecide report={current} person={person(current.person)} projectName={projectName(current.project)} onClose={()=>setOpen(null)} onPdf={()=>downloadReportsPdf([current],person,projectName)}/></ModalFrame>}</section>;
}
