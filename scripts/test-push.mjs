import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const events = {};
const scope = 'https://example.org/app/';
let options, opened, posted, waiting;
const windows = [];
const self = {
  registration: { scope, showNotification(_, value) { options = value; } },
  clients: { matchAll: async () => windows, openWindow(url) { opened = url; } },
  addEventListener(name, fn) { events[name] = fn; },
};
vm.runInNewContext(readFileSync('web/service-worker.js','utf8'),
  { self, URL, APP_VERSION:'test', APP_FILES:[], APP_SHELL:'index.html' });
const id = '01234567-89ab-4def-8123-456789abcdef';
const waitUntil = p => { waiting = p; };
for (const type of ['trip','task']) {
  const task = type === 'trip' ? id.replaceAll('-','') : id;
  events.push({data:{json:()=>({task})},waitUntil});
  assert.equal(options.data[type], id);
  assert.equal(options.body.includes('added to a trip'), type === 'trip');
  const notification = { ...options, close() {} };
  events.notificationclick({ notification, waitUntil });
  await waiting;
  assert.equal(opened, scope+'#'+type+'='+id);
  windows.push({ url:scope, focus:async()=>({postMessage(msg){posted=msg;}}) });
  events.notificationclick({ notification, waitUntil });
  await waiting;
  assert.equal(posted.hash, type+'='+id);
  windows.pop();
}
console.log('PASS trip and task notifications, closed and open app');
