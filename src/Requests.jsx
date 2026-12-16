import React,{useRef,useState} from 'react';
import {PackagePlus,Plus,X} from 'lucide-react';
import {useCloud,todayCloud} from './CloudProvider';
import {ui,getLocale} from './i18n/index.js';
import {staffRole} from './lib/staffRoles';
import {Dialog,ErrorBox} from './SiteOperations';
import {PlaceFields} from './UsageFields.jsx';
import {blocksOf} from './lib/blocks.js';
import {MATERIAL_MIGRATION,materialError} from './Consumption.jsx';
const STATUS={pending:['warning','Prorab tasdig‘ida'],approved:['info','Tasdiqlangan, berilishi kerak'],issued:['success','Berilgan'],rejected:['danger','Rad etilgan'],cancelled:['neutral','Bekor qilingan']};
const milli=v=>Math.round(Number(v||0)*1000),fmt=v=>new Intl.NumberFormat(getLocale(),{maximumFractionDigits:3}).format(v/1000);
const day=v=>new Date(v).toLocaleDateString(getLocale(),{timeZone:'Asia/Tashkent'});
// Material requests: the brigadier asks, the foreman approves, the warehouse issues against it.
export function Requests(){
 const {me,materialRequests,requestLines,workTypes,inventory,catalogue,allocationLabels,directory,projects,normStatus,brigadierBlocks,blocksReady,rpc,materialsReady}=useCloud();
 const role=staffRole(me),brigadier=role==='brigadier',warehouse=role==='warehouse',decider=['foreman','director','admin','supervisor'].includes(role);
 const [tab,setTab]=useState(warehouse?'approved':'pending'),[dialog,setDialog]=useState(null),[rows,setRows]=useState([]),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const op=useRef(null),issueIds=useRef(new Map());
 const label=id=>inventory.find(i=>i.id===id)||catalogue.find(i=>i.id===id)||allocationLabels.find(i=>i.id===id)||{name:'—',unit:''};
 const workName=id=>ui(workTypes.find(w=>w.id===id)?.name||'—');
 const who=id=>id===me.id?me.name:directory.find(p=>p.id===id)?.name||ui('Faol bo‘lmagan xodim');
 const list=materialRequests.filter(r=>r.status===tab).sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));
 const linesOf=id=>requestLines.filter(l=>l.request_id===id);
 const run=async(fn,done)=>{setBusy(true);setError('');try{await fn();done?.()}catch(e){setError(materialError(e))}finally{setBusy(false)}};
 const openNew=()=>{op.current=crypto.randomUUID();setRows([{key:crypto.randomUUID(),item:'',quantity:''}]);setError('');setDialog({kind:'new'})};
 const change=(key,patch)=>setRows(all=>all.map(x=>x.key===key?{...x,...patch}:x));
 const create=e=>{e.preventDefault();const f=new FormData(e.currentTarget);run(()=>rpc('create_request',{p_id:op.current,p_work_type:f.get('work'),p_block:f.get('block')||'',p_floor:f.get('floor')||'',p_needed:f.get('needed')||null,p_note:f.get('note')||'',p_lines:rows.map(r=>({item_id:r.item,quantity:Number(r.quantity)}))}),()=>{setDialog(null);setTab('pending')})};
 const approve=(e,request)=>{e.preventDefault();const f=new FormData(e.currentTarget);run(()=>rpc('decide_request',{p_id:request.id,p_approve:true,p_lines:Object.fromEntries(linesOf(request.id).map(l=>[l.id,Number(f.get(l.id))])),p_note:f.get('note')||''}))};
 // The same line + quantity keeps its operation id, so a retry after a lost response cannot issue twice.
 const issue=(line,quantity)=>{const key=line.id+':'+quantity+':'+line.issued;if(!issueIds.current.has(key))issueIds.current.set(key,crypto.randomUUID());run(()=>rpc('issue_request_line',{p_id:issueIds.current.get(key),p_line:line.id,p_quantity:quantity}))};
 const context=(request,line)=>normStatus.find(s=>s.project_id===request.project_id&&s.work_type_id===request.work_type_id&&s.item_id===line.item_id);
 const own=catalogue.filter(i=>i.project_id===me.project_id);
 const card=r=>{
  const lines=linesOf(r.id),deciding=decider&&r.status==='pending',issuing=warehouse&&r.status==='approved';
  const table=<div className="site-table"><table><thead><tr><th>{ui('Material')}</th><th className="num">{ui('So‘ralgan')}</th>{!deciding&&<><th className="num">{ui('Tasdiqlangan')}</th><th className="num">{ui('Berilgan')}</th></>}{deciding&&<><th>{ui('Norma holati')}</th><th>{ui('Tasdiqlayman')}</th></>}{issuing&&<><th className="num">{ui('Omborda')}</th><th>{ui('Berish')}</th></>}</tr></thead><tbody>
   {lines.map(l=>{const item=label(l.item_id),norm=context(r,l),left=milli(l.approved)-milli(l.issued),stock=milli(inventory.find(i=>i.id===l.item_id)?.quantity),beyond=norm&&milli(norm.used)+milli(l.requested)>milli(norm.planned),max=Math.min(left,stock)/1000;
    return <tr key={l.id}><td>{item.name}<small>{item.unit}</small></td><td className="num">{fmt(milli(l.requested))}</td>{!deciding&&<><td className="num">{l.approved===null?'—':fmt(milli(l.approved))}</td><td className="num">{fmt(milli(l.issued))}</td></>}
     {deciding&&<><td>{norm?<><span className={beyond?'red-text':''}>{ui('Reja')}: {fmt(milli(norm.planned))} · {ui('Sarflangan')}: {fmt(milli(norm.used))}</span>{beyond&&<small className="red-text">{ui('So‘rov normadan oshirib yuboradi')}</small>}</>:<span className="muted">{ui('Norma yo‘q')}</span>}</td><td><input name={l.id} aria-label={ui('Tasdiqlayman')+' '+item.name} type="number" min="0" step="0.001" max={Number(l.requested)} defaultValue={Number(l.requested)} required/></td></>}
     {issuing&&<><td className="num">{fmt(stock)}</td><td>{left>0?<form className="issue-form" onSubmit={e=>{e.preventDefault();issue(l,Number(new FormData(e.currentTarget).get('quantity')))}}><input key={l.issued} name="quantity" aria-label={ui('Berish')+' '+item.name} type="number" min="0.001" step="0.001" max={max||undefined} defaultValue={max||''} required/><button className="btn primary" disabled={busy||stock<=0}>{ui('Berish')}</button></form>:<span className="badge success">{ui('Berilgan')}</span>}{left>0&&stock<=0&&<small className="red-text">{ui('Omborda qolmagan')}</small>}</td></>}</tr>})}</tbody></table></div>;
  return <article className="panel request-card" key={r.id}><div className="request-head"><div><h3>{workName(r.work_type_id)}{(r.block_label||r.floor_label)?' · '+[r.block_label,r.floor_label].filter(Boolean).join(' · '):''}</h3><p className="muted">{who(r.brigadier_id)} · {projects.find(p=>p.id===r.project_id)?.name||''} · {day(r.created_at)}{r.needed_on&&<> · {ui('Kerak')}: {day(r.needed_on+'T12:00:00')}</>}</p></div><span className={`badge ${STATUS[r.status][0]}`}>{ui(STATUS[r.status][1])}</span></div>
   {r.note&&<p>{r.note}</p>}{r.decision_note&&<p className="rejection-reason">{r.decision_note}</p>}
   {deciding?<form onSubmit={e=>approve(e,r)}>{table}<label>{ui('Izoh (ixtiyoriy)')}<input name="note" maxLength={1000}/></label><div className="button-row"><button className="btn primary" disabled={busy}>{ui('Tasdiqlash')}</button><button type="button" className="btn danger-button" disabled={busy} onClick={()=>{setError('');setDialog({kind:'reject',request:r})}}>{ui('Rad etish')}</button></div></form>:table}
   {issuing&&<button className="btn" disabled={busy} onClick={()=>{setError('');setDialog({kind:'close',request:r})}}>{ui('So‘rovni yopish')}</button>}
   {brigadier&&r.status==='pending'&&<button className="btn danger-button" disabled={busy} onClick={()=>run(()=>rpc('cancel_request',{p_id:r.id}))}>{ui('Bekor qilish')}</button>}</article>};
 return <section className="requests"><div className="section-heading"><div><h2><PackagePlus size={22}/>{ui('Material so‘rovlari')}</h2><p>{ui('Brigadir so‘raydi, prorab tasdiqlaydi, omborchi shu so‘rov bo‘yicha beradi.')}</p></div>{brigadier&&<button className="btn primary" disabled={!materialsReady||!me.project_id||!own.length} onClick={openNew}><Plus size={16}/>{ui('Yangi so‘rov')}</button>}</div>
  {!materialsReady&&<p className="notice">{ui(MATERIAL_MIGRATION)}</p>}{brigadier&&materialsReady&&!own.length&&<p className="notice">{ui('Obyekt omborida materiallar hali kiritilmagan.')}</p>}
  <div className="tabs worker-tabs">{Object.entries(STATUS).map(([id,[,name]])=><button key={id} className={tab===id?'active':''} onClick={()=>{setTab(id);setError('')}}>{ui(name)} <span>{materialRequests.filter(r=>r.status===id).length}</span></button>)}</div>
  <ErrorBox error={!dialog?error:''}/>
  <div className="request-list">{list.map(card)}</div>
  {!list.length&&<p className="empty">{ui('Bu holatda so‘rovlar yo‘q.')}</p>}
  {dialog?.kind==='new'&&<Dialog title="Yangi material so‘rovi" busy={busy} onClose={()=>setDialog(null)}><form onSubmit={create}><fieldset disabled={busy}><PlaceFields workTypes={workTypes} project={projects.find(p=>p.id===me.project_id)} allowed={blocksReady?blocksOf(brigadierBlocks,me.id,me.project_id):undefined}/>
   {rows.map((row,index)=><div className="request-row" key={row.key}><label>{ui('Material')}<select required value={row.item} onChange={e=>change(row.key,{item:e.target.value})}><option value="" disabled>{ui('Material tanlang')}</option>{own.filter(i=>i.id===row.item||!rows.some(x=>x.item===i.id)).map(i=><option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}</select></label><label>{ui('Miqdor')}<input type="number" min="0.001" step="0.001" required value={row.quantity} onChange={e=>change(row.key,{quantity:e.target.value})}/></label>{index>0&&<button type="button" className="icon-btn" aria-label={ui('Qatorni o‘chirish')} onClick={()=>setRows(all=>all.filter(x=>x.key!==row.key))}><X size={16}/></button>}</div>)}
   {rows.length<Math.min(20,own.length)&&<button type="button" className="btn" onClick={()=>setRows(all=>[...all,{key:crypto.randomUUID(),item:'',quantity:''}])}><Plus size={15}/>{ui('Yana material')}</button>}
   <label>{ui('Qachonga kerak (ixtiyoriy)')}<input name="needed" type="date" min={todayCloud()}/></label><label>{ui('Izoh (ixtiyoriy)')}<textarea name="note" maxLength={1000} rows={2}/></label><ErrorBox error={error}/><button className="btn primary full">{ui(busy?'Yuborilmoqda...':'Prorabga yuborish')}</button></fieldset></form></Dialog>}
  {['reject','close'].includes(dialog?.kind)&&<Dialog title={dialog.kind==='reject'?'So‘rovni rad etish':'So‘rovni yopish'} busy={busy} onClose={()=>setDialog(null)}><form onSubmit={e=>{e.preventDefault();const reason=new FormData(e.currentTarget).get('reason');run(()=>dialog.kind==='reject'?rpc('decide_request',{p_id:dialog.request.id,p_approve:false,p_lines:null,p_note:reason}):rpc('close_request',{p_id:dialog.request.id,p_note:reason}),()=>setDialog(null))}}><fieldset disabled={busy}><label>{ui('Sabab')}<textarea name="reason" required maxLength={500}/></label><ErrorBox error={error}/><button className="btn danger-button">{ui('Tasdiqlash')}</button></fieldset></form></Dialog>}</section>;
}
