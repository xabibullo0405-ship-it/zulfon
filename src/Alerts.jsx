import React,{useState} from 'react';
import {Bell,X,TriangleAlert,Info,CircleAlert} from 'lucide-react';
import {ui} from './i18n/index.js';
const icon={danger:CircleAlert,warning:TriangleAlert,info:Info};
export function AlertList({alerts,onPick}){
 if(!alerts.length)return <div className="empty"><Bell size={26}/><h3>{ui('Yangi bildirishnomalar yo‘q')}</h3><p>{ui('Muhim yangiliklar shu yerda ko‘rinadi.')}</p></div>;
 return <div className="alert-list">{alerts.map(a=>{const Icon=icon[a.level]||Info;return <button key={a.id} className={`alert-item ${a.level}`} onClick={()=>onPick(a)}><span className="alert-icon"><Icon size={17}/></span><div><strong>{ui(a.title)} <span className="number-chip">{a.count}</span></strong><p>{ui(a.text)}</p></div></button>})}</div>;
}
// Bell for the employee cabinet; the director cabinet has its own bell in the topbar.
export function AlertsBell({alerts,onPick}){
 const [open,setOpen]=useState(false);
 return <div className="alerts-bell"><button className="notification icon-btn" aria-label={ui('Bildirishnomalar')} aria-expanded={open} onClick={()=>setOpen(!open)}><Bell size={20}/>{alerts.length>0&&<b className="alerts-count">{alerts.length}</b>}</button>
  {open&&<div className="alerts-panel" role="region" aria-label={ui('Bildirishnomalar')}><div className="panel-title">{ui('Bildirishnomalar')}<button className="icon-btn" aria-label={ui('Yopish')} onClick={()=>setOpen(false)}><X size={16}/></button></div><AlertList alerts={alerts} onPick={a=>{setOpen(false);onPick(a)}}/></div>}</div>;
}
