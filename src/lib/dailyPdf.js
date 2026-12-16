import {ui} from '../i18n/index.js';
import {pdfSheet,downloadPdf} from './pdfSheet.js';
import {MATERIAL_HEAD,USAGE_HEAD,siteName,place,typeName,statusName} from './dailyText.js';
const amount=v=>String(v/1000);
export async function buildDailyPdf({daily,fontBytes,boldFontBytes}){
 const pdf=await pdfSheet({title:`${ui('Kunlik hisobot')} ${daily.date}`,fontBytes,boldFontBytes});
 pdf.text(`${ui('Kunlik hisobot')} — ${daily.date}`,{size:17,strong:true,gap:6});
 if(!daily.sites.length)pdf.text(ui('Bu kunda material harakati va ish hisoboti yo‘q.'));
 for(const s of daily.sites){
  pdf.keep(120);pdf.text(siteName(s),{size:13,strong:true,gap:4});
  if(s.materials.length){pdf.text(ui('Materiallar'),{strong:true,gap:2});pdf.table(MATERIAL_HEAD,s.materials.map(m=>[m.name,m.unit,amount(m.received),amount(m.issued),amount(m.returned),amount(m.used),amount(m.stock)]),[157,52,58,68,62,62,64],[2,3,4,5,6])}
  if(s.usage.length){pdf.text(ui('Sarf yozuvlari'),{strong:true,gap:2});pdf.table(USAGE_HEAD,s.usage.map(u=>[u.brigadier,u.material,`${amount(u.quantity)} ${u.unit}`,place(u),u.note]),[100,95,62,130,136])}
  pdf.text(ui('Ish hisobotlari'),{strong:true,gap:2});
  if(!s.reports.length)pdf.text(ui('Ish hisoboti topshirilmagan.'),{size:9,gap:6});
  for(const r of s.reports){pdf.keep(60);pdf.text(`${r.author} · ${typeName(r)} · ${r.time||''} · ${statusName(r)}`,{size:9,strong:true});pdf.text(r.title,{strong:true});pdf.text(r.text,{size:9});if(r.photos?.length)pdf.text(`${ui('Rasmlar soni:')} ${r.photos.length}`,{size:8});pdf.gap(8)}
  pdf.gap(8);
 }
 if(daily.silent.length){pdf.keep(40);pdf.text(`${ui('Yozuv yo‘q obyektlar:')} ${daily.silent.join(', ')}`,{size:9})}
 return pdf.save();
}
export const downloadDailyPdf=daily=>downloadPdf(fonts=>buildDailyPdf({daily,...fonts}),`Zulfon-kunlik-${daily.date}.pdf`);
