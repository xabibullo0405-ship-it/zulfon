import React from 'react';
import {ui} from './i18n/index.js';
const floors=n=>['Yerto‘la',...Array.from({length:Math.min(Number(n)||0,60)},(_,i)=>`${i+1}-qavat`),'Tom'];
const blocks=n=>Array.from({length:Math.min(Number(n)||0,26)},(_,i)=>`${String.fromCharCode(65+i)} blok`);
// Work type + block + floor, shared by usage records, requests and filing of old records.
export function PlaceFields({workTypes,project,values={}}){
 return <><label>{ui('Ish turi')}<select name="work" required defaultValue={values.workTypeId||''}><option value="" disabled>{ui('Ish turini tanlang')}</option>{workTypes.filter(w=>!w.archived).sort((a,b)=>a.name.localeCompare(b.name)).map(w=><option key={w.id} value={w.id}>{ui(w.name)}</option>)}</select></label>
  <div className="form-grid"><label>{ui('Blok')}<input name="block" list="place-blocks" maxLength={40} defaultValue={values.block||''}/></label><label>{ui('Qavat')}<input name="floor" list="place-floors" maxLength={40} defaultValue={values.floor||''}/></label></div>
  <datalist id="place-blocks">{blocks(project?.block_count).map(v=><option key={v} value={v}/>)}</datalist><datalist id="place-floors">{floors(project?.floor_count).map(v=><option key={v} value={v}/>)}</datalist></>;
}
// Before the material control migration there are no work types: keep the old free-text form.
export function UsageFields({workTypes=[],project}){
 if(!workTypes.length)return <label>{ui('Qayerda ishlatildi?')}<textarea name="note" required maxLength={1000} rows={3}/></label>;
 return <><PlaceFields workTypes={workTypes} project={project}/><label>{ui('Izoh (ixtiyoriy)')}<textarea name="note" maxLength={1000} rows={2} placeholder={ui('Masalan: tashqi devor')}/></label></>;
}
export function recordUsage(rpc,workTypes,base,form){
 if(!workTypes?.length)return rpc('consume_material',{...base,p_note:form.get('note')});
 return rpc('consume_material_detailed',{...base,p_work_type:form.get('work'),p_block:form.get('block')||'',p_floor:form.get('floor')||'',p_note:form.get('note')||''});
}
