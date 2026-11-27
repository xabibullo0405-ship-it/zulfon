import {ui} from '../i18n/index.js';
import {table,title,safeName,book,save,dateText,qty,header} from './materialXlsx.js';
const som=v=>v/100,MONEY='#,##0.00',AMOUNT='#,##0.###';
const fmt=(sheet,moneyCols,qtyCols,from=4)=>sheet.eachRow((row,n)=>{if(n<from)return;for(const c of moneyCols)if(typeof row.getCell(c).value==='number')row.getCell(c).numFmt=MONEY;for(const c of qtyCols)if(typeof row.getCell(c).value==='number')row.getCell(c).numFmt=AMOUNT});
const note=s=>{const r=s.addRow([ui('Brigadirga berilgan materiallar o‘rtacha xarid narxida baholangan.')]);r.font={italic:true,color:{argb:'FF6B7776'}}};

// Whole warehouse: arrivals with dates and prices, spending per material, value given to brigadiers.
export async function downloadPricedTotal(r,year,month){
 const w=book(),k=w.addWorksheet(ui('Kirimlar'));
 title(k,`${ui('Materiallar narxi bo‘yicha hisobot')}, ${header(year,month)}`,8);
 table(k,['Sana','Material','O‘lchov','Miqdor','Birlik narxi','Summa','Yetkazib beruvchi','Hujjat'],r.receipts.map(e=>[dateText(e.time),e.material,e.unit,qty(e.quantity),e.hasCost?som(e.unitPrice):ui('Narx kiritilmagan'),e.hasCost?som(e.total):'',e.supplier,e.document]),[14,30,10,12,18,18,24,18]);fmt(k,[5,6],[4]);
 const jami=k.addRow([ui('Jami'),'','','','',som(r.totalSpent)]);jami.font={bold:true};jami.getCell(6).numFmt=MONEY;
 const m=w.addWorksheet(ui('Material bo‘yicha'));
 table(m,['Material','O‘lchov','Kirim soni','Kirim miqdori','O‘rtacha narx','Jami sarflangan','Narxsiz miqdor'],r.materials.map(e=>[e.material,e.unit,e.count,qty(e.received),som(e.avgPrice),som(e.spent),qty(e.unpriced)]),[30,10,12,14,18,20,16]);fmt(m,[5,6],[4,7]);
 const b=w.addWorksheet(ui('Brigadirlar kesimi'));
 table(b,['Brigadir','Material','O‘lchov','Berildi','Berilgan qiymat','Qaytarildi','Ishlatildi','Ishlatilgan qiymat'],r.brigades.flatMap(g=>g.rows.map(e=>[g.brigadier,e.material,e.unit,qty(e.issued),som(e.issuedValue),qty(e.returned),qty(e.used),som(e.usedValue)])),[26,30,10,12,18,12,12,18]);fmt(b,[5,8],[4,6,7]);note(b);
 await save(w,`Zulfon-narxlar-umumiy-${year}-${String(month).padStart(2,'0')}.xlsx`);
}

// One sheet per brigadier: what he received (date, price, value) and totals per material.
export async function downloadPricedBrigades(r,year,month){
 const w=book(),used=new Set();
 for(const g of r.brigades){
  const s=w.addWorksheet(safeName(g.brigadier,used));
  title(s,`${g.brigadier} — ${ui('Materiallar narxi bo‘yicha hisobot')}, ${header(year,month)}`,7);
  table(s,['Material','O‘lchov','Berildi','Birlik narxi','Berilgan qiymat','Ishlatildi','Ishlatilgan qiymat'],g.rows.map(e=>[e.material,e.unit,qty(e.issued),som(e.unitPrice),som(e.issuedValue),qty(e.used),som(e.usedValue)]),[34,12,14,18,20,14,20]);fmt(s,[4,5,7],[3,6]);
  const jami=s.addRow([ui('Jami'),'','','',som(g.issuedValue),'',som(g.usedValue)]);jami.font={bold:true};jami.getCell(5).numFmt=MONEY;jami.getCell(7).numFmt=MONEY;
  s.addRow([]);const h=s.addRow([ui('Olingan materiallar (sana bo‘yicha)')]);h.font={bold:true};
  const start=s.rowCount+1;
  table(s,['Sana','Material','O‘lchov','Miqdor','Birlik narxi','Qiymat'],g.issues.map(e=>[dateText(e.time),e.material,e.unit,qty(e.quantity),som(e.unitPrice),som(e.value)]),[]);fmt(s,[5,6],[4],start);
  note(s);
 }
 if(!r.brigades.length)w.addWorksheet(ui('Ma’lumot yo‘q'));
 await save(w,`Zulfon-narxlar-brigadirlar-${year}-${String(month).padStart(2,'0')}.xlsx`);
}
