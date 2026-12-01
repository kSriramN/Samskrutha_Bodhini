import {validateEntry} from './domain.js';
const NAME='sanskritam-library', VERSION=1;
const initial={key:'state',revision:0,backedUpRevision:0,lastBackup:null};
const req=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
const done=t=>new Promise((resolve,reject)=>{t.oncomplete=resolve;t.onabort=t.onerror=()=>reject(t.error??Error('Storage transaction failed.'));});
export class IndexedLibrary {
  async open(){
    if(this.db)return;
    this.db=await new Promise((resolve,reject)=>{const r=indexedDB.open(NAME,VERSION);r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains('entries'))d.createObjectStore('entries',{keyPath:'id'});if(!d.objectStoreNames.contains('meta'))d.createObjectStore('meta',{keyPath:'key'}).put(initial);};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Close other Sanskritam tabs and reload.'));});
    this.db.onversionchange=()=>{this.db.close();this.db=null;};
  }
  async snapshot(){await this.open();const t=this.db.transaction(['entries','meta'],'readonly');const d=done(t);const [entries,meta]=await Promise.all([req(t.objectStore('entries').getAll()),req(t.objectStore('meta').get('state'))]);await d;return {entries,meta:meta??{...initial}};}
  async change(operation){await this.open();const t=this.db.transaction(['entries','meta'],'readwrite');const d=done(t);const m=t.objectStore('meta');try{const state=await req(m.get('state'))??{...initial};operation(t.objectStore('entries'));state.revision++;m.put(state);await d;return state;}catch(e){try{t.abort();}catch{}await d.catch(()=>{});throw e;}}
  async save(entry){validateEntry(entry);return this.change(s=>s.put(entry));}
  async remove(id){return this.change(s=>s.delete(id));}
  async restore(entries){entries.forEach(validateEntry);return this.change(s=>{s.clear();for(const e of entries)s.put(e);});}
  async markBackup(revision){await this.open();const t=this.db.transaction('meta','readwrite');const d=done(t),s=t.objectStore('meta');const state=await req(s.get('state'))??{...initial};state.backedUpRevision=Math.max(state.backedUpRevision,Math.min(revision,state.revision));state.lastBackup=new Date().toISOString();s.put(state);await d;}
}
