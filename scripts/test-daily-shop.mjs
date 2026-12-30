import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source = readFileSync('app/packing.js', 'utf8');
let next, saved;
const context = {
  clearTimeout(){ next = undefined; },
  setTimeout(fn, delay){ next = delay; },
  localStorage: {setItem(key, value){ saved = JSON.parse(value); }}
};
vm.runInNewContext(source.slice(source.indexOf('const boughtLifetime'), source.indexOf('function refreshDailyView')), context);
const hour = 3600000;
const shops = [
  {shopping: [{bought:true, boughtAt:0}, {bought:true, boughtAt:60000}, {bought:false}]},
  {shopping: [{bought:true}]}
];
const refresh = time => context.refreshPurchases(shops, 'daily', time);
refresh(hour - 1);
assert.equal(next, 1);
assert.equal(saved[0].shopping.length, 3);
assert.equal(saved[1].shopping[0].boughtAt, hour - 1);
refresh(hour);
assert.equal(saved[0].shopping.length, 2);
assert.equal(next, 60000);
shops[0].shopping[0].bought = false;
refresh(hour * 2);
assert.equal(saved[0].shopping.length, 2);
assert.equal(saved[1].shopping.length, 0);
assert.equal(next, undefined);
console.log('PASS staggered purchases, undo, legacy items and separate shop lists');
