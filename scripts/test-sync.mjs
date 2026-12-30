import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const pack=readFileSync('app/packing.js','utf8');
const cloud=readFileSync('app/cloud.js','utf8');
const tasks=readFileSync('app/tasks.js','utf8');
const part=(src,first,last)=>src.slice(src.indexOf(first),src.indexOf(last,src.indexOf(first)+1));
const access={family_id:'family',role:'member'};
const state=new Map();
const trip={id:'trip',organiser:'me',departure:'2027-01-01',
  items:[{id:'one',packed:false,returnable:true},{id:'two',packed:false},{id:'todo',category:'todo',packed:false}],
  shopping:[{id:'milk',bought:false}],returning:[],returnExcluded:[]};
let server={id:trip.id,content:structuredClone(trip),revision:1};
let onWrite, onRead;
const ctx=vm.createContext({
  structuredClone, navigator:{onLine:true},location:{hash:''},document:{body:{}},editor:{open:false},device:null,
  data:{trips:[],active:null},baseline:new Map(),pending:{},syncWork:null,sharedKey:null,membership:null,
  currentTrip:()=>ctx.data.trips.find(t=>t.id===ctx.data.active),localKey:'test',TODO:'todo',
  render(){},notify(msg){if (!msg.startsWith("You have a new trip task")) throw Error(msg)},localStorage:{getItem:key=>state.get(key),setItem:(k,v)=>state.set(k,v)},
  cloud:{user:()=> 'me',membership:async()=>({...access}),tasks:async()=>[],
    trips:async()=>{const snapshot=structuredClone(server); const cb=onRead;onRead=null;cb?.();return [snapshot];},
    write:async(family,content,revision)=>{
      const cb=onWrite;onWrite=null;cb?.();
      if(revision!==server.revision)return null;
      server={...server,content:structuredClone(content),revision:revision+1};
      return structuredClone(server);
    }}
});
vm.runInContext(part(pack,'function load(','let data = load()')+
  part(pack,'function cacheForDevice','function remindersFor')+
  part(pack,'function refreshReturnItems','function showReturnList')+
  cloud.slice(cloud.indexOf('function mergeTrip'))+
  part(tasks,"'use strict';",'function knownFamilyPeople')+
  part(tasks,'function todoDone','function refreshChecklistTaskRows')+
  part(tasks,'function syncTasks','function refreshTaskView')+
  'function refreshTaskView(){}'+tasks.slice(tasks.indexOf('async function completeTripTask')),ctx);
const active=()=>ctx.currentTrip();
const drain=async()=>{while(ctx.syncWork)await ctx.syncWork;};
const tick=(index,value)=>{active().items[index].packed=value;ctx.refreshReturnItems(active());ctx.save();};
await ctx.connectFamily();
server.content.name='Changed by another traveller';
server.revision++;
await ctx.syncShared();
tick(0,true);
await drain();
await ctx.syncShared();
assert.equal(active().items[0].packed,true,'tick lost after a family refresh');
assert.equal(server.content.items[0].packed,true);
active().returning[0].home=true;
active().shopping[0].bought=true;
tick(2,true);
await drain();
await ctx.connectFamily();
assert.ok(active().returning[0].home && active().shopping[0].bought && active().items[2].packed);
onWrite=()=>tick(1,false);
tick(1,true);
await drain();
await ctx.syncShared();
assert.equal(server.content.items[1].packed,false,'untick during save was lost');
onRead=()=>tick(1,true);
await ctx.syncShared();
await drain();
assert.equal(server.content.items[1].packed,true,'tap during poll should sync promptly');
// A tap between a successful write and the final read must not undo changes
// another family member made before that write.
server.content.items[1].packed=false;
server.revision++;
onWrite=()=>{onRead=()=>tick(2,true);};
tick(2,false);
await drain();
assert.equal(server.content.items[1].packed,false,'overwrote another traveller during final read');
assert.equal(server.content.items[2].packed,true);
tick(1,true);
await drain();
onWrite=()=>{server.content.items[1].packed=false;server.revision++;};
tick(2,false);
await drain();
assert.equal(server.content.items[1].packed,false);
assert.equal(server.content.items[2].packed,false);
ctx.navigator.onLine=false;
await ctx.connectFamily();
tick(2,true);
assert.ok(ctx.pending.trip,'offline checkbox should be queued');
ctx.navigator.onLine=true;
await ctx.connectFamily();
assert.equal(server.content.items[2].packed,true);
console.log('PASS family refresh, return list, shopping, to-dos, fast taps, concurrent changes and offline retry');
const task={id:'assigned',assigned_to:'me',trip_id:'trip',completed:false};
ctx.cloud.tasks=async()=>[task];
await ctx.syncTasks();
let finish;
ctx.cloud.setTaskComplete=()=>new Promise(resolve=>finish=resolve);
const saving=ctx.completeTripTask({dataset:{taskComplete:task.id},checked:true});
await Promise.resolve();
assert.equal(ctx.todoDone({},task),true,'redraw while task is saving');
finish({...task,completed:true});
await saving;
assert.equal(ctx.taskCount(),0);
console.log('PASS assigned task stays checked during redraw');

const roster = {...trip,travellers:['me','darren'],guests:{mum:{shopping:'food',meals:true}}};
const edited = {...roster,travellers:[...roster.travellers,'brother']};
const latest = {...roster,travellers:['me'],guests:{mum:{shopping:'none',meals:false}}};
const mergedRoster = ctx.mergeTrip(roster,edited,latest);
assert.equal(mergedRoster.travellers.join(','),'me,brother');
assert.equal(mergedRoster.guests.mum.shopping,'none');
const personal = {...trip,guestAccess:{shopping:'food',meals:true},sharedShopping:[{id:'1',bought:false}]};
assert.equal(ctx.accessChanged(personal,trip),true);
assert.equal(ctx.accessChanged(trip,personal),true);
const combined = ctx.mergeTrip(personal,{...personal,sharedShopping:[{id:'1',bought:true}]},
  {...personal,sharedShopping:[...personal.sharedShopping,{id:'2',bought:false}]});
assert.equal(combined.sharedShopping.length,2);
assert.equal(combined.sharedShopping[0].bought,true);
console.log('PASS concurrent roster, guest transitions and shared shopping');
