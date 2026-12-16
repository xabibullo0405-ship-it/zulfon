// A4 pages with wrapped text and tables, shared by the daily and concrete reports.
import {PDFDocument,rgb} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import {ui} from '../i18n/index.js';
const width=595,height=842,margin=36,full=width-2*margin;
export async function pdfSheet({title,fontBytes,boldFontBytes}){
 const doc=await PDFDocument.create();doc.registerFontkit(fontkit);
 const font=await doc.embedFont(fontBytes,{subset:true}),bold=await doc.embedFont(boldFontBytes,{subset:true});
 doc.setTitle(title);doc.setCreator('Zulfon');
 const ink=rgb(.18,.24,.2),line=rgb(.8,.83,.8);
 let page,y;
 const newPage=()=>{page=doc.addPage([width,height]);y=height-margin;page.drawText('ZULFON',{x:margin,y:y-10,size:13,font:bold,color:rgb(.13,.25,.2)});y-=30};
 // Words longer than the column (URLs, long codes) are broken by characters.
 const wrap=(value,size,face,max)=>{const out=[];for(const paragraph of String(value??'').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\r\t]/g,' ').split('\n')){let row='';
   for(const word of paragraph.split(/ +/)){if(face.widthOfTextAtSize(row+(row?' ':'')+word,size)<=max){row+=(row?' ':'')+word;continue}if(row)out.push(row);row='';for(const char of word){if(face.widthOfTextAtSize(row+char,size)>max){out.push(row);row=''}row+=char}}
   out.push(row)}return out};
 const write=(value,size,face,gap)=>{for(const row of wrap(value,size,face,full)){if(y<margin+size*1.6)newPage();page.drawText(row,{x:margin,y:y-size,size,font:face,color:ink});y-=size*1.45}y-=gap};
 newPage();
 return {
  text:(value,{size=10,strong=false,gap=0}={})=>write(value,size,strong?bold:font,gap),
  // Starts a new page when less than `space` points are left.
  keep:space=>{if(y<margin+space)newPage()},
  gap:space=>{y-=space},
  // Heading is repeated on every page; a row never splits unless it is taller than a page. numeric columns align right.
  table(head,rows,widths,numeric=[]){
   const size=8,step=11,cells=(values,face)=>values.map((v,i)=>wrap(v,size,face,widths[i]-6));
   const draw=(wrapped,face,from,count)=>{let x=margin;wrapped.forEach((list,i)=>{list.slice(from,from+count).forEach((row,k)=>page.drawText(row,{x:numeric.includes(i)?x+widths[i]-6-face.widthOfTextAtSize(row,size):x,y:y-size-k*step,size,font:face,color:ink}));x+=widths[i]});y-=count*step+4;page.drawLine({start:{x:margin,y:y+1},end:{x:width-margin,y:y+1},thickness:.5,color:line});y-=3};
   const header=cells(head.map(h=>ui(h)),bold),headLines=Math.max(...header.map(c=>c.length)),heading=()=>draw(header,bold,0,headLines);
   if(y<margin+(headLines+2)*step+14)newPage();heading();
   for(const values of rows){const wrapped=cells(values,font),total=Math.max(...wrapped.map(c=>c.length));let from=0;
    while(from<total){const room=Math.floor((y-margin-8)/step);if(room<Math.min(total-from,4)){newPage();heading();continue}const count=Math.min(room,total-from);draw(wrapped,font,from,count);from+=count}}
   y-=8;
  },
  save(){doc.getPages().forEach((p,i)=>p.drawText(`${i+1} / ${doc.getPageCount()}`,{x:width-margin-40,y:18,size:8,font,color:rgb(.5,.55,.48)}));return doc.save()},
 };
}
// Browser only: loads the DejaVu fonts, builds the file and starts the download.
export async function downloadPdf(build,filename){
 const getFont=async url=>{const response=await fetch(url);if(!response.ok)throw new Error(ui('PDF shrifti yuklanmadi.'));return new Uint8Array(await response.arrayBuffer())};
 const [fontBytes,boldFontBytes]=await Promise.all([getFont(new URL('../assets/DejaVuSans.ttf',import.meta.url)),getFont(new URL('../assets/DejaVuSans-Bold.ttf',import.meta.url))]);
 const url=URL.createObjectURL(new Blob([await build({fontBytes,boldFontBytes})],{type:'application/pdf'}));const a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
