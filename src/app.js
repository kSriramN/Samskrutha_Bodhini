import {DEFAULT_CATEGORIES, IMAGE_TYPES, MAX_IMAGE, normalize, fold, unique, tagsFrom, validateEntry, filterEntries, pendingChanges, backupDue, safeLink, createId, quickEntries} from './domain.js';
import {IndexedLibrary} from './db.js';
import {encodeBackup,decodeBackup,downloadBackup} from './backup.js';
import {AppUpdates} from './updates.js';
import {setupTasks} from './tasks-ui.js';
import {VERSION} from './version.js';

const $=id=>document.getElementById(id);
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const icon=name=>{const n=document.createElementNS('http://www.w3.org/2000/svg','svg');const u=document.createElementNS(n.namespaceURI,'use');u.setAttribute('href',`#i-${name}`);n.append(u);n.setAttribute('aria-hidden','true');return n;};
const button=(text,cls,fn)=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',fn);return b;};
const db=new IndexedLibrary();
const state={section:'library',entries:[],tasks:[],meta:{revision:0,backedUpRevision:0,lastBackup:null},query:'',category:'',tag:'',view:'all',dismissedAt:-10,editing:null,selected:null,image:null};
let toastTimer,previewURL,viewerURL,ready=false,saving=false,backupBusy=false,updateReady=false;
const views=[['all','All'],['words','Words'],['notes','Notes'],['images','Images'],['favorites','Favourites']];
function toast(text){$('toast').textContent=text;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,4200);}
function errorText(e){return e?.name==='QuotaExceededError'?'Storage is full. Back up and free some space.':e?.message||'Something went wrong.';}
function show(id){if(!$(id).open)$(id).showModal();}
function close(id){if($(id).open)$(id).close();}
function chip(text,active,fn){const b=button(text,'chip'+(active?' active':''),fn);b.setAttribute('aria-pressed',String(active));return b;}
function selectedEntry(){return state.entries.find(e=>e.id===state.selected);}
function allCategories(){return unique([...DEFAULT_CATEGORIES,...state.entries.map(e=>e.category)]);}
async function refresh(){const snapshot=await db.snapshot();state.entries=snapshot.entries;state.tasks=snapshot.tasks;state.meta=snapshot.meta;render();}
function selectSection(section) {
  state.section=section;
  if (section!=='tasks') {
    state.view=section==='links'?'links':'all';
    state.category=state.tag=state.query=$('search').value='';
  }
  render();
}
function render(){
  const links=state.section==='links';
  $('tasks').hidden=state.section!=='tasks';
  $('library').hidden=state.section==='tasks';
  $('libraryHeading').textContent=links?'Links':'My library';
  $('search').placeholder=links?'Search links, categories, tags':'Search words, meanings, tags';
  $('search').setAttribute('aria-label',links?'Search links':'Search library');
  $('views').hidden=links;
  const quick=state.section==='library'&&['all','words'].includes(state.view);$('quickForm').hidden=!quick;$('addBtn').textContent=quick?'Quick add':'Add';
  if(state.category&&quick)$('quickCategory').value=state.category;
  $('categoryOptions').replaceChildren(...allCategories().map(c=>{const o=el('option');o.value=c;return o;}));
  for (const [section,id] of [['library','navLibrary'],['links','navLinks'],['tasks','navTasks']]) {
    const active=section===state.section;
    $(id).classList.toggle('active',active);
    $(id).setAttribute('aria-pressed',String(active));
  }
  if (state.section==='tasks') taskUI.render(state.tasks);
  const total=state.entries.filter(entry=>(entry.kind==='link')===(state.view==='links')).length;
  $('views').replaceChildren(...views.map(([key,label])=>{const b=button(label,'tab'+(state.view===key?' active':''),()=>{state.view=key;state.category='';state.tag='';render();});b.setAttribute('aria-pressed',String(state.view===key));return b;}));
  const inView=filterEntries(state.entries,{view:state.view});
  const cats=state.view==='all'||state.view==='words'?allCategories():unique(inView.map(e=>e.category));
  if(state.category&&!cats.some(c=>fold(c)===fold(state.category)))state.category='';
  $('categories').replaceChildren(chip('All categories',!state.category,()=>{state.category='';state.tag='';render();}),...cats.map(c=>chip(c,fold(state.category)===fold(c),()=>{state.category=fold(state.category)===fold(c)?'':c;state.tag='';render();})));
  const tags=unique(filterEntries(inView,{category:state.category}).flatMap(e=>e.tags));
  if(state.tag&&!tags.some(t=>fold(t)===fold(state.tag)))state.tag='';
  $('tags').hidden=!tags.length;$('tags').replaceChildren(el('span','filter-label','Tags'),...tags.map(t=>chip(t,fold(state.tag)===fold(t),()=>{state.tag=fold(state.tag)===fold(t)?'':t;render();})));
  const entries=filterEntries(state.entries,state);$('count').textContent=`${entries.length} ${links?(entries.length===1?'link':'links'):(entries.length===1?'entry':'entries')}${entries.length!==total?` of ${total}`:''}`;
  $('entries').replaceChildren(...entries.map(e=>{
    const b=button('','entry',()=>{state.selected=e.id;e.kind==='image'||state.view==='images'?openImage(e):openDetail(e);});
    if(e.kind==='word'&&state.view!=='images')b.classList.add('compact-entry');
    const picture=el('span',`entry-icon ${e.kind}`);if(e.kind==='word'&&state.view!=='images')picture.textContent=[...e.title][0];else picture.append(icon(e.image?'image':'book'));
    const body=el('span','entry-text');const title=el('span','entry-title',e.title);title.dir='auto';body.append(title);
    if(e.kind!=='image'&&state.view!=='images'){const summary=e.meanings.map(m=>m.text).join(' · ')||e.notes||e.url;if(summary){const s=el('span','entry-meaning',summary);s.dir='auto';body.append(s);}}
    body.append(el('span','entry-meta',[e.category,...e.tags].join(' · ')));b.append(picture,body);if(e.favorite)b.append(el('span','favorite','★'));b.append(icon('chevron'));return b;
  }));
  $('empty').hidden=entries.length>0;$('emptyTitle').textContent=total?(links?'No matching links':'No matching entries'):(links?'No saved links':'Your Sanskrit space');$('emptyText').textContent=total?'Try another search or category.':(links?'Save a Sanskrit learning resource.':'Save your first word, note or image.');$('emptyAdd').textContent=links?'Add a link':'Add an entry';$('emptyAdd').hidden=total>0;
  const due=backupDue(state.meta),pending=pendingChanges(state.meta);$('backupDot').hidden=!due;$('reminder').hidden=!due||state.meta.revision-state.dismissedAt<10;$('reminderText').textContent=`${pending} changes since your last backup.`;
  $('backupStatus').textContent=state.meta.lastBackup?`${pending} changes · Last: ${new Date(state.meta.lastBackup).toLocaleDateString()}`:`${pending} changes · No confirmed backup`;
}
function addMeaning(language='',meaning=''){
  if($('meanings').children.length>=30)return toast('Maximum 30 meanings per entry.');
  const row=el('div','meaning-row');const l=el('input');l.placeholder='Language';l.setAttribute('aria-label','Language');l.setAttribute('list','languages');l.maxLength=60;l.value=language;l.dir='auto';
  const m=el('input');m.placeholder='Meaning';m.setAttribute('aria-label','Meaning');m.maxLength=5000;m.value=meaning;m.dir='auto';const remove=button('','icon-btn',()=>row.remove());remove.setAttribute('aria-label','Remove meaning');remove.append(icon('x'));row.append(l,m,remove);$('meanings').append(row);
}
function preview(){if(previewURL)URL.revokeObjectURL(previewURL);previewURL=null;$('imagePreview').hidden=!state.image;if(state.image){previewURL=URL.createObjectURL(state.image);$('previewImg').src=previewURL;}else $('previewImg').removeAttribute('src');}
function edit(e=null){if(!ready||saving)return;close('viewer');close('detail');state.editing=e?.id??null;state.image=e?.image??null;$('entryForm').reset();$('editorTitle').textContent=e?(e.kind==='link'?'Edit link':'Edit entry'):(state.section==='links'?'New link':'New entry');$('kind').value=e?.kind??(state.view==='links'?'link':state.view==='images'?'image':state.view==='notes'?'note':'word');$('entryTitle').value=e?.title??'';$('entryURL').value=e?.kind==='link'?e.url:'';$('category').value=e?.category??state.category??'';$('entryTags').value=e?.tags.join(', ')??'';$('notes').value=e?.notes??'';$('editorError').textContent='';$('categoryOptions').replaceChildren(...allCategories().map(c=>{const o=el('option');o.value=c;return o;}));$('meanings').replaceChildren();if(e?.meanings.length)e.meanings.forEach(m=>addMeaning(m.language,m.text));else if($('kind').value==='word')addMeaning('Telugu');kindChanged();show('editor');}
function kindChanged(){
  const isLink=$('kind').value==='link';
  for (const id of ['meaningControls','meanings','imageField']) $(id).hidden=isLink;
  $('linkField').hidden=!isLink;
  $('entryURL').required=isLink;
  $('entryURL').disabled=!isLink;
  preview();
  if (isLink) $('imagePreview').hidden=true;
  const isImage=$('kind').value==='image';$('imageInput').required=isImage&&!state.image;$('entryTitle').placeholder=isLink?'e.g. Sanskrit dictionary':isImage?'e.g. राम शब्दरूपम्':'e.g. गच्छति';if(isImage&&!$('category').value)$('category').value='Grammar';}
function openDetail(e){state.selected=e.id;const body=$('detailBody');body.replaceChildren();const heading=el('h2','detail-title',e.title);heading.dir='auto';body.append(heading);const chips=el('div','detail-chiprow');for(const c of [e.category,...e.tags])chips.append(el('span','chip',c));body.append(chips);
  if(e.kind==='link'){
    const link=el('a','secondary external-link','Open link');
    link.href=safeLink(e.url);
    link.target='_blank';
    link.rel='noopener noreferrer';
    body.append(el('span','muted link-url',link.href),link);
  }
  for(const m of e.meanings){const f=el('div','detail-field');const p=el('p',null,m.text);p.dir='auto';f.append(el('small',null,m.language),p);body.append(f);}if(e.notes){const f=el('div','detail-field');const p=el('p',null,e.notes);p.dir='auto';f.append(el('small',null,'Notes'),p);body.append(f);}if(e.image){const b=button('','image-open',()=>{close('detail');openImage(e);});b.append(icon('image'),el('span',null,'Open image'));body.append(b);}$('favoriteBtn').hidden=e.kind==='link';$('favoriteBtn').textContent=e.favorite?'★':'☆';$('favoriteBtn').setAttribute('aria-pressed',String(e.favorite));show('detail');}
function openImage(e){if(!e.image)return;state.selected=e.id;if(viewerURL)URL.revokeObjectURL(viewerURL);viewerURL=URL.createObjectURL(e.image);$('viewerTitle').textContent=e.title;$('fullImage').src=viewerURL;$('fullImage').alt=e.title;$('viewer').querySelector('.viewer-body').classList.remove('zoomed');$('viewerZoom').textContent='Zoom in';show('viewer');}
async function deleteSelected(){const e=selectedEntry();if(!e||!confirm(`Delete “${e.title}”?`))return;try{await db.remove(e.id);close('detail');close('viewer');await refresh();toast('Entry deleted.');}catch(err){toast(errorText(err));}}
async function backup(){if(!ready||backupBusy)return;backupBusy=true;try{const snapshot=await db.snapshot();const text=await encodeBackup(snapshot);if(new Blob([text]).size>150*1024*1024)throw Error('Library exceeds the 150 MB backup limit. Reduce large images before continuing.');downloadBackup(text);if(confirm('Backup file exported. Confirm only if you saved the file to Downloads or Files.')){await db.markBackup(snapshot.meta.revision);state.dismissedAt=-10;await refresh();toast('Backup confirmed.');}else toast('Backup reminder remains active.');}catch(e){toast(errorText(e));}finally{backupBusy=false;}}
const updates=new AppUpdates(()=>{updateReady=true;$('updateBtn').querySelector('strong').textContent='Install available update';$('updateStatus').textContent='New version ready to install.';});
async function checkUpdate(){if(saving||backupBusy||taskUI.busy||$('editor').open||$('taskEditor').open)return toast('Finish editing or backup first.');$('updateBtn').disabled=true;try{if(!updateReady){$('updateStatus').textContent='Checking for updates…';const status=await updates.check();if(status==='current'){$('updateStatus').textContent='You are on the latest deployed version.';return;}updateReady=true;}if(confirm('Install the latest version now? Your saved data will be kept.')){if(!updates.apply())throw Error('Update no longer pending. Reopen the app and try again.');$('updateStatus').textContent='Installing…';}else $('updateStatus').textContent='Update ready when you are.';}catch(e){$('updateStatus').textContent=errorText(e);}finally{$('updateBtn').disabled=false;}}
const taskUI=setupTasks({db,refresh,toast,errorText,isReady:()=>ready});
function setup(){
  $('navLibrary').onclick=()=>selectSection('library');
  $('navLinks').onclick=()=>selectSection('links');
  $('navTasks').onclick=()=>selectSection('tasks');
  const dl=el('datalist');dl.id='languages';for(const v of ['Telugu','Hindi','English','Sanskrit','Tamil','Kannada','Malayalam','Marathi']){const o=el('option');o.value=v;dl.append(o);}document.body.append(dl);
  document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>close(b.dataset.close)));
  $('search').addEventListener('input',e=>{state.query=e.target.value;render();});$('addBtn').onclick=$('emptyAdd').onclick=()=>{$('quickForm').hidden?edit():$('quickText').focus();};
  $('quickDetails').onclick=()=>edit();
  $('quickForm').onsubmit=async event=>{event.preventDefault();if(!ready||saving)return;saving=true;$('quickSave').disabled=true;$('quickError').textContent='';try{const typed=normalize($('quickCategory').value);const category=allCategories().find(c=>fold(c)===fold(typed))??typed;const entries=quickEntries($('quickText').value,category);await db.saveMany(entries);$('quickText').value='';state.category=category;state.tag=state.query=$('search').value='';state.view='words';await refresh();toast(entries.length===1?'Word saved.':entries.length+' words saved.');$('quickText').focus();}catch(error){$('quickError').textContent=errorText(error);}finally{saving=false;$('quickSave').disabled=false;}};
  $('quickText').addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing&&event.target.value.indexOf('\n')===-1){event.preventDefault();$('quickForm').requestSubmit();}});$('addMeaning').onclick=()=>addMeaning();$('kind').onchange=kindChanged;
  $('editor').addEventListener('close',()=>{if(previewURL)URL.revokeObjectURL(previewURL);previewURL=null;$('previewImg').removeAttribute('src');state.image=null;});$('viewer').addEventListener('close',()=>{if(viewerURL)URL.revokeObjectURL(viewerURL);viewerURL=null;$('fullImage').removeAttribute('src');});
  $('imageInput').onchange=()=>{const f=$('imageInput').files[0];if(!f)return;if(!IMAGE_TYPES.includes(f.type)||!f.size||f.size>MAX_IMAGE){$('editorError').textContent='Choose a supported image under 8 MB.';$('imageInput').value='';return;}state.image=f;$('editorError').textContent='';kindChanged();};$('removeImage').onclick=()=>{state.image=null;$('imageInput').value='';kindChanged();};
  $('entryForm').onsubmit=async event=>{event.preventDefault();if(saving)return;saving=true;$('saveBtn').disabled=true;try{const old=state.entries.find(e=>e.id===state.editing);const kind=$('kind').value;const isLink=kind==='link';const meanings=isLink?[]:[...$('meanings').children].map(row=>{const [l,m]=row.querySelectorAll('input');return {language:normalize(l.value),text:normalize(m.value)};}).filter(m=>m.text);const cat=normalize($('category').value);const entry=validateEntry({id:old?.id??createId(),kind,...(isLink?{url:safeLink($('entryURL').value)}:{}),title:normalize($('entryTitle').value),category:allCategories().find(c=>fold(c)===fold(cat))??cat,meanings,tags:tagsFrom($('entryTags').value),notes:normalize($('notes').value),image:isLink?null:state.image,favorite:old?.favorite??false,createdAt:old?.createdAt??Date.now(),updatedAt:Date.now()});await db.save(entry);close('editor');state.category='';state.tag='';state.query='';$('search').value='';state.section=isLink?'links':'library';state.view=isLink?'links':entry.kind==='image'?'images':entry.kind==='note'?'notes':'words';await refresh();toast(old?'Entry updated.':'Entry saved.');}catch(e){$('editorError').textContent=errorText(e);}finally{saving=false;$('saveBtn').disabled=false;}};
  $('editBtn').onclick=$('viewerEdit').onclick=()=>{const e=selectedEntry();if(e)edit(e);};$('deleteBtn').onclick=deleteSelected;$('favoriteBtn').onclick=async()=>{const e=selectedEntry();if(!e)return;try{await db.save({...e,favorite:!e.favorite,updatedAt:Date.now()});await refresh();openDetail(selectedEntry());}catch(err){toast(errorText(err));}};
  $('viewerZoom').onclick=()=>{const z=$('viewer').querySelector('.viewer-body').classList.toggle('zoomed');$('viewerZoom').textContent=z?'Zoom out':'Zoom in';};$('viewerDelete').onclick=deleteSelected;
  $('settingsBtn').onclick=()=>show('settings');$('aboutBtn').onclick=()=>{close('settings');show('about');};$('backupBtn').onclick=$('settingsBackup').onclick=$('reminderBackup').onclick=backup;$('dismissReminder').onclick=()=>{state.dismissedAt=state.meta.revision;render();};$('restoreBtn').onclick=()=>$('restoreInput').click();
  $('restoreInput').onchange=async()=>{const f=$('restoreInput').files[0];$('restoreInput').value='';if(!f)return;try{if(f.size>150*1024*1024)throw Error('Backup is too large for this importer (150 MB limit).');const data=decodeBackup(await f.text());const scope=data.tasks===null?'library entries. Your links and tasks will be kept.':'library entries, links and tasks.';if(!confirm(`Restore this backup and replace your current ${scope} This cannot be undone. Back up current data first if needed.`))return;await db.restore(data);state.section='library';state.category=state.tag=state.query='';state.view='all';$('search').value='';await refresh();toast('Backup restored.');}catch(e){toast(errorText(e));}};
  $('persistBtn').onclick=async()=>{try{const granted=await navigator.storage?.persist?.();toast(granted?'Persistent storage granted.':'Persistent storage not granted or unsupported. Keep backups.');}catch(e){toast(errorText(e));}};
  $('updateBtn').onclick=checkUpdate;$('version').textContent=`Version ${VERSION}`;
}
setup();
try{await refresh();ready=true;}catch(e){$('empty').hidden=false;$('emptyTitle').textContent='Storage unavailable';$('emptyText').textContent=errorText(e);$('emptyAdd').hidden=true;$('addBtn').disabled=true;toast(errorText(e));}
updates.start().then(ok=>{if(!ok)$('updateStatus').textContent='Offline updates are unavailable in this browser.';}).catch(e=>$('updateStatus').textContent=errorText(e));
window.addEventListener('focus',()=>{if(ready&&!saving&&!taskUI.busy&&!$('editor').open&&!$('taskEditor').open)refresh().catch(e=>toast(errorText(e)));});
