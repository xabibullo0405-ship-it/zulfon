// Derived notifications: computed from the data the cabinet already loaded, so there is nothing
// extra to store and a resolved problem disappears by itself.
import {overspent} from './consumption.js';
const dayMs=86400000;
const days=(from,to)=>Math.round((Date.parse(to)-Date.parse(from))/dayMs);
export const lowStock=items=>(items||[]).filter(i=>!i.archived&&Number(i.min_quantity)>0&&Number(i.quantity)<=Number(i.min_quantity));
export function buildAlerts({role,tasks=[],reports=[],inventory=[],people=[],workers=[],uncosted=0,requests=[],normStatus=[],engineer=false,unassigned=0,today}){
 const list=[],add=(id,level,title,count,text,page)=>{if(count>0)list.push({id,level,title,count,text,page})};
 const open=tasks.filter(t=>t.status!=='done'&&Number(t.progress)<100);
 const overdue=open.filter(t=>t.due&&t.due<today);
 const soon=open.filter(t=>t.due&&t.due>=today&&days(today,t.due)<=2);
 const waiting=requests.filter(r=>r.status==='pending').length,approved=requests.filter(r=>r.status==='approved').length;
 const overuse=()=>add('overuse','danger','Normadan oshgan materiallar',overspent(normStatus).length,'Haqiqiy sarf rejadagi miqdordan oshdi.','materials');
 if(role==='director'){
  add('blocks','warning','Blok biriktirilmagan brigadirlar',unassigned,'Ular blok biriktirilmaguncha ishlay olmaydi.','people');
  overuse();add('requests','info','Kutilayotgan material so‘rovlari',waiting,'Brigadirlar so‘rovi tasdiq kutmoqda.','requests');
  add('review','info','Prorab tasdig‘ini kutayotgan hisobotlar',reports.filter(r=>r.status==='review').length,'Brigadirlar hisobotini obyekt prorabi tasdiqlaydi.','reports');
  add('overdue','danger','Muddati o‘tgan topshiriqlar',overdue.length,'Topshiriq muddati o‘tgan, bajarilishi 100% emas.','tasks');
  add('soon','warning','Muddati yaqin topshiriqlar',soon.length,'2 kun ichida tugaydigan topshiriqlar.','tasks');
  add('stock','danger','Kam qolgan materiallar',lowStock(inventory).length,'Omborda qoldiq minimal darajaga yetgan.','warehouse');
  add('missing','info','Bugun hisobot bermaganlar',people.filter(p=>p.reportDue!==false&&!p.report).length,'Xodimlardan bugungi hisobot kutilmoqda.','people');
 }else{
  add('overdue','danger','Muddati o‘tgan topshiriqlaringiz',overdue.length,'Topshiriq muddati o‘tgan, bajarilishi 100% emas.','tasks');
  add('soon','warning','Muddati yaqin topshiriqlar',soon.length,'2 kun ichida tugaydigan topshiriqlar.','tasks');
  add('rejected','danger','Bekor qilingan hisobotlar',reports.filter(r=>r.status==='rejected').length,'Prorab hisobotni qaytargan. Sababini ko‘ring.','work');
  if(role==='foreman')add('crew','warning','Tasdiqlashingiz kerak hisobotlar',reports.filter(r=>r.status==='review').length,'Brigadirlar hisobotlari tasdiq kutmoqda.','crew');
  if(role==='foreman')add('blocks','warning','Blok biriktirilmagan brigadirlar',unassigned,'Ular blok biriktirilmaguncha ishlay olmaydi.','blocks');
  if(role==='foreman')add('requests','warning','Tasdiqlash kerak material so‘rovlari',waiting,'Brigadirlar so‘rovi tasdiq kutmoqda.','requests');
  if(role==='warehouse')add('requests','warning','Berilishi kerak material so‘rovlari',approved,'Prorab tasdiqlagan so‘rovlar bo‘yicha material bering.','requests');
  if(role==='brigadier')add('requests','info','Tasdiqlangan so‘rovlaringiz',approved,'Omborchidan materialni oling.','requests');
  if(['warehouse','foreman'].includes(role)||engineer)overuse();
  if(role==='warehouse')add('uncosted','warning','Narxi kiritilmagan kirimlar',uncosted,'Kirim narxini kiriting: hisobchi xarajatni shundan hisoblaydi.','warehouse');
  if(['warehouse','foreman'].includes(role))add('stock','danger','Kam qolgan materiallar',lowStock(inventory).length,'Omborda qoldiq minimal darajaga yetgan.','warehouse');
  if(role==='foreman')add('workers','info','Tasdiqlanishi kutilayotgan quruvchilar',workers.filter(w=>w.status==='pending').length,'Quruvchilarni ko‘rib chiqing.','workers');
 }
 const order={danger:0,warning:1,info:2};
 return list.sort((a,b)=>order[a.level]-order[b.level]);
}
