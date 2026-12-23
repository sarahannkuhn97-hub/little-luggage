import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source = readFileSync('app/loading.js','utf8');
const listeners = {}, timers = [];
let reloads=0, dialog=false, removed=false;
const hint={}, splash={
  querySelector:()=>({complete:true}),classList:{add(){}},remove(){removed=true;}
};
const document={
  documentElement:{classList:{add(){}}}, forms:[],
  querySelector:s=>s==='#welcome'?splash:s==='#pull-hint'?hint:dialog,
  addEventListener:(name,fn)=>listeners[name]=fn
};
const window={scrollY:0};
vm.runInNewContext(source,{document,window,location:{reload(){reloads++;}},
  setTimeout:(fn,delay)=>timers.push({fn,delay}),matchMedia:()=>({matches:false})});
const target={closest:()=>null};
const touch=(x,y)=>({target,touches:[{clientX:x,clientY:y}]});
function pull(dx,dy,end='touchend'){
  listeners.touchstart(touch(0,0));
  listeners.touchmove(touch(dx,dy));
  listeners[end]();
  assert.ok(hint.hidden);
}
pull(0,120);
assert.equal(reloads,0);
window.finishWelcome();
timers.find(t=>t.delay===1550).fn();
await Promise.resolve();
timers.find(t=>t.delay===200).fn();
assert.ok(removed);
pull(0,50);
pull(150,100);
pull(0,120,'touchcancel');
dialog=true;
pull(0,130);
dialog=false;
window.scrollY=100;
pull(0,120);
window.scrollY=0;
assert.equal(reloads,0);
pull(0,120);
assert.equal(reloads,1);
const form={};
document.forms.push(form);
listeners.input({target:{closest:()=>form}});
pull(0,120);
assert.equal(reloads,1);
console.log('PASS welcome dismissal, pull threshold, scrolling, cancellation and draft protection');
