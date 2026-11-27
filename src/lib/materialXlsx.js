import ExcelJS from 'exceljs';
import {ui} from '../i18n/index.js';
const MONTHS=['Yanvar','Fevral','Mart','Aprel','May','Iyun','Iyul','Avgust','Sentabr','Oktabr','Noyabr','Dekabr'];
export const qty=v=>v/1000;
export const dateText=t=>new Date(t).toLocaleDateString('en-GB',{timeZone:'Asia/Tashkent'});
export function table(sheet,headers,rows,widths){
 const head=sheet.addRow(headers.map(h=>ui(h)));
 head.font={bold:true};head.eachCell(c=>{c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFE6EEF0'}};c.border={bottom:{style:'thin'}}});
 for(const r of rows)sheet.addRow(r);
 widths.forEach((w,i)=>{sheet.getColumn(i+1).width=w});
}
export function title(sheet,text,cols){const r=sheet.addRow([text]);r.font={bold:true,size:14};sheet.mergeCells(1,1,1,cols);sheet.addRow([])}
export function safeName(raw,used){
 let base=String(raw||'—').replace(/[\\/?*[\]:]/g,' ').trim().slice(0,28)||'Brigadir',name=base,n=2;
 while(used.has(name.toLowerCase()))name=base.slice(0,28-String(n).length-1)+' '+n++;
 used.add(name.toLowerCase());return name;
}
export async function save(workbook,filename){
 const buffer=await workbook.xlsx.writeBuffer();
 const url=URL.createObjectURL(new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
 const a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export const header=(year,month)=>`${MONTHS[month-1]} ${year}`;
export const book=()=>{const w=new ExcelJS.Workbook();w.creator='Zulfon';w.created=new Date();return w};

// One sheet per brigadier: opening balance, received, returned, used, remaining + dated lists.
export async function downloadBrigadeWorkbook(report,year,month){
 const w=book(),used=new Set(),ids=[...new Set(report.summary.map(r=>r.brigadierId))];
 for(const id of ids){
  const rows=report.summary.filter(r=>r.brigadierId===id),name=rows[0].brigadier;
  const s=w.addWorksheet(safeName(name,used));
  title(s,`${name} — ${ui('Materiallar hisoboti')}, ${header(year,month)}`,7);
  table(s,['Material','O‘lchov','Oy boshiga qoldiq','Olingan','Qaytarilgan','Ishlatilgan','Oy oxiriga qoldiq'],
   rows.map(r=>[r.material,r.unit,qty(r.opening),qty(r.received),qty(r.returned),qty(r.used),qty(r.closing)]),[34,12,18,14,14,14,18]);
  s.addRow([]);const a=s.addRow([ui('Olingan materiallar')]);a.font={bold:true};
  table(s,['Sana','Material','O‘lchov','Miqdor','Izoh'],report.issues.filter(e=>e.brigadierId===id).map(e=>[dateText(e.time),e.material,e.unit,qty(e.quantity),e.note]),[]);
  s.addRow([]);const b=s.addRow([ui('Qayerga ishlatildi')]);b.font={bold:true};
  table(s,['Sana','Material','O‘lchov','Miqdor','Qayerda ishlatildi'],report.usages.filter(e=>e.brigadierId===id).map(e=>[dateText(e.time),e.material,e.unit,qty(e.quantity),e.note]),[]);
  s.getColumn(5).width=36;s.getColumn(5).alignment={wrapText:true,vertical:'top'};
 }
 await save(w,`Zulfon-brigadirlar-${year}-${String(month).padStart(2,'0')}.xlsx`);
}

// Whole-site monthly summary across all brigadiers.
export async function downloadTotalWorkbook(report,year,month){
 const w=book(),s=w.addWorksheet(ui('Yig‘ma hisobot').slice(0,31));
 title(s,`${ui('Materiallar yig‘ma hisoboti')}, ${header(year,month)}`,6);
 table(s,['Material','O‘lchov','Oy boshiga qoldiq','Olingan','Qaytarilgan','Ishlatilgan','Oy oxiriga qoldiq'],
  report.totals.map(t=>[t.material,t.unit,qty(t.opening),qty(t.received),qty(t.returned),qty(t.used),qty(t.closing)]),[34,12,18,14,14,14,18]);
 const d=w.addWorksheet(ui('Brigadirlar kesimi').slice(0,31));
 table(d,['Brigadir','Material','O‘lchov','Oy boshiga qoldiq','Olingan','Qaytarilgan','Ishlatilgan','Oy oxiriga qoldiq'],
  report.summary.map(r=>[r.brigadier,r.material,r.unit,qty(r.opening),qty(r.received),qty(r.returned),qty(r.used),qty(r.closing)]),[28,30,12,18,14,14,14,18]);
 const u=w.addWorksheet(ui('Sarf yozuvlari').slice(0,31));
 table(u,['Sana','Brigadir','Material','O‘lchov','Miqdor','Qayerda ishlatildi'],report.usages.map(e=>[dateText(e.time),e.brigadier,e.material,e.unit,qty(e.quantity),e.note]),[14,28,30,12,14,44]);
 await save(w,`Zulfon-umumiy-${year}-${String(month).padStart(2,'0')}.xlsx`);
}
export const monthName=m=>MONTHS[m-1];
export async function downloadMaterialReport(kind,report,year,month){return kind==='total'?downloadTotalWorkbook(report,year,month):downloadBrigadeWorkbook(report,year,month)}
