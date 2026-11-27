import {ui} from '../i18n/index.js';
import {table,title,book,save,dateText,qty,header} from './materialXlsx.js';
const som=v=>v/100;
const MONEY='#,##0.00',AMOUNT='#,##0.###';
function format(sheet,moneyCols=[],qtyCols=[]){
 sheet.eachRow((row,n)=>{if(n<3)return;for(const c of moneyCols)if(typeof row.getCell(c).value==='number')row.getCell(c).numFmt=MONEY;for(const c of qtyCols)if(typeof row.getCell(c).value==='number')row.getCell(c).numFmt=AMOUNT})
}
export async function downloadFinanceWorkbook(r){
 const w=book(),s=r.summary,scope=r.projectName||ui('Barcha obyektlar');
 const x=w.addWorksheet(ui('Xulosa'));
 title(x,`${ui('Moliyaviy hisobot')} — ${scope}, ${header(r.year,r.month)}`,3);
 table(x,['Ko‘rsatkich','So‘m','Izoh'],[
  [ui('Sotuv (shartnoma summasi)'),som(s.salesTotal),ui('Shu oyda sotilgan xonadonlar')],
  [ui('Sotuvdan tushgan to‘lov'),som(s.salesPaid),ui('Shu oy sotuvlari bo‘yicha')],
  [ui('Materiallar xarajati'),som(s.materialsCost),ui('Oy ichidagi kirimlar')],
  [ui('Oyliklar (hisoblangan)'),som(s.payrollAccrued),''],
  [ui('Brigadir qavat haqi (hisoblangan)'),som(s.floorAccrued),ui('Shu oy tugatilgan qavatlar')],
  [ui('Brigadir qavat haqi (to‘langan)'),som(s.floorPaid),ui('Shu oyda to‘langan')],
  [ui('Jami xarajat'),som(s.expenses),''],
  [ui('Hisoblangan natija'),som(s.accrualResult),ui('Sotuv − xarajat')],
  [ui('Kassa natijasi'),som(s.cashResult),ui('Tushgan − to‘langan')],
  [ui('Mijozlar qarzi (jami)'),som(s.receivables),ui('Barcha sotuvlar bo‘yicha')],
  [ui('Yetkazib beruvchilarga qarz (jami)'),som(s.supplierDebt),ui('Barcha kirimlar bo‘yicha')],
  [ui('Oyliklar bo‘yicha qarz'),som(s.payrollDebt),''],
  [ui('Brigadirlarga qarz (jami)'),som(s.floorDebt),ui('Barcha tugatilgan qavatlar bo‘yicha')],
  [ui('Kirim/chiqim kitobi: kirim'),som(s.bookIncome),ui('Hisobchi kiritgan, yuqoridagi hisobga qo‘shilmaydi')],
  [ui('Kirim/chiqim kitobi: chiqim'),som(s.bookExpense),''],
  [ui('Kirim/chiqim kitobi: farq'),som(s.bookNet),''],
  [ui('Narxi kiritilmagan kirimlar'),s.uncostedReceipts,ui('Hisobchi narxni kiritishi kerak')]],[40,22,40]);
 format(x,[2]);x.lastRow.getCell(2).numFmt='0';
 const m=w.addWorksheet(ui('Material bo‘yicha'));
 table(m,['Obyekt','Material','O‘lchov','Kirim','Kirim summasi','O‘rtacha narx','Brigadalarga berildi','Qaytarildi','Sarflandi','Ombor qoldig‘i','Brigadadagi qoldiq'],
  r.materials.map(e=>[e.project,e.material,e.unit,qty(e.received),som(e.cost),som(e.avgPrice),qty(e.issued),qty(e.returned),qty(e.used),qty(e.warehouseEnd),qty(e.brigadeEnd)]),[22,30,10,12,18,16,18,12,12,16,18]);
 format(m,[5,6],[4,7,8,9,10,11]);
 const k=w.addWorksheet(ui('Kirimlar'));
 table(k,['Sana','Obyekt','Material','O‘lchov','Miqdor','Summa','To‘langan','Qarz','Yetkazib beruvchi','Hujjat'],
  r.receipts.map(e=>[dateText(e.time),e.project,e.material,e.unit,qty(e.quantity),e.hasCost?som(e.total):ui('Narx kiritilmagan'),som(e.paid),som(e.debt),e.supplier,e.document]),[14,22,30,10,12,18,16,16,26,18]);
 format(k,[6,7,8],[5]);
 const b=w.addWorksheet(ui('Brigadalar sarfi'));
 table(b,['Brigadir','Material','O‘lchov','Oy boshiga qoldiq','Olingan','Qaytarilgan','Ishlatilgan','Oy oxiriga qoldiq'],
  r.brigade.summary.map(e=>[e.brigadier,e.material,e.unit,qty(e.opening),qty(e.received),qty(e.returned),qty(e.used),qty(e.closing)]),[26,30,10,18,14,14,14,18]);
 format(b,[],[4,5,6,7,8]);
 const u=w.addWorksheet(ui('Qayerga ishlatildi'));
 table(u,['Sana','Brigadir','Material','O‘lchov','Miqdor','Qayerda ishlatildi'],r.brigade.usages.map(e=>[dateText(e.time),e.brigadier,e.material,e.unit,qty(e.quantity),e.note]),[14,26,30,10,12,50]);
 u.getColumn(6).alignment={wrapText:true,vertical:'top'};format(u,[],[5]);
 const p=w.addWorksheet(ui('Oyliklar'));
 table(p,['Xodim','Lavozim','Obyekt','Hisoblangan','To‘langan','Qarz','Izoh'],r.payroll.map(e=>[e.employee,e.position,e.project,som(e.amount),som(e.paid),som(e.debt),e.note]),[26,18,22,18,18,18,30]);format(p,[4,5,6]);
 const q=w.addWorksheet(ui('Qavat haqi'));
 table(q,['Sana','Brigadir','Obyekt','Blok / qavat','Summa','To‘langan','Qarz'],r.floors.map(e=>[e.date,e.brigadier,e.project,e.floor,som(e.amount),som(e.paid),som(e.debt)]),[14,26,22,22,18,18,18]);format(q,[5,6,7]);
 const c=w.addWorksheet(ui('Kirim va chiqim'));
 table(c,['Sana','Turi','Turkum','Kimdan / kimga','Obyekt','Summa','Izoh','Fayllar'],r.cash.map(e=>[e.date,ui(e.kind==='income'?'Kirim':'Chiqim'),e.category,e.counterparty,e.project,som(e.amount),e.note,e.files]),[14,12,22,26,22,18,30,10]);format(c,[6]);
 const v=w.addWorksheet(ui('Sotuvlar'));
 table(v,['Sana','Obyekt','Xonadon','Xaridor','Narx','To‘langan','Qarz'],r.sales.map(e=>[e.date,e.project,e.unit,e.buyer,som(e.price),som(e.paid),som(e.debt)]),[14,22,16,26,18,18,18]);format(v,[5,6,7]);
 await save(w,`Zulfon-moliya-${r.year}-${String(r.month).padStart(2,'0')}.xlsx`);
}
