import ExcelJS from 'exceljs';
import {ui} from '../i18n/index.js';
import {table,title,book,save,dateText} from './materialXlsx.js';
import {planFact,materialTotals,analyse,usageEntries,inPeriod,averagePrices,names,parseNormRows} from './consumption.js';
const q=v=>v/1000,AMOUNT='#,##0.###',MONEY='#,##0.00';
const STATE={ok:'Normada',near:'Normaga yaqin',over:'Normadan oshgan',unplanned:'Norma yo‘q',unfiled:'Ish turi ko‘rsatilmagan'};
const format=(sheet,cols,fmt)=>sheet.eachRow(row=>{for(const c of cols)if(typeof row.getCell(c).value==='number')row.getCell(c).numFmt=fmt});

export async function downloadNormTemplate(data,projectId){
 const w=book(),n=names(data),s=w.addWorksheet('Norma');
 table(s,['Ish turi','Material','O‘lchov birligi','Reja miqdori'],data.norms.filter(x=>x.project_id===projectId).map(x=>[n.work(x.work_type_id),n.item(x.item_id),n.unit(x.item_id),Number(x.planned)]),[28,34,18,18]);
 const help=w.addWorksheet(ui('Yo‘riqnoma'));
 help.addRow([`${ui('Obyekt')}: ${n.project(projectId)}`]);help.addRow([ui('"Norma" varag‘ini to‘ldiring: har qatorda ish turi, material, birlik va rejadagi miqdor.')]);help.addRow([ui('Miqdor 0 bo‘lsa, shu norma o‘chiriladi. Faylda yo‘q normalar o‘zgarmaydi.')]);help.addRow([]);
 table(help,['Mavjud ish turlari'],data.work_types.filter(t=>!t.archived).map(t=>[t.name]),[60]);help.addRow([]);
 table(help,['Obyekt materiallari','O‘lchov birligi'],data.items.filter(i=>i.project_id===projectId&&!i.archived).map(i=>[i.name,i.unit]),[]);
 await save(w,'Zulfon-norma-shablon.xlsx');
}
const cellValue=v=>{
 if(v===null||v===undefined)return '';
 if(typeof v!=='object'||v instanceof Date)return v;
 if(v.result!==undefined)return cellValue(v.result);
 if(v.richText)return v.richText.map(t=>t.text).join('');
 return v.text!==undefined?cellValue(v.text):'';
};
export async function readNormFile(file){
 if(!file||!/\.xlsx$/i.test(file.name||''))return {rows:[],error:'Faqat .xlsx fayl yuklang.'};
 if(file.size>5*1024*1024)return {rows:[],error:'Excel fayl 5 MB dan oshmasin.'};
 const w=new ExcelJS.Workbook();
 try{await w.xlsx.load(await file.arrayBuffer())}catch{return {rows:[],error:'Excel faylni o‘qib bo‘lmadi.'}}
 const sheet=w.worksheets[0],matrix=[];
 if(!sheet||sheet.rowCount>5000)return {rows:[],error:'Faylning birinchi varag‘i bo‘sh yoki juda katta.'};
 for(let r=1;r<=sheet.rowCount;r++){const row=[];sheet.getRow(r).eachCell((cell,c)=>{row[c-1]=cellValue(cell.value)});matrix.push(row)}
 return parseNormRows(matrix);
}

export async function downloadConsumption(data,{projectId='',month=''}={}){
 const w=book(),n=names(data),scope=projectId?n.project(projectId):ui('Barcha obyektlar'),period=month||ui('Barcha davr');
 const movements=data.movements.filter(m=>!projectId||m.project_id===projectId),prices=data.money?averagePrices(data.movements,data.costs):null;
 const a=w.addWorksheet(ui('Reja va fakt'));title(a,`${ui('Reja va fakt')} — ${scope}`,8);
 table(a,['Obyekt','Ish turi','Material','O‘lchov','Reja','Sarflangan','Qoldiq','Foiz','Holat'],planFact({norms:data.norms,movements:data.movements,projectId}).map(r=>[n.project(r.projectId),n.work(r.workTypeId)||'—',n.item(r.itemId),n.unit(r.itemId),r.planned?q(r.planned):'',q(r.used),r.planned?q(r.remaining):'',r.percent===null?'':r.percent+'%',ui(STATE[r.status])]),[22,22,30,10,14,14,14,10,26]);format(a,[5,6,7],AMOUNT);
 const b=w.addWorksheet(ui('Material bo‘yicha'));title(b,`${ui('Material bo‘yicha jami')} — ${scope}`,8);
 table(b,['Obyekt','Material','O‘lchov','Reja','Brigadalarga berilgan','Sarflangan','Brigadalarda qolgan','Foiz'],materialTotals({norms:data.norms,movements:data.movements,projectId}).map(r=>[n.project(r.projectId),n.item(r.itemId),n.unit(r.itemId),r.planned?q(r.planned):'',q(r.issued),q(r.used),q(r.held),r.percent===null?'':r.percent+'%']),[22,30,10,14,22,14,22,10]);format(b,[4,5,6,7],AMOUNT);
 const entries=inPeriod(usageEntries(movements),month);
 for(const [group,label,show] of [['work','Ish turi',v=>n.work(v)||ui('Ko‘rsatilmagan')],['brigade','Brigada',n.person],['floor','Blok / qavat',v=>v||ui('Ko‘rsatilmagan')]]){
  const s=w.addWorksheet(ui(label).replace('/','-').slice(0,31));title(s,`${ui('Sarf tahlili')}: ${ui(label)} — ${scope}, ${period}`,6);
  const rows=analyse(entries,group,prices).map(r=>[show(r.group),n.project(r.projectId),n.item(r.itemId),n.unit(r.itemId),q(r.quantity),...(prices?[r.value===null?ui('Narx kiritilmagan'):r.value/100]:[])]).sort((x,y)=>String(x[0]).localeCompare(String(y[0]))||String(x[2]).localeCompare(String(y[2])));
  table(s,[label,'Obyekt','Material','O‘lchov','Miqdor',...(prices?['Qiymat (so‘m)']:[])],rows,[26,22,30,10,14,18]);format(s,[5],AMOUNT);if(prices)format(s,[6],MONEY);
 }
 const e=w.addWorksheet(ui('Sarf yozuvlari'));title(e,`${ui('Sarf yozuvlari')} — ${scope}, ${period}`,8);
 table(e,['Sana','Obyekt','Brigada','Material','O‘lchov','Miqdor','Ish turi','Blok / qavat','Izoh'],entries.map(x=>[dateText(x.time),n.project(x.projectId),n.person(x.brigadierId),n.item(x.itemId),n.unit(x.itemId),q(x.quantity),n.work(x.workTypeId)||ui('Ko‘rsatilmagan'),[x.block,x.floor].filter(Boolean).join(' · '),x.note]),[14,22,24,28,10,12,22,18,44]);format(e,[6],AMOUNT);
 await save(w,`Zulfon-material-nazorati-${month||'barcha-davr'}.xlsx`);
}
