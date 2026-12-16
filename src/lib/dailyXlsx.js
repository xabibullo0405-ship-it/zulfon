import {ui} from '../i18n/index.js';
import {book,table,title,save,qty} from './materialXlsx.js';
import {MATERIAL_HEAD,USAGE_HEAD,siteName,place,typeName,statusName} from './dailyText.js';
export function dailyWorkbook(daily){
 const w=book(),sheet=(name,head,rows,widths)=>{const s=w.addWorksheet(ui(name).slice(0,31));title(s,`${ui(name)}, ${daily.date}`,head.length);table(s,head,rows,widths);return s};
 sheet('Materiallar',['Obyekt',...MATERIAL_HEAD],daily.sites.flatMap(s=>s.materials.map(m=>[siteName(s),m.name,m.unit,qty(m.received),qty(m.issued),qty(m.returned),qty(m.used),qty(m.stock)])),[24,30,10,12,18,12,12,22]);
 sheet('Sarf yozuvlari',['Obyekt',USAGE_HEAD[0],USAGE_HEAD[1],'O‘lchov',...USAGE_HEAD.slice(2)],daily.sites.flatMap(s=>s.usage.map(u=>[siteName(s),u.brigadier,u.material,u.unit,qty(u.quantity),place(u),u.note])),[24,26,28,10,12,34,44]);
 const r=sheet('Ish hisobotlari',['Obyekt','Xodim','Turi','Holat:','Hisobot nomi','Bajarilgan ishlar'],daily.sites.flatMap(s=>s.reports.map(x=>[siteName(s),x.author,typeName(x),statusName(x),x.title,x.text])),[24,26,14,26,34,80]);
 r.getColumn(6).alignment={wrapText:true,vertical:'top'};
 return w;
}
export const downloadDailyWorkbook=daily=>save(dailyWorkbook(daily),`Zulfon-kunlik-${daily.date}.xlsx`);
