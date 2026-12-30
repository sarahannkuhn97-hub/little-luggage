import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
globalThis.PDFLib = require('../app/pdf-lib.min.js');
const exportPlan = require('../app/meal-pdf.js');
const logo = readFileSync(new URL('../web/icons/boy-and-suitcase-oat-192.png', import.meta.url));
const trip = {
  name:'Test trip', departure:'2027-01-03', returnDate:'2027-01-06',
  meals:[{name:'Porridge',date:'2027-01-03',slot:'breakfast',group:'baby'},
    {name:'Cheese toasties',ingredients:[{name:'Bread'},{name:'Cheese'},{name:'Pepper',condimentId:'x'}],date:'2027-01-03',slot:'lunch',group:'family'}],
  items:[
    {name:'Salt',condiment:true},
    {name:'Oats',mealKey:'oats',category:'baby',needsBuying:true},
    {name:'Already bought',mealKey:'b',needsBuying:true,bought:true},
    {name:'Already packed',mealKey:'c',packed:true},
    {name:'Unrelated',category:'baby'}
  ]
};
const printed=[];
globalThis.document={createElementNS:()=>({append(){},setAttribute(){},set textContent(s){printed.push(s)}})};
async function pages(data){
  printed.length=0;
  const before=JSON.stringify(data);
  const bytes=await exportPlan(data,logo,{append(){}});
  assert.equal(JSON.stringify(data),before);
  const pdf=await PDFLib.PDFDocument.load(bytes);
  for(const page of pdf.getPages())assert.deepEqual(page.getSize(),{width:595,height:842});
  return pdf.getPageCount();
}
assert.equal(await pages(trip),1);
assert.equal(printed[printed.indexOf('Cheese toasties')+1],'Bread, Cheese');
assert.ok(!printed.includes('Pepper'));
assert.ok(printed.indexOf('Family meals')<printed.indexOf('Baby meals'));
for(const name of ['Oats','Salt','To buy','To pack','Cheese toasties','Porridge'])assert.ok(printed.includes(name));
for(const name of ['Already bought','Already packed','Unrelated'])assert.ok(!printed.includes(name));
const days=Array.from({length:24},(_,i)=>({...trip.meals[0],date:'2027-01-'+String(i+3).padStart(2,'0')}));
assert.ok(await pages({...trip,meals:days,items:Array.from({length:95},(_,i)=>({name:'Food '+i,mealKey:String(i)}))})>2);
assert.equal(printed.filter(x=>x==='Porridge').length,24);
assert.equal(printed.filter(x=>x.startsWith('Food ')).length,95);
assert.ok(!printed.includes('Family meals'));
console.log('PASS A4 meal PDF, printable copy, completed food, single group, multipage and unchanged data');
const sharedShopping=[{name:'Milk',measured:false},{name:'Private',measured:null}];
for(const shopping of ['none','food','all']){
  await pages({...trip,guestAccess:{shopping,meals:true},sharedShopping});
  assert.equal(printed.includes('Milk'),shopping!=='none');
  assert.ok(!printed.includes('Private')&&!printed.includes('Salt')&&!printed.includes('Oats'));
}
console.log('PASS shared food visibility and guest packing isolation');
