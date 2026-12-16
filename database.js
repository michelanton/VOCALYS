// Bibliothèque locale IndexedDB : textes et fichiers audio.
const db = new Promise((resolve,reject)=>{const r=indexedDB.open('vocalys',1);r.onupgradeneeded=()=>r.result.createObjectStore('docs',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
async function op(mode,fn){const d=await db;return new Promise((resolve,reject)=>{const t=d.transaction('docs',mode),r=fn(t.objectStore('docs'));t.oncomplete=()=>resolve(r.result);t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error)})}
export const all=()=>op('readonly',s=>s.getAll());export const put=d=>op('readwrite',s=>s.put(d));export const remove=id=>op('readwrite',s=>s.delete(id));

// Suppression atomique de plusieurs documents.
export async function removeMany(ids){const d=await db;return new Promise((resolve,reject)=>{const t=d.transaction("docs","readwrite");for(const id of ids)t.objectStore("docs").delete(id);t.oncomplete=()=>resolve();t.onabort=()=>reject(t.error);t.onerror=()=>reject(t.error)})}
