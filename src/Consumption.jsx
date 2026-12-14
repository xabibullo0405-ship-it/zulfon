import React,{useCallback,useEffect,useRef,useState} from 'react';
import {Gauge,Download,RefreshCw,Upload,Plus} from 'lucide-react';
import {useCloud,todayCloud} from './CloudProvider';
import {ui,getLocale} from './i18n/index.js';
import {isEngineer,isSupervisor,staffRole} from './lib/staffRoles';
import {planFact,materialTotals,usageEntries,inPeriod,averagePrices,analyse,names,previewNorms} from './lib/consumption.js';
import {Dialog,ErrorBox} from './SiteOperations';
import {PlaceFields} from './UsageFields.jsx';
export const MATERIAL_MIGRATION='Material nazorati uchun 202612020001_material_control.sql migratsiyasini bajaring.';
export const materialError=e=>(e.code==='PGRST202'||e.code==='42P01'||e.message==='Operation not allowed')?MATERIAL_MIGRATION:e.message;
const STATE={ok:['success','Normada'],near:['warning','Normaga yaqin'],over:['danger','Normadan oshgan'],unplanned:['neutral','Norma yo‘q'],unfiled:['neutral','Ish turi ko‘rsatilmagan']};
const amount=v=>new Intl.NumberFormat(getLocale(),{maximumFractionDigits:3}).format(v/1000);
const som=v=>v===null?'—':new Intl.NumberFormat(getLocale(),{maximumFractionDigits:0}).format(v/100)+' '+ui('so‘m');
const date=v=>new Date(v).toLocaleDateString(getLocale(),{timeZone:'Asia/Tashkent'});
function Badge({status}){const [tone,label]=STATE[status];return <span className={`badge ${tone}`}>{ui(label)}</span>}
function Bar({percent,status}){return percent===null?'—':<div className={`norm-bar ${status}`}><i style={{width:Math.min(percent,100)+'%'}}/><span>{percent}%</span></div>}
function Table({head,children,empty,count}){return <div className="panel site-table"><table><thead><tr>{head.map(([label,num])=><th key={label} className={num?'num':''}>{ui(label)}</th>)}</tr></thead><tbody>{children}</tbody></table>{!count&&<p className="empty">{ui(empty)}</p>}</div>}

export function ConsumptionView({data,me,projectId,setProjectId,mutate,startTab='plan'}){
 const manager=['director','admin'].includes(me.app_role)||isEngineer(me)||isSupervisor(me),canFile=manager||staffRole(me)==='foreman';
 const [tab,setTab]=useState(startTab),[month,setMonth]=useState(todayCloud().slice(0,7)),[allTime,setAllTime]=useState(false),[group,setGroup]=useState('work'),[problems,setProblems]=useState(false);
 const [filing,setFiling]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const n=names(data),period=allTime?'':month;
 const plan=planFact({norms:data.norms,movements:data.movements,projectId}).sort((a,b)=>(b.percent??-1)-(a.percent??-1)||n.item(a.itemId).localeCompare(n.item(b.itemId)));
 const totals=materialTotals({norms:data.norms,movements:data.movements,projectId}).sort((a,b)=>(b.percent??-1)-(a.percent??-1));
 const entries=inPeriod(usageEntries(data.movements.filter(m=>!projectId||m.project_id===projectId)),period);
 const prices=data.money?averagePrices(data.movements,data.costs):null;
 const grouped=analyse(entries,group,prices).sort((a,b)=>(b.value??0)-(a.value??0)||b.quantity-a.quantity);
 const groupName=v=>group==='work'?(v?ui(n.work(v)):ui('Ko‘rsatilmagan')):group==='brigade'?n.person(v):group==='floor'?v||ui('Ko‘rsatilmagan'):n.item(v);
 const shown=plan.filter(r=>!problems||['over','near'].includes(r.status));
 const count=s=>plan.filter(r=>r.status===s).length;
 const spent=grouped.reduce((s,r)=>s+(r.value||0),0);
 const tabs=[['plan','Reja va fakt'],['analysis','Sarf tahlili'],['entries','Sarf yozuvlari'],...(manager?[['norms','Normalar']]:[])];
 const file=async e=>{e.preventDefault();const f=new FormData(e.currentTarget);setBusy(true);setError('');try{await mutate(['classify_usage',{p_operation:filing.id,p_work_type:f.get('work'),p_block:f.get('block')||'',p_floor:f.get('floor')||''}]);setFiling(null)}catch(err){setError(materialError(err))}finally{setBusy(false)}};
 return <>
  <div className="filter-row"><select className="select" aria-label={ui('Obyekt')} value={projectId} onChange={e=>setProjectId(e.target.value)}>{data.projects.length!==1&&<option value="">{ui('Barcha obyektlar')}</option>}{data.projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
   {['analysis','entries'].includes(tab)&&<><input type="month" aria-label={ui('Oy')} value={month} disabled={allTime} onChange={e=>e.target.value&&setMonth(e.target.value)}/><label className="checkbox-label"><input type="checkbox" checked={allTime} onChange={e=>setAllTime(e.target.checked)}/>{ui('Barcha davr')}</label></>}</div>
  <div className="tabs finance-tabs">{tabs.map(([id,label])=><button key={id} className={tab===id?'active':''} onClick={()=>setTab(id)}>{ui(label)}</button>)}</div>
  {tab==='plan'&&<><div className="sales-summary"><span>{ui('Normalar soni')}<strong>{plan.filter(r=>r.planned).length}</strong></span><span>{ui('Normadan oshgan')}<strong className={count('over')?'red-text':''}>{count('over')}</strong></span><span>{ui('Normaga yaqin')}<strong>{count('near')}</strong></span><span>{ui('Normasiz yoki ko‘rsatilmagan')}<strong>{count('unplanned')+count('unfiled')}</strong></span></div>
   <label className="checkbox-label"><input type="checkbox" checked={problems} onChange={e=>setProblems(e.target.checked)}/>{ui('Faqat oshgan va yaqinlashganlar')}</label>
   <Table count={shown.length} empty="Norma yoki sarf hali yo‘q." head={[['Obyekt'],['Ish turi'],['Material'],['Reja',1],['Sarflangan',1],['Qoldiq',1],['Bajarilishi'],['Holat']]}>{shown.map(r=><tr key={r.key}><td>{n.project(r.projectId)}</td><td>{r.workTypeId?ui(n.work(r.workTypeId)):'—'}</td><td>{n.item(r.itemId)}<small>{n.unit(r.itemId)}</small></td><td className="num">{r.planned?amount(r.planned):'—'}</td><td className="num">{amount(r.used)}</td><td className={`num ${r.planned&&r.remaining<0?'red-text':''}`}>{r.planned?amount(r.remaining):'—'}</td><td><Bar percent={r.percent} status={r.status}/></td><td><Badge status={r.status}/></td></tr>)}</Table>
   <h3>{ui('Material bo‘yicha jami')}</h3><Table count={totals.length} empty="Ma’lumot yo‘q" head={[['Obyekt'],['Material'],['Reja',1],['Brigadalarga berilgan',1],['Sarflangan',1],['Brigadalarda qolgan',1],['Bajarilishi']]}>{totals.map(r=><tr key={r.key}><td>{n.project(r.projectId)}</td><td>{n.item(r.itemId)}<small>{n.unit(r.itemId)}</small></td><td className="num">{r.planned?amount(r.planned):'—'}</td><td className="num">{amount(r.issued)}{r.overIssued&&<small className="red-text">{ui('Rejadan ko‘p berilgan')}</small>}</td><td className="num">{amount(r.used)}</td><td className="num">{amount(r.held)}</td><td><Bar percent={r.percent} status={r.status}/></td></tr>)}</Table></>}
  {tab==='analysis'&&<><div className="filter-row"><label>{ui('Guruhlash')}<select className="select" value={group} onChange={e=>setGroup(e.target.value)}><option value="work">{ui('Ish turi')}</option><option value="brigade">{ui('Brigada')}</option><option value="floor">{ui('Blok / qavat')}</option><option value="material">{ui('Material')}</option></select></label></div>{prices&&<div className="sales-summary"><span>{ui('Sarflangan material qiymati')}<strong>{som(spent)}</strong></span></div>}
   <Table count={grouped.length} empty="Bu davrda sarf yozuvlari yo‘q." head={[['Guruh'],['Obyekt'],['Material'],['Miqdor',1],['Yozuvlar',1],...(prices?[['Qiymat',1]]:[])]}>{grouped.map(r=><tr key={r.key}><td>{groupName(r.group)}</td><td>{n.project(r.projectId)}</td><td>{n.item(r.itemId)}</td><td className="num">{amount(r.quantity)} {n.unit(r.itemId)}</td><td className="num">{r.count}</td>{prices&&<td className="num">{r.value===null?ui('Narx kiritilmagan'):som(r.value)}</td>}</tr>)}</Table></>}
  {tab==='entries'&&<Table count={entries.length} empty="Bu davrda sarf yozuvlari yo‘q." head={[['Sana'],['Brigada'],['Material'],['Miqdor',1],['Ish turi'],['Blok / qavat'],['Izoh']]}>{entries.slice(0,300).map(e=><tr key={e.id}><td>{date(e.time)}</td><td>{n.person(e.brigadierId)}</td><td>{n.item(e.itemId)}<small>{n.project(e.projectId)}</small></td><td className="num">{amount(e.quantity)} {n.unit(e.itemId)}</td><td>{e.workTypeId?ui(n.work(e.workTypeId)):<span className="muted">{ui('Ko‘rsatilmagan')}</span>}{canFile&&<button className="text-btn" onClick={()=>{setError('');setFiling(e)}}>{ui(e.workTypeId?'O‘zgartirish':'Biriktirish')}</button>}</td><td>{[e.block,e.floor].filter(Boolean).join(' · ')||'—'}</td><td>{e.note}</td></tr>)}</Table>}
  {tab==='norms'&&manager&&<Norms data={data} projectId={projectId} mutate={mutate}/>}
  {filing&&<Dialog title="Sarfni ish turiga biriktirish" busy={busy} onClose={()=>setFiling(null)}><p>{n.item(filing.itemId)} · {amount(filing.quantity)} {n.unit(filing.itemId)}</p><form onSubmit={file}><fieldset disabled={busy}><PlaceFields workTypes={data.work_types} project={data.projects.find(p=>p.id===filing.projectId)} values={filing}/><ErrorBox error={error}/><button className="btn primary">{ui('Saqlash')}</button></fieldset></form></Dialog>}
 </>;
}

// Norms (estimate) per object and work type: one by one or from an Excel file.
export function Norms({data,projectId,mutate}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[preview,setPreview]=useState(null),[editing,setEditing]=useState(null),[notice,setNotice]=useState('');
 const input=useRef(null),n=names(data),project=data.projects.find(p=>p.id===projectId);
 const norms=data.norms.filter(x=>x.project_id===projectId).sort((a,b)=>n.work(a.work_type_id).localeCompare(n.work(b.work_type_id))||n.item(a.item_id).localeCompare(n.item(b.item_id)));
 const items=data.items.filter(i=>i.project_id===projectId&&!i.archived);
 const run=async(fn,done)=>{setBusy(true);setError('');setNotice('');try{await fn();done?.()}catch(e){setError(materialError(e))}finally{setBusy(false)}};
 const importRows=rows=>mutate(['import_norms',{p_project:projectId,p_rows:rows.map(r=>({work_type:r.work_type,material:r.material,unit:r.unit,quantity:r.quantity}))}]);
 const rowOf=(x,quantity)=>({work_type:n.work(x.work_type_id),material:n.item(x.item_id),unit:n.unit(x.item_id),quantity});
 const excel=fn=>run(async()=>fn(await import('./lib/consumptionXlsx.js')));
 const choose=e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;setPreview(null);excel(async x=>{const parsed=await x.readNormFile(file);if(parsed.error&&!parsed.rows.length)throw new Error(parsed.error);setPreview({error:parsed.error,rows:previewNorms(parsed.rows,{items:data.items,workTypes:data.work_types,norms:data.norms,projectId})})})};
 const add=e=>{e.preventDefault();const form=e.currentTarget,f=new FormData(form);run(()=>importRows([{work_type:f.get('work').trim(),material:f.get('material').trim(),unit:f.get('unit').trim(),quantity:Number(f.get('quantity'))}]),()=>{form.reset();setNotice('Norma saqlandi.')})};
 if(!project)return <p className="notice">{ui('Norma kiritish uchun yuqoridan bitta obyektni tanlang.')}</p>;
 const bad=preview?.rows.filter(r=>r.error).length||0;
 return <><section className="panel norm-panel"><div className="section-heading"><div><h3>{ui('Excel orqali yuklash')}</h3><p className="muted">{ui('Shablonni yuklab oling, smetani to‘ldiring va qayta yuklang. Saqlashdan oldin ko‘rib chiqasiz.')}</p></div>
   <div className="button-row"><button className="btn" disabled={busy} onClick={()=>excel(x=>x.downloadNormTemplate(data,projectId))}><Download size={15}/>{ui('Shablon (Excel)')}</button><button className="btn primary" disabled={busy} onClick={()=>input.current?.click()}><Upload size={15}/>{ui('Excel yuklash')}</button><input ref={input} type="file" accept=".xlsx" hidden onChange={choose}/></div></div>
   <h3>{ui('Bitta norma qo‘shish')}</h3><form onSubmit={add}><fieldset disabled={busy}><div className="form-grid">
    <label>{ui('Ish turi')}<input name="work" list="norm-works" required maxLength={80}/></label>
    <label>{ui('Material')}<input name="material" list="norm-materials" required maxLength={120} onChange={e=>{const found=items.find(i=>i.name===e.target.value);if(found)e.target.form.elements.unit.value=found.unit}}/></label>
    <label>{ui('O‘lchov birligi')}<input name="unit" required maxLength={30}/></label>
    <label>{ui('Reja miqdori')}<input name="quantity" type="number" required min="0.001" step="0.001"/></label></div>
    <datalist id="norm-works">{data.work_types.filter(w=>!w.archived).map(w=><option key={w.id} value={w.name}/>)}</datalist><datalist id="norm-materials">{[...new Set(items.map(i=>i.name))].map(v=><option key={v} value={v}/>)}</datalist>
    <button className="btn primary"><Plus size={15}/>{ui('Normani saqlash')}</button></fieldset></form>
   {notice&&<p className="cloud-success" role="status">{ui(notice)}</p>}<ErrorBox error={!preview&&!editing?error:''}/></section>
  <Table count={norms.length} empty="Bu obyekt uchun norma hali kiritilmagan." head={[['Ish turi'],['Material'],['Reja',1],['Amallar']]}>{norms.map(x=><tr key={x.id}><td>{ui(n.work(x.work_type_id))}</td><td>{n.item(x.item_id)}</td><td className="num">{amount(Math.round(Number(x.planned)*1000))} {n.unit(x.item_id)}</td><td><div className="button-row"><button className="btn" disabled={busy} onClick={()=>{setError('');setEditing(x)}}>{ui('O‘zgartirish')}</button><button className="btn danger-button" disabled={busy} onClick={()=>{if(window.confirm(ui('Norma o‘chirilsinmi?')))run(()=>importRows([rowOf(x,0)]))}}>{ui('O‘chirish')}</button></div></td></tr>)}</Table>
  {data.changes?.some(c=>c.project_id===projectId)&&<details className="panel norm-history"><summary>{ui('Norma o‘zgarishlari tarixi')}</summary><div className="site-table"><table><thead><tr><th>{ui('Sana')}</th><th>{ui('Kim')}</th><th>{ui('Ish turi')}</th><th>{ui('Material')}</th><th className="num">{ui('Oldingi')}</th><th className="num">{ui('Yangi')}</th></tr></thead><tbody>{data.changes.filter(c=>c.project_id===projectId).map((c,i)=><tr key={i}><td>{date(c.created_at)}</td><td>{c.changed_by}</td><td>{ui(n.work(c.work_type_id))}</td><td>{n.item(c.item_id)}</td><td className="num">{c.previous===null?'—':amount(Math.round(Number(c.previous)*1000))}</td><td className="num">{amount(Math.round(Number(c.planned)*1000))}</td></tr>)}</tbody></table></div></details>}
  {editing&&<Dialog title="Normani o‘zgartirish" busy={busy} onClose={()=>setEditing(null)}><p>{ui(n.work(editing.work_type_id))} · {n.item(editing.item_id)}</p><form onSubmit={e=>{e.preventDefault();const quantity=Number(new FormData(e.currentTarget).get('quantity'));run(()=>importRows([rowOf(editing,quantity)]),()=>setEditing(null))}}><fieldset disabled={busy}><label>{ui('Reja miqdori')} ({n.unit(editing.item_id)})<input name="quantity" type="number" required min="0.001" step="0.001" defaultValue={Number(editing.planned)}/></label><ErrorBox error={error}/><button className="btn primary">{ui('Saqlash')}</button></fieldset></form></Dialog>}
  {preview&&<Dialog title="Excel’dan yuklanadigan normalar" busy={busy} onClose={()=>setPreview(null)}><p>{project.name} · {preview.rows.length} {ui('qator')}{bad>0&&<strong className="red-text"> · {bad} {ui('xato')}</strong>}</p><ErrorBox error={preview.error||error}/>
   <div className="site-table norm-preview"><table><thead><tr><th>{ui('Qator')}</th><th>{ui('Ish turi')}</th><th>{ui('Material')}</th><th className="num">{ui('Reja')}</th><th>{ui('Izoh')}</th></tr></thead><tbody>{preview.rows.map(r=><tr key={r.line}><td>{r.line}</td><td>{r.work_type}</td><td>{r.material}</td><td className="num">{r.quantity??'—'} {r.unit}</td><td>{r.error?<span className="red-text">{ui(r.error)}</span>:<>{r.quantity===0?ui('O‘chiriladi'):r.previous!==null?`${ui('Oldingi')}: ${r.previous}`:ui('Yangi norma')}{r.newWork&&<small>{ui('Yangi ish turi')}</small>}{r.newMaterial&&<small className={r.otherUnit?'red-text':''}>{r.otherUnit?`${ui('Diqqat: omborda birligi boshqa')} (${r.otherUnit})`:ui('Yangi material yaratiladi')}</small>}</>}</td></tr>)}</tbody></table></div>
   <button className="btn primary" disabled={busy||bad>0||!!preview.error} onClick={()=>run(()=>importRows(preview.rows),()=>{setPreview(null);setNotice('Normalar yuklandi.')})}>{ui(busy?'Saqlanmoqda...':'Tasdiqlab yuklash')}</button></Dialog>}
 </>;
}

export function Consumption(){
 const {me,queryRpc,rpc,materialsReady}=useCloud();
 const [data,setData]=useState(null),[projectId,setProjectId]=useState(''),[error,setError]=useState(''),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false);
 const load=useCallback(async()=>{setLoading(true);try{const {data,error}=await queryRpc('consumption_data',{p_project:null});if(error)throw error;setData(data);setProjectId(id=>id||(data.projects.length===1?data.projects[0].id:''));setError('')}catch(e){setError(materialError(e))}finally{setLoading(false)}},[queryRpc]);
 useEffect(()=>{load()},[me.id]);// eslint-disable-line react-hooks/exhaustive-deps
 const mutate=async([name,args])=>{await rpc(name,args);await load()};
 const download=async()=>{setBusy(true);setError('');try{const {downloadConsumption}=await import('./lib/consumptionXlsx.js');await downloadConsumption(data,{projectId})}catch{setError('Excel hisobotini tayyorlab bo‘lmadi. Qayta urinib ko‘ring.')}finally{setBusy(false)}};
 return <section className="consumption"><div className="section-heading"><div><h2><Gauge size={22}/>{ui('Material nazorati')}</h2><p>{ui('Rejadagi va haqiqiy sarf, ish turi, brigada va qavat bo‘yicha tahlil.')}</p></div><div className="button-row"><button className="btn" disabled={loading} onClick={load}><RefreshCw size={15}/>{ui('Yangilash')}</button><button className="btn primary" disabled={!data||busy} onClick={download}><Download size={15}/>{ui(busy?'Tayyorlanmoqda...':'Excel yuklab olish')}</button></div></div>
  {!materialsReady&&<p className="notice">{ui(MATERIAL_MIGRATION)}</p>}<ErrorBox error={error}/>{loading&&!data&&<p className="muted">{ui('Ma’lumotlar yuklanmoqda...')}</p>}
  {data&&<ConsumptionView data={data} me={me} projectId={projectId} setProjectId={setProjectId} mutate={mutate}/>}</section>;
}
