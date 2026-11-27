// Reports written without internet are kept on the device (IndexedDB) and sent later.
// Sending is safe to repeat: the report id is fixed, and photo upload/RPC are idempotent.
const DB='zulfon-offline',STORE='reports';
const open=()=>new Promise((resolve,reject)=>{
 if(typeof indexedDB==='undefined')return reject(new Error('IndexedDB yo‘q'));
 const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore(STORE,{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
});
const run=async(mode,fn)=>{const db=await open();try{return await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,mode),req=fn(tx.objectStore(STORE));tx.oncomplete=()=>resolve(req?.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)})}finally{db.close()}};
export const isNetworkError=e=>(typeof navigator!=='undefined'&&navigator.onLine===false)||/Failed to fetch|NetworkError|Load failed|network/i.test(String(e?.message||e));
export const enqueueReport=entry=>run('readwrite',s=>s.put({...entry,queuedAt:Date.now()}));
export const queuedReports=userId=>run('readonly',s=>s.getAll()).then(all=>(all||[]).filter(r=>r.userId===userId));
export const removeQueued=id=>run('readwrite',s=>s.delete(id));
// Sends every queued report of this user; stops quietly if the network is still down.
export async function flushQueue(userId,send){
 let sent=0;
 for(const entry of await queuedReports(userId).catch(()=>[])){
  try{await send(entry);await removeQueued(entry.id);sent++}catch(e){if(isNetworkError(e))break;/* Keep rejected reports; the user can see and retry them. */}
 }
 return sent;
}
