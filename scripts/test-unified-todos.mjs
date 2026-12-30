import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const ctx = vm.createContext({
  location:{hash:''}, cloud:{user:()=> 'me'}, membership:{role:'owner'},
  TODO:'todo', document:{querySelector:()=>null}, window:{},
  icon:()=>'', escapeHtml:String, datesLabel:()=>'', formatDate:String,
  trip:{id:'a',name:'Trip',items:[
    {id:'1',category:'todo',assignedTo:'me',name:'Linked'},
    {id:'2',category:'todo',name:'Local',packed:true},
    {id:'3',category:'baby',name:'Cot'}
  ]},
  tasks:[
    {id:'1',trip_id:'a',assigned_to:'me',title:'Linked',completed:false},
    {id:'4',trip_id:'a',assigned_to:'other',title:'Standalone',due_on:'2027-01-01'},
    {id:'5',trip_id:'b',assigned_to:'me',title:'Other trip'}
  ]
});
const run = js=>vm.runInContext(js,ctx);
run(readFileSync(new URL('../app/tasks.js',import.meta.url),'utf8').replace(/^\uFEFF/,''));
run('tripTasks=tasks');
assert.equal(run('todoEntries(trip).map(r=>r.id).join()'),'1,2,4');
const html=run('todoPage(trip)');
assert.equal(html.split('id="linked-task-1"').length,2);
assert.match(html,/2 tasks left/);
assert.match(html,/Done \(1\)/);
assert.match(html,/Due 2027-01-01/);
assert.doesNotMatch(html,/Other trip|Cot/);
run("completingTasks.set('1',true)");
assert.match(run('todoPage(trip)'),/Done \(2\)/);
ctx.membership={role:'member'};
assert.doesNotMatch(run('todoPage(trip)'),/Standalone/);
ctx.membership={role:'owner'};
ctx.trip.guestAccess={};
assert.doesNotMatch(run('todoPage(trip)'),/Standalone/);
console.log('PASS unified list, linked assignments, pending completion, due dates and visibility');

