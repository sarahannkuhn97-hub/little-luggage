import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=n=>readFileSync('app/'+n+'.js','utf8');
const pack=read('packing'),cloud=read('cloud');
let n=0;
const trip={id:'a',name:'Coast',departure:'2027-01-01',mealGroups:['family'],items:[{id:'manual',name:'Milk'}]};
const other={id:'b',items:[]};
const ctx={document:{addEventListener(){}},id:()=>String(++n),BAG:'baby',PARENT:'parent',DAY:'day',
  structuredClone,TextEncoder,icon:()=>'',escapeHtml:String,datesLabel:()=>'',sharedKey:null,localKey:'cache',
  syncWork:null,pending:{},membership:{family_id:'family'},baseline:new Map(),navigator:{onLine:true},cloud:{},
  localStorage:{setItem(){}},cacheForDevice:()=>'',currentTrip:()=>ctx.data.trips[0],data:{trips:[trip,other]}};
vm.runInNewContext(pack.slice(pack.indexOf('function calendarDate'),pack.indexOf('function itemFromGuide'))+
 pack.slice(pack.indexOf('function accessChanged'),pack.indexOf('async function writeTrip'))+
 read('meals')+read('meal-editor')+cloud.slice(cloud.indexOf('function mergeTrip')),ctx);
const active=ctx.currentTrip;
const save=(versions,previous)=>ctx.saveDishes({trip:active(),account:ctx.sharedKey,versions,previous});
const milk={id:'m',name:'Milk',quantity:0.1,unit:'L',buy:true};
const a={id:'1',name:'Oats',slot:'breakfast',group:'family',date:trip.departure,ingredients:[milk],
 supplies:[{id:'t',name:'Tongs',reusable:true,quantity:1}]};
const b={...a,id:'2',ingredients:[{...milk,name:' milk ',quantity:0.2},{...milk,id:'p',unit:'ml'}]};
const buy=t=>t.items.find(i=>i.unit==='l'&&i.needsBuying);
const counts=await save([a,b]);
assert.equal(counts.shop,2);assert.equal(counts.pack,1);
assert.doesNotMatch(ctx.mealsPage(active()),/of 3 meals planned/);
assert.equal(ctx.condimentName(' PEPPER '),'Black pepper');
assert.equal(ctx.condimentName('salt'),'Salt');
assert.equal(ctx.condimentName('Red pepper'),undefined);
assert.equal(ctx.condimentName('Pepper steak'),undefined);
const suggestions=vm.runInNewContext('Object.values(pantryGroups).flat()',ctx);
assert.equal(new Set(suggestions.map(ctx.ingredientText)).size,suggestions.length);
assert.equal(ctx.pantrySection('Tea'),'Tea & coffee');
assert.equal(ctx.pantrySection('Camping kettle'),'Your extras');
assert.equal(ctx.condimentName('Bread'),undefined);
const pantry={items:[]};
const pepper={name:'Black pepper',id:'pep',buy:false};
ctx.applyCondiments(pantry,[pepper,pepper,{...pepper,buy:true}]);
assert.equal(pantry.items.length,1);
assert.ok(pantry.items[0].needsBuying && pantry.items[0].condiment);
ctx.applyCondiments(pantry,[{id:'t1',name:'Tea'},{id:'t2',name:'Dishwashing liquid'},{id:'t3',name:'Braai tongs'}]);
assert.equal(pantry.items[1].food,true);
assert.equal(pantry.items[2].food,false);
assert.equal(pantry.items[3].returnable,true);
console.log('PASS self-catering groups and '+suggestions.length+' unique suggestions');
assert.equal(active().items.length,4);
assert.equal(buy(active()).quantity,0.3);
assert.equal(active().items.find(i=>i.reusable).quantity,1);
assert.equal(buy(active()).sources.length,2);
const snapshot=JSON.stringify(active());
await save([a,b]);assert.equal(JSON.stringify(active()),snapshot);
const base=structuredClone(active());
Object.assign(buy(active()),{bought:true,doneQuantity:0.3});
const checked=structuredClone(active());
const c={...a,id:'3',date:'2027-01-02'};
await save([c]);
assert.match(ctx.requirementLabel(buy(active())),/0.1 l left/);
assert.equal(buy(active()).bought,false);
assert.equal(buy(ctx.mergeTrip(base,checked,active())).bought,false);
await save([{...a,ingredients:[{...milk,buy:false}]}],a);
assert.equal(buy(active()).quantity,0.3);
assert.equal(active().items.find(i=>i.unit==='l'&&!i.needsBuying).quantity,0.1);
await save([],b);
assert.equal(buy(active()).quantity,0.1);
assert.equal(active().items[0].id,'manual');assert.equal(other.items.length,0);
ctx.localStorage.setItem=()=>{throw Error('Full')};
const before=active();
await assert.rejects(save([b]),/Full/);assert.equal(active(),before);
ctx.localStorage.setItem=()=>{};
ctx.sharedKey='user';ctx.baseline.set('a',{content:structuredClone(before),revision:1});
ctx.navigator.onLine=false;await assert.rejects(save([b]),/Offline/);
ctx.navigator.onLine=true;ctx.cloud.write=async()=>null;await assert.rejects(save([b]),/Another device/);
ctx.cloud.write=async()=>{throw Error('Network')};await assert.rejects(save([b]),/Network/);
assert.equal(active(),before);
ctx.cloud.write=async(f,content,rev)=>({content,revision:rev+1});
await save([b]);assert.equal(active().meals.filter(m=>m.id===b.id).length,1);
await assert.rejects(ctx.saveDishes({trip:active(),account:'other',versions:[b]}),/Reopen/);
console.log('PASS meal workflow, source tracking, quantities, concurrent completion, offline, storage and retry');

for(const buy of [false,true]){
 for(const measured of [false,true]){
  const first={...a,ingredients:[{id:'bread',name:'Bread',buy,quantity:measured?1:null,unit:measured?'loaf':''}],supplies:[]};
  const draft={...first,id:'another',ingredients:[]};
  const trip={meals:[first],items:[{id:'manual',name:'Bread'}]};
  const entry={id:'new',name:'  BREAD ',buy:false};
  const [match]=ctx.ingredientMatches(trip,draft,entry);
  assert.equal(match.x.buy,buy);
  assert.equal(ctx.ingredientMatches({meals:[]},draft,entry).length,0);
  assert.equal(ctx.ingredientMatches(trip,draft,{...entry,unit:'kg'}).length,0);
  draft.ingredients=[ctx.usePortion(entry,match,false)];
  trip.meals.push(draft);
  ctx.reconcileGroceries(trip);
  const row=trip.items[1];
  assert.equal(row.quantity,1);
  assert.equal(row.sources.length,2);
  assert.equal(row.needsBuying,buy);
  row[buy?'bought':'packed']=true;
  draft.ingredients=[ctx.usePortion(entry,match,true)];
  ctx.reconcileGroceries(trip);
  assert.equal(trip.items[1].quantity,2);
  assert.equal(trip.items[1].doneQuantity,1);
  assert.equal(trip.items[1][buy?'bought':'packed'],false);
  assert.equal(trip.items.length,2);
  draft.ingredients=[ctx.usePortion(entry,match,false)];
  trip.meals.shift();
  ctx.reconcileGroceries(trip);
  assert.equal(trip.items[1].quantity,1);
  assert.equal(trip.items[1].sources.length,1);
  assert.equal(trip.items[0].id,'manual');
 }
}
assert.equal(ctx.breadEntry({name:'a loaf of bread'}).name,'Bread');
assert.equal(ctx.quantityText(2,'loaf'),'2 loaves');
for(const [i,name] of ['Bacon & eggs','Porridge','Pancakes','Sandwiches','Spaghetti bolognese','Braai','Soup','Chicken','Pizza'].entries())
 assert.ok(ctx.mealPicture(name).includes('food-'+i));
assert.equal(ctx.mealPicture('Surprise supper'),'');
assert.doesNotMatch(ctx.mealsPage(trip),/data-plan-quick|Manage trips/);
console.log('PASS meal pictures, duplicate Buy and Bring, shared source deletion, checked quantities');
