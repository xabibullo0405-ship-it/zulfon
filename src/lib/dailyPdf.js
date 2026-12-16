import {PDFDocument,rgb} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import {ui} from '../i18n/index.js';
import {MATERIAL_HEAD,USAGE_HEAD,siteName,place,typeName,statusName} from './dailyText.js';
const amount=v=>String(v/1000);
export async function buildDailyPdf({daily,fontBytes,boldFontBytes}){
 const doc=await PDFDocument.create();doc.registerFontkit(fontkit);
 const font=await doc.embedFont(fontBytes,{subset:true}),bold=await doc.embedFont(boldFontBytes,{subset:true});
 doc.setTitle(`${ui('Kunlik hisobot')} ${daily.date}`);doc.setCreator('Zulfon');
 const width=595,height=842,margin=36,full=width-2*margin,ink=rgb(.18,.24,.2),line=rgb(.8,.83,.8);
 let page,y;
 const newPage=()=>{page=doc.addPage([width,height]);y=height-margin;page.drawText('ZULFON',{x:margin,y:y-10,size:13,font:bold,color:rgb(.13,.25,.2)});y-=30};
 // Words longer than the column (URLs, long codes) are broken by characters.
 const wrap=(value,size,face,max)=>{const out=[];for(const paragraph of String(value??'').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\r\t]/g,' ').split('\n')){let row='';
   for(const word of paragraph.split(/ +/)){if(face.widthOfTextAtSize(row+(row?' ':'')+word,size)<=max){row+=(row?' ':'')+word;continue}if(row)out.push(row);row='';for(const char of word){if(face.widthOfTextAtSize(row+char,size)>max){out.push(row);row=''}row+=char}}
   out.push(row)}return out};
 const text=(value,size=10,face=font,gap=0)=>{for(const row of wrap(value,size,face,full)){if(y<margin+size*1.6)newPage();page.drawText(row,{x:margin,y:y-size,size,font:face,color:ink});y-=size*1.45}y-=gap};
 // Table with a repeated heading; a row never splits unless it is taller than a page.
 const table=(head,rows,widths,numeric=[])=>{
  const size=8,step=11,cells=(values,face)=>values.map((v,i)=>wrap(v,size,face,widths[i]-6));
  const draw=(wrapped,face,from,count)=>{let x=margin;wrapped.forEach((list,i)=>{list.slice(from,from+count).forEach((row,k)=>page.drawText(row,{x:numeric.includes(i)?x+widths[i]-6-face.widthOfTextAtSize(row,size):x,y:y-size-k*step,size,font:face,color:ink}));x+=widths[i]});y-=count*step+4;page.drawLine({start:{x:margin,y:y+1},end:{x:width-margin,y:y+1},thickness:.5,color:line});y-=3};
  const header=cells(head.map(h=>ui(h)),bold),headLines=Math.max(...header.map(c=>c.length)),heading=()=>draw(header,bold,0,headLines);
  if(y<margin+(headLines+2)*step+14)newPage();heading();
  for(const values of rows){const wrapped=cells(values,font),total=Math.max(...wrapped.map(c=>c.length));let from=0;
   while(from<total){const room=Math.floor((y-margin-8)/step);if(room<Math.min(total-from,4)){newPage();heading();continue}const count=Math.min(room,total-from);draw(wrapped,font,from,count);from+=count}}
  y-=8;
 };
 newPage();text(`${ui('Kunlik hisobot')} — ${daily.date}`,17,bold,6);
 if(!daily.sites.length)text(ui('Bu kunda material harakati va ish hisoboti yo‘q.'));
 for(const s of daily.sites){
  if(y<margin+120)newPage();text(siteName(s),13,bold,4);
  if(s.materials.length){text(ui('Materiallar'),10,bold,2);table(MATERIAL_HEAD,s.materials.map(m=>[m.name,m.unit,amount(m.received),amount(m.issued),amount(m.returned),amount(m.used),amount(m.stock)]),[157,52,58,68,62,62,64],[2,3,4,5,6])}
  if(s.usage.length){text(ui('Sarf yozuvlari'),10,bold,2);table(USAGE_HEAD,s.usage.map(u=>[u.brigadier,u.material,`${amount(u.quantity)} ${u.unit}`,place(u),u.note]),[100,95,62,130,136])}
  text(ui('Ish hisobotlari'),10,bold,2);
  if(!s.reports.length)text(ui('Ish hisoboti topshirilmagan.'),9,font,6);
  for(const r of s.reports){if(y<margin+60)newPage();text(`${r.author} · ${typeName(r)} · ${r.time||''} · ${statusName(r)}`,9,bold);text(r.title,10,bold);text(r.text,9);if(r.photos?.length)text(`${ui('Rasmlar soni:')} ${r.photos.length}`,8);y-=8}
  y-=8;
 }
 if(daily.silent.length){if(y<margin+40)newPage();text(`${ui('Yozuv yo‘q obyektlar:')} ${daily.silent.join(', ')}`,9)}
 doc.getPages().forEach((p,i)=>p.drawText(`${i+1} / ${doc.getPageCount()}`,{x:width-margin-40,y:18,size:8,font,color:rgb(.5,.55,.48)}));
 return doc.save();
}
export async function downloadDailyPdf(daily){
 const getFont=async url=>{const response=await fetch(url);if(!response.ok)throw new Error(ui('PDF shrifti yuklanmadi.'));return new Uint8Array(await response.arrayBuffer())};
 const [fontBytes,boldFontBytes]=await Promise.all([getFont(new URL('../assets/DejaVuSans.ttf',import.meta.url)),getFont(new URL('../assets/DejaVuSans-Bold.ttf',import.meta.url))]);
 const bytes=await buildDailyPdf({daily,fontBytes,boldFontBytes});
 const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));const a=document.createElement('a');a.href=url;a.download=`Zulfon-kunlik-${daily.date}.pdf`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
