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
assert.equal(target.items[0].needsBuying,true);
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
