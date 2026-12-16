import React,{useCallback,useEffect,useState} from 'react';
import {PackageCheck,RefreshCw} from 'lucide-react';
import {useCloud,todayCloud} from './CloudProvider';
import {ui,getLocale} from './i18n/index.js';
import {usageEntries,inPeriod,names} from './lib/consumption.js';
import {brigadeMaterials} from './lib/materialBalances.js';
import {materialError} from './lib/materialError.js';
import {ErrorBox} from './SiteOperations';
const amount=v=>new Intl.NumberFormat(getLocale(),{maximumFractionDigits:3}).format(v/1000);
const date=v=>new Date(v).toLocaleDateString(getLocale(),{timeZone:'Asia/Tashkent'});
// Read only: what each brigadier took, used and still holds. Director, supervisor, accountant and the foreman of the object.
export function BrigadeMaterialsView({data,initialBrigadier=''}){
 const [projectId,setProjectId]=useState(''),[brigadierId,setBrigadierId]=useState(initialBrigadier),[month,setMonth]=useState(todayCloud().slice(0,7)),[allTime,setAllTime]=useState(true);
 const n=names(data),period=allTime?'':month,site=data.projects.length===1?data.projects[0].id:projectId;
 const moves=data.movements.filter(m=>!site||m.project_id===site);
 const order=(a,b)=>n.person(a.brigadierId).localeCompare(n.person(b.brigadierId))||n.item(a.itemId).localeCompare(n.item(b.itemId));
 const brigadiers=[...new Set(moves.filter(m=>m.brigadier_id).map(m=>m.brigadier_id))].sort((a,b)=>n.person(a).localeCompare(n.person(b)));
 const selected=brigadiers.includes(brigadierId)?brigadierId:'';
 const rows=brigadeMaterials(moves,{brigadierId:selected,month:period}).sort(order);
 const entries=selected?inPeriod(usageEntries(moves).filter(e=>e.brigadierId===selected),period):[];
 const several=!site&&data.projects.length>1;
 return <><div className="filter-row">
   {data.projects.length>1&&<label>{ui('Obyekt')}<select className="select" value={projectId} onChange={e=>setProjectId(e.target.value)}><option value="">{ui('Barcha obyektlar')}</option>{data.projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
   <label>{ui('Brigadir')}<select className="select" value={selected} onChange={e=>setBrigadierId(e.target.value)}><option value="">{ui('Barcha brigadirlar')}</option>{brigadiers.map(id=><option key={id} value={id}>{n.person(id)}</option>)}</select></label>
   <label>{ui('Oy')}<input type="month" value={month} disabled={allTime} onChange={e=>setMonth(e.target.value||todayCloud().slice(0,7))}/></label>
   <label className="checkbox-label"><input type="checkbox" checked={allTime} onChange={e=>setAllTime(e.target.checked)}/>{ui('Butun davr')}</label></div>
  <p className="muted">{ui(period?'Olgan, qaytargan va ishlatgan — tanlangan oy ichida. Qoldiq — shu oy oxiridagi holat.':'Qoldiq = olgan − qaytargan − ishlatgan.')}</p>
  <div className="panel site-table brigade-summary"><table><thead><tr><th>{ui('Brigadir')}</th>{several&&<th>{ui('Obyekt')}</th>}<th>{ui('Material')}</th><th className="num">{ui('Olgan')}</th><th className="num">{ui('Qaytargan')}</th><th className="num">{ui('Ishlatgan')}</th><th className="num">{ui('Qoldiq')}</th></tr></thead>
   <tbody>{rows.map(r=><tr key={r.key}><td><button type="button" className="link-button" onClick={()=>setBrigadierId(r.brigadierId)}>{n.person(r.brigadierId)}</button></td>{several&&<td>{n.project(r.projectId)}</td>}<td>{n.item(r.itemId)}<small>{n.unit(r.itemId)}</small></td><td className="num">{amount(r.issued)}</td><td className="num">{amount(r.returned)}</td><td className="num"><strong>{amount(r.used)}</strong></td><td className="num">{amount(r.left)}</td></tr>)}</tbody></table>
   {!rows.length&&<p className="empty">{ui('Bu davrda brigadalarda material harakati yo‘q.')}</p>}</div>
  {!selected?rows.length>0&&<p className="muted">{ui('Ishlatilgan materiallar ro‘yxatini ko‘rish uchun brigadirni tanlang.')}</p>
  :<><h3>{n.person(selected)} · {ui('ishlatgan materiallari')}</h3><div className="panel site-table brigade-entries"><table><thead><tr><th>{ui('Sana')}</th>{several&&<th>{ui('Obyekt')}</th>}<th>{ui('Material')}</th><th className="num">{ui('Miqdor')}</th><th>{ui('Ish turi')}</th><th>{ui('Blok / qavat')}</th><th>{ui('Izoh')}</th></tr></thead>
   <tbody>{entries.slice(0,300).map(e=><tr key={e.id}><td>{date(e.time)}</td>{several&&<td>{n.project(e.projectId)}</td>}<td>{n.item(e.itemId)}</td><td className="num">{amount(e.quantity)} {n.unit(e.itemId)}</td><td>{e.workTypeId?ui(n.work(e.workTypeId)):ui('Ko‘rsatilmagan')}</td><td>{[e.block,e.floor].filter(Boolean).join(' · ')||'—'}</td><td>{e.note}</td></tr>)}</tbody></table>
   {!entries.length&&<p className="empty">{ui('Bu davrda sarf yozuvlari yo‘q.')}</p>}{entries.length>300&&<p className="muted">{ui('Oxirgi 300 ta yozuv ko‘rsatilgan.')}</p>}</div></>}</>;
}
export function BrigadeMaterials(){
 const {me,queryRpc,materialsReady}=useCloud();
 const [data,setData]=useState(null),[error,setError]=useState(''),[loading,setLoading]=useState(false);
 const load=useCallback(async()=>{setLoading(true);try{const {data,error}=await queryRpc('consumption_data',{p_project:null});if(error)throw error;setData(data);setError('')}catch(e){setError(materialError(e))}finally{setLoading(false)}},[queryRpc]);
 useEffect(()=>{load()},[me.id]);// eslint-disable-line react-hooks/exhaustive-deps
 return <section className="consumption"><div className="section-heading"><div><h2><PackageCheck size={22}/>{ui('Brigada materiallari')}</h2><p>{ui('Har brigadir olgan, ishlatgan va qo‘lida qolgan material.')}</p></div><button className="btn" disabled={loading} onClick={load}><RefreshCw size={15}/>{ui('Yangilash')}</button></div>
  {materialsReady===false&&<p className="notice">{ui('Material bo‘limlari uchun 202612020001_material_control.sql migratsiyasini bajaring.')}</p>}<ErrorBox error={error}/>{loading&&!data&&<p className="muted">{ui('Ma’lumotlar yuklanmoqda...')}</p>}
  {data&&<BrigadeMaterialsView data={data}/>}</section>;
}
