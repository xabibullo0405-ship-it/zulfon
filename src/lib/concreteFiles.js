// Concrete report as an Excel file and a PDF. money: prices are included only for director and accountant.
import {ui} from '../i18n/index.js';
import {pdfSheet} from './pdfSheet.js';
export const PART_HEAD=['Obyekt','Blok','Qavat','Qismi','Quyishlar soni','Hajm, m³'];
export const GRADE_HEAD=['Marka','Zavod','Quyishlar soni','Hajm, m³'];
export const ENTRY_HEAD=['Sana','Obyekt','Binoning qismi','Marka','Hajm, m³','Brigadir','Zavod va mashina','Izoh'];
export const MONEY_HEAD='Summa (so‘m)';
export const where=e=>[e.block,e.floor,e.part].filter(Boolean).join(' · ');
const m3=v=>v/1000,som=v=>v===null?'':v/100;
export const periodName=month=>month||ui('Butun davr');
export const fileName=(report,kind)=>`Zulfon-beton-${report.month||'butun-davr'}.${kind}`;
export function concreteSheets(report,money){
 const extra=(row,value)=>money?[...row,value]:row,head=list=>money?[...list,MONEY_HEAD]:list;
 return [
  {name:'Bino qismlari bo‘yicha',head:head(PART_HEAD),rows:report.parts.map(p=>extra([p.project,p.block,p.floor,ui(p.part),p.count,m3(p.volume)],som(p.total))),widths:[26,10,12,20,16,12,18]},
  {name:'Marka bo‘yicha',head:head(GRADE_HEAD),rows:report.grades.map(g=>extra([g.grade||'—',g.supplier||'—',g.count,m3(g.volume)],som(g.total))),widths:[12,30,16,12,18]},
  {name:'Barcha yozuvlar',head:head(ENTRY_HEAD),rows:report.entries.map(e=>extra([e.date,e.project,where({...e,part:ui(e.part)}),e.grade||'—',m3(e.volume),e.brigadier,[e.supplier,e.truck].filter(Boolean).join(' · '),e.note],som(e.total))),widths:[12,24,30,10,12,24,30,40,18]},
 ];
}
export async function concreteWorkbook(report,money){
 const {book,table,title}=await import('./materialXlsx.js');const w=book();
 for(const sheet of concreteSheets(report,money)){const s=w.addWorksheet(ui(sheet.name).slice(0,31));title(s,`${ui('Beton hisoboti')}, ${periodName(report.month)} · ${report.volume/1000} m³`,sheet.head.length);table(s,sheet.head,sheet.rows,sheet.widths)}
 return w;
}
export async function downloadConcreteXlsx(report,money){const {save}=await import('./materialXlsx.js');await save(await concreteWorkbook(report,money),fileName(report,'xlsx'))}
export async function buildConcretePdf({report,money,fontBytes,boldFontBytes}){
 const pdf=await pdfSheet({title:`${ui('Beton hisoboti')} ${periodName(report.month)}`,fontBytes,boldFontBytes});
 pdf.text(`${ui('Beton hisoboti')} — ${periodName(report.month)}`,{size:17,strong:true,gap:4});
 pdf.text(`${ui('Jami quyilgan:')} ${report.volume/1000} m³`,{size:12,strong:true});
 if(money)pdf.text(`${ui('Jami summa:')} ${report.total/100} ${ui('so‘m')}${report.unpriced?` (${report.unpriced} ${ui('ta yozuvda narx kiritilmagan')})`:''}`);
 pdf.gap(8);
 if(!report.entries.length){pdf.text(ui('Bu davrda beton yozuvlari yo‘q.'));return pdf.save()}
 const extra=(row,value)=>money?[...row,String(som(value))]:row,head=list=>money?[...list,MONEY_HEAD]:list;
 pdf.text(ui('Bino qismlari bo‘yicha'),{strong:true,gap:2});
 pdf.table(head(PART_HEAD),report.parts.map(p=>extra([p.project,p.block,p.floor,ui(p.part),String(p.count),String(m3(p.volume))],p.total)),money?[113,48,56,110,50,62,84]:[153,56,68,130,50,66],money?[4,5,6]:[4,5]);
 pdf.keep(80);pdf.text(ui('Marka bo‘yicha'),{strong:true,gap:2});
 pdf.table(head(GRADE_HEAD),report.grades.map(g=>extra([g.grade||'—',g.supplier||'—',String(g.count),String(m3(g.volume))],g.total)),money?[70,213,70,80,90]:[90,263,80,90],money?[2,3,4]:[2,3]);
 pdf.keep(80);pdf.text(ui('Barcha yozuvlar'),{strong:true,gap:2});
 pdf.table(head(['Sana','Binoning qismi','Marka','Hajm, m³','Brigadir','Zavod va mashina']),report.entries.map(e=>extra([e.date,`${e.project} · ${where({...e,part:ui(e.part)})}${e.note?'\n'+e.note:''}`,e.grade||'—',String(m3(e.volume)),e.brigadier||'—',[e.supplier,e.truck].filter(Boolean).join(' · ')],e.total)),money?[54,143,38,48,76,88,76]:[58,181,42,54,90,98],money?[3,6]:[3]);
 return pdf.save();
}
export async function downloadConcretePdf(report,money){const {downloadPdf}=await import('./pdfSheet.js');await downloadPdf(fonts=>buildConcretePdf({report,money,...fonts}),fileName(report,'pdf'))}
