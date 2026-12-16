// Headings and labels shared by the screen, the Excel file and the PDF.
import {ui} from '../i18n/index.js';
export const MATERIAL_HEAD=['Material','O‘lchov','Kirim','Brigadaga berildi','Qaytarildi','Ishlatildi','Kun oxirida omborda'];
export const USAGE_HEAD=['Brigadir','Material','Miqdor','Ish turi va joy','Izoh'];
export const siteName=s=>s.name||ui('Obyekt biriktirilmagan');
export const place=u=>[u.work?ui(u.work):'',u.block,u.floor].filter(Boolean).join(' · ')||'—';
export const typeName=r=>ui(r.type==='morning'?'Ertalabki':'Yakuniy');
export const statusName=r=>ui({review:'Prorab tasdig‘i kutilmoqda',accepted:'Qabul qilindi',rejected:'Bekor qilingan'}[r.status]||r.status);
