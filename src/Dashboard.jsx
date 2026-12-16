import React from 'react';
import {Building2,Users,TriangleAlert,Package,Wallet,ClipboardList,ArrowUpRight,Gauge} from 'lucide-react';
import {useCloud,todayCloud} from './CloudProvider';
import {ui,getLocale} from './i18n/index.js';
import {buildAlerts,lowStock} from './lib/alerts.js';
import {overspent} from './lib/consumption.js';
import {withoutBlocks} from './lib/blocks.js';
import {AlertList} from './Alerts.jsx';
const fmt=n=>new Intl.NumberFormat(getLocale(),{maximumFractionDigits:0}).format(n);
function Kpi({icon:Icon,color,label,value,unit,foot,onClick}){
 return <section className="stat-card kpi-card"><div className="stat-top"><span>{ui(label)}</span><span className={`stat-icon ${color}`}><Icon size={20}/></span></div><div className="stat-value">{value}<span>{ui(unit)}</span></div><div className="stat-foot"><span>{ui(foot)}</span>{onClick&&<button className="icon-btn" aria-label={ui(label)} onClick={onClick}><ArrowUpRight size={16}/></button>}</div></section>;
}
export function Dashboard({onNavigate}){
 const {projects,reports,tasks,inventory,people,sales,materialRequests=[],normStatus=[],brigadierBlocks=[],blocksReady}=useCloud(),today=todayCloud(),over=overspent(normStatus);
 const alerts=buildAlerts({role:'director',tasks,reports,inventory,people,requests:materialRequests,normStatus,unassigned:blocksReady?withoutBlocks(people,brigadierBlocks).length:0,today});
 const low=lowStock(inventory),overdue=tasks.filter(t=>t.status!=='done'&&Number(t.progress)<100&&t.due<today);
 const progress=projects.length?Math.round(projects.reduce((s,p)=>s+Number(p.progress||0),0)/projects.length):0;
 const debt=sales.reduce((s,x)=>s+Math.max(0,Number(x.price)-Number(x.paid)),0);
 const waiting=people.filter(p=>p.reportDue!==false&&!p.report).length;
 const daysLeft=p=>p.planned_finish?Math.ceil((Date.parse(p.planned_finish)-Date.parse(today))/86400000):null;
 return <>
  <div className="stats-grid">
   <Kpi icon={Building2} color="mint" label="O‘rtacha qurilish jarayoni" value={progress+'%'} unit="" foot={projects.length+' '+ui('ta obyekt')} onClick={()=>onNavigate('projects')}/>
   <Kpi icon={Users} color="sand" label="Bugun hisobot bermaganlar" value={waiting} unit={'/ '+people.length} foot="Xodimlardan kutilmoqda" onClick={()=>onNavigate('people')}/>
   <Kpi icon={ClipboardList} color="rose" label="Muddati o‘tgan topshiriqlar" value={overdue.length} unit="ta" foot={overdue.length?'Tezda ko‘rib chiqing':'Kechikish yo‘q'} onClick={()=>onNavigate('tasks')}/>
   <Kpi icon={Package} color="lavender" label="Kam qolgan materiallar" value={low.length} unit="ta" foot={low.length?'Omborni to‘ldirish kerak':'Qoldiq yetarli'} onClick={()=>onNavigate('warehouse')}/>
   <Kpi icon={Gauge} color="rose" label="Normadan oshgan materiallar" value={over.length} unit="ta" foot={over.length?'Material nazoratini ko‘ring':'Reja doirasida'} onClick={()=>onNavigate('materials')}/>
   <Kpi icon={TriangleAlert} color="sand" label="Prorab tasdig‘ini kutayotgan hisobotlar" value={reports.filter(r=>r.status==='review').length} unit="ta" foot="Brigadirlar hisobotlari" onClick={()=>onNavigate('reports')}/>
   <Kpi icon={Wallet} color="mint" label="Mijozlar qarzi" value={fmt(debt)} unit="so‘m" foot="Barcha sotuvlar bo‘yicha" onClick={()=>onNavigate('sales')}/>
  </div>
  <div className="dashboard-grid">
   <section className="panel"><div className="section-heading"><h3>{ui('Obyektlar holati')}</h3></div>
    <div className="site-table"><table><thead><tr><th>{ui('Obyekt')}</th><th>{ui('Qurilish jarayoni')}</th><th>{ui('Muddat')}</th><th>{ui('Kechikkan topshiriq')}</th><th>{ui('Bugungi hisobot')}</th><th>{ui('Kam material')}</th></tr></thead><tbody>
     {projects.map(p=>{const left=daysLeft(p);return <tr key={p.id}><td><strong>{p.name}</strong><small>{p.city}</small></td>
      <td><div className="project-progress"><i style={{width:Number(p.progress||0)+'%'}}/></div><small>{Number(p.progress||0)}%</small></td>
      <td>{left===null?'—':left<0?<span className="red-text">{ui('Muddati o‘tgan')}</span>:left+' '+ui('kun qoldi')}</td>
      <td>{overdue.filter(t=>t.projectId===p.id).length}</td><td>{reports.filter(r=>r.project===p.id&&r.date===today).length}</td><td>{low.filter(i=>i.project_id===p.id).length}</td></tr>})}
    </tbody></table>{!projects.length&&<p className="empty">{ui('Obyekt qo‘shilmagan')}</p>}</div></section>
   <section className="panel dashboard-alerts"><div className="section-heading"><h3>{ui('Bildirishnomalar')}</h3></div><AlertList alerts={alerts} onPick={a=>onNavigate(a.page)}/></section>
  </div></>;
}
