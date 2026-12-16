import React,{useRef,useState} from 'react';
import {Blocks,Download,Plus} from 'lucide-react';
import {useCloud,todayCloud} from './CloudProvider';
import {ui,getLocale} from './i18n/index.js';
import {staffRole} from './lib/staffRoles';
import {projectBlocks} from './lib/blocks.js';
import {concreteReport,PARTS,GRADES} from './lib/concrete.js';
import {floors} from './UsageFields.jsx';
import {Dialog,ErrorBox} from './SiteOperations';
const m3=v=>new Intl.NumberFormat(getLocale(),{maximumFractionDigits:3}).format(v/1000);
const som=v=>v===null?'—':new Intl.NumberFormat(getLocale(),{maximumFractionDigits:2}).format(v/100)+' '+ui('so‘m');
export const CONCRETE_MIGRATION='Beton nazorati uchun 202612160002_concrete_control.sql migratsiyasini bajaring.';
function Table({title,head,numeric=[],children,count,className}){return <><h3>{ui(title)}</h3><div className={`panel site-table ${className||''}`}><table><thead><tr>{head.map((h,i)=><th key={h} className={numeric.includes(i)?'num':''}>{ui(h)}</th>)}</tr></thead><tbody>{children}</tbody></table>{!count&&<p className="empty">{ui('Bu davrda beton yozuvlari yo‘q.')}</p>}</div></>}
// Foreman records pours of the own object, the accountant adds prices, director and supervisor read.
export function Concrete(){
 const {me,projects=[],directory=[],concretePours=[],concreteCosts=[],concreteReady,rpc}=useCloud();
 const role=staffRole(me),foreman=role==='foreman',accountant=role==='accountant',money=['director','admin','supervisor','accountant'].includes(role);
 const [month,setMonth]=useState(todayCloud().slice(0,7)),[allTime,setAllTime]=useState(false),[projectId,setProjectId]=useState('');
 const [adding,setAdding]=useState(false),[pricing,setPricing]=useState(null),[cancelling,setCancelling]=useState(''),[busy,setBusy]=useState(''),[error,setError]=useState('');
 const operationId=useRef(null);
 const sites=foreman?projects.filter(p=>p.id===me.project_id):projects,site=foreman?me.project_id:projectId,own=projects.find(p=>p.id===me.project_id);
 const report=concreteReport({pours:concretePours,costs:concreteCosts,projects,month:allTime?'':month,projectId:site||''});
 const many=!site&&sites.length>1;
 const run=async(kind,work)=>{setBusy(kind);setError('');try{await work();return true}catch(e){setError(e.code==='PGRST202'?CONCRETE_MIGRATION:e.message);return false}finally{setBusy('')}};
 const download=kind=>run(kind,async()=>{try{const files=await import('./lib/concreteFiles.js');await (kind==='pdf'?files.downloadConcretePdf(report,money):files.downloadConcreteXlsx(report,money))}catch{throw new Error('Faylni tayyorlab bo‘lmadi. Qayta urinib ko‘ring.')}});
 const open=()=>{operationId.current=crypto.randomUUID();setError('');setAdding(true)};
 const add=async e=>{e.preventDefault();const f=new FormData(e.currentTarget);
  if(await run('add',()=>rpc('add_concrete',{p_id:operationId.current,p_date:f.get('date'),p_block:f.get('block'),p_floor:f.get('floor'),p_part:f.get('part'),p_volume:Number(f.get('volume')),p_grade:f.get('grade'),p_brigadier:f.get('brigadier')||null,p_supplier:f.get('supplier'),p_truck:f.get('truck'),p_note:f.get('note')}))){setAdding(false);setMonth(String(f.get('date')).slice(0,7))}};
 const price=async total=>{if(await run('price',()=>rpc('set_concrete_price',{p_pour:pricing.id,p_total:total})))setPricing(null)};
 const cancel=async id=>{if(await run('cancel',()=>rpc('cancel_concrete',{p_id:id})))setCancelling('')};
 const sum=row=><td className="num">{som(row.total)}{row.unpriced>0&&<small>{row.unpriced} {ui('ta narxsiz')}</small>}</td>;
 const suppliers=[...new Set(concretePours.map(p=>p.supplier).filter(Boolean))].sort();
 return <section className="consumption concrete"><div className="section-heading"><div><h2><Blocks size={22}/>{ui('Beton nazorati')}</h2><p>{ui('Binoning qaysi qismiga qachon qancha beton quyilgani.')}</p></div>{foreman&&<button className="btn primary" disabled={concreteReady===false||!me.project_id} onClick={open}><Plus size={16}/>{ui('Beton kiritish')}</button>}</div>
  {concreteReady===false&&<p className="notice">{ui(CONCRETE_MIGRATION)}</p>}{!adding&&!pricing&&<ErrorBox error={error}/>}
  <div className="filter-row">
   <label>{ui('Oy')}<input type="month" value={month} disabled={allTime} onChange={e=>setMonth(e.target.value||todayCloud().slice(0,7))}/></label>
   <label className="checkbox-label"><input type="checkbox" checked={allTime} onChange={e=>setAllTime(e.target.checked)}/>{ui('Butun davr')}</label>
   {!foreman&&sites.length>1&&<label>{ui('Obyekt')}<select className="select" value={projectId} onChange={e=>setProjectId(e.target.value)}><option value="">{ui('Barcha obyektlar')}</option>{sites.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
   <div className="button-row"><button className="btn" disabled={!!busy||!report.entries.length} onClick={()=>download('xlsx')}><Download size={15}/>{ui(busy==='xlsx'?'Tayyorlanmoqda...':'Excel yuklab olish')}</button><button className="btn" disabled={!!busy||!report.entries.length} onClick={()=>download('pdf')}><Download size={15}/>{ui(busy==='pdf'?'Tayyorlanmoqda...':'PDF yuklab olish')}</button></div></div>
  <div className="panel concrete-total"><div><span className="muted">{ui('Jami quyilgan')}</span><strong>{m3(report.volume)} m³</strong></div><div><span className="muted">{ui('Quyishlar soni')}</span><strong>{report.entries.length}</strong></div>{money&&<div><span className="muted">{ui('Jami summa')}</span><strong>{som(report.total)}</strong>{report.unpriced>0&&<small className="red-text">{report.unpriced} {ui('ta yozuvda narx kiritilmagan')}</small>}</div>}</div>
  <Table title="Bino qismlari bo‘yicha" className="concrete-parts" count={report.parts.length} head={[...(many?['Obyekt']:[]),'Blok','Qavat','Qismi','Quyishlar soni','Hajm, m³',...(money?['Summa']:[])]} numeric={many?[4,5,6]:[3,4,5]}>{report.parts.map(p=><tr key={p.key}>{many&&<td>{p.project}</td>}<td>{p.block}</td><td>{p.floor||'—'}</td><td>{ui(p.part)}</td><td className="num">{p.count}</td><td className="num"><strong>{m3(p.volume)}</strong></td>{money&&sum(p)}</tr>)}</Table>
  <Table title="Marka bo‘yicha" count={report.grades.length} head={['Marka','Zavod','Quyishlar soni','Hajm, m³',...(money?['Summa']:[])]} numeric={[2,3,4]}>{report.grades.map(g=><tr key={g.key}><td>{g.grade||'—'}</td><td>{g.supplier||'—'}</td><td className="num">{g.count}</td><td className="num">{m3(g.volume)}</td>{money&&sum(g)}</tr>)}</Table>
  <Table title="Barcha yozuvlar" className="concrete-entries" count={report.entries.length} head={['Sana',...(many?['Obyekt']:[]),'Binoning qismi','Marka','Hajm, m³','Brigadir','Zavod va mashina','Izoh',...(money?['Summa']:[]),...(foreman||accountant?['Amal']:[])]}>{report.entries.map(e=><tr key={e.id}><td>{e.date}</td>{many&&<td>{e.project}</td>}<td>{[e.block,e.floor,ui(e.part)].filter(Boolean).join(' · ')}<small>{e.author}</small></td><td>{e.grade||'—'}</td><td>{m3(e.volume)}</td><td>{e.brigadier||'—'}</td><td>{[e.supplier,e.truck].filter(Boolean).join(' · ')||'—'}</td><td>{e.note}</td>{money&&<td>{som(e.total)}</td>}
   {accountant&&<td><button className="btn" onClick={()=>{setError('');setPricing(e)}}>{ui(e.total===null?'Narx kiritish':'Narxni o‘zgartirish')}</button></td>}
   {foreman&&<td>{cancelling===e.id?<div className="button-row"><button className="btn danger-button" disabled={!!busy} onClick={()=>cancel(e.id)}>{ui('Ha, bekor qilinsin')}</button><button className="btn" onClick={()=>setCancelling('')}>{ui('Yo‘q')}</button></div>:<button className="btn" onClick={()=>{setError('');setCancelling(e.id)}}>{ui('Bekor qilish')}</button>}</td>}</tr>)}</Table>
  {adding&&<Dialog title="Beton kiritish" busy={!!busy} onClose={()=>setAdding(false)}><form onSubmit={add}><fieldset disabled={!!busy}>
   <label>{ui('Sana')}<input type="date" name="date" required defaultValue={todayCloud()} max={todayCloud()}/></label>
   <div className="form-grid"><label>{ui('Blok')}<select name="block" required defaultValue={projectBlocks(own).length===1?projectBlocks(own)[0]:''}><option value="" disabled>{ui('Blokni tanlang')}</option>{projectBlocks(own).map(b=><option key={b} value={b}>{b}</option>)}</select></label><label>{ui('Qavat')}<input name="floor" list="concrete-floors" maxLength={40}/></label></div>
   <div className="form-grid"><label>{ui('Binoning qismi')}<input name="part" list="concrete-parts" required maxLength={80}/></label><label>{ui('Hajm, m³')}<input name="volume" type="number" required min="0.001" max="100000" step="0.001"/></label></div>
   <div className="form-grid"><label>{ui('Marka')}<input name="grade" list="concrete-grades" maxLength={20}/></label><label>{ui('Brigadir')}<select name="brigadier" defaultValue=""><option value="">{ui('Ko‘rsatilmagan')}</option>{directory.filter(p=>staffRole(p)==='brigadier'&&p.project_id===me.project_id).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label></div>
   <div className="form-grid"><label>{ui('Zavod')}<input name="supplier" list="concrete-suppliers" maxLength={160}/></label><label>{ui('Mashina raqami')}<input name="truck" maxLength={120}/></label></div>
   <label>{ui('Izoh (ixtiyoriy)')}<textarea name="note" maxLength={1000} rows={2}/></label>
   <datalist id="concrete-floors">{floors(own?.floor_count).map(v=><option key={v} value={v}/>)}</datalist><datalist id="concrete-parts">{PARTS.map(v=><option key={v} value={v}>{ui(v)}</option>)}</datalist><datalist id="concrete-grades">{GRADES.map(v=><option key={v} value={v}/>)}</datalist><datalist id="concrete-suppliers">{suppliers.map(v=><option key={v} value={v}/>)}</datalist>
   <ErrorBox error={error}/><button className="btn primary">{ui(busy?'Saqlanmoqda...':'Saqlash')}</button></fieldset></form></Dialog>}
  {pricing&&<Dialog title="Beton narxi" busy={!!busy} onClose={()=>setPricing(null)}><p>{pricing.date} · {[pricing.block,pricing.floor,ui(pricing.part)].filter(Boolean).join(' · ')} · {m3(pricing.volume)} m³</p><form onSubmit={e=>{e.preventDefault();price(Number(new FormData(e.currentTarget).get('total')))}}><fieldset disabled={!!busy}>
   <label>{ui('Umumiy summa (so‘m)')}<input name="total" type="number" required min="0.01" step="0.01" defaultValue={pricing.total===null?'':pricing.total/100}/></label><ErrorBox error={error}/>
   <div className="button-row"><button className="btn primary">{ui(busy?'Saqlanmoqda...':'Saqlash')}</button>{pricing.total!==null&&<button type="button" className="btn" onClick={()=>price(null)}>{ui('Narxni olib tashlash')}</button>}</div></fieldset></form></Dialog>}</section>;
}
