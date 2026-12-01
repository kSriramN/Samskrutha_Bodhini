import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateEntry,filterEntries,tagsFrom,backupDue,pendingChanges} from '../src/domain.js';
import {decodeBackup,encodeBackup} from '../src/backup.js';
import {progress,validateTask} from '../src/tasks.js';
const word={id:'1',kind:'word',title:'गच्छति',category:'Verb',meanings:[{language:'Telugu',text:'వెళ్తాడు'},{language:'English',text:'goes'}],tags:['daily'],notes:'',image:null,favorite:true,createdAt:1,updatedAt:2};
test('multilingual search and category/tag filtering',()=>{assert.equal(filterEntries([word],{query:'వెళ్తాడు',category:'verb',tag:'DAILY'}).length,1);assert.equal(filterEntries([word],{query:'goes daily',view:'favorites'}).length,1);assert.equal(filterEntries([word],{view:'images'}).length,0);assert.equal(filterEntries([word],{query:'missing'}).length,0);});
test('tag deduplication',()=>assert.deepEqual(tagsFrom('daily, Daily, , व्याकरणम्'),['Daily','व्याकरणम्']));
test('image references need a supported image',()=>{assert.throws(()=>validateEntry({...word,kind:'image'}));assert.throws(()=>validateEntry({...word,image:new Blob(['a'],{type:'image/svg+xml'})}));assert.doesNotThrow(()=>validateEntry({...word,kind:'image',image:new Blob(['a'],{type:'image/png'})}));});
test('validation rejects invalid fields',()=>{assert.throws(()=>validateEntry({...word,title:''}));assert.throws(()=>validateEntry({...word,meanings:[{language:'',text:'hello'}]}));assert.throws(()=>validateEntry({...word,category:''}));});
test('backup due at ten mutations since confirmed snapshot',()=>{assert.equal(backupDue({revision:19,backedUpRevision:10}),false);assert.equal(backupDue({revision:20,backedUpRevision:10}),true);assert.equal(pendingChanges({revision:21,backedUpRevision:20}),1);});
test('backup validation and image reconstruction',async()=>{const wrap=entries=>JSON.stringify({format:'sanskritam-backup',schema:1,entries});const [e]=decodeBackup(wrap([{...word,image:'data:image/png;base64,YWJj'}])).entries;assert.equal(await e.image.text(),'abc');assert.equal(e.image.type,'image/png');assert.throws(()=>decodeBackup(wrap([word,word])));assert.throws(()=>decodeBackup(wrap([{...word,image:'data:text/html;base64,YQ=='}])));assert.throws(()=>decodeBackup('{}'));});

test('links are searchable in their collection and allow only web URLs',()=>{
  const link=validateEntry({...word,id:'link',kind:'link',url:'https://example.com/dictionary',title:'Dictionary'});
  assert.deepEqual(filterEntries([word,link],{view:'links',query:'example.com daily'}),[link]);
  assert.deepEqual(filterEntries([word,link]),[word]);
  for(const url of ['javascript:alert(1)','data:text/plain,hello','https://name:password@example.com','//example.com']){
    assert.throws(()=>validateEntry({...link,url}));
  }
});

test('calendar totals, points and streaks across month boundaries',()=>{
  const make=(id,day,completed=true)=>validateTask({id,day,title:'Read',completed});
  const tasks=[make('1','2024-02-28'),make('2','2024-02-29'),make('3','2024-02-29'),make('4','2024-03-01',false)];
  const weekly=progress(tasks,'2024-03-01','week','2024-03-01');
  assert.equal(weekly.days[0].day,'2024-02-26');
  assert.equal(weekly.days.at(-1).day,'2024-03-03');
  assert.equal(weekly.streak,2);
  assert.equal(weekly.points,30);
  assert.equal(progress(tasks,'2024-02-29','month','2024-03-02').days.length,29);
  assert.equal(progress(tasks,'2024-02-29','month','2024-03-02').streak,0);
  assert.throws(()=>make('5','2025-02-29'));
});

test('v2 backup round trips completed tasks and rejects corrupt task data',async()=>{
  const task=validateTask({id:'task',title:'Read',day:'2024-02-29',completed:true});
  const data={entries:[word],tasks:[task]};
  assert.deepEqual(decodeBackup(await encodeBackup(data)),data);
  assert.throws(()=>decodeBackup(JSON.stringify({format:'sanskritam-backup',schema:2,entries:[],tasks:[task,task]})));
  assert.equal(decodeBackup(JSON.stringify({format:'sanskritam-backup',schema:1,entries:[]})).tasks,null);
});
