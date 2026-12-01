export const SCHEMA = 2;
export const MAX_IMAGE = 8 * 1024 * 1024;
export const IMAGE_TYPES = ['image/jpeg','image/png','image/webp','image/gif','image/avif'];
export const DEFAULT_CATEGORIES = ['Noun','Verb','Adjective','Pronoun','Grammar','Phrase','Shloka','Other'];
export const normalize = value => String(value ?? '').normalize('NFC').trim();
export const fold = value => normalize(value).toLocaleLowerCase();
export const unique = values => [...new Map(values.map(normalize).filter(Boolean).map(v=>[fold(v),v])).values()];
export const tagsFrom = value => unique(String(value).split(',')).slice(0,40);
export function createId() {
  if (typeof globalThis.crypto.randomUUID === 'function') return globalThis.crypto.randomUUID();
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64; bytes[8] = (bytes[8] & 63) | 128;
  const h = Array.from(bytes, b => b.toString(16).padStart(2,'0')).join('');
  return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');
}
export function quickEntries(text, category, makeId = createId, now = Date.now()) {
  const lines = String(text).split(/\r?\n/).map(normalize).filter(Boolean);
  if (!lines.length || lines.length > 500) throw Error('Enter 1 to 500 words or phrases.');
  return lines.map((title, i) => validateEntry({id:makeId(),kind:'word',title,category:normalize(category),meanings:[],tags:[],notes:'',image:null,favorite:false,createdAt:now,updatedAt:now+i}));
}
export function safeLink(value) {
  let url;
  try {
    if (typeof value === 'string' && value.length <= 4096) url = new URL(value);
  } catch {}
  if (!url || !['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
    throw Error('Enter an HTTP or HTTPS URL without sign-in details.');
  }
  return url.href;
}
export function validateEntry(e) {
  if (!e || typeof e !== 'object' || typeof e.id !== 'string' || !e.id || e.id.length > 100) throw Error('Invalid entry ID.');
  if (!['word','note','image','link'].includes(e.kind)) throw Error('Invalid entry type.');
  if (typeof e.title !== 'string' || !normalize(e.title) || e.title.length > 200) throw Error('Enter a title (maximum 200 characters).');
  if (typeof e.category !== 'string' || !normalize(e.category) || e.category.length > 60) throw Error('Enter a category (maximum 60 characters).');
  if (!Array.isArray(e.meanings) || e.meanings.length > 30 || e.meanings.some(m=>!m || typeof m.language !== 'string' || !normalize(m.language) || m.language.length>60 || typeof m.text !== 'string' || !normalize(m.text) || m.text.length>5000)) throw Error('Invalid meanings. Enter a language and meaning.');
  if (!Array.isArray(e.tags) || e.tags.length > 40 || e.tags.some(t=>typeof t !== 'string' || !normalize(t) || t.length>100)) throw Error('Invalid tags (maximum 40 tags, 100 characters each).');
  if (typeof e.notes !== 'string' || e.notes.length>30000 || typeof e.favorite !== 'boolean' || !Number.isFinite(e.createdAt) || !Number.isFinite(e.updatedAt)) throw Error('Invalid entry details.');
  if (e.image != null && (!(e.image instanceof Blob) || !IMAGE_TYPES.includes(e.image.type) || !e.image.size || e.image.size>MAX_IMAGE)) throw Error('Choose a supported image under 8 MB.');
  if (e.kind==='image' && !e.image) throw Error('An image reference needs an image.');
  if (e.kind==='link') safeLink(e.url);
  return e;
}
export function filterEntries(entries,{query='',category='',tag='',view='all'}={}) {
  const terms=fold(query).split(/\s+/).filter(Boolean);
  return entries.filter(e=>{
    if ((view==='links') !== (e.kind==='link')) return false;
    if(view==='images' && !e.image || view==='words' && e.kind!=='word' || view==='notes' && e.kind!=='note' || view==='favorites' && !e.favorite) return false;
    if(category && fold(e.category)!==fold(category) || tag && !e.tags.some(t=>fold(t)===fold(tag))) return false;
    const hay=fold([e.title,e.category,e.kind,e.url,e.notes,...e.tags,...e.meanings.flatMap(m=>[m.language,m.text])].join(' '));
    return terms.every(t=>hay.includes(t));
  }).sort((a,b)=>b.updatedAt-a.updatedAt || a.title.localeCompare(b.title));
}
export const pendingChanges = meta => Math.max(0,meta.revision-meta.backedUpRevision);
export const backupDue = meta => pendingChanges(meta)>=10;
