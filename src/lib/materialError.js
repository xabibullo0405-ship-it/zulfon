// Shown by the screens that need the material control SQL (work types, requests, consumption_data).
export const MATERIAL_MIGRATION='Material bo‘limlari uchun 202612020001_material_control.sql migratsiyasini bajaring.';
export const materialError=e=>(e.code==='PGRST202'||e.code==='42P01'||e.message==='Operation not allowed')?MATERIAL_MIGRATION:e.message;
