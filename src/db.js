import {validateEntry} from './domain.js';
import {validateTask} from './tasks.js';
const NAME='sanskritam-library', VERSION=2;
const initial={key:'state',revision:0,backedUpRevision:0,lastBackup:null};
const req=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
const done=t=>new Promise((resolve,reject)=>{t.oncomplete=resolve;t.onabort=t.onerror=()=>reject(t.error??Error('Storage transaction failed.'));});
export class IndexedLibrary {
  async open(){
    if(this.db)return;
    this.db=await new Promise((resolve,reject)=>{const r=indexedDB.open(NAME,VERSION);r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains('entries'))d.createObjectStore('entries',{keyPath:'id'});if(!d.objectStoreNames.contains('meta'))d.createObjectStore('meta',{keyPath:'key'}).put(initial);if(!d.objectStoreNames.contains('tasks'))d.createObjectStore('tasks',{keyPath:'id'});};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Close other Sanskritam tabs and reload.'));});
    this.db.onversionchange=()=>{this.db.close();this.db=null;};
  }
  async snapshot(){await this.open();const t=this.db.transaction(['entries','tasks','meta'],'readonly');const d=done(t);const [entries,tasks,meta]=await Promise.all([req(t.objectStore('entries').getAll()),req(t.objectStore('tasks').getAll()),req(t.objectStore('meta').get('state'))]);await d;return {entries,tasks,meta:meta??{...initial}};}
  async change(operation){await this.open();const t=this.db.transaction(['entries','tasks','meta'],'readwrite');const d=done(t);const m=t.objectStore('meta');try{const state=await req(m.get('state'))??{...initial};const changed=await operation(t.objectStore('entries'),t.objectStore('tasks'));if(changed!==false){state.revision+=typeof changed==='number'?changed:1;m.put(state);}await d;return state;}catch(e){try{t.abort();}catch{}await d.catch(()=>{});throw e;}}
  async save(entry){validateEntry(entry);return this.change(s=>s.put(entry));}
  async saveMany(entries){entries.forEach(validateEntry);return this.change(s=>{for(const entry of entries)s.add(entry);return entries.length;});}
  async remove(id){return this.change(s=>s.delete(id));}
  async saveTask(task, editing) {
    validateTask(task);
    return this.change(async (_, tasks) => {
      const current = await req(tasks.get(task.id));
      if (editing && !current) throw Error('This task was deleted.');
      tasks.put({...task, completed: current?.completed ?? false});
    });
  }
  async setTaskCompleted(id, completed) {
    return this.change(async (_, tasks) => {
      const task = await req(tasks.get(id));
      if (!task || task.completed === completed) return false;
      tasks.put({...task, completed});
    });
  }
  async removeTask(id) {
    return this.change(async (_, tasks) => {
      if (!await req(tasks.getKey(id))) return false;
      tasks.delete(id);
    });
  }
  async restore({entries, tasks}) {
    entries.forEach(validateEntry);
    tasks?.forEach(validateTask);
    return this.change(async (entryStore, taskStore) => {
      if (tasks === null) {
        const current = await req(entryStore.getAll());
        const links = current.filter(entry => entry.kind === 'link');
        const restoredIds = new Set(entries.map(entry => entry.id));
        if (links.some(link => restoredIds.has(link.id))) throw Error('A backup entry conflicts with a saved link.');
        entryStore.clear();
        for (const link of links) entryStore.put(link);
      } else {
        entryStore.clear();
        taskStore.clear();
        for (const task of tasks) taskStore.put(task);
      }
      for (const entry of entries) entryStore.put(entry);
    });
  }
  async markBackup(revision){await this.open();const t=this.db.transaction('meta','readwrite');const d=done(t),s=t.objectStore('meta');const state=await req(s.get('state'))??{...initial};state.backedUpRevision=Math.max(state.backedUpRevision,Math.min(revision,state.revision));state.lastBackup=new Date().toISOString();s.put(state);await d;}
}
