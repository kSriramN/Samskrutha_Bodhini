import {SCHEMA,MAX_IMAGE,IMAGE_TYPES,validateEntry} from './domain.js';
import {validateTask} from './tasks.js';

const FORMAT='sanskritam-backup';
const toDataURL=blob=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.readAsDataURL(blob);});

export async function encodeBackup({entries, tasks}) {
  const encoded = await Promise.all(entries.map(async entry => ({
    ...entry, image: entry.image ? await toDataURL(entry.image) : null,
  })));
  return JSON.stringify({format: FORMAT, schema: SCHEMA, exportedAt: new Date().toISOString(), entries: encoded, tasks});
}

function decodeImage(value){if(value==null)return null;if(typeof value!=='string')throw Error('Invalid image in backup.');const m=/^data:([^;,]+);base64,([A-Za-z0-9+/=]+)$/.exec(value);if(!m || !IMAGE_TYPES.includes(m[1]) || m[2].length>Math.ceil(MAX_IMAGE/3)*4)throw Error('Invalid image in backup.');const binary=atob(m[2]);return new Blob([Uint8Array.from(binary,c=>c.charCodeAt(0))],{type:m[1]});}

function checkUnique(records, validate) {
  const ids = new Set();
  return records.map(record => {
    const item = validate(record);
    if (ids.has(item.id)) throw Error('Duplicate ID in backup.');
    ids.add(item.id);
    return item;
  });
}

export function decodeBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw Error('This is not a valid JSON backup.'); }
  if (!data || data.format !== FORMAT || ![1, SCHEMA].includes(data.schema) ||
      !Array.isArray(data.entries) || (data.schema === SCHEMA && !Array.isArray(data.tasks))) {
    throw Error('Unsupported Sanskritam backup format or version.');
  }
  const entries = checkUnique(data.entries, entry => {
    if (!entry || typeof entry !== 'object' || (data.schema === 1 && entry.kind === 'link')) {
      throw Error('Invalid entry in backup.');
    }
    return validateEntry({...entry, image: decodeImage(entry.image)});
  });
  return {entries, tasks: data.schema === 1 ? null : checkUnique(data.tasks, validateTask)};
}

export function downloadBackup(text){const name=`sanskritam-${new Date().toISOString().replace(/[:.]/g,'-')}.json`;const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);return name;}
