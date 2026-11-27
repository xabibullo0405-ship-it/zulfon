import React,{useCallback,useEffect,useMemo,useState} from 'react';
import {Wallet,Download,RefreshCw} from 'lucide-react';
import {useCloud,todayCloud} from './CloudProvider';
import {ui,getLocale} from './i18n/index.js';
import {buildFinanceReport} from './lib/financeReport.js';
import {ErrorBox} from './SiteOperations';
const MONTHS=['Yanvar','Fevral','Mart','Aprel','May','Iyun','Iyul','Avgust','Sentabr','Oktabr','Noyabr','Dekabr'];
const nf=(d=0)=>new Intl.NumberFormat(getLocale(),{maximumFractionDigits:d});
const som=v=>nf(0).format(v/100),amount=v=>nf(3).format(v/1000);
function Card({label,value,tone,foot}){return <section className={`stat-card finance-card ${tone||''}`}><div className="stat-top"><span>{ui(label)}</span></div><div className="stat-value">{value}<span>{ui('so‘m')}</span></div>{foot&&<div className="stat-foot"><span>{ui(foot)}</span></div>}</section>}
function Table({cols,rows,empty='Ma’lumot yo‘q'}){
 return <div className="site-table"><table><thead><tr>{cols.map(c=><th key={c[0]} className={c[2]?'num':''}>{ui(c[0])}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{cols.map(c=><td key={c[0]} className={c[2]?'num':''}>{c[1](r)}</td>)}</tr>)}</tbody></table>{!rows.length&&<p className="empty">{ui(empty)}</p>}</div>;
}
export function FinanceReport(){
 const {queryRpc}=useCloud();
 const now=todayCloud(),[year,setYear]=useState(Number(now.slice(0,4))),[month,setMonth]=useState(Number(now.slice(5,7)));
 const [project,setProject]=useState(''),[tab,setTab]=useState('materials'),[data,setData]=useState(null),[error,setError]=useState(''),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false);
 const load=useCallback(async()=>{setLoading(true);setError('');
  try{const {data,error}=await queryRpc('finance_data',{p_project:null});if(error)throw error;setData(data)}
  catch(e){setError(e.code==='PGRST202'||e.message==='Operation not allowed'?'Moliya bo‘limi uchun 202611100001_dashboard_documents_finance.sql migratsiyasini bajaring.':e.message||'Ma’lumotlarni yuklab bo‘lmadi.')}
  finally{setLoading(false)}},[queryRpc]);
 useEffect(()=>{load()},[]);// eslint-disable-line react-hooks/exhaustive-deps
 const report=useMemo(()=>data?buildFinanceReport({data,year,month,projectId:project}):null,[data,year,month,project]);
 const years=[0,1,2].map(i=>Number(now.slice(0,4))-i);
 const download=async()=>{setBusy(true);setError('');try{const {downloadFinanceWorkbook}=await import('./lib/financeXlsx.js');await downloadFinanceWorkbook(report)}catch{setError('Excel hisobotini tayyorlab bo‘lmadi. Qayta urinib ko‘ring.')}finally{setBusy(false)}};
 const s=report?.summary;
 const tabs=[['materials','Material bo‘yicha'],['receipts','Kirimlar'],['brigade','Brigadalar sarfi'],['payroll','Oyliklar'],['floors','Qavat haqi'],['cashbook','Kirim va chiqim'],['sales','Sotuvlar']];
 return <>
  <div className="section-heading"><div><h2><Wallet size={22}/>{ui('Moliyaviy hisobot')}</h2><p>{ui('Oylik daromad, material va oylik xarajatlari, qarzdorlik. Excel’ga yuklab oling.')}</p></div>
   <div className="button-row"><button className="btn" disabled={loading} onClick={load}><RefreshCw size={15}/>{ui('Yangilash')}</button><button className="btn primary" disabled={!report||busy} onClick={download}><Download size={15}/>{ui(busy?'Tayyorlanmoqda...':'Excel yuklab olish')}</button></div></div>
  <div className="filter-row">
   <label>{ui('Oy')}<select value={month} onChange={e=>setMonth(Number(e.target.value))}>{MONTHS.map((n,i)=><option key={n} value={i+1}>{ui(n)}</option>)}</select></label>
   <label>{ui('Yil')}<select value={year} onChange={e=>setYear(Number(e.target.value))}>{years.map(y=><option key={y}>{y}</option>)}</select></label>
   <label>{ui('Obyekt')}<select value={project} onChange={e=>setProject(e.target.value)}><option value="">{ui('Barcha obyektlar')}</option>{(data?.projects||[]).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label></div>
  <ErrorBox error={error}/>{loading&&!data&&<p className="muted">{ui('Ma’lumotlar yuklanmoqda...')}</p>}
  {report&&<>
   <div className="stats-grid">
    <Card label="Sotuv (shu oy)" value={som(s.salesTotal)} foot="Shartnoma summasi"/>
    <Card label="Jami xarajat" value={som(s.expenses)} foot="Materiallar + oyliklar"/>
    <Card label="Hisoblangan natija" value={som(s.accrualResult)} tone={s.accrualResult<0?'negative':'positive'} foot="Sotuv − xarajat"/>
    <Card label="Kassa natijasi" value={som(s.cashResult)} tone={s.cashResult<0?'negative':'positive'} foot="Tushgan − to‘langan"/></div>
   <div className="stats-grid">
    <Card label="Mijozlar qarzi (jami)" value={som(s.receivables)}/><Card label="Yetkazib beruvchilarga qarz" value={som(s.supplierDebt)}/>
    <Card label="Oyliklar bo‘yicha qarz" value={som(s.payrollDebt)}/><Card label="Materiallar xarajati" value={som(s.materialsCost)}/></div>
   <div className="stats-grid"><Card label="Brigadir qavat haqi (shu oy)" value={som(s.floorAccrued)} foot="Tugatilgan qavatlar"/><Card label="Brigadirlarga qarz (jami)" value={som(s.floorDebt)}/><Card label="Kirim/chiqim kitobi: farq" value={som(s.bookNet)} tone={s.bookNet<0?'negative':'positive'} foot="Hisobchi kiritgan, hisobga qo‘shilmaydi"/></div>
   {s.uncostedReceipts>0&&<p className="notice">{s.uncostedReceipts} {ui('ta kirimning narxi kiritilmagan. Hisobchi narxni kiritgach, xarajat to‘liq hisoblanadi.')}</p>}
   <div className="tabs finance-tabs">{tabs.map(([id,label])=><button key={id} className={tab===id?'active':''} onClick={()=>setTab(id)}>{ui(label)}</button>)}</div>
   {tab==='materials'&&<Table rows={report.materials} cols={[['Obyekt',r=>r.project],['Material',r=>r.material],['O‘lchov',r=>r.unit],['Kirim',r=>amount(r.received),1],['Kirim summasi',r=>som(r.cost),1],['O‘rtacha narx',r=>r.avgPrice?som(r.avgPrice):'—',1],['Brigadalarga berildi',r=>amount(r.issued),1],['Sarflandi',r=>amount(r.used),1],['Ombor qoldig‘i',r=>amount(r.warehouseEnd),1],['Brigadadagi qoldiq',r=>amount(r.brigadeEnd),1]]}/>}
   {tab==='receipts'&&<Table rows={report.receipts} cols={[['Sana',r=>new Date(r.time).toLocaleDateString(getLocale(),{timeZone:'Asia/Tashkent'})],['Obyekt',r=>r.project],['Material',r=>r.material],['Miqdor',r=>amount(r.quantity)+' '+r.unit,1],['Summa',r=>r.hasCost?som(r.total):ui('Narx kiritilmagan'),1],['To‘langan',r=>som(r.paid),1],['Qarz',r=>som(r.debt),1],['Yetkazib beruvchi',r=>r.supplier||'—']]}/>}
   {tab==='brigade'&&<Table rows={report.brigade.summary} cols={[['Brigadir',r=>r.brigadier],['Material',r=>r.material],['O‘lchov',r=>r.unit],['Oy boshiga qoldiq',r=>amount(r.opening),1],['Olingan',r=>amount(r.received),1],['Qaytarilgan',r=>amount(r.returned),1],['Ishlatilgan',r=>amount(r.used),1],['Oy oxiriga qoldiq',r=>amount(r.closing),1]]}/>}
   {tab==='payroll'&&<Table rows={report.payroll} cols={[['Xodim',r=>r.employee],['Lavozim',r=>ui(r.position)],['Obyekt',r=>r.project],['Hisoblangan',r=>som(r.amount),1],['To‘langan',r=>som(r.paid),1],['Qarz',r=>som(r.debt),1]]}/>}
   {tab==='floors'&&<Table rows={report.floors} cols={[['Sana',r=>r.date],['Brigadir',r=>r.brigadier],['Obyekt',r=>r.project],['Blok / qavat',r=>r.floor],['Summa',r=>som(r.amount),1],['To‘langan',r=>som(r.paid),1],['Qarz',r=>som(r.debt),1]]}/>}
   {tab==='cashbook'&&<Table rows={report.cash} cols={[['Sana',r=>r.date],['Turi',r=>ui(r.kind==='income'?'Kirim':'Chiqim')],['Turkum',r=>r.category],['Kimdan / kimga',r=>r.counterparty||'—'],['Obyekt',r=>r.project||'—'],['Summa',r=>som(r.amount),1]]}/>}
   {tab==='sales'&&<Table rows={report.sales} cols={[['Sana',r=>r.date],['Obyekt',r=>r.project],['Xonadon',r=>r.unit],['Xaridor',r=>r.buyer],['Narx',r=>som(r.price),1],['To‘langan',r=>som(r.paid),1],['Qarz',r=>som(r.debt),1]]}/>}
  </>}</>;
}
