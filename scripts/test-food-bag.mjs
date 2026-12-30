import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read = name => readFileSync('app/'+name+'.js','utf8');
const meals=read('meals'),pack=read('packing');
let serial=0;
const ctx={BAG:'baby',PARENT:'parent',DAY:'day',id:()=>String(++serial)};
vm.runInNewContext(meals.slice(meals.indexOf('function ingredientText'),meals.indexOf('function selectMealDay'))+
  pack.slice(pack.indexOf('function viewBag'),pack.indexOf('function bagBar')),ctx);
for(const buy of [true,false]){
 const butter={id:'a',name:'Butter',buy,quantity:250,unit:'g'};
 const first={id:'1',ingredients:[butter],group:'family'};
 const draft={id:'2',ingredients:[],group:'family'};
 const trip={meals:[first,draft],items:[]};
 const next={id:'b',name:' butter ',buy,quantity:100,unit:'g'};
 const [match]=ctx.ingredientMatches(trip,draft,next,true);
 for(const more of [true,false]){
   draft.ingredients=[ctx.usePortion(next,match,more)];
   ctx.reconcileGroceries(trip);
   assert.equal(trip.items.length,1);
   assert.equal(trip.items[0].quantity,more?350:250);
   assert.equal(trip.items[0].needsBuying,buy);
   if(!buy)assert.equal(ctx.viewBag(trip.items[0]),'food');
 }
 assert.ok(ctx.ingredientMatches(trip,draft,{...next,unit:'kg',reusable:true},true).length);
}
const salt={id:'salt',name:'Salt',category:'parent',condiment:true};
const trip={withBaby:false,items:[salt],meals:[{id:'lunch',group:'family',ingredients:[{name:'Salt',condimentId:'salt'}]}]};
ctx.reconcileGroceries(trip);
assert.equal(trip.items.length,1);
assert.equal(ctx.viewBag(salt),'food');
assert.deepEqual([...ctx.tripBags(trip,false)],['parent','food']);
assert.deepEqual([...ctx.tripBags(trip,true)],['parent']);
trip.items=[];
ctx.reconcileGroceries(trip);
assert.equal(trip.items[0].name,'Salt');
console.log('PASS Food bag, condiment sharing, duplicate Buy and Bring');
