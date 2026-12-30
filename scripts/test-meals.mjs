import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const js = name=>readFileSync('app/'+name+'.js','utf8');
const pack=js('packing');
let n=0;
const ctx={document:{addEventListener(){}},id:()=>String(++n),BAG:'baby',PARENT:'parent',DAY:'day',
  icon:()=>'',escapeHtml:String,tripPicture:()=>'',datesLabel:()=>'',sharedKey:null,cloud:{user:()=>null},
  localStorage:{getItem:()=>null},app:{addEventListener(){},querySelector:()=>null}};
vm.runInNewContext(pack.slice(pack.indexOf('function calendarDate'),pack.indexOf('function itemFromGuide'))+
  pack.slice(pack.indexOf('function travelCard'),pack.indexOf('function tripHeader'))+
  js('meals')+js('cloud').slice(js('cloud').indexOf('function mergeTrip')),ctx);
const today=ctx.calendarDate();
ctx.data={trips:[{name:'Past',departure:ctx.shift(today,-1),items:[]},
  {name:'Current',departure:ctx.shift(today,-2),returnDate:today,items:[]},
  {name:'Upcoming',departure:ctx.shift(today,1),items:[]}]};
const [upcoming,past]=ctx.tripHome().split('<details');
assert.match(upcoming,/Current/);
assert.match(upcoming,/<strong>Upcoming</);
assert.doesNotMatch(upcoming,/Past|Daily shop/);
assert.match(past,/Completed trips \(1\).*Past/s);
const base={id:'beach',departure:'2027-06-25',returnDate:'2027-06-28',mealGroups:['family','baby'],items:[]};
assert.equal(ctx.mealsPage(base).match(/aria-pressed=/g).length,4);
assert.ok(ctx.mealsPage({...base,returnDate:''}).includes('min="'+base.departure+'" max="'+base.departure+'"'));
const breakfast={id:'a',slot:'breakfast',date:base.departure,group:'baby',name:'Porridge',ingredients:[{name:'Oats'},{name:'Milk',buy:true}]};
const lunch={...breakfast,id:'b',slot:'lunch',name:'Smoothie',ingredients:[{name:'milk',buy:true}]};
const local=structuredClone(base),remote=structuredClone(base);
ctx.updateMeal(local,'a',breakfast);
ctx.updateMeal(remote,'b',lunch);
assert.equal(local.items[0].heading,'Groceries');
assert.equal(local.items[0].needsBuying,false);
assert.equal(local.items[1].needsBuying,true);
local.items[1].bought=true;
const trip=ctx.mergeTrip(base,local,remote);
assert.equal(trip.meals.length,2);
assert.equal(trip.items.length,2);
ctx.updateMeal(trip,'a',null);
assert.equal(trip.items.length,1);
assert.equal(trip.items[0].bought,true);
assert.equal(trip.items[0].packed,false);
ctx.updateMeal(trip,'b',{...lunch,group:'family',prepared:true});
assert.equal(trip.items[0].category,'parent');
assert.equal(trip.items[0].name,'Smoothie');
assert.equal(trip.items[0].needsBuying,false);
ctx.updateMeal(trip,'b',null);
assert.equal(trip.items.length,0);
console.log('PASS completed trips, meal dates, shared ingredients, buy/pack, concurrent edits and removal');

const recurring = structuredClone(base);
const morning = {...breakfast,id:ctx.mealKey(base.departure,'baby','breakfast')};
const dates = ['2027-06-25','2027-06-27','2027-06-28'];
assert.equal(ctx.updateMeal(recurring,morning.id,morning,dates),true);
assert.deepEqual(Array.from(recurring.meals,m=>m.date),dates);
assert.equal(recurring.items.length,2);
assert.equal(recurring.items.filter(i=>i.needsBuying).length,1);
assert.notEqual(recurring.meals[0].ingredients,recurring.meals[1].ingredients);
recurring.items[1].bought=true;
const before=JSON.stringify(recurring);
assert.equal(ctx.updateMeal(recurring,morning.id,morning,[base.departure,'2027-06-26','2027-06-27']),false);
assert.equal(JSON.stringify(recurring),before);
assert.equal(ctx.updateMeal(recurring,morning.id,morning,['2027-06-29']),false);
assert.equal(ctx.updateMeal(recurring,morning.id,morning,[]),false);
const picker=ctx.mealDayPicker(recurring,base.departure,'baby','breakfast');
assert.equal((picker.match(/disabled/g)||[]).length,2);
assert.doesNotMatch(ctx.mealDayPicker(recurring,base.departure,'family','breakfast'),/disabled/);
assert.doesNotMatch(ctx.mealDayPicker(recurring,base.departure,'baby','lunch'),/disabled/);
assert.equal(ctx.updateMeal(recurring,morning.id,morning,[base.departure,'2027-06-26']),true);
assert.equal(recurring.meals.length,4);
assert.equal(recurring.items[1].bought,true);
ctx.updateMeal(recurring,morning.id,null);
assert.equal(recurring.meals.length,3);
assert.equal(recurring.items.length,2);
console.log('PASS repeat on chosen dates, blocked conflicts, independent meals, shared shopping progress');
