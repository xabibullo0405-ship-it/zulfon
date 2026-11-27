import React,{useEffect,useMemo,useRef,useState} from 'react';
import {FileText,Plus,Download,ExternalLink} from 'lucide-react';
import {useCloud} from './CloudProvider';
import {ui} from './i18n/index.js';
import {supabase} from './lib/supabase';
import {uploadSiteFile} from './lib/siteFiles';
import {Dialog,ErrorBox} from './SiteOperations';
export const SECTIONS=['Arxitektura','Konstruksiya','Elektr','Suv va kanalizatsiya','Isitish va shamollatish','Boshqa'];
const natural=(a,b)=>String(a).localeCompare(String(b),'uz',{numeric:true});
const blockSuggestions=n=>Array.from({length:Math.min(Number(n)||0,26)},(_,i)=>`${String.fromCharCode(65+i)} blok`);
const floorSuggestions=n=>['Yerto‘la',...Array.from({length:Math.min(Number(n)||0,60)},(_,i)=>`${i+1}-qavat`),'Tom'];

function Viewer({doc,onClose}){
 const [url,setUrl]=useState(''),[error,setError]=useState('');
 useEffect(()=>{let current=true,made='';supabase.storage.from('project-documents').download(doc.path).then(({data,error})=>{if(!current)return;if(error||!data){setError('Hujjatni yuklab bo‘lmadi.');return}made=URL.createObjectURL(data);setUrl(made)}).catch(()=>{if(current)setError('Hujjatni yuklab bo‘lmadi.')});return()=>{current=false;if(made)URL.revokeObjectURL(made)}},[doc.path]);
 const label=[doc.block_label,doc.floor_label].filter(Boolean).join(' · ');
 return <Dialog title={doc.name} onClose={onClose}><div className="drawing-viewer"><p className="muted">{label&&label+' · '}{ui(doc.section||'Boshqa')}</p><ErrorBox error={error}/>
  {url&&<><div className="button-row"><a className="btn" href={url} target="_blank" rel="noreferrer"><ExternalLink size={15}/>{ui('Yangi oynada ochish')}</a><a className="btn" href={url} download={doc.name.replace(/[\\/:*?"<>|]/g,'_').replace(/\.pdf$/i,'')+'.pdf'}><Download size={15}/>{ui('Yuklab olish')}</a></div>
  <iframe className="drawing-frame" title={doc.name} src={url}/></>}
  {!url&&!error&&<p className="muted">{ui('Yuklanmoqda...')}</p>}</div></Dialog>;
}

export function Drawings({manage=false}){
 const {documents,projects,me,rpc,operationsReady}=useCloud();
 const [project,setProject]=useState(manage?'':me.project_id||''),[query,setQuery]=useState(''),[block,setBlock]=useState(''),[floor,setFloor]=useState(''),[section,setSection]=useState('');
 const [viewing,setViewing]=useState(null),[editing,setEditing]=useState(null),[file,setFile]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const uploaded=useRef(null);
 const scoped=documents.filter(d=>!project||d.project_id===project);
 const blocks=[...new Set(scoped.map(d=>d.block_label).filter(Boolean))].sort(natural),floors=[...new Set(scoped.map(d=>d.floor_label).filter(Boolean))].sort(natural);
 const shown=useMemo(()=>scoped.filter(d=>(!block||d.block_label===block)&&(!floor||d.floor_label===floor)&&(!section||(d.section||'Boshqa')===section)&&(d.name+' '+d.block_label+' '+d.floor_label).toLowerCase().includes(query.toLowerCase()))
  .sort((a,b)=>natural(a.block_label,b.block_label)||natural(a.floor_label,b.floor_label)||natural(a.name,b.name)),[scoped,block,floor,section,query]);
 const projectOf=id=>projects.find(p=>p.id===id);
 const target=editing?.project_id||project||projects[0]?.id||'';
 const save=async e=>{e.preventDefault();const f=new FormData(e.currentTarget);setBusy(true);setError('');
  try{
   const fields={p_name:f.get('name'),p_block:f.get('block'),p_floor:f.get('floor'),p_section:f.get('section')};
   if(editing.id)await rpc('update_project_document',{p_id:editing.id,...fields});
   else{
    if(!file)throw new Error('PDF faylni tanlang.');
    const projectId=f.get('project');
    if(!uploaded.current||uploaded.current.projectId!==projectId||uploaded.current.file!==file)uploaded.current={projectId,file,path:await uploadSiteFile('project-documents',`${me.id}/${projectId}/${crypto.randomUUID()}.pdf`,file)};
    await rpc('add_project_document',{p_project:projectId,p_path:uploaded.current.path,...fields});
   }
   setEditing(null);setFile(null);uploaded.current=null;
  }catch(e){setError((e.code==='PGRST202'||e.message==='Operation not allowed')?'Chizmalar uchun 202611100001_dashboard_documents_finance.sql migratsiyasini bajaring.':e.message)}finally{setBusy(false)}};
 const remove=async d=>{if(!window.confirm(ui('Hujjat o‘chirilsinmi?')))return;setBusy(true);setError('');try{await rpc('remove_project_document',{p_id:d.id})}catch(e){setError(e.message)}finally{setBusy(false)}};
 return <>{!operationsReady&&<p className="notice">{ui('Yangi bo‘limlar uchun 202610210001_site_operations.sql migratsiyasini Supabase SQL Editor’da bajaring.')}</p>}
  <div className="section-heading"><div><h2><FileText size={22}/>{ui('Bino loyihalari va chizmalar')}</h2><p>{ui('Blok va qavat bo‘yicha qidiring, tizimdan chiqmasdan oching va jamoaga tushuntiring.')}</p></div>
   {manage&&<button className="btn primary" disabled={!projects.length||!operationsReady} onClick={()=>{setEditing({});setFile(null);setError('');uploaded.current=null}}><Plus size={16}/>{ui('Chizma qo‘shish')}</button>}</div>
  {!manage&&!me.project_id&&<p className="notice">{ui('Direktor profilingizga obyekt biriktirishi kerak.')}</p>}
  <ErrorBox error={!editing?error:''}/>
  <div className="filter-row drawing-filters"><input className="standalone-search" aria-label={ui('Chizma qidirish')} placeholder={ui('Chizma qidirish')} value={query} onChange={e=>setQuery(e.target.value)}/>
   {manage&&<select className="select" aria-label={ui('Obyekt')} value={project} onChange={e=>setProject(e.target.value)}><option value="">{ui('Barcha obyektlar')}</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>}
   <select className="select" aria-label={ui('Blok')} value={block} onChange={e=>setBlock(e.target.value)}><option value="">{ui('Barcha bloklar')}</option>{blocks.map(b=><option key={b}>{b}</option>)}</select>
   <select className="select" aria-label={ui('Qavat')} value={floor} onChange={e=>setFloor(e.target.value)}><option value="">{ui('Barcha qavatlar')}</option>{floors.map(b=><option key={b}>{b}</option>)}</select>
   <select className="select" aria-label={ui('Bo‘lim')} value={section} onChange={e=>setSection(e.target.value)}><option value="">{ui('Barcha bo‘limlar')}</option>{SECTIONS.map(b=><option key={b} value={b}>{ui(b)}</option>)}</select></div>
  <div className="drawing-grid">{shown.map(d=><article className="panel drawing-card" key={d.id}><span className="stat-icon sand"><FileText size={20}/></span><div><h3>{d.name}</h3>
   <p className="muted">{[d.block_label,d.floor_label].filter(Boolean).join(' · ')||ui('Blok/qavat belgilanmagan')}</p>
   <p><span className="badge neutral">{ui(d.section||'Boshqa')}</span>{manage&&!project&&<small> {projectOf(d.project_id)?.name}</small>}</p></div>
   <div className="button-row"><button className="btn primary" onClick={()=>setViewing(d)}>{ui('Ochish')}</button>{manage&&<><button className="btn" disabled={busy} onClick={()=>{setEditing(d);setError('')}}>{ui('Tahrirlash')}</button><button className="btn danger-button" disabled={busy} onClick={()=>remove(d)}>{ui('O‘chirish')}</button></>}</div></article>)}</div>
  {!shown.length&&<p className="empty">{ui(documents.length?'Mos chizma topilmadi.':'Chizmalar hali yuklanmagan.')}</p>}
  {viewing&&<Viewer doc={viewing} onClose={()=>setViewing(null)}/>}
  {editing&&<Dialog title={editing.id?'Chizmani tahrirlash':'Chizma qo‘shish'} busy={busy} onClose={()=>setEditing(null)}><form onSubmit={save}><fieldset disabled={busy}>
   {!editing.id&&<label>{ui('Obyekt')}<select name="project" defaultValue={target} required>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
   <label>{ui('Hujjat nomi')}<input name="name" required maxLength={200} defaultValue={editing.name||''} placeholder={ui('Masalan: A blok 1-qavat rejasi')}/></label>
   <label>{ui('Blok')}<input name="block" list="block-options" maxLength={40} defaultValue={editing.block_label||''}/></label>
   <label>{ui('Qavat')}<input name="floor" list="floor-options" maxLength={40} defaultValue={editing.floor_label||''}/></label>
   <datalist id="block-options">{blockSuggestions(projectOf(target)?.block_count).map(b=><option key={b} value={b}/>)}</datalist><datalist id="floor-options">{floorSuggestions(projectOf(target)?.floor_count).map(b=><option key={b} value={b}/>)}</datalist>
   <label>{ui('Bo‘lim')}<select name="section" defaultValue={editing.section||'Boshqa'}>{SECTIONS.map(s=><option key={s} value={s}>{ui(s)}</option>)}</select></label>
   {!editing.id&&<><label>{ui('PDF fayl')}<input type="file" accept="application/pdf" required onChange={e=>{setFile(e.target.files?.[0]||null);uploaded.current=null}}/></label><p className="muted">{ui('Faqat PDF, 10 MB gacha.')}</p></>}
   <ErrorBox error={error}/><button className="btn primary">{ui(busy?'Saqlanmoqda...':'Saqlash')}</button></fieldset></form></Dialog>}</>;
}
