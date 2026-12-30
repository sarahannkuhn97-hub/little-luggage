import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync('app/packing.js','utf8');
let sequence = 0;
const context = { id: () => String(++sequence), packingHeading: item => item.heading };
vm.runInNewContext(source.slice(source.indexOf('function checklistRows('), source.indexOf('function useChecklist(')), context);
const saved = {
  items: [
    {name:'Bibs', category:'baby', quantity:3, heading:'Feeding', note:'Blue', packed:true, needsBuying:true, bought:true},
    {name:'Cot', category:'baby'},
    {name:'Chargers', category:'parent', quantity:2},
    {name:'Fill up', category:'todo', assignedTo:'old assignee', packed:true},
  ],
  shopping:[{name:'Fruit',quantity:4,bought:true},{name:'Tea'}],
};
const original = JSON.stringify(saved);
const target = { items:[], age:'3', name:'New trip' };
const rows = context.checklistRows(saved);
context.applyChecklist(target,rows,new Set(['0','2','3','4']));
assert.deepEqual(target.items.map(item=>item.name),['Bibs','Chargers','Fill up']);
assert.equal(target.items[0].needsBuying,false);
assert.equal(target.items[0].note,'Blue');
assert.equal(target.items[0].heading,'Feeding');
assert.equal(target.items[0].quantity,3);
assert.equal(target.items[1].quantity,2);
assert.equal(target.shopping.length,1);
assert.equal(target.shopping[0].name,'Fruit');
assert.equal(target.shopping[0].quantity,4);
const all = [...target.items,...target.shopping];
assert.equal(new Set(all.map(item=>item.id)).size,4);
assert.ok(all.every(item=>!item.assignedTo && !item.packed && !item.bought));
assert.equal(JSON.stringify(saved),original);
assert.equal(target.age,'3');
console.log('PASS selective import and fresh packing, shopping and to-do state');

target.items[0].packed = true;
target.shopping[0].bought = true;
const pending = context.missingChecklistRows(target, rows);
assert.deepEqual(Array.from(pending, row => row.item.name), ['Cot', 'Tea']);
context.categories = {baby:'Baby', parent:'For you', todo:'To do'};
context.escapeHtml = text => text;
const picker = context.checklistGroups(rows, new Set(rows));
assert.doesNotMatch(picker, /To buy/);
assert.match(picker, /name="include" value="0" checked>/);
assert.match(picker, /name="include" value="4">/);
context.icon = () => '';
context.app = {querySelector:()=>null};
context.shopFilters = new Map();
vm.runInContext(source.slice(source.indexOf('function storeLabel('),source.indexOf('function storeFields(')),context);
vm.runInContext(source.slice(source.indexOf('function shoppingList('),source.indexOf('function saveShopping(')), context);
assert.doesNotMatch(context.shoppingList(target,target), /Bibs/);
target.items[0].needsBuying = true;
assert.match(context.shoppingList(target,target), /Bought: Bibs/);
console.log('PASS previous shopping flags reset and newly marked items appear in Shopping');
const markup = context.checklistGroups(rows, new Set(pending));
assert.match(markup, /name="include" value="1"/);
assert.match(markup, /name="include" value="5"/);
assert.doesNotMatch(markup, /Bibs|Fruit/);
assert.equal(context.applyChecklist(target, rows, new Set(['5'])), 1);
assert.equal(target.shopping[1].name, 'Tea');
const everyIndex = new Set(Array.from(rows.keys(), String));
assert.equal(context.applyChecklist(target, rows, everyIndex), 1);
assert.equal(context.applyChecklist(target, rows, everyIndex), 0);
assert.equal(target.items[0].packed, true);
assert.equal(target.items[0].needsBuying, true);
assert.equal(target.shopping[0].bought, true);
assert.equal(target.items.length, 4);
assert.equal(target.shopping.length, 2);
const repeated = context.checklistRows({items:[
  {name:' BIBS ', category:'baby', heading:'Feeding'},
  {name:'Bibs', category:'parent', heading:'Feeding'},
  {name:'Bibs', category:'baby', heading:'Spare bag'},
]});
assert.equal(context.missingChecklistRows(target,repeated).length, 2);
console.log('PASS partial and repeat imports, original indices, packing and purchase progress');

const destination = { id:'coast', items:[] };
const previous = { id:'paris', name:'Paris', items:saved.items };
context.data = {trips:[destination,previous,{id:'empty',items:[]}]};
vm.runInContext(source.slice(source.indexOf('function savedChecklists('),source.indexOf('function saveChecklistForm(')), context);
assert.equal(context.checklistSources(destination,false).length,0);
assert.equal(context.checklistSources(destination,true)[0],previous);
assert.equal(context.checklistContent(previous).items,previous.items);
previous.savedChecklist = saved;
assert.equal(context.checklistSources(destination,true).length,1);
assert.equal(context.checklistContent(previous),saved);
context.data.trips = [destination];
assert.equal(context.checklistSources(destination,true).length,0);
console.log('PASS Add with previous trips, saved copies and no available checklist');

const purchase = {id:'soap', name:'Soap', needsBuying:true, shopNames:['Clicks','Checkers']};
const tripList = {id:'test',items:[purchase],shopping:[{id:'milk',name:'Milk'}]};
const view = shop => {
  context.shopFilters.set(tripList.id,shop);
  return context.shoppingList(tripList,tripList);
};
assert.match(view('Clicks'), /To buy [(]2[)]/);
assert.doesNotMatch(view('Pick n Pay'), /Bought: Soap/);
assert.match(view('Pick n Pay'), /Bought: Milk/);
purchase.bought=true;
assert.match(view('Checkers'), /Bought [(]1[)]/);
assert.match(view('Clicks'), /Bought [(]1[)]/);
assert.doesNotMatch(view(''), /clears an hour/);
assert.match(context.shoppingList({shopping:[purchase]}),/clears an hour/);
console.log('PASS multi-shop packing purchases and independent daily shopping');
