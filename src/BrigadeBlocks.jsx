import {ui} from './i18n/index.js';
import React,{useState} from 'react';
import {useCloud} from './CloudProvider';
import {blocksOf,projectBlocks} from './lib/blocks.js';
import {staffRole} from './lib/staffRoles';
// Checkboxes of the object's blocks for one brigadier: the director (in the person card) and the foreman use it.
export function BlockEditor({brigadier,projectId}){
 const {projects=[],brigadierBlocks=[],rpc}=useCloud();
 const saved=blocksOf(brigadierBlocks,brigadier.id,projectId),blocks=projectBlocks(projects.find(p=>p.id===projectId));
 const [chosen,setChosen]=useState(saved),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const toggle=b=>{setNotice('');setChosen(list=>list.includes(b)?list.filter(x=>x!==b):[...list,b])};
 const save=async()=>{setBusy(true);setError('');setNotice('');try{await rpc('set_brigadier_blocks',{p_brigadier:brigadier.id,p_blocks:chosen});setNotice('Bloklar saqlandi.')}catch(e){setError(e.message)}finally{setBusy(false)}};
 if(!projectId)return <p className="notice">{ui('Avval brigadirni obyektga biriktiring')}</p>;
 return <div className="block-editor">{!saved.length&&<p className="notice">{ui('Blok biriktirilmagan: brigadir hozir ishlay olmaydi.')}</p>}
  <div className="button-row">{blocks.map(b=><label key={b} className="block-check"><input type="checkbox" checked={chosen.includes(b)} disabled={busy} onChange={()=>toggle(b)}/> {b}</label>)}</div>
  {!blocks.length&&<p className="muted">{ui('Obyektda bloklar soni kiritilmagan.')}</p>}
  {error&&<p className="form-error" role="alert">{ui(error)}</p>}{notice&&<p className="muted" role="status">{ui(notice)}</p>}
  <button type="button" className="btn" disabled={busy||!blocks.length} onClick={save}>{ui(busy?'Saqlanmoqda...':'Bloklarni saqlash')}</button></div>;
}
// Foreman: brigadiers of the own object.
export function BrigadeBlocks(){
 const {me,directory=[],projects=[],blocksReady}=useCloud();
 const brigadiers=directory.filter(p=>staffRole(p)==='brigadier'&&p.project_id===me.project_id);
 return <section className="panel block-panel"><div className="section-heading"><div><h2>{ui('Brigada bloklari')}</h2><p>{ui('Har brigadirga ishlaydigan blokini belgilang. Blok biriktirilmagan brigadir hisobot, sarf va so‘rov yubora olmaydi.')}</p></div></div>
  <p className="muted">{ui('Obyekt: ')}{projects.find(p=>p.id===me.project_id)?.name||ui('Obyekt biriktirilmagan')}</p>
  {blocksReady===false?<p className="notice">{ui('Blok biriktirish uchun 202612160001_brigadier_blocks.sql migratsiyasini bajaring.')}</p>
   :brigadiers.length?brigadiers.map(b=><article className="employee-task" key={b.id}><h3>{b.name}</h3><BlockEditor brigadier={b} projectId={b.project_id}/></article>):<p className="empty">{ui('Brigadirlar hali yo‘q.')}</p>}</section>;
}
