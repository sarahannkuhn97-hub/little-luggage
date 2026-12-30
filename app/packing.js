'use strict';

const ICONS = {
  breakfast: '<path d="M2 11h20a10 10 0 0 1-20 0ZM12 3v3M6 5l1 2m11-2-1 2" stroke-width="2"/>',
  lunch: '<circle cx="12" cy="12" r="5" fill="#ffefb1"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2" stroke-width="2"/>',
  supper: '<path d="M10 2a10 10 0 1 0 12 13A10 10 0 0 1 10 2Z" fill="#e6f0d3" stroke-width="2"/>',
  baby: '<path d="M2 4h3l2 9q1 3 5 3h4q5 0 6-7H6m8 0V2a8 7 0 0 1 8 7" fill="#a8c487"/><circle cx="9" cy="20" r="2"/><circle cx="18" cy="20" r="2"/>',
  family: '<g fill="currentColor" stroke="none"><circle cx="12" cy="6" r="3.5"/><circle cx="4" cy="8" r="2.8"/><circle cx="20" cy="8" r="2.8"/><path d="M6 21v-4a6 6 0 0 1 12 0v4ZM0 19v-3a4 4 0 0 1 6-3q-2 2-2 6Zm24 0v-3a4 4 0 0 0-6-3q2 2 2 6Z"/></g>',
  person: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2"/>',
  meals: '<path d="M4 3v6a3 3 0 0 0 6 0V3M7 3v18M19 21V3c-4 2-5 6-5 11h5"/>',
  home: '<path d="M3 10l9-8 9 8v11h-6v-8H9v8H3Z"/>',
  todo: '<path d="m2 6 2 2 4-5M11 6h11M2 13l2 2 4-5m3 3h11M2 20l2 2 4-5m3 3h11"/>',
  bag: '<rect x="3" y="7" width="18" height="14" rx="3"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M8 10v8m8-8v8"/>',
  basket: '<path d="M3 10h18l-2 9a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2l-2-9Zm4 0 4-7m6 7-4-7M9 14v3m6-3v3"/>',
  book: '<path d="M12 7c-3-3-6-3-10-2v14c4-1 7-1 10 2 3-3 6-3 10-2V5c-4-1-7-1-10 2zm0 0v14"/>',
  people: '<circle cx="9" cy="7" r="3"/><path d="M3 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m2-16a3 3 0 0 1 0 6m1 4a4 4 0 0 1 3 4v2"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  star: '<path d="M12 2v4m0 12v4M2 12h4m12 0h4M5 5l3 3m8 8 3 3m0-14-3 3m-8 8-3 3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  tasks: '<rect x="4" y="5" width="16" height="16" rx="3"/><path d="M9 5V3h6v2M8 13l3 3 5-6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  edit: '<path d="m14 6 4 4M4 20l4-.7L20 7l-3-3L5 16z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.1"/>',
  phone: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
  heart: '<path d="M20.8 5.8a5 5 0 0 0-7.1 0L12 7.5l-1.7-1.7a5 5 0 0 0-7.1 7.1L12 22l8.8-9.1a5 5 0 0 0 0-7.1z"/>',
};
const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const localKey = 'little-luggage-v1';
const categories = { baby: 'Baby', parent: 'For you', todo: 'To do' };
const timings = { early: 'Pack ahead', night: 'Night before', day: 'On the day' };
const collapsedHeadings = new Set();
const openCompletedLists = new Set();
const headingKey = (trip, returning, category, heading) => JSON.stringify([trip.id, returning, category, heading.toLowerCase()]);
const app = document.querySelector('#app');
const editor = document.querySelector('#editor');
const status = document.querySelector('#status');
const device = window.LittleLuggageDevice;
const pwa = window.LittleLuggagePwa;
let statusTimer;

function calendarDate(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(value => String(value).padStart(2, '0')).join('-');
}

function shift(iso, delta) {
  const date = new Date(`${iso}T12:00:00`);
  date.setDate(date.getDate() + delta);
  return calendarDate(date);
}

function formatDate(iso, options = { day: 'numeric', month: 'short' }) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString('en-ZA', options);
}

function itemFromGuide([name, category, timing, note = '', returnable = true, heading]) {
  return { id: id(), name, category, heading, timing, note, quantity: 1, returnable: category !== TODO && returnable, packed: false };
}

function id() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function load(key = localKey) {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(saved?.trips)) {
      for (const trip of saved.trips) {
        if (!trip.returning || trip.returnExcluded) continue;
        const outbound = new Map(trip.items.map(item => [item.id, item]));
        const carried = new Set(trip.returning.map(item => item.id));
        trip.returnExcluded = trip.items.filter(item => item.packed && item.returnable && !carried.has(item.id)).map(item => item.id);
        for (const entry of trip.returning) {
          const original = outbound.get(entry.id);
          entry.returnOnly = !original;
          entry.editedForReturn = !original || ['name', 'category', 'heading', 'quantity', 'note'].some(field => entry[field] !== original[field]);
        }
      }
      return saved;
    }
  } catch {
    return { trips: [], active: null };
  }
  return { trips: [], active: null };
}

let data = load();
let page = /^#(trips|daily|packing|todo|shopping|guides|tasks|family|account|meals)$/.test(location.hash) ? location.hash.slice(1) : 'trips';
if (linkedTask) page = cloud.user() ? 'tasks' : 'family';
let linkedTrip = tripFromHash(location.hash.slice(1));
if (linkedTrip && !cloud.user()) page = 'family';
let mode = 'out';
let selectedShop;
let guide = currentTripGuide();
function currentTripGuide(){
  const trip = data.trips.find(t=>t.id===data.active);
  return trip?.type==='hospital'?'hospital':trip?.age ?? '1';
}
let membership;
let sharedKey;
let syncWork;
let baseline = new Map();
let pending = {};
let pendingEmail = '';
const openingLink = new URLSearchParams(location.hash.slice(1));
const pendingInviteKey = 'little-luggage-pending-invite';
let inviteCode = '';
try {
  const saved = JSON.parse(localStorage.getItem(pendingInviteKey));
  if (saved && (!saved.expires || saved.expires>Date.now()) && /^[0-9a-f]{64}$/.test(saved.code)) inviteCode = saved.code;
  else localStorage.removeItem(pendingInviteKey);
  const incoming = openingLink.get('join');
  if (/^[0-9a-f]{64}$/.test(incoming ?? '')) {
    inviteCode = incoming;
    localStorage.setItem(pendingInviteKey, JSON.stringify({code:incoming}));
  }
} catch {
  const incoming = openingLink.get('join');
  if (/^[0-9a-f]{64}$/.test(incoming ?? '')) inviteCode = incoming;
}
const emailCallback = openingLink.has('access_token') ? openingLink.get('type') : '';
const emailLinkError = openingLink.has('error') || openingLink.has('error_code');
if (openingLink.has('join') || openingLink.has('invite') || emailCallback || emailLinkError || openingLink.has('download')) {
  page = 'family';
  history.replaceState(null, '', location.pathname + location.search + '#family');
}
if (inviteCode && !emailCallback && !linkedTrip && !linkedTask && !location.hash) page='family';
let latestInvite=null;
let accountMessage = emailLinkError ? 'This email link is invalid or has expired. Request a new one.' : '';
let passwordView = '';
let setRecoveredPassword;
let accountBusy = false;
let accountReady = false;
let accountDetailsRequest;

const currentTrip = () => data.trips.find(trip => trip.id === data.active);

if (currentTrip()?.sample) {
  const realTrip = data.trips.find(trip => !trip.sample);
  data.active = realTrip?.id ?? null;
}

function notify(message) {
  status.textContent = message;
  status.hidden = false;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { status.hidden = true; }, 4500);
}

function cacheForDevice() {
  if (!sharedKey) return JSON.stringify(data);
  // Guests need an online access check each time they reopen a shared trip.
  // Unsynced edits are held separately until the server confirms access.
  const trips = data.trips.filter(t => t.organiser === cloud.user());
  return JSON.stringify({ ...data, trips });
}

function save() {
  try {
    localStorage.setItem(sharedKey ?? localKey, cacheForDevice());
    if (sharedKey) {
      for (const trip of data.trips) {
        const original = baseline.get(trip.id)?.content;
        const queued = pending[trip.id];
        // A second tap may undo a change that is already on its way to the server.
        if (JSON.stringify(trip) !== JSON.stringify(queued?.local ?? original)) {
          pending[trip.id] = { base: queued ? queued.base : original ?? null, local: structuredClone(trip) };
        }
      }
      persistPending();
      syncShared();
    }
  } catch {
    notify('This device could not save your change.');
  }
  if (device) {
    device.schedule(JSON.stringify(data.trips.filter(trip => !trip.sample).flatMap(remindersFor)));
  }
}

function persistPending() {
  localStorage.setItem(sharedKey + '-pending', JSON.stringify(pending));
}

function accessChanged(previous, next) {
  return JSON.stringify(previous?.guestAccess) !== JSON.stringify(next?.guestAccess);
}

async function writeTrip(family, entry) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const latest = (await cloud.trips(family)).find(row => row.id === entry.local.id);
    if ((!latest && entry.base) || accessChanged(entry.local, latest?.content)) return null; // Access was revoked while this device was offline.
    const content = mergeTrip(entry.base, structuredClone(entry.local), latest?.content);
    refreshReturnItems(content);
    try {
      const saved = await cloud.write(family, content, latest?.revision);
      if (saved) return saved;
    } catch (error) {
      if (error.code !== '23505') throw error;
    }
  }
  throw new Error('Another device is updating this trip. Your edits are saved here and will retry.');
}

let mealWriting=false;
function syncShared() {
  if(mealWriting)return syncWork;
  if (!sharedKey || syncWork || !navigator.onLine) return syncWork;
  const key = sharedKey;
  const family = membership.family_id;
  const current = () => key === sharedKey;
  let followUp = false;
  syncWork = (async () => {
    const access = await cloud.membership();
    if (!current()) return;
    if (access?.family_id !== family) {
      localStorage.removeItem(cachedMembershipKey(cloud.user()));
      leaveShared();
      render();
      notify('Shared access has changed. Open Family to check your account.');
      return;
    }
    const permissionsChanged = membership.role !== access.role || canManageTasks() !== canManageTasks(access);
    membership = access;
    if (permissionsChanged) {
      localStorage.setItem(cachedMembershipKey(cloud.user()), JSON.stringify(access));
      resetTasks();
      if (!editor.open) render(document.activeElement?.id);
      else refreshTaskView();
      syncTasks();
    }
    for (const [id, entry] of Object.entries(pending)) {
      if (!current()) return;
      const saved = await writeTrip(family, entry);
      if (!current()) return;
      if (!saved) {
        delete pending[id];
        baseline.delete(id);
        persistPending();
        continue;
      }
      // Until the final read updates the screen, new taps are relative to what
      // we sent. The server may already have merged another traveller's edits.
      baseline.set(id, { ...saved, content: entry.local });
      if (pending[id] === entry) delete pending[id];
      else pending[id].base = entry.local;
      persistPending();
    }
    const rows = await cloud.trips(family);
    if (!current()) return;
    for (const id of baseline.keys()) if (!rows.some(row => row.id === id)) baseline.delete(id);
    const sharedTrips = rows.map(row => {
      baseline.set(row.id, row);
      if (pending[row.id] && accessChanged(pending[row.id].local,row.content)) {
        delete pending[row.id];
        persistPending();
      }
      return pending[row.id]?.local ?? row.content;
    });
    for (const [id, entry] of Object.entries(pending)) {
      if (!rows.some(row => row.id === id)) sharedTrips.push(entry.local);
    }
    sharedTrips.sort((a, b) => b.departure.localeCompare(a.departure));
    if (JSON.stringify(data.trips) !== JSON.stringify(sharedTrips)) {
      const revoked = data.active && !sharedTrips.some(trip => trip.id === data.active);
      // Editing the screen must never mutate a saved revision or an in-flight write.
      const changed = data.active && accessChanged(data.trips.find(t=>t.id===data.active),sharedTrips.find(t=>t.id===data.active));
      data.trips = structuredClone(sharedTrips);
      if(changed || revoked)document.querySelector?.('.meal-dialog')?.close();
      if (changed && !revoked) {
        if (editor.open) editor.close();
        tripTasks = tripTasks.filter(task=>task.trip_id!==data.active);
        selectPage('packing');
        render();
        notify('Your trip access changed.');
      }
      if (revoked) {
        if (editor.open) editor.close();
        tripTasks = tripTasks.filter(task => sharedTrips.some(t => t.id === task.trip_id));
        selectPage('trips');
        render();
        notify('You no longer have access to that trip.');
      }
      if (!currentTrip()) {
        data.active = sharedTrips[0]?.id ?? null;
        mode = 'out';
      }
      localStorage.setItem(key, cacheForDevice());
      if (!editor.open && !document.activeElement?.closest('form')) {
        render(document.activeElement?.id);
      }
    }
    followUp = Object.keys(pending).length > 0;
  })().catch(error => {
    if (!current()) return;
    if (!cloud.user() || error.status === 401) {
      leaveShared();
      render();
    }
    if (Object.keys(pending).length) notify(error.message);
  }).finally(() => {
    syncWork = null;
    if (followUp && current()) syncShared();
  });
  return syncWork;
}

function leaveShared() {
  document.querySelector?.('.meal-dialog')?.close();
  if (sharedKey) {
    sharedKey = null;
    data = load();
    baseline = new Map();
    pending = {};
  }
  membership = null;
  resetTasks();
  latestInvite=null;
  mode = 'out';
}

function cachedMembershipKey(user) {
  return `${localKey}-${user}-membership`;
}

async function connectFamily() {
  const user = cloud.user();
  const membershipKey = cachedMembershipKey(user);
  let nextMembership;
  let rows;
  try {
    nextMembership = await cloud.membership();
    if (!nextMembership) {
      localStorage.removeItem(membershipKey);
      return;
    }
    rows = await cloud.trips(nextMembership.family_id);
  } catch (error) {
    if (!cloud.user() || error.status) throw error;
    const cached = JSON.parse(localStorage.getItem(membershipKey));
    if (!cached?.family_id || (nextMembership && cached.family_id !== nextMembership.family_id)) throw error;
    nextMembership = cached;
  }
  if (user !== cloud.user()) return;
  const previous = currentTrip()?.id;
  membership = nextMembership;
  sharedKey = `${localKey}-${user}-${membership.family_id}`;
  data = load(sharedKey);
  try { pending = JSON.parse(localStorage.getItem(sharedKey + '-pending')) ?? {}; } catch { pending = {}; }
  if (rows) {
    for (const [id,entry] of Object.entries(pending)) {
      const latest = rows.find(row => row.id === id);
      if (latest && accessChanged(entry.local,latest.content)) delete pending[id];
      if (!latest) {
        if (entry.base || (entry.local.organiser && entry.local.organiser !== user)) delete pending[id];
        else if (!entry.local.organiser) Object.assign(entry.local, { organiser:user, travellers:[user] });
      }
    }
    persistPending();
    baseline = new Map(rows.map(row => [row.id, row]));
    data.trips = structuredClone([
      ...Object.values(pending).map(entry => entry.local),
      ...rows.filter(row => !pending[row.id]).map(row => row.content),
    ]);
    localStorage.setItem(membershipKey, JSON.stringify(nextMembership));
  } else {
    // Only the organiser can reopen a shared trip without rechecking access.
    data.trips = data.trips.filter(t => t.organiser === user);
    baseline = new Map(data.trips.map(trip => [trip.id, { content: pending[trip.id]?.base ?? structuredClone(trip) }]));
    accountMessage = 'Showing your saved trips. Changes will sync when you reconnect.';
  }
  if (!currentTrip()) data.active = data.trips.find(trip => trip.id === previous)?.id ?? data.trips[0]?.id ?? null;
  localStorage.setItem(sharedKey, cacheForDevice());
  mode = 'out';
  if (rows) await Promise.all([syncShared(), syncTasks()]);
}

function remindersFor(trip) {
  const dates = scheduleDates(trip);
  const reminders = Object.keys(timings).flatMap(timing => {
    const open = trip.items.filter(item => !(item.mealKey && item.needsBuying) && item.timing === timing && !item.packed).length;
    return open ? [{ date: dates[timing], hour: timing === NIGHT ? 18 : 8, title: trip.name, message: `${timings[timing]} · ${open} things to check.` }] : [];
  });
  const open = trip.returning?.filter(item => !item.home).length;
  if (trip.returnDate && (open === undefined || open > 0)) {
    reminders.push({ date: trip.returnDate, hour: 8, title: trip.name,
      message: open === undefined ? 'Open your return list before heading home.' : `Check ${open} remaining items before heading home.` });
  }
  return reminders;
}

function scheduleDates(trip) {
  return { early: shift(trip.departure, trip.type === 'hospital' ? -21 : -3), night: shift(trip.departure, -1), day: trip.departure };
}

function datePill(iso, fallback) {
  return `<span class="pill">${icon('calendar')} ${iso ? formatDate(iso) : fallback}</span>`;
}

function heroArtwork() {
  return '<img class="hero-photo" src="family-photo.webp" alt="Two children on a picnic blanket">';
}

function focusControl(id) {
  const target = document.getElementById(id);
  const closed = target?.closest('details:not([open])');
  const folded = target?.closest('ul[hidden]');
  const visible = closed?.querySelector('summary') ??
    (folded ? app.querySelector(`[aria-controls="${CSS.escape(folded.id)}"]`) : target);
  visible?.focus({ preventScroll: true });
}

function datesLabel(t){
 if(!t.departure)return 'Dates open';
 const end=t.returnDate;
 if(!end)return (t.type==='hospital'?'Due ':'From ')+formatDate(t.departure);
 const opts={day:'numeric',month:'short',year:'numeric'};
 const first=t.departure.slice(0,7)===end.slice(0,7)?Number(t.departure.slice(-2)):formatDate(t.departure,t.departure.slice(0,4)===end.slice(0,4)?undefined:opts);
 return first+' – '+formatDate(end,opts);
}
function travelCard(t,ended,count,packed,total,todo){
 const when=datesLabel(t).replace(/\b0(\d)\b/g,'$1');
 return `<button class="travel-card ${ended?'finished':'upcoming'}" data-trip="${escapeHtml(t.id)}">
 ${ended?'<span class="trip-tick">'+icon('check')+'</span>':''}
 <span class="travel-info">
 ${ended?'':'<span class="trip-tag">'+icon('calendar')+'Upcoming</span>'}
 <strong>${escapeHtml(t.name)}</strong>
 <span class="travel-meta"><span>${icon('calendar')}${when}</span>
 <span>${icon('people')}${count?count+(count===1?' traveller':' travellers'):'Just you'}</span></span>
 <span class="travel-bar"><i style="width:${100*packed/(total||1)}%"></i></span>
 <span>${packed} of ${total} packed &nbsp;·&nbsp; ${todo} to-do</span></span>
 <span class="trip-arrow">${icon('chevron')}</span></button>`;
}
app.addEventListener('toggle',event=>{
 if(event.target.matches?.('.trip-history'))localStorage.setItem('tripHistoryOpen',String(event.target.open));
},true);
let homeDay;
function tripHome(){
 homeDay = calendarDate();
 const mine=[], completed=[];
 const user=cloud.user();
 data.trips.filter(trip=>!trip.sample).sort((a,b)=>a.departure.localeCompare(b.departure)).forEach(t=>{
 const items=t.items.filter(i=>i.category!==TODO && !(i.mealKey && i.needsBuying) && (t.withBaby!==false || i.category!==BAG || i.mealKey)), n=items.filter(i=>i.packed).length;
 const todo=typeof todoEntries==="function"?todoEntries(t).filter(row=>!row.done).length:t.items.filter(i=>i.category===TODO&&!todoDone(i,i.assignedTo?checklistTaskItem(t,i):null)).length;
 const included=!sharedKey || t.travellers?.includes(user);
 if (!included) return;
 const count=Array.isArray(t.travellers) && !t.guestAccess ? t.travellers.length + Object.keys(t.guests || {}).length : 0;
 const ended = (t.returnDate || t.departure) < homeDay;
 const cards = ended ? completed : mine;
 cards.push(travelCard(t,ended,count,n,items.length,todo));
 });
 const expanded=app.querySelector('.trip-history')?.open ?? (localStorage.getItem('tripHistoryOpen')!=='false');
 return `<section class="travel-home"><header class="travel-hero"><h1>Your Trips</h1><button data-action="new">${icon('plus')} New Trip</button></header>
 <div class="travel-feed">${mine.join('')||'<p class="empty">No upcoming trips. Tap New Trip to start planning.</p>'}
 ${completed.length ? `<details class="trip-history" ${expanded?'open':''}><summary>Completed trips (${completed.length}) ${icon('chevron')}</summary>${completed.reverse().join('')}</details>` : ''}</div></section>`;
}
function tripHeader(t){
 if(page==='packing')return `<header class="journal">
 <div class="book-title"><div><h1>${escapeHtml(t.name)}</h1><button class="trip-dates" aria-label="Edit trip, ${datesLabel(t)}" data-action="dates" title="Edit trip">${icon('calendar')}${datesLabel(t).replace(/\b0(\d)\b/g,'$1')} ${icon('edit')}</button></div>
 <div class="case-art" aria-hidden="true"></div></div></header>`;
 return `<header class="trip-bar">
 <div class="trip-title"><h1>${escapeHtml(t.name)}</h1><span>${datesLabel(t)}</span></div>
 <button class="icon-button edit-trip" data-action="dates" aria-label="Edit trip" title="Edit trip">${icon('edit')}</button></header>`;
}
function render(focus) {
  const home = ['trips','daily','guides','family','account'].includes(page);
  const disclosure = app.querySelector('details[data-completed-list]');
  if (disclosure) {
    const key = disclosure.dataset.completedList;
    if (disclosure.open) openCompletedLists.add(key);
    else openCompletedLists.delete(key);
  }
  const openTasks = taskCount();
  const trip = currentTrip();
  const showMeals = !trip?.guestAccess || trip.guestAccess.meals && trip.mealGroups?.length;
  const sections = home ? [
    ['trips','Home','home'], ['daily','Daily Shop','basket'], ['guides','Guides','book'], ['family','Family','people'],
  ] : [
    ['trips','Home','home'], ['packing','Packing','bag'], ['todo','To-do','todo'], ['shopping','Shopping','basket'],
    ...(showMeals ? [['meals','Meals','meals']] : []),
  ];
  const nav = sections.map(([key, label, symbol]) => `<button data-page="${key}" ${(page === 'tasks' ? 'todo' : page) === key ? 'aria-current="page"' : ''}
    ${key === 'todo' && openTasks ? `aria-label="To-do, ${openTasks} open"` : `aria-label="${label}"`}>${icon(symbol)}${key==='shopping'||key==='packing'?'<span class="nav-long">'+label+'</span><span aria-hidden="true" class="nav-short">'+(key==='shopping'?'Shop':'Pack')+'</span>':label}
    ${key === 'todo' ? `<span id="task-badge" class="task-badge" aria-hidden="true" ${openTasks ? '' : 'hidden'}>${openTasks}</span>` : ''}</button>`).join('');
  const firstTrip = page === 'packing' && !trip;
  const pages = { trips: tripHome, daily: shoppingPage, packing: () => packingPage(trip), todo: () => trip ? checklist(trip) : '<section class="card"><h1>To-do</h1><p>Create a trip to start your to-do list.</p></section>', shopping: shoppingPage, guides: () => guidesPage(trip), tasks: tasksPage, family: familyPage, account: accountPage, meals: () => mealsPage(trip) };
  const combined = page === 'todo' || page === 'tasks';
  const body = combined && trip ? todoPage(trip) : pages[page]();
  const accountButton = `${home && membership && window.LittleLuggagePush ? '<button class="my-account" aria-label="Notifications" data-page="account" data-alerts><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 18h16l-2-4V9a6 6 0 0 0-12 0v5zM10 20q2 4 4 0M12 1v2"/></svg></button>':""}<button class="my-account" aria-label="Account settings" data-page="account"><span data-avatar>${avatar()}</span></button>`;
  app.innerHTML = `<div class="layout ${combined?"todo-area":""} ${page==="meals"?"luggage":""} ${home?'home-area':''} ${page==='daily'?'daily-home':''}">
    <aside class="sidebar"><button class="brand" data-page="trips" aria-label="Little Luggage home"><img class="brand-mark" src="icons/boy-and-suitcase-oat-192.png" alt=""><span class="brand-name">Little Luggage</span></button>
      <div class="phone-account">${accountButton}</div>
      <nav class="nav ${!home && showMeals ? 'with-meals':''}" aria-label="Main navigation">${nav}</nav>
      <div class="device"><strong>${icon('phone')} ${membership ? 'Family connected' : 'On this device'}</strong>${membership ? 'Trip lists sync as you go.' : 'Trip lists save as you go.'}</div>
    </aside>
    <main><div class="wide-account">${accountButton}</div>${!home && !combined && page!=='shopping' && trip && (page!=='meals' || !trip.mealGroups?.length) ? tripHeader(trip) : ''}${body}</main>
  </div>`;
  const art = app.querySelector('.hero-photo');
  if (art) {
    const useSuitcase = () => {
      art.classList.replace('hero-photo', 'hero-illustration');
      art.alt = '';
      art.src = 'suitcase.webp';
    };
    if (art.complete && !art.naturalWidth) useSuitcase();
    else art.addEventListener('error', useSuitcase, { once: true });
  }
  if (firstTrip) bindTripForm(app.querySelector('#first-trip'));
  loadProfile();
  if (page === 'account') showAccountEmail();
  if (page === 'family') {
    showInvitations();
    if (app.querySelector('[data-family-people]')) {
      familyPeople().then(() => renderFamilyPeople()).catch(() => renderFamilyPeople('Couldn’t load family members. Try again when connected.'));
    }
  }
  if (focus) focusControl(focus);
  showLinkedTask();
}

function packingPage(trip) {
  if (!trip) {
    return `<div class="start stack"><div class="hero"><div><h1>New trip</h1><p>Add your dates to start packing.</p></div>${heroArtwork()}</div>
      <form class="card" id="first-trip">${tripFields()}<button class="button primary" type="submit">${icon('plus')} Create trip</button></form>
      ${data.trips.length ? tripList() : ''}</div>`;
  }
  if (trip.guestAccess && trip.withBaby===undefined) return guestPackingChoice(trip);
  return `${checklist(trip)}
    ${mode !== 'back' && !trip.items.length && !trip.shopping?.length && savedChecklists().some(t => t.id !== trip.id)
      ? '<footer class="checklist-save"><button class="button" data-action="reuse">Use your checklist</button></footer>' : ''}
    ${mode !== 'back' && (trip.items.length || trip.shopping?.length) && !trip.sample ? `<footer class="checklist-save">
      ${trip.savedChecklist ? `<small>Saved as “${escapeHtml(trip.savedChecklist.name)}”</small>` : ''}
      <button class="button" id="save-checklist" data-action="save-checklist">${trip.savedChecklist ? 'Update saved checklist' : 'Save checklist'}</button>
    </footer>` : ''}`;
}

function completedList(key, label, rows, className) {
  return rows.length ? `<details class="completed-list ${className}" data-completed-list="${escapeHtml(key)}" ${openCompletedLists.has(key) ? 'open' : ''}>
    <summary id="${className}-toggle">${label} (${rows.length}) ${icon('chevron')}</summary>
    <ul class="items">${rows.join('')}</ul>
  </details>` : '';
}

let packView=BAG;
const bagTitles={baby:'Baby’s bag',parent:'My bag',food:'Food'};
function viewBag(item){
 return item.condiment||item.kind==='ingredient'&&item.mealKey?'food':item.category;
}
function tripBags(t,back){
 const keys=t.withBaby===false?[PARENT]:[BAG,PARENT];
 if(!back&&(t.mealGroups?.length||t.items.some(i=>viewBag(i)==='food')))keys.push('food');
 return keys;
}
function bagProgress(key,items,returning){
 const rows=items.filter(item=>viewBag(item)===key);
 const count=rows.filter(item=>returning?item.home:item.packed).length;
 return rows.length?count+' of '+rows.length+' packed':'No items yet';
}
function bagBar(trip,items,returning){
 return `<div class="bag-bar"><div><h2>${bagTitles[packView]}</h2>
 <span>${bagProgress(packView,items,returning)}</span></div>
 ${tripBags(trip,returning).length===1?'':`<button type="button" data-switch-bag aria-haspopup="dialog"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h17l-4-4m5 14H4l4 4"/></svg>Switch bag</button>`}</div>`;
}
function chooseBag(){
 const trip=currentTrip();
 if(!trip)return;
 const returning=mode==='back';
 const items=returning?(trip.returning||[]):trip.items.filter(i=>!(i.mealKey && i.needsBuying));
 const sheet=document.createElement('dialog');
 sheet.className='bag-sheet';
 sheet.setAttribute('aria-labelledby','bag-title');
 sheet.innerHTML=`<div class="bag-content"><div class="bag-grip"></div>
 <div class="bag-head"><h2 id="bag-title">Choose a bag</h2><button aria-label="Close bag selector" class="icon-button" data-dismiss>×</button></div>
 ${tripBags(trip,returning).map(key=>`<button class="bag-choice" data-pack-view="${key}" aria-pressed="${key===packView}">
 ${key==='food'?'<img class="food-bag" alt="" src="groceries.png">':'<span class="bag-art" aria-hidden="true"></span>'}<span><strong>${bagTitles[key]}</strong><small>${bagProgress(key,items,returning)}</small></span>
 <span class="bag-indicator">${icon(key===packView?'check':'chevron')}</span></button>`).join('')}</div>`;
 document.body.append(sheet);
 sheet.onclose=()=>sheet.remove();
 sheet.onclick=e=>{
   const button=e.target.closest('[data-pack-view]');
   if(!button){
     if(e.target===sheet||e.target.closest('[data-dismiss]'))sheet.close();
     return;
   }
   sheet.close();
   if(currentTrip()?.id!==trip.id || page!=='packing')return;
   packView=button.dataset.packView;
   render();
   window.scrollTo(0,0);
   app.querySelector('[data-switch-bag]')?.focus({preventScroll:true});
 };
 sheet.showModal();
}
app.addEventListener('click',event=>{
 if(event.target.closest('[data-switch-bag]'))chooseBag();
});
function checklist(trip) {
 if(!tripBags(trip,mode==='back').includes(packView))packView=PARENT;
 const remaining=trip.items.filter(i=>i.category===TODO&&!todoDone(i,i.assignedTo?checklistTaskItem(trip,i):null)).length;
  const returning = page === 'packing' && mode === 'back';
  const list = returning ? (trip.returning ?? []) : trip.items.filter(i=>!(i.mealKey && i.needsBuying))
    .map(i=>i.mealKey && trip.withBaby===false && i.category===BAG ? {...i,category:PARENT} : i);
  const packingItems = list.filter(item => item.category !== TODO);

  const assignees = new Map();
  for (const item of list) {
    if (!returning && item.category === TODO && item.assignedTo && !assignees.has(item.assignedTo)) {
      assignees.set(item.assignedTo, assignees.size + 1);
    }
  }
  const marker = number => `<span class="todo-marker" data-color="${(number - 1) % 8}" aria-hidden="true">${number}</span>`;
  const legend = assignees.size ? `<ul class="todo-legend" aria-label="To-do assignees">
    ${[...assignees].map(([user, number]) => `<li>${marker(number)}
      <span data-todo-person="${escapeHtml(user)}">${escapeHtml(checklistAssigneeName(user, number))}</span></li>`).join('')}
  </ul>` : '';
  const row = item => {
    const assigned = !returning && item.category === TODO && item.assignedTo;
    const number = assigned ? assignees.get(item.assignedTo) : null;
    const task = assigned ? checklistTaskItem(trip, item) : null;
    const checked = returning ? item.home : todoDone(item, task);
    const itemId = escapeHtml(item.id);
    const control = assigned ? `data-checklist-task="${itemId}" data-task-complete="${itemId}"
      ${task && task.assigned_to === cloud.user() && !completingTasks.has(item.id) ? '' : 'disabled'}` : `data-item="${itemId}"`;
    return `<li class="item ${checked ? 'checked' : ''}"><label><input type="checkbox" id="item-${itemId}" ${control} ${checked ? 'checked' : ''}>
      <span><span class="item-name">${item.sources ? requirementLabel(item) : item.quantity > 1 ? `${item.quantity} × ` : ''}${item.sources?'':escapeHtml(item.name)}</span>${item.note && item.category===TODO ? `<small>${escapeHtml(item.note)}</small>` : ''}</span>
      ${assigned ? `<span class="todo-assignee-description" data-assignee-label="${number}">Assigned to ${escapeHtml(checklistAssigneeName(item.assignedTo, number))}</span>` : ''}</label>
      ${assigned ? marker(number) : ''}
      ${returning ? '' : `${assigned ? '' : `<span class="timing">${timings[item.timing]}</span>`}
        ${item.needsBuying && !item.bought ? `<span class="shopping-tag">${icon('basket')} To buy</span>` : ''}`}
      <button class="icon-button" data-edit="${escapeHtml(item.id)}" aria-label="Edit ${escapeHtml(item.name)}">${icon('edit')}</button></li>`;
  };
  const section = (category, title) => {
    const isTodo = category === TODO;
    const titleTag = isTodo ? 'h2' : 'h3';
    const headingTag = isTodo ? 'h3' : 'h4';
    const headings = new Map();
    const done = [];
    for (const item of list.filter(entry => viewBag(entry) === category)) {
      if (isTodo && todoDone(item, item.assignedTo ? checklistTaskItem(trip, item) : null)) {
        done.push(item);
        continue;
      }
      const label = item.condiment ? pantrySection(item.name) : packingHeading(item);
      const key = label.toLowerCase();
      if (!headings.has(key)) headings.set(key, { label, entries: [] });
      headings.get(key).entries.push(item);
    }
    return `<section class="check-group ${isTodo ? 'todo-checklist' : ''}" data-check-group="${category}" aria-labelledby="group-${category}">
      <div class="${isTodo ? 'todo-header' : 'group-header'}"><${titleTag} id="group-${category}">${isTodo ? `${icon('tasks')} To do · ${remaining} left` : title}</${titleTag}>
      <button class="icon-button" data-action="add" data-category="${category}" aria-label="Add item under ${title}">${icon('plus')}</button></div>
      ${isTodo ? legend : ''}
      ${[...headings.values()].map(({ label, entries }, index) => {
        const controls = `heading-items-${category}-${index}`;
        const expanded = !collapsedHeadings.has(headingKey(trip, returning, category, label));
        const colours=['#cad8f6','#f9dcc7','#dbe7d1','#ffebbb','#e6dcf1','#cfe8e8','#f3d6d8'];
        const known=['sleep','nappy changes','feeding','clothes','bath and care','out and about','play'];
        const shade=known.indexOf(label.toLowerCase());
        const colour=colours[shade<0?(index+4)%colours.length:shade];
        const doneCount=entries.filter(item=>returning?item.home:item.packed).length;
        return `${isTodo?'':`<div class="book-section" style="--wash:${colour}">`}<div class="subheading-row"><${headingTag} class="subheading">
          <button type="button" class="heading-toggle" data-action="toggle-heading" data-category="${category}"
            data-heading="${escapeHtml(label)}" aria-expanded="${expanded}" aria-controls="${controls}">
            ${icon('chevron')}<span>${escapeHtml(label)}</span>${isTodo?'':`<small>${doneCount}/${entries.length}</small>`}</button></${headingTag}>
          <button type="button" class="icon-button heading-add" data-action="add-under-heading"
            data-category="${category}" data-heading="${escapeHtml(label)}"
            aria-label="Add items under ${escapeHtml(label)} in ${title}">${icon('plus')}</button></div>
          <ul id="${controls}" class="items" ${expanded ? '' : 'hidden'}>${entries.map(row).join('')}</ul>${isTodo?'':'</div>'}`;
      }).join('')}
      ${headings.size ? '' : `<p class="empty">${done.length ? 'All to-dos are done.' : 'No items yet.'}</p>`}
      ${completedList('done:' + trip.id, 'Done', done.map(row), 'todo-done')}
    </section>`;
  };
  if(page==='todo') return `<section class="card checklist prep-list" aria-label="Trip to-do list">${section(TODO,categories.todo)}</section>`;
  return `<section class="card checklist pack-panel" aria-label="Packing checklist">
  <div class="pack-toolbar"><div class="direction">
    <button id="mode-out" data-mode="out" aria-pressed="${!returning}">Going away</button>
    <button id="mode-back" data-mode="back" aria-pressed="${returning}">Coming home</button>
  </div><button class="button primary add-item" data-category="${packView}" data-action="add">${icon('plus')} Add</button></div>
  ${returning && !list.length ? '<p class="empty">Items marked to come home appear here once you pack them under Going away.</p>' : ''}
  ${bagBar(trip,packingItems,returning)}
  ${section(packView, bagTitles[packView])}
  </section>`;
}

function dailyShoppingKey() {
  return `little-luggage-daily-shopping-${cloud.user() ?? 'local'}`;
}

const boughtLifetime = 60 * 60 * 1000;
let dailyExpiryTimer;
function refreshPurchases(shops,key,now=Date.now()) {
  let next=Infinity,changed=false;
  for(const shop of shops){
    if(!Array.isArray(shop.shopping))continue;
    shop.shopping=shop.shopping.filter(item=>{
      if(!item.bought)return true;
      if(!Number.isFinite(item.boughtAt)){
        item.boughtAt=now;
        changed=true;
      }
      const remaining=item.boughtAt+boughtLifetime-now;
      if(remaining<=0){changed=true;return false}
      next=Math.min(next,remaining);
      return true;
    });
  }
  if(changed){
    try{localStorage.setItem(key,JSON.stringify(shops))}
    catch{notify('Could not save the updated shopping list.')}
  }
  clearTimeout(dailyExpiryTimer);
  if(Number.isFinite(next)) dailyExpiryTimer=setTimeout(()=>{
    if(key!==dailyShoppingKey())return;
    loadShops(key);
    if(page==='daily'&&!editor.open)render();
  },Math.min(next,boughtLifetime));
  return shops;
}
function refreshDailyView(){
  if(page==='daily'&&!editor.open&&!document.hidden)render();
}
document.addEventListener('visibilitychange',refreshDailyView);
editor.addEventListener('close',refreshDailyView);

function loadShops(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(saved) && saved.length) return refreshPurchases(saved,key);
  } catch {}
  return [['checkers', 'Checkers'], ['pick-n-pay', 'Pick n Pay'], ['clicks', 'Clicks'], ['dis-chem', 'Dis-Chem']]
    .map(([id, name]) => ({ id, name, shopping: [] }));
}

function shoppingSelection() {
  if (page !== 'daily') {
    const trip = currentTrip();
    return { list: trip, trip };
  }
  const key = dailyShoppingKey();
  const shops = loadShops(key);
  return { list: shops.find(shop => shop.id === selectedShop) ?? shops[0], shops, key };
}

const shopFilters=new Map();
function shopOptions(t){
 const names=new Map();
 const add=name=>names.set(name.toLowerCase(),name);
 for(const shop of loadShops(dailyShoppingKey()))add(shop.name);
 for(const item of [...t.items,...t.shopping||[]])for(const name of item.shopNames||[])add(name);
 return [...names.values()];
}
function storeLabel(names){return names?.length?names.join(' · '):'Any shop'}
function storeFields(t,selected=[]){
 const names=shopOptions(t);
 for(const n of selected)if(!names.includes(n))names.push(n);
 return `<fieldset class="stores"><legend>Where can you buy it?</legend>
 <label><input type="checkbox" data-any ${selected.length?'':'checked'}>Any shop</label>
 <div class="store-choices">${names.map(n=>storeChoice(n,selected.includes(n))).join('')}</div>
 <button type="button" class="more-store">+ Add shop</button></fieldset>`;
}
function storeChoice(n,checked){
 return `<label><input type="checkbox" name="shopNames" value="${escapeHtml(n)}" ${checked?'checked':''}>${escapeHtml(n)}</label>`;
}
function setupStores(form){
 const group=form.querySelector('.stores');
 if(!group)return;
 const any=group.querySelector('[data-any]');
 group.onchange=e=>{
   if(e.target===any)for(const box of group.querySelectorAll('[name=shopNames]'))box.checked=false;
   any.checked=!group.querySelector('[name=shopNames]:checked');
 };
 group.querySelector('.more-store').onclick=()=>newStore(name=>{
   group.querySelector('.store-choices').insertAdjacentHTML('beforeend',storeChoice(name,true));
   any.checked=false;
 });
}
function storeDialog(title,body,label,done){
 const box=document.createElement('dialog');
 box.className='store-sheet';
 box.setAttribute('aria-label',title);
 box.innerHTML=`<form><h2>${escapeHtml(title)}</h2>${body}<div class="actions"><button class="button" type="button" data-dismiss>Cancel</button><button class="button primary">${label}</button></div></form>`;
 document.body.append(box);
 const form=box.querySelector('form');
 setupStores(form);
 form.querySelector('[data-dismiss]').onclick=()=>box.close();
 box.onclose=()=>box.remove();
 form.onsubmit=e=>{e.preventDefault();if(done(new FormData(form),form)!==false)box.close()};
 box.showModal();
 return form;
}
function newStore(done){
 const key=dailyShoppingKey();
 const form=storeDialog('Add shop','<label>Shop name<input name="store" required maxlength="60" placeholder="e.g. Woolworths"></label><small>Also available in Daily Shop on this device.</small>','Add shop',(values,form)=>{
   const name=values.get('store').trim();
   const shops=loadShops(key);
   if(key!==dailyShoppingKey()||!name||shopOptions(currentTrip()).some(n=>n.toLowerCase()===name.toLowerCase())){
     form.elements.store.setCustomValidity(name?'This shop is already available.':'Enter a shop name.');
     form.reportValidity();return false;
   }
   shops.push({id:id(),name,shopping:[]});
   try{localStorage.setItem(key,JSON.stringify(shops))}catch{notify('Unable to save this shop.');return false}
   done(name);
 });
 form.elements.store.oninput=()=>form.elements.store.setCustomValidity('');
}
function assignStores(item,done){
 storeDialog(item.name?.trim()||'Choose shops',storeFields(currentTrip(),item.shopNames),'Done',values=>done(values.getAll('shopNames')));
}
function tripStorePage(t){
 const choices=shopOptions(t);
 const active=shopFilters.get(t.id);
 if(!choices.includes(active))shopFilters.delete(t.id);
 return `<section class="planner daily-plan trip-store">
 <header class="grocery-hero"><div><h1 class="meal-script">Trip Shopping</h1>
 <button data-action="dates" aria-label="Edit trip">${escapeHtml(t.name)} ${icon('edit')}</button></div><img src="groceries.png" alt=""></header>
 <div class="shop-choice"><label class="daily-picker"><strong>${escapeHtml(shopFilters.get(t.id)||'All shops')} ${icon('chevron')}</strong>
 <select aria-label="Filter trip shopping" id="trip-filter"><option value="">All shops</option>${choices.map(n=>`<option ${n===active?'selected':''} value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('')}</select></label>
 <button data-new-store>${icon('plus')} Add shop</button></div>
 ${t.guestAccess?sharedShopping(t)+'<h2>My shopping</h2><small>Only you can see these items.</small>':''}
 ${shoppingList(t,t)}</section>`;
}
app.addEventListener('change',e=>{
 if(e.target.id==='trip-filter'){shopFilters.set(currentTrip().id,e.target.value);render('trip-filter')}
});
app.addEventListener('click',e=>{
 if(e.target.closest('[data-new-store]'))newStore(()=>render());
 const button=e.target.closest('[data-assign-store]');
 if(!button)return;
 const t=currentTrip(),key=button.dataset.assignStore;
 const get=()=>[...currentTrip().items,...currentTrip().shopping||[]].find(i=>i.id===key);
 assignStores(get(),names=>{
   if(currentTrip()?.id!==t.id||!get())return;
   get().shopNames=names;finish('Shops updated.');
 });
});

function shoppingPage() {
  const { list, trip, shops } = shoppingSelection();
  if(page!=='daily')return trip?tripStorePage(trip):'<button class="button" data-page="trips">Choose a trip</button>';
  return `<section class="planner daily-plan">
    <header class="grocery-hero"><h1 class="meal-script">Daily Shop</h1><img src="groceries.png" alt=""></header>
    <div class="shop-choice">
      <label class="daily-picker"><strong>${escapeHtml(list.name)} ${icon('chevron')}</strong>
        <select aria-label="Choose shop" id="shopping-shop" data-shopping-shop>
          ${shops.map(shop=>`<option value="${escapeHtml(shop.id)}" ${shop.id===list.id?'selected':''}>${escapeHtml(shop.name)}</option>`).join('')}
        </select>
      </label>
      <button data-action="add-shop">${icon('plus')} Add shop</button>
    </div>
    ${shoppingList(list)}
    <small class="daily-note">Saved on this device</small>
  </section>`;
}
function shoppingList(list, trip) {
  const entries = [
    ...(trip?.items ?? []).filter(item => item.needsBuying).map(item => [item, false]),
    ...(list.shopping ?? []).map(item => [item, true]),
  ];
  const filter=trip&&shopFilters.get(trip.id);
  const visible=entries.filter(([item])=>!filter||!item.shopNames?.length||item.shopNames.includes(filter));
  const pendingItems = visible.filter(([item]) => !item.bought);
  const boughtItems = visible.filter(([item]) => item.bought);
  const row = ([item, standalone]) => {
    const itemId = escapeHtml(item.id);
    const name = escapeHtml(item.name);
    return `<li class="item ${item.bought ? 'checked' : ''}"><label>
      <input type="checkbox" id="shop-${itemId}" data-buy-item="${itemId}" ${item.bought ? 'checked' : ''} aria-label="Bought: ${name}">
      <span class="item-name">${item.sources ? requirementLabel(item) : item.quantity > 1 ? `${item.quantity} × ${name}` : name}</span></label>
      ${trip?`<button type="button" class="shop-tag" data-assign-store="${itemId}" aria-label="Shops for ${name}">${escapeHtml(storeLabel(item.shopNames))} ${icon("chevron")}</button>`:""}
      <button type="button" class="icon-button" ${standalone ? 'data-edit-shopping' : 'data-edit'}="${itemId}" aria-label="Edit shopping item ${name}">${icon('edit')}</button></li>`;
  };
  return `<div id="shopping-list" data-check-group="shopping">
      <section class="daily-card">
        <header><h2>To buy (${pendingItems.length})</h2>
          <button data-action="add-shopping">${icon('plus')} Add item</button>
        </header>
        ${pendingItems.length?`<ul class="items shopping-pending">${pendingItems.map(row).join('')}</ul>`:
        `<p class="empty">${visible.length?'Everything bought!':filter?'No items for this shop.':'Tap Add item to start your list.'}</p>`}
      </section>
      ${boughtItems.length?`<details class="daily-card recently-bought" ${!trip||app.querySelector(".trip-store details.recently-bought[open]")?"open":""}>
        <summary id="shopping-bought-toggle">Bought (${boughtItems.length}) ${icon('chevron')}</summary>
        ${trip?'':'<p>Each item clears an hour after you tick it.</p>'}
        <ul class="items">${boughtItems.map(row).join('')}</ul>
      </details>`:''}
    </div>`;
}

function saveShopping(selection, message, focus) {
  if (selection.trip) {
    finish(message, focus);
    return true;
  }
  try {
    localStorage.setItem(selection.key, JSON.stringify(selection.shops));
  } catch {
    notify('This device could not save your shopping changes.');
    if (!editor.open) render(focus);
    return false;
  }
  if (editor.open) editor.close();
  render(focus);
  if (message) notify(message);
  return true;
}

function shopForm() {
  const key = dailyShoppingKey();
  const form = openForm('Add shop', '<label>Shop name<input name="name" maxlength="60" placeholder="e.g. Woolworths" required></label>', (values, form) => {
    if (key !== dailyShoppingKey()) return;
    const name = values.get('name').trim();
    const shops = loadShops(key);
    if (!name || shops.some(shop => shop.name.toLowerCase() === name.toLowerCase())) {
      form.elements.name.setCustomValidity(name ? 'You already have a shop with this name.' : 'Enter a shop name.');
      form.elements.name.reportValidity();
      return;
    }
    const shop = { id: id(), name, shopping: [] };
    shops.push(shop);
    const previous = selectedShop;
    selectedShop = shop.id;
    if (!saveShopping({ key, shops }, null, 'shopping-shop')) selectedShop = previous;
  }, { label: 'Add shop' });
  form.elements.name.oninput = () => form.elements.name.setCustomValidity('');
}

function shoppingItemForm(itemId) {
  const opened = shoppingSelection();
  if (!opened.list) return;
  const item = opened.list.shopping?.find(entry => entry.id === itemId);
  const latestSelection = () => {
    const selection = shoppingSelection();
    if (selection.key === opened.key && selection.list?.id === opened.list.id) return selection;
  };
  const form = openForm(item ? 'Edit shopping item' : 'Add shopping item', `
    <label>Item name<input name="name" maxlength="100" value="${escapeHtml(item?.name)}" required></label>
    ${opened.trip && !opened.trip.guestAccess ? `<label class="check"><input type="checkbox" name="food" ${item?.food?"checked":""}> Food · share with food guests</label>` : ""}
    <label>Quantity<input name="quantity" type="number" min="1" max="999" value="${item?.quantity ?? 1}" required></label>
    ${opened.trip?storeFields(opened.trip,item?.shopNames??(!item&&shopFilters.get(opened.trip.id)?[shopFilters.get(opened.trip.id)]:[])):""}`, (values, form) => {
    const name = values.get('name').trim();
    const selection = latestSelection();
    const existing = selection?.list.shopping?.find(entry => entry.id === itemId);
    if (!name || !selection || (itemId && !existing)) {
      form.elements.name.setCustomValidity(!name ? 'Enter an item name.' : 'This shopping item is no longer available.');
      form.elements.name.reportValidity();
      return;
    }
    const entry = existing ?? { id: id(), bought: false };
    if(selection.trip)entry.shopNames=values.getAll('shopNames');
    if (selection.trip && !selection.trip.guestAccess) entry.food=values.has('food');
    Object.assign(entry, { name, quantity: Number(values.get('quantity')) });
    if (!existing) (selection.list.shopping ??= []).push(entry);
    if (saveShopping(selection, null, 'shop-' + entry.id)) {
      document.getElementById('shop-' + entry.id)?.scrollIntoView({ block: 'nearest' });
    }
  }, { label: item ? 'Save item' : opened.trip?'Add to trip list':'Add to shopping list', remove: item && (() => {
    const selection = latestSelection();
    if (!selection) return;
    selection.list.shopping = selection.list.shopping.filter(entry => entry.id !== itemId);
    saveShopping(selection, 'Shopping item removed.');
  }) });
  setupStores(form);
  if(opened.trip){
    const qty=form.elements.quantity;
    qty.id='trip-qty';
    const label=qty.parentElement;
    label.htmlFor=qty.id;
    const step=document.createElement('div');
    step.className='qty-step';
    label.after(step);
    step.innerHTML='<button type="button" aria-label="Decrease quantity">−</button><button type="button" aria-label="Increase quantity">+</button>';
    step.firstChild.onclick=()=>qty.stepDown();
    step.lastChild.onclick=()=>qty.stepUp();
    step.lastChild.before(qty);
  }
  form.elements.name.oninput = () => form.elements.name.setCustomValidity('');
}

function tripList() {
  return `<section class="card"><div class="card-header"><h3 class="heading-icon">${icon('bag')} Your trips</h3></div>
    ${data.trips.map(trip => `<div class="trip-row"><div><strong>${escapeHtml(trip.name)}</strong><small>${formatDate(trip.departure)} · ${trip.type === 'hospital' ? 'Hospital' : 'Travel'}${trip.sample ? ' · Example' : ''}</small></div><button class="button" data-trip="${escapeHtml(trip.id)}" ${data.active === trip.id ? 'disabled' : ''}>${data.active === trip.id ? 'Current' : 'Open'}</button></div>`).join('')}
  </section>`;
}

function guidesPage(trip) {
  const hospital = guide === 'hospital';
  const age = AGES[guide] ?? AGES.other;
  const items = hospital ? HOSPITAL : [...TRAVEL, ...age.items];
  return `<h1 class="page-title">Packing guides</h1><p class="muted">Pick your baby’s age or prepare a hospital bag.</p>
    <div class="stack subpage">
      <section class="card"><h2>Choose a guide</h2><div class="guide-picker">${Object.entries({ '1': '1 month', '2': '2 months', '3': '3 months', other: 'Other age', hospital: 'Hospital bag' }).map(([key, title]) => `<button class="button ${key === guide ? 'active' : ''}" data-guide="${key}" aria-pressed="${key === guide}">${title}</button>`).join('')}</div>
      <p class="muted">${hospital ? 'Check the list with your maternity unit. The hospital can tell you which supplies they provide.' : age.tip}</p>
      <div class="list-foot"><button class="button primary" data-action="guide-new">${icon('plus')} Use for a new trip</button></div>
      ${trip && !trip.sample && trip.type === (hospital ? 'hospital' : 'travel') ? `<div class="list-foot"><button class="button" data-action="guide-add">Add suggestions to ${escapeHtml(trip.name)}</button></div>` : ''}
      </section>
      ${Object.entries(categories).map(([group, title]) => `<section class="card"><h3>${title}</h3><ul>${items.filter(item => item[1] === group).map(([name, , , note]) => `<li><strong>${name}</strong>${note ? ` <span class="muted">· ${note}</span>` : ''}</li>`).join('')}</ul></section>`).join('')}
      <section class="card"><h3>Sources</h3><p class="muted">Suggestions by month are starting points. Fit, routines and trip length help you decide what to bring.</p><ul class="sources">${SOURCES.map(([publisher, title, url]) => `<li>${publisher} · <a href="${url}" rel="noopener noreferrer">${title}</a></li>`).join('')}</ul></section>
    </div>`;
}

function installCard() {
  if (!pwa || pwa.installed()) return '';
  return `<section class="card download-card"><h2>Install Little Luggage</h2>
    <p class="muted">Install on your phone or computer. When an update is ready, choose Reload app.</p>
    <button type="button" class="button primary list-foot" data-pwa-install>${icon('download')} Install app</button>
    <p class="muted list-foot" data-install-help role="status" hidden></p></section>`;
}

let profileOwner, profilePhoto = '', profileVersion = 0;
function avatar() {
  const photo = profileOwner === cloud.user() ? profilePhoto : '';
  return photo && tripPicture(photo).startsWith('data:image/jpeg') ? `<img alt="" src="${escapeHtml(photo)}">` : icon('person');
}

function loadProfile() {
  const user = cloud.user();
  if (profileOwner === user) return;
  profileOwner = user;
  profilePhoto = '';
  const version = ++profileVersion;
  if (!user) return;
  cloud.profile().then(photo => {
    if (user !== cloud.user() || version !== profileVersion) return;
    profilePhoto = photo;
    for (const field of app.querySelectorAll('[data-avatar]')) field.innerHTML = avatar();
    const remove = app.querySelector('[data-action="remove-photo"]');
    if (remove) remove.hidden = !photo;
  }).catch(() => { if (version === profileVersion) profileOwner = undefined; });
}

async function updatePhoto(file) {
  const user = cloud.user();
  if (!user) return;
  const version = ++profileVersion;
  const controls = app.querySelectorAll('[data-photo-file],[data-action="remove-photo"]');
  controls.forEach(el => el.disabled = true);
  try {
    const photo = file ? await thumbnail(file, 160, 160) : '';
    if (user !== cloud.user() || version !== profileVersion) return;
    await cloud.saveProfile(user, photo);
    if (user !== cloud.user() || version !== profileVersion) return;
    profileOwner = user;
    profilePhoto = photo;
    if (page === 'account') render();
    notify(photo ? 'Profile photo saved.' : 'Profile photo removed.');
  } catch {
    notify('Couldn’t update your photo. Check your connection or try another image.');
  } finally { controls.forEach(el => el.disabled = false); }
}

function accountPage() {
  if (!cloud.user() || passwordView || !accountReady) return familyPage();
  return `<h1 class="page-title">My account</h1><div class="stack subpage">
    ${accountCard()}
    ${accountMessage ? `<p role="status">${escapeHtml(accountMessage)}</p>` : ''}
    <section class="card"><h2>Family access</h2>
      <p class="list-foot">${membership ? membership.role === 'owner' ? 'Family owner' : 'Family member' : 'No family connected'}</p>
      ${membership ? `<p class="muted">${canManageTasks() ? 'You can assign tasks on shared trips.' : 'You can complete tasks assigned to you.'}</p>` : ''}
      <button class="button list-foot" data-page="family">${icon('people')} Open Family</button>
    </section>
    ${membership ? `<section id="alerts" class="card"><h2>Notifications</h2>${window.LittleLuggagePush?.controls() || '<p>Notifications aren’t available on this device.</p>'}</section>` : ''}
    ${installCard()}</div>`;
}

function accountCard() {
  if (!cloud.user() || passwordView === 'reset') return '';
  return `<section class="card"><div class="photo-tools"><span data-avatar>${avatar()}</span>
    <div><label class="button photo-button">Choose photo<input type="file" accept="image/*" data-photo-file aria-label="Choose profile photo"></label>
    <button type="button" class="text-button" data-action="remove-photo" ${profilePhoto ? '' : 'hidden'}>Remove photo</button>
    <small>Only visible to you</small></div></div>
    <p class="list-foot"><strong>Email address</strong><br><span data-account-email>${escapeHtml(cloud.email() || 'Checking your email…')}</span></p>
    <div class="account-actions list-foot">
      <button type="button" class="button" data-action="change-password">Change password</button>
      <button type="button" class="button" data-action="logout">Sign out</button>
    </div></section>`;
}

function showAccountEmail() {
  if (cloud.email() || !app.querySelector('[data-account-email]') || accountDetailsRequest) return;
  const account = cloud.user();
  const update = value => {
    const field = app.querySelector('[data-account-email]');
    if (field && account === cloud.user()) field.textContent = value;
  };
  accountDetailsRequest = cloud.accountEmail()
    .then(email => update(email || 'Email address unavailable'))
    .catch(() => update('Couldn’t load your email. Try again when connected.'))
    .finally(() => { accountDetailsRequest = null; });
}

function passwordForm() {
  if (!cloud.user()) return;
  const form = openForm('Change password', `
    <label>Current password<input name="currentPassword" type="password" autocomplete="current-password" required></label>
    <label>New password<input name="newPassword" type="password" autocomplete="new-password" minlength="8" required></label>
    <label>Confirm new password<input name="confirmPassword" type="password" autocomplete="new-password" minlength="8" required></label>
    <p class="task-form-message" role="status" hidden></p>`, async (values, form) => {
    const current = values.get('currentPassword');
    const password = values.get('newPassword');
    const message = form.querySelector('[role=status]');
    const showError = text => { message.textContent = text; message.hidden = false; };
    if (password !== values.get('confirmPassword')) return showError('The new passwords must match.');
    if (current === password) return showError('Choose a new password that is different from your current one.');
    const fields = Array.from(form.elements);
    const submit = form.querySelector('[type=submit]');
    fields.forEach(field => { field.disabled = true; });
    message.hidden = true;
    submit.textContent = 'Saving…';
    try {
      await cloud.changePassword(current, password);
      form.reset();
      if (editor.open && editor.contains(form)) editor.close();
      notify('Password changed.');
    } catch (error) {
      showError(error.message);
    } finally {
      fields.forEach(field => { field.disabled = false; });
      submit.textContent = 'Save password';
    }
  }, { label: 'Save password' });
  form.addEventListener('input', () => { form.querySelector('[role=status]').hidden = true; });
}

function invitationMessage(code) {
  const link = cloud.landing + '#join=' + code;
  const text = 'Join my family on Little Luggage! Use the email address I invited. ' + link;
  return {link, whatsapp:'https://wa.me/?text='+encodeURIComponent(text)};
}

function invitationCard(invite) {
  const {email, code, trip, access} = invite;
  if (!/^[0-9a-f]{64}$/.test(code)) return '';
  const {link,whatsapp} = invitationMessage(code);
  const holiday = data.trips.find(t=>t.id===trip);
  const scope = trip ? [holiday?.name || 'Selected trip', {food:'Food shopping',all:'All shopping',none:'No shopping'}[access?.shopping],
    access?.meals?'Edit meals':'No meals'].join(' · ') : 'Family only · no trips';
  return `<article class="waiting-invite" data-invite-code="${code}">
    <strong>${escapeHtml(email)}</strong><small>${escapeHtml(scope)}${invite.tasks?' · Task manager':''}</small>
    <div class="account-actions">
      <button class="button primary" data-action="copy-invite">Copy link</button>
      <a class="button" href="${whatsapp}" rel="noreferrer noopener" target="_blank">WhatsApp</a>
    </div>
    <input class="invite-fallback" readonly aria-label="Invite link" hidden value="${escapeHtml(link)}">
    <div class="account-actions">
      <button class="text-button" data-action="send-invite">Resend email</button>
      <button class="text-button" data-action="cancel-invite">Cancel invite</button>
    </div></article>`;
}

function showInvitations() {
  const node=app.querySelector('[data-invitations]');
  if (!node || membership?.role!=='owner') return;
  const account=cloud.user();
  const paint = entries => {
    node.innerHTML=entries.length ? `<h3>Pending invitations</h3>
      <small>Only the invited email can join. The link works until accepted or cancelled.</small>
      ${entries.map(invitationCard).join('')}` : '';
  };
  if (latestInvite?.owner===account) paint([latestInvite]);
  cloud.invitations().then(entries=>{
    if (!node.isConnected || account!==cloud.user()) return;
    latestInvite=null;
    paint(entries);
  }).catch(()=>{
    if (node.isConnected) node.insertAdjacentHTML('beforeend','<p>Reconnect to check pending invitations.</p>');
  });
}

async function emailInvitation(code) {
  try {
    const result=await cloud.sendInvitation(code);
    if (!result?.sent) throw new Error('Delivery unconfirmed.');
    return 'Invitation sent. You can also share the same link below.';
  } catch (e) {
    return e.status===503 ? 'Email delivery needs setup. Your link is ready to share.'
      : 'Email delivery couldn’t be confirmed. Share the link or retry in a minute.';
  }
}

async function copyInvitation(button,code) {
  const {link}=invitationMessage(code);
  try {
    await navigator.clipboard.writeText(link);
    notify('Invite link copied.');
  } catch {
    const field=button.closest('[data-invite-code]').querySelector('input');
    field.hidden=false;
    field.focus();
    field.select();
    notify('Press and hold the link to copy it.');
  }
}

function cancelInvitation(code,card) {
  const user=cloud.user();
  const form=openForm('Cancel invitation?',`<p>Both the email and WhatsApp link for <b>${escapeHtml(card.querySelector('strong').textContent)}</b> will stop working.</p>`,()=>{
    editor.close();
    if (user!==cloud.user()) return;
    accountAction(async()=>{
      const cancelled=await cloud.cancelInvitation(code);
      latestInvite=null;
      accountMessage=cancelled?'Invitation cancelled.':'That invitation is no longer pending.';
    });
  },{label:'Cancel invitation'});
  form.querySelector('[data-close]').textContent='Keep invitation';
}

function familyPage() {
  const email = '<label>Email address<input name="email" type="email" autocomplete="email" placeholder="you@example.com" required></label>';
  let body, sharing = '';
  if (!accountReady) body = '<p>Checking your account…</p>';
  else if (passwordView === 'reset') {
    body = `<h2>Choose a new password</h2>
      <form class="list-foot" data-account="reset-password">
        <label>New password<input name="newPassword" type="password" autocomplete="new-password" minlength="8" required></label>
        <label>Confirm new password<input name="confirmPassword" type="password" autocomplete="new-password" minlength="8" required></label>
        <button class="button primary" type="submit">Save new password</button>
        <button class="button" type="button" data-action="switch-email">Cancel</button>
      </form>`;
  } else if (passwordView === 'forgot') {
    body = `<h2>Reset your password</h2><p class="muted">Enter the email address you use for Little Luggage.</p>
      <form class="list-foot" data-account="forgot-password">${email}
        <button class="button primary" type="submit">Send reset link</button>
        <button class="button" type="button" data-action="switch-email">Back to sign in</button>
      </form>`;
  } else if (!cloud.user() && pendingEmail) {
    body = `<h2>Check your inbox</h2><p class="muted">Open the confirmation link for ${escapeHtml(pendingEmail)}. If you already have an account, sign in or reset your password.</p>
      <div class="list-foot"><button class="button" data-action="resend">Resend email</button>
      <button class="button" data-action="switch-email">Back to sign in</button></div>`;
  } else if (!cloud.user()) {
    body = `<h2>${inviteCode ? 'Join your family' : 'Sign in or create an account'}</h2>
      <p class="muted">${inviteCode ? 'Sign in with the invited email address, or create an account and confirm that address first.' : 'Use your email address and password to share your trips.'}</p>
      <form class="list-foot" data-account="credentials">${email}
        <label>Password<input name="password" type="password" autocomplete="current-password" required></label>
        <div class="account-actions"><button class="button primary" name="op" value="login" type="submit">Sign in</button>
        <button class="button" name="op" value="signup" type="submit">Create account</button></div>
      </form><button class="button list-foot" type="button" data-action="forgot-password">Forgot password?</button>`;
  } else if (!membership) {
    body = `<h2>${inviteCode ? 'Join your family' : 'Set up family sharing'}</h2>
      <p class="muted">${inviteCode ? 'Accept the invitation to share trips and checklists.' : 'Create a family or enter the code from a family invitation.'}</p>
      ${inviteCode ? '<button class="button primary list-foot" data-action="join">Accept invite</button><button class="text-button" data-action="dismiss-invite">Dismiss invitation</button>'
        : '<button class="button primary list-foot" data-action="create-family">Create family</button>'}
      <form class="list-foot" data-account="join"><label>Invite code or link<input name="code" maxlength="260" required value="${escapeHtml(inviteCode)}"></label><button class="button" type="submit">Join with code</button></form>`;
  } else {
    const canImport = load().trips.some(trip => !trip.sample && !data.trips.some(shared => shared.id === trip.id));
    body = `<h2>Family members</h2>
      <div class="family-person"><span data-avatar>${avatar()}</span><div><strong>You</strong><small>${membership.role === 'owner'?'Owner':'Member'}</small></div></div>
      ${canManageTasks() ? '<div data-family-people><p class="muted">Loading family members…</p></div>' : '<p class="muted">The family owner manages invitations and permissions.</p>'}
      ${membership.role === 'owner' ? `<details class="invite-panel" ${accountMessage && !latestInvite && !accountMessage.startsWith('Invitation') ? 'open':''}><summary>${icon('plus')} Invite a family member</summary>
        <form class="list-foot" data-account="invite">${email}
        <label>Name <small>Optional</small><input name="memberName" maxlength="50" placeholder="e.g. Darren"></label>
        ${inviteTripField()}
        ${familyTaskPermissionField()}
        <button class="button" type="submit">Send invitation</button></form></details>` : ''}
      ${membership.role==='owner' && accountMessage ? `<p class="list-foot" role="status">${escapeHtml(accountMessage)}</p>` : ''}
      ${membership.role==='owner'?'<div data-invitations></div>':''}
      `;
    sharing = `<section class="card"><h2>Sharing trips</h2>
      <p class="list-foot">Only selected travellers see a trip. Use the pencil beside a trip’s name to choose who’s going.</p>
      ${canImport ? '<button class="button list-foot" data-action="import-trips">Copy trips from this device</button>' : ''}
      </section>`;
  }
  return `<h1 class="page-title">${page==='account'?'My account':'Family'}</h1><div class="stack subpage"><section class="card">
    ${inviteCode && !cloud.user()?'<button class="text-button" data-action="dismiss-invite">Dismiss invitation</button>':''}
    ${body}
    ${!body.includes('data-invitations') && accountMessage ? `<p class="list-foot" role="status">${escapeHtml(accountMessage)}</p>` : ''}
  </section>${sharing}${page==='account'||inviteCode?installCard():''}</div>`;
}

function familyTaskPermissionField(enabled = false) {
  return `<label class="check"><input type="checkbox" name="taskAccess" ${enabled ? 'checked' : ''}> Can select family on own trips and manage tasks on shared trips</label>`;
}

function renderFamilyPeople(error) {
  const target = app.querySelector('[data-family-people]');
  if (!target || !canManageTasks()) return;
  const people = knownFamilyPeople().filter(person => person.user_id !== cloud.user());
  target.innerHTML = people.length ? people.map(person => `
    <div class="family-person"><span class="member-avatar">${icon('person')}</span><div><strong>${escapeHtml(familyPersonName(person))}</strong>
      ${person.display_name ? `<small>${escapeHtml(person.email)}</small>` : ''}
      <small>${person.role === 'owner' ? 'Owner' : person.task_access ? 'Can manage tasks' : 'Own tasks only'}</small></div>
      ${membership.role==='owner' ? `<button type="button" class="button" data-edit-person="${escapeHtml(person.user_id)}"
        aria-label="Permissions for ${escapeHtml(familyPersonName(person))}">Permissions</button>` : ''}</div>`).join('')
    : `<p class="muted">${escapeHtml(error || 'Invited family members appear here once they join.')}</p>`;
}

function editFamilyPerson(personId) {
  if (membership?.role !== 'owner') return;
  const person = knownFamilyPeople().find(entry => entry.user_id === personId && entry.role === 'member');
  if (!person) return;
  openForm('Family member permissions', `<p>${escapeHtml(person.email)}</p>
    <label>Name <small>Optional</small><input name="memberName" maxlength="50" value="${escapeHtml(person.display_name)}"></label>
    ${familyTaskPermissionField(person.task_access)}
    <p class="task-form-message" role="status" hidden></p>`, async (values, form) => {
    const button = form.querySelector('[type=submit]');
    const error = form.querySelector('[role=status]');
    button.disabled = true;
    error.hidden = true;
    try {
      await cloud.editFamilyPerson(personId, values.get('memberName').trim(), values.has('taskAccess'));
      await familyPeople(true).catch(() => {});
      if (editor.open && editor.contains(form)) editor.close();
      notify('Family member permissions saved.');
    } catch (problem) {
      error.textContent = problem.message;
      error.hidden = false;
    } finally {
      button.disabled = false;
    }
  }, { label: 'Save permissions' });
}

function normalizeInvite(value) {
  const code = value.trim().toLowerCase().split('#join=').pop();
  if (!/^[0-9a-f]{64}$/.test(code)) throw new Error('Enter the invite code or open your family’s invite link.');
  return code;
}

async function joinFamily(code) {
  try { await cloud.join(normalizeInvite(code)); }
  catch(error) {
    if (error.message.includes('invite expired')) throw new Error('This invitation was used or cancelled, or you’re signed in with a different address. Check the email you were invited with.');
    throw error;
  }
  inviteCode = '';
  try { localStorage.removeItem(pendingInviteKey); } catch {}
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  await connectFamily();
  accountMessage = 'You joined your family.';
}

async function accountAction(action, button) {
  if (accountBusy) return;
  accountBusy = true;
  if (button) button.disabled = true;
  accountMessage = '';
  try {
    await action();
  } catch (error) {
    accountMessage = error.message;
  } finally {
    accountBusy = false;
    render();
  }
}

app.addEventListener('submit', event => {
  const form = event.target;
  if (!form.dataset.account) return;
  event.preventDefault();
  const values = new FormData(form);
  accountAction(async () => {
    switch (form.dataset.account) {
      case 'credentials': {
        const email = accountEmail(values.get('email'));
        const password = values.get('password');
        if (event.submitter?.value === 'signup') {
          if (password.length < 8) throw new Error('Choose a password with at least eight characters.');
          await cloud.signup(email, password);
          pendingEmail = email;
        } else {
          try { await cloud.login(email, password); }
          catch (error) {
            if (error.code === 'email_not_confirmed') pendingEmail = email;
            throw error;
          }
          await connectFamily();
          if (linkedTrip) await openLinkedTrip();
          if (linkedTask && membership) page = 'tasks';
          if (inviteCode && !membership) selectPage('family');
        }
        break;
      }
      case 'forgot-password': {
        const email = accountEmail(values.get('email'));
        await cloud.requestPasswordReset(email);
        passwordView = '';
        accountMessage = 'If an account exists for that address, check your inbox for the reset link.';
        break;
      }
      case 'reset-password': {
        const password = values.get('newPassword');
        if (password.length < 8) throw new Error('Choose a password with at least eight characters.');
        if (password !== values.get('confirmPassword')) throw new Error('The new passwords must match.');
        try {
          await setRecoveredPassword(password);
        } catch (error) {
          if (error.status === 401 || error.status === 403) {
            setRecoveredPassword = undefined;
            passwordView = 'forgot';
            throw new Error('This reset link has expired. Request a new one.');
          }
          throw error;
        }
        setRecoveredPassword = undefined;
        passwordView = '';
        if (!cloud.user()) leaveShared();
        accountMessage = 'Password changed. You can sign in with your new password.';
        break;
      }
      case 'invite': {
        const trip = values.get('guestTrip');
        const email=accountEmail(values.get('email'));
        const name=values.get('memberName').trim();
        const tasks=values.has('taskAccess');
        const access=trip ? guestSettings(values,'invite') : null;
        const owner=cloud.user();
        if (event.submitter) event.submitter.textContent='Sending…';
        const code=await cloud.invite(email,name,tasks,trip?{trip,...access}:null);
        if (owner!==cloud.user()) return;
        latestInvite={owner,email,name,code,trip,access,tasks};
        accountMessage=await emailInvitation(code);
        break;
      }
      case 'join':
        await joinFamily(values.get('code'));
        break;
    }
  }, event.submitter);
});
function openForm(title, body, submit, options = {}) {
  editor.classList.remove('quick-add-dialog');
  editor.innerHTML = `<form><h2 id="dialog-title">${title}</h2>${body}<div class="actions">
    ${options.remove ? '<button type="button" class="button danger" data-remove>Delete item</button>' : ''}
    <button type="button" class="button" data-close>Cancel</button><button class="button primary" type="submit">${options.label ?? 'Save'}</button></div></form>`;
  const form = editor.querySelector('form');
  editor.querySelector('[data-close]').onclick = () => editor.close();
  if (options.remove) editor.querySelector('[data-remove]').onclick = options.remove;
  bindSubmit(form, submit);
  editor.showModal();
  return form;
}

function bindSubmit(form, submit) {
  form.onsubmit = event => {
    event.preventDefault();
    submit(new FormData(form), form);
  };
}

function selectOptions(entries, selected) {
  return Object.entries(entries).map(([key, title]) => `<option value="${key}" ${selected === key ? 'selected' : ''}>${title}</option>`).join('');
}

function savedChecklists() {
  return data.trips.filter(trip => !trip.sample && (trip.savedChecklist?.items?.length || trip.savedChecklist?.shopping?.length));
}

function saveChecklistForm(trip) {
  const form = openForm('Save a reusable checklist', `
    <p class="muted">Use these items again when you create a new trip. Checkboxes start fresh each time.</p>
    <label>Checklist name<input name="checklistName" maxlength="70" placeholder="e.g. Going away"
      value="${escapeHtml(trip.savedChecklist?.name ?? trip.name)}" required></label>`, (values, form) => {
    const field = form.elements.checklistName;
    const name = values.get('checklistName').trim();
    if (!name) {
      field.setCustomValidity('Enter a checklist name.');
      field.reportValidity();
      return;
    }
    const items = trip.items.filter(x=>!x.mealKey).map(item => ({
      name: item.name, category: item.category, heading: packingHeading(item),
      quantity: item.quantity, timing: item.timing, note: item.note, returnable: item.returnable,
    }));
    const shopping = trip.shopping?.map(({ name, quantity }) => ({ name, quantity }));
    const savedChecklist = { name, items, ...(shopping?.length ? { shopping } : {}) };
    // Match the shared trip limit, including the spaces in Postgres's JSONB text output.
    const sharedContent = JSON.stringify({ ...trip, savedChecklist }).replace(/"(?:[^"\\]|\\.)*"|[,:]/g,
      token => token.length === 1 ? token + ' ' : token);
    if (sharedKey && new TextEncoder().encode(sharedContent).length > 256000) {
      field.setCustomValidity('This checklist is too large to save as a reusable copy.');
      field.reportValidity();
      return;
    }
    trip.savedChecklist = savedChecklist;
    finish('Checklist saved. Pick it when you create a new trip.', 'save-checklist');
  }, { label: 'Save checklist' });
  form.elements.checklistName.oninput = () => form.elements.checklistName.setCustomValidity('');
}

function packingSuggestions(trip) {
  const guideItems = trip.type === 'hospital' ? HOSPITAL : [...TRAVEL, ...(AGES[trip.age] ?? AGES.other).items];
  return guideItems.map(itemFromGuide).filter(item=>trip.withBaby!==false || item.category!==BAG);
}

function continueSharedNote(trip) {
  if (!sharedNoteDraft) return;
  openQuickAdd(trip, undefined, sharedNoteDraft);
  sharedNoteDraft = '';
}

function checklistRows(saved) {
  return [
    ...(saved.items ?? []).filter(x=>!x.mealKey).map(item => ({ item, section: item.category, heading: packingHeading(item) })),
    ...(saved.shopping ?? []).map(item => ({ item, section: 'shopping', heading: '' })),
  ];
}

// Count occurrences so a saved list can deliberately contain two identical rows.
function missingChecklistRows(trip, rows) {
  const key = ({section, heading, item}) => JSON.stringify([
    section, heading?.trim().toLowerCase(), item.name.trim().toLowerCase().replace(/\s+/g, ' '),
  ]);
  const existing = new Map();
  for (const row of checklistRows(trip)) {
    const name = key(row);
    existing.set(name, (existing.get(name) ?? 0) + 1);
  }
  return rows.filter(row => {
    if (trip.withBaby===false && row.section==='baby') return false;
    const name = key(row);
    const count = existing.get(name);
    if (!count) return true;
    existing.set(name, count - 1);
    return false;
  });
}

function checklistGroups(rows, available) {
  const toggle = title => `<label class="check reuse-toggle"><input type="checkbox" data-group checked>
    <span>${escapeHtml(title)}</span><span data-count aria-hidden="true"></span></label>`;
  return Object.entries({ ...categories, shopping: 'Shopping' }).map(([section, title]) => {
    const groups = new Map();
    rows.forEach((row, index) => {
      const {item, section: key, heading} = row;
      if (key !== section || !available.has(row)) return;
      if (!groups.has(heading)) groups.set(heading, []);
      groups.get(heading).push(`<label class="check"><input type="checkbox" name="include" value="${index}"${section === 'shopping' ? '' : ' checked'}>
        <span>${item.quantity > 1 ? escapeHtml(item.quantity) + ' × ' : ''}${escapeHtml(item.name)}</span></label>`);
    });
    if (!groups.size) return '';
    return `<section data-scope><h3>${toggle(title)}</h3>${[...groups].map(([heading, labels]) =>
      `<div data-scope>${heading ? `<h4>${toggle(heading)}</h4>` : ''}${labels.join('')}</div>`).join('')}</section>`;
  }).join('');
}

function applyChecklist(trip, rows, selected) {
  const available = new Set(missingChecklistRows(trip, rows));
  let added = 0;
  rows.forEach((row, index) => {
    if (!available.has(row)) return;
    const { item, section } = row;
    if (!selected.has(String(index))) return;
    added++;
    if (section === 'shopping') {
      (trip.shopping ??= []).push({ id: id(), name:item.name, quantity:item.quantity, bought:false });
    } else {
      const {name, category, heading, quantity, timing, note, returnable} = item;
      trip.items.push({ id:id(), name, category, heading, quantity, timing, note, returnable,
        needsBuying:false, packed:false, bought:false });
    }
  });
  return added;
}

function checklistSources(trip, includeTrips) {
  const saved = savedChecklists().filter(source => source.id !== trip.id);
  if (!includeTrips) return saved;
  const savedIds = new Set(saved.map(source => source.id));
  const previous = data.trips.filter(source => !source.sample && source.id !== trip.id &&
    !savedIds.has(source.id) && (source.items.length || source.shopping?.length));
  // Prefer other trips to the current trip’s own saved snapshot.
  return [...saved, ...previous, ...savedChecklists().filter(source => source.id === trip.id)];
}

function checklistContent(source) {
  if (!source) return null;
  if (source.savedChecklist?.items?.length || source.savedChecklist?.shopping?.length) return source.savedChecklist;
  return {name:source.name, items:source.items, shopping:source.shopping};
}

function useChecklist(trip, backToAdd, fromReturn = false) {
  const key = sharedKey;
  const sources = checklistSources(trip, Boolean(backToAdd));
  const target = () => key === sharedKey && currentTrip()?.id === trip.id ? currentTrip() : null;
  const close = message => {
    const current = target();
    editor.close();
    render();
    if (message) notify(message);
    if (current) continueSharedNote(current);
  };
  function prompt() {
    editor.classList.remove('quick-add-dialog');
    editor.innerHTML = `<div class="reuse-prompt">
      <h2 id="dialog-title">Use your checklist</h2>
      <p>Do you want to use one of your saved checklists for <strong>${escapeHtml(trip.name)}</strong>?</p>
      <button class="button primary" data-choose>Yes, choose a checklist</button>
      <button class="button" data-suggest>Use packing suggestions</button>
      <button class="text-button" data-empty>No, start empty</button></div>`;
    editor.querySelector('[data-choose]').onclick = () => review(sources[0]);
    editor.querySelector('[data-empty]').onclick = () => close();
    editor.querySelector('[data-suggest]').onclick = () => {
      const current = target();
      if (!current) return close('Open the trip again to add suggestions.');
      current.items.push(...packingSuggestions(current));
      save();
      close('Packing suggestions added.');
    };
    if (!editor.open) editor.showModal();
    editor.querySelector('[data-choose]').focus();
  }

  function review(source) {
    const saved = checklistContent(source);
    const rows = checklistRows(saved).filter(row=>trip.withBaby!==false || row.section!==BAG);
    const missing = new Set(missingChecklistRows(target() ?? trip, rows));
    const existing = rows.length - missing.size;
    const hint = !missing.size ? 'Everything on this checklist is already on your trip.'
      : [...missing].every(row => row.section === 'shopping') ? 'Tick only the items you want on this trip’s shopping list.'
      : existing ? `${existing} already on this trip. Only missing items are shown.`
      : `Untick anything you don’t need for ${escapeHtml(trip.name)}.`;
    editor.classList.remove('quick-add-dialog');
    editor.innerHTML = `<form class="reuse-review">
      <h2 id="dialog-title">Use your checklist</h2>
      <label>${fromReturn ? 'Add to Going away' : backToAdd ? 'Saved checklist or previous trip' : 'Saved checklist'}<select name="source">${sources.map((entry,i) => {
        const list = checklistContent(entry);
        const date = entry.departure ? ' · ' + formatDate(entry.departure, {day:'numeric', month:'short', year:'numeric'}) : '';
        const prefix = list === entry.savedChecklist ? '' : 'Trip · ';
        return `<option value="${i}" ${entry === source ? 'selected' : ''}>${prefix}${escapeHtml(list.name)}${escapeHtml(date)}</option>`;
      }).join('')}</select></label>
      <p class="muted">${hint}</p>
      <div class="reuse-count"><label class="check"><input type="checkbox" data-all checked>Select all</label><small aria-live="polite"></small></div>
      <div class="reuse-items">${checklistGroups(rows, missing)}</div>
      <div class="actions"><button type="button" class="button" data-back>Back</button>
        <button type="submit" class="button primary">Save</button></div></form>`;
    const form = editor.querySelector('form');
    const all = form.querySelector('[data-all]');
    const boxes = [...form.querySelectorAll('[name=include]')];
    const groups = [all, ...form.querySelectorAll('[data-group]')].map(toggle => {
      const scope = toggle.closest('[data-scope]');
      const children = scope ? [...scope.querySelectorAll('[name=include]')] : boxes;
      toggle.onchange = () => { for (const box of children) box.checked = toggle.checked; };
      return {toggle, children, counter:toggle.parentElement.querySelector('[data-count]')};
    });
    function update() {
      for (const {toggle, children, counter} of groups) {
        const checked = children.filter(box => box.checked).length;
        toggle.checked = checked > 0 && checked === children.length;
        toggle.indeterminate = checked > 0 && checked < children.length;
        toggle.disabled = !children.length;
        if (counter) counter.textContent = `${checked}/${children.length}`;
      }
      const count = boxes.filter(box => box.checked).length;
      form.querySelector('[aria-live]').textContent = `${count} of ${boxes.length} selected`;
      form.querySelector('[type=submit]').disabled = count === 0;
    }
    form.onchange = update;
    form.elements.source.onchange = event => review(sources[event.target.value]);
    form.querySelector('[data-back]').onclick = backToAdd ?? prompt;
    bindSubmit(form, values => {
      const current = target();
      const latest = data.trips.find(entry => entry.id === source.id);
      if (!current || JSON.stringify(checklistContent(latest)) !== JSON.stringify(saved)) {
        return close('This checklist changed or is unavailable. Please choose again.');
      }
      const selected = new Set(values.getAll('include'));
      if (!selected.size) return;
      const added = applyChecklist(current, rows, selected);
      if (!added) return close('These items are already on your trip.');
      if (fromReturn) mode = 'out';
      save();
      close(`Added ${added} ${added === 1 ? 'item' : 'items'} to ${current.name}.`);
    });
    update();
    form.elements.source.focus();
  }
  if (backToAdd && sources.length) review(sources[0]);
  else if (sources.length) prompt();
  else continueSharedNote(trip);
}


function bindCalendar(form) {
  const start=form.elements.departure, end=form.elements.returnDate;
  const panel=document.createElement('div');
  panel.className='date-panel';
  panel.hidden=true;
  (start.closest('.columns') || end.closest('label')).after(panel);
  let field, month;
  function close(){
    panel.hidden=true;
    for(const el of [start,end])el.removeAttribute('data-picking');
  }
  function show(el){
    close();
    field=el;
    month=new Date(((el===end && start.value) || el.value || calendarDate())+'T12:00:00');
    month.setDate(1);
    panel.hidden=false;
    el.setAttribute('data-picking','');
    draw();
    panel.scrollIntoView({block:'nearest'});
  }
  function draw(){
    const first=(month.getDay()+6)%7;
    const days=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
    panel.innerHTML=`<div class="cal-head"><strong>${field===end?'Return date':'Departure date'}</strong><button type="button" data-close-cal>${field===end&&!end.required?'Skip':'Close'}</button></div>
      <div class="cal-head"><button type="button" data-turn="-1" ${field===end && calendarDate(month).slice(0,7)<=start.value.slice(0,7)?'disabled':''} aria-label="Previous month">‹</button>
      <strong aria-live="polite">${month.toLocaleDateString('en-GB',{month:'long',year:'numeric'})}</strong>
      <button type="button" data-turn="1" aria-label="Next month">›</button></div>
      <div class="cal-grid">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>`<small>${d}</small>`).join('')}
      ${Array.from({length:days},(_,i)=>{
        const iso=shift(calendarDate(month),i);
        return `<button type="button" data-day="${iso}" aria-label="${formatDate(iso,{day:'numeric',month:'long',year:'numeric'})}" aria-pressed="${iso===field.value}" ${i===0?`style="grid-column:${first+1}"`:''} ${field===end&&iso<start.value?'disabled':''}>${i+1}</button>`;
      }).join('')}</div>`;
  }
  panel.onclick=e=>{
    e.stopPropagation();const b=e.target.closest('button');
    if(!b || b.disabled)return;
    if(b.dataset.turn){month.setMonth(month.getMonth()+Number(b.dataset.turn));draw();return}
    if(b.hasAttribute('data-close-cal')){if(field===end&&!end.required)end.value='';close();return}
    field.value=b.dataset.day;
    field.dispatchEvent(new Event('change',{bubbles:true}));
  };
  for(const el of [start,end]){
    el.onclick=e=>{e.preventDefault();show(el)};
    el.addEventListener('keydown',e=>{
      if(e.key==='Enter'||e.key===' '){e.preventDefault();show(el)}
    });
  }
  start.addEventListener('change',()=>{
    if(!start.value||start.value.slice(0,4)< '1000')return;
    if(end.value && end.value<start.value)end.value='';
    if((form.elements.type?.value || currentTrip()?.type)==='travel')show(end);
    else close();
  });
  end.addEventListener('change',close);
  form.addEventListener('click',e=>{
    if(!panel.hidden&&!panel.contains(e.target)&&!e.target.closest('.date-panel,.columns'))close();
  });
  form.elements.type?.addEventListener('change',close);
}

function tripFields(template) {
  const hospital = template === 'hospital';
  const dates = `<div class="columns"><label><span data-departure-label>${hospital ? 'Due date' : 'Departure date'}</span><input type="date" name="departure" required></label>
    <label><span>Return date <small>(optional)</small></span><input type="date" name="returnDate"></label></div>`;
  return `
  <label>Trip name<input name="name" maxlength="70" placeholder="e.g. Weekend with Granny" required value="${hospital ? 'Hospital bag' : ''}"></label>
  <label>Trip type<select name="type">${selectOptions({ travel: 'Travel', hospital: 'Hospital bag' }, hospital ? 'hospital' : 'travel')}</select></label>${dates}
  <section class="baby-block">${babyChoice()}<label data-age>Baby’s age on the trip<select name="age">${selectOptions(Object.fromEntries(Object.entries(AGES).map(([key, age]) => [key, age.label])), AGES[template] ? template : '1')}</select></label>
  </section>${tripExtras()}`;
}

function createTrip(values, form) {
  const { name, type, age, departure, returnDate } = Object.fromEntries(values);
  if (!name.trim()) {
    form.elements.name.setCustomValidity('Enter a trip name.');
    form.elements.name.reportValidity();
    return;
  }
  const extras = form.readExtras(values);
  if (!extras) return;
  const trip = { ...extras, id: id(), name: name.trim(), type, age, departure, returnDate, items: [], returning: null };

  data.trips.unshift(trip);
  navigateToTrip(trip);
  continueSharedNote(trip);
}

function bindTripForm(form) {
  bindSubmit(form, createTrip);
  bindExtras(form);

  const update = () => {
    const hospital = form.elements.type.value === 'hospital';
    form.querySelector('[data-age]').hidden = hospital || form.elements.withBaby.value !== 'Yes';
    form.querySelector('[data-departure-label]').textContent = hospital ? 'Due date' : 'Departure date';
  };
  form.querySelectorAll('[name=withBaby]').forEach(input=>input.onchange=update);
  form.elements.type.onchange = update;
  form.elements.name.oninput = () => form.elements.name.setCustomValidity('');
  update();
  dateLimits(form);
  bindCalendar(form);
}

function tripForm(template) {
  bindTripForm(openForm('New trip', tripFields(template), createTrip, { label: 'Create trip' }));
}

function dateLimits(form) {
  const departure = form.elements.departure;
  if (!departure) return;
  const update = () => { form.elements.returnDate.min = departure.value; };
  departure.addEventListener('change', update);
  update();
}

function datesForm(trip, startReturn = false) {
  const body = `${startReturn
    ? '<p class="muted">Choose when you’re heading home to open your return list.</p>'
    : `<label>Trip name<input name="name" maxlength="70" required value="${escapeHtml(trip.name)}"></label>
      <label>${trip.type === 'hospital' ? 'Due date' : 'Departure date'}<input type="date" name="departure" value="${escapeHtml(trip.departure)}" required></label>`}
    <label>Return date<input type="date" name="returnDate" min="${escapeHtml(trip.departure)}" value="${escapeHtml(trip.returnDate)}" ${startReturn || trip.returning ? 'required' : ''}></label>`;
  const form = openForm(startReturn ? 'Return list' : 'Edit trip', body + (startReturn ? '' : tripExtras(trip)), values => {
    if (!startReturn) {
      const extras = form.readExtras(values);
      if (!extras) return;
      const previous = trip;
      trip = data.trips.find(entry => entry.id === trip.id);
      if (trip && (trip.guestAccess || JSON.stringify(previous.guests || {})!==JSON.stringify(trip.guests || {}) ||
          JSON.stringify(previous.travellers)!==JSON.stringify(trip.travellers))) {
        editor.close();
        render();
        notify('Travellers changed. Reopen Edit trip to check access.');
        return;
      }
      if (!trip) {
        editor.close();
        render();
        notify('This trip is no longer available.');
        return;
      }
      Object.assign(trip, extras, { name: values.get('name').trim() || trip.name });
    }
    trip.departure = values.get('departure') ?? trip.departure;
    trip.returnDate = values.get('returnDate');
    if (startReturn) {
      showReturnList(trip);
      return;
    }
    if (page === 'meals' && !trip.mealGroups?.length) selectPage('packing');
    finish('Trip saved.');
  }, { label: startReturn ? 'Open return list' : 'Save trip' });
  if (!startReturn) bindExtras(form, trip);
  dateLimits(form);
  if (!startReturn) bindCalendar(form);
}

function refreshReturnItems(trip) {
  if (!trip.returning) return;
  const previous = new Map(trip.returning.map(item => [item.id, item]));
  const excluded = new Set(trip.returnExcluded);
  const packed = trip.items.filter(item => item.packed && item.returnable && item.category !== TODO && !excluded.has(item.id));
  trip.returning = [
    ...packed.map(item => {
      const earlier = previous.get(item.id);
      return earlier?.editedForReturn ? earlier : { ...item, home: earlier?.home ?? false };
    }),
    ...trip.returning.filter(item => item.returnOnly),
  ];
}

function showReturnList(trip) {
  trip.returning ??= [];
  trip.returnExcluded ??= [];
  refreshReturnItems(trip);
  mode = 'back';
  finish(null, 'mode-back');
}

function itemForm(trip, itemId, defaultCategory = BAG, returning = mode === 'back') {
  const list = returning ? trip.returning : trip.items;
  if (!list) return;
  const item = list.find(entry => entry.id === itemId);
  const assigned = !returning && item?.assignedTo;
  const groups = returning ? { baby: categories.baby, parent: categories.parent } : {...categories};
  if (trip.withBaby===false) delete groups.baby;
  const body = `<label>Item name<input name="name" maxlength="100" value="${escapeHtml(item?.name)}" required ${assigned ? 'readonly' : ''}></label>
    <div class="columns"><label>Category<select name="category" ${assigned ? 'disabled' : ''}>${selectOptions(groups, item?.category ?? defaultCategory)}</select></label>
      <label>Quantity<input name="quantity" type="number" min="1" max="999" value="${escapeHtml(item?.quantity ?? 1)}" required></label></div>
    <div class="heading-field"><label for="item-heading">Heading</label><select name="heading" id="item-heading" required></select></div>
    <label data-custom-heading hidden>New heading name<input name="customHeading" maxlength="60" placeholder="e.g. Swimming" disabled></label>
    ${assigned ? `<p class="muted">${escapeHtml(assigneeLabel(assigned))}</p>` : returning ? '' : todoAssignmentField(item?.todoOwner)}
    ${returning ? '' : `<input type="hidden" name="timing" value="${item?.timing ?? EARLY}">`}
    <label>Note <small>Optional</small><input name="note" maxlength="230" value="${escapeHtml(item?.note)}"></label>
    ${returning ? '' : `<label class="check"><input type="checkbox" name="needsBuying" ${item?.needsBuying ? 'checked' : ''}> Need to buy</label><div data-packing-stores ${item?.needsBuying?"":"hidden"}>${storeFields(trip,item?.shopNames)}</div>`}
    ${returning ? '' : `<label class="check" data-returnable><input type="checkbox" name="returnable" ${(item?.returnable ?? true) ? 'checked' : ''}> Include on the return checklist if packed</label>`}`;
  let headingChoices = [];
  const form = openForm(item ? 'Edit item' : 'Add new item', body, (values, form) => {
    const name = values.get('name').trim();
    if (!name) {
      form.elements.name.setCustomValidity('Enter an item name.');
      form.elements.name.reportValidity();
      return;
    }
    const category = assigned ? TODO : values.get('category');
    const custom = values.get('heading') === 'new';
    const typedHeading = custom ? values.get('customHeading').trim() : headingChoices[values.get('heading')];
    if (!typedHeading) {
      const field = custom ? form.elements.customHeading : form.elements.heading;
      field.setCustomValidity(custom ? 'Enter a heading name.' : 'Choose a heading.');
      field.reportValidity();
      return;
    }
    const latest = data.trips.find(entry => entry.id === trip.id);
    const currentList = returning ? latest?.returning : latest?.items;
    const existing = itemId && currentList?.find(entry => entry.id === itemId);
    if (!currentList || (itemId && !existing)) {
      form.elements.name.setCustomValidity('This packing item is no longer available.');
      form.elements.name.reportValidity();
      return;
    }
    if (!returning && existing?.assignedTo && (name !== existing.name || category !== TODO)) {
      form.elements.name.setCustomValidity('This to-do was assigned. Reopen it to see the latest details.');
      form.elements.name.reportValidity();
      return;
    }
    const entry = existing || { id: id(), packed: false, home: false };
    const heading = headingChoices.find(label => label.toLowerCase() === typedHeading.toLowerCase()) ?? typedHeading;
    Object.assign(entry, { name, category, heading, quantity: Number(values.get('quantity')), timing: values.get('timing') ?? DAY, note: values.get('note').trim() });
    if (returning) {
      entry.editedForReturn = true;
      entry.returnOnly = !latest.items.some(outbound => outbound.id === entry.id);
    } else {
      entry.returnable = category !== TODO && values.has('returnable');
      const assignee = category === TODO && values.get('assignedTo');
      if (assignee==='mine') entry.todoOwner=cloud.user() || 'device';
      else if (category!==TODO || values.has('assignedTo')) delete entry.todoOwner;
      if (assignee && assignee!=='mine' && !entry.assignedTo) Object.assign(entry, { assignedTo: assignee, packed: false });
      if (entry.needsBuying || values.has('needsBuying')) {
        entry.needsBuying = values.has('needsBuying');
        entry.shopNames=entry.needsBuying?values.getAll('shopNames'):[];
        if (!entry.needsBuying) entry.bought = false;
      }
    }
    if (!existing) currentList.push(entry);
    if (!returning) refreshReturnItems(latest);
    const focus = page === 'shopping' ? (entry.needsBuying ? `shop-${entry.id}` : 'shopping-trip') : `item-${entry.id}`;
    finish(item ? 'Item saved.' : 'Item added.', focus);
  }, { label: item ? 'Save item' : 'Add to checklist', remove: item && !assigned && (() => {
    const latest = data.trips.find(entry => entry.id === trip.id);
    const currentList = returning ? latest?.returning : latest?.items;
    const index = currentList?.findIndex(entry => entry.id === itemId);
    if (index >= 0) {
      if (!returning && currentList[index].assignedTo) {
        finish('This to-do has already been assigned.');
        return;
      }
      if (returning && !currentList[index].returnOnly) {
        latest.returnExcluded ??= [];
        latest.returnExcluded.push(itemId);
      }
      currentList.splice(index, 1);
      if (!returning) refreshReturnItems(latest);
    }
    finish('Item removed.');
  }) });
  form.elements.name.oninput = () => form.elements.name.setCustomValidity('');
  setupStores(form);
  if(form.elements.needsBuying)form.elements.needsBuying.onchange=e=>{form.querySelector('[data-packing-stores]').hidden=!e.target.checked};
  const headingSelect = form.elements.heading;
  const customHeading = form.elements.customHeading;
  const updateCustomHeading = () => {
    const custom = headingSelect.value === 'new';
    customHeading.closest('[data-custom-heading]').hidden = !custom;
    customHeading.disabled = !custom;
    customHeading.required = custom;
    headingSelect.setCustomValidity('');
    customHeading.setCustomValidity('');
  };
  const update = selected => {
    const category = form.elements.category.value;
    const options = [
      ...QUICK_GROUPS.filter(([group]) => group === category).map(([, heading]) => heading),
      ...GUIDE_HEADINGS[category].values(),
      ...list.filter(entry => entry.category === category).map(packingHeading),
    ];
    headingChoices = [...new Map(options.map(label => [label.toLowerCase(), label])).values()];
    headingSelect.innerHTML = '<option value="">Choose a heading</option>' +
      headingChoices.map((label, index) => `<option value="${index}">${escapeHtml(label)}</option>`).join('') +
      '<option value="new">+ Add new heading</option>';
    const selectedIndex = headingChoices.findIndex(label => label.toLowerCase() === selected?.toLowerCase());
    headingSelect.value = selectedIndex < 0 ? '' : String(selectedIndex);
    customHeading.value = '';
    updateCustomHeading();
    showTodoAssignment(form, !returning && category === TODO);
    if (!returning) form.querySelector('[data-returnable]').hidden = category === TODO;
  };
  customHeading.oninput = () => customHeading.setCustomValidity('');
  headingSelect.onchange = () => {
    updateCustomHeading();
    if (!customHeading.disabled) customHeading.focus();
  };
  form.elements.category.onchange = () => update();
  update(item && packingHeading(item));
}

function finish(message, focus) {
  if (editor.open) editor.close();
  save();
  render(focus);
  if (message) notify(message);
}

function combinedSelector(key) {
  return `.nav [data-page="${key==='tasks'?'todo':key}"]`;
}
function selectPage(nextPage) {
  if(nextPage==='meals') mealCursor.group='';
  page = nextPage;
  linkedTask = null;
  focusLinkedTask = false;
  if (pwa) history.replaceState(null, '', '#' + page);
}

function navigateToTrip(trip) {
  data.active = trip.id;
  guide=trip.type==='hospital'?'hospital':trip.age;
  packView=BAG;
  selectPage('packing');
  mode = 'out';
  refreshReturnItems(trip);
  finish();
  window.scrollTo(0, 0);
}

app.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const trip = currentTrip();
  const next = button.dataset;
  if (next.todoFilter !== undefined) {
    todoView.filter = next.todoFilter;
    render(button.id);
    return;
  }
  if (next.page) {
    if(next.page==='guides') guide=currentTripGuide();
    selectPage(next.page);
    render();
    app.querySelector(combinedSelector(page))?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
    if (button.hasAttribute('data-alerts')) document.getElementById('alerts')?.scrollIntoView();
    if (page === 'tasks' || page === 'todo') syncTasks();
    if (page === 'family' && membership?.role === 'owner') familyPeople(true).catch(() => {});
  }
  if (next.baby && trip?.guestAccess) {
    trip.withBaby=next.baby==='yes';
    packView=trip.withBaby?BAG:PARENT;
    finish('Packing preferences saved.');
    return;
  }
  if (next.mode) {
    if (next.mode === 'back') {
      if (trip.returnDate || trip.guestAccess) showReturnList(trip);
      else datesForm(trip, true);
    } else {
      mode = 'out';
      render('mode-out');
    }
  }
  if (next.guide) {
    guide = next.guide;
    render();
    app.querySelector(`[data-guide="${guide}"]`).focus({ preventScroll: true });
  }
  if (next.trip) navigateToTrip(data.trips.find(entry => entry.id === next.trip));
  if (next.edit && !(page==='packing' && mode==='back')) {
    const linked=trip.items.find(i=>i.id===next.edit && i.sources);
    if(linked)return requirementDetails(trip,linked);
  }
  if (next.edit) itemForm(trip, next.edit, BAG, page === 'packing' && mode === 'back');
  if (next.editPerson) editFamilyPerson(next.editPerson);
  if (next.editShopping || next.action === 'add-shopping') shoppingItemForm(next.editShopping);
  if (next.action === 'add-shop') shopForm();
  if (next.action === 'remove-photo') updatePhoto(null);
  if (next.action === 'new') tripForm();
  if (next.action === 'reuse') useChecklist(trip);
  if (next.action === 'save-checklist') saveChecklistForm(trip);
  if (next.action === 'change-password') passwordForm();
  if (next.action === 'assign-tasks') assignTasksForm(button);
  if (next.action === 'task-notifications') window.LittleLuggagePush?.toggle(button);
  if (next.action === 'guide-new') tripForm(guide);
  if (next.action === 'dates') {
    if (trip.guestAccess) {
      openForm('My packing', `<label class="check"><input type="checkbox" name="baby" ${trip.withBaby?'checked':''}> Travelling with a baby</label>
        <small>Turning this off hides your baby items and keeps them saved.</small>`, values=>{
        const active=currentTrip();
        if (active?.guestAccess && active.id===trip.id) {
          active.withBaby=values.has('baby');
          packView=active.withBaby?BAG:PARENT;
          finish('Packing preferences saved.');
        }
      });
    } else datesForm(trip);
  }
  if(next.action==='condiments'||(next.category==='food'&&['add','add-under-heading'].includes(next.action)))return pantryForm(trip,next.heading);
  if (next.action === 'add') openQuickAdd(trip, next.category, '', next.category===TODO?'Before you leave':'');
  if (next.action === 'toggle-heading') {
    const key = headingKey(trip, page === 'packing' && mode === 'back', next.category, next.heading);
    const expanded = collapsedHeadings.delete(key);
    if (!expanded) collapsedHeadings.add(key);
    button.setAttribute('aria-expanded', String(expanded));
    document.getElementById(button.getAttribute('aria-controls')).hidden = !expanded;
  }
  if (next.action === 'add-under-heading') openHeadingAdd(trip, next.category, next.heading);
  if (next.action === 'notifications') {
    if (device.remindersEnabled()) notify('Phone reminders are on.');
    else device.enableReminders();
  }
  if (next.action === 'create-family') accountAction(async () => {
    await cloud.create();
    await connectFamily();
  }, button);
  if (next.action === 'join') accountAction(() => joinFamily(inviteCode), button);
  if (next.action === 'logout') accountAction(async () => {
    try {
      await window.LittleLuggagePush?.disable().catch(() => {});
      await cloud.logout();
    }
    finally { leaveShared(); }
  }, button);
  if (next.action === 'resend') accountAction(async () => {
    await cloud.resend(pendingEmail);
    accountMessage = 'A new confirmation email was sent.';
  }, button);
  if (next.action === 'switch-email') {
    pendingEmail = '';
    passwordView = '';
    setRecoveredPassword = undefined;
    accountMessage = '';
    render();
  }
  if (next.action === 'forgot-password') {
    passwordView = 'forgot';
    accountMessage = '';
    render();
  }
  const card=button.closest('[data-invite-code]');
  if (card) {
    const code=card.dataset.inviteCode;
    if (next.action==='copy-invite') copyInvitation(button,code);
    if (next.action==='cancel-invite') cancelInvitation(code,card);
    if (next.action==='send-invite') accountAction(async()=>{
      accountMessage=await emailInvitation(code);
    },button);
    return;
  }
  if (next.action==='dismiss-invite') {
    inviteCode='';
    try { localStorage.removeItem(pendingInviteKey); } catch {}
    accountMessage='';
    render();
  }
  if (next.action === 'import-trips') {
    for (const local of load().trips) {
      if (local.sample || data.trips.some(trip => trip.id === local.id)) continue;
      if (!/^[0-9a-f-]{36}$/.test(local.id)) local.id = id();
      local.organiser = cloud.user();
      local.travellers = [cloud.user()];
      data.trips.push(local);
    }
    finish('Copied privately. Use Edit trip to add travellers.');
  }
  if (next.action === 'guide-add') {
    const suggestions = guide === 'hospital' ? HOSPITAL : [...TRAVEL, ...AGES[guide].items];
    const existing = new Set(trip.items.map(item => item.name.toLowerCase()));
    const added = suggestions.filter(([name]) => !existing.has(name.toLowerCase())).map(itemFromGuide);
    trip.items.push(...added);
    save();
    notify(added.length ? `Added ${added.length} suggestions.` : 'These suggestions are already on the trip.');
  }
});

app.addEventListener('change', event => {
  if (event.target.hasAttribute('data-photo-file')) {
    const file = event.target.files[0];
    if (file) updatePhoto(file);
    event.target.value = '';
    return;
  }
  if (event.target.dataset.taskComplete) return completeTripTask(event.target);
  if (event.target.hasAttribute('data-shopping-shop')) {
    selectedShop = event.target.value;
    render('shopping-shop');
    return;
  }
  if (event.target.dataset.sharedBuy) {
    const item=currentTrip()?.sharedShopping?.find(i=>i.id===event.target.dataset.sharedBuy);
    if (item) { item.bought=event.target.checked; item.doneQuantity=item.bought?item.quantity:0; finish(); }
    return;
  }
  const { item: itemId, buyItem } = event.target.dataset;
  if (!itemId && !buyItem) return;
  if (buyItem) {
    const selection = shoppingSelection();
    const item = selection.trip?.items.find(entry => entry.id === buyItem && entry.needsBuying)
      ?? selection.list?.shopping?.find(entry => entry.id === buyItem);
    if (item) {
      item.bought = event.target.checked;
      if(!selection.trip){
        if(item.bought)item.boughtAt=Date.now();
        else delete item.boughtAt;
      }
      if(item.sources)item.doneQuantity=item.bought?item.quantity:0;
      const focus = item.bought
        ? app.querySelector('.shopping-pending [data-buy-item]:not(:checked)')?.id ?? 'shopping-bought-toggle'
        : event.target.id;
      saveShopping(selection, null, focus);
    }
    return;
  }
  const trip = currentTrip();
  const returning = page === 'packing' && mode === 'back';
  const item = (returning ? trip.returning : trip.items).find(entry => entry.id === itemId);
  item[returning ? 'home' : 'packed'] = event.target.checked;
  if (!returning && item.sources)item.doneQuantity=item.packed?item.quantity:0;
  if (!returning) refreshReturnItems(trip);
  finish(null, event.target.id);
});

window.addEventListener('storage', event => {
  if (event.key === dailyShoppingKey() && (page==='trips'||page==='daily') && !editor.open) {
    render(document.activeElement?.id);
    return;
  }
  if (sharedKey || event.key !== localKey || editor.open) return;
  const previousTrip = data.active;
  data = load();
  if (data.active !== previousTrip) mode = 'out';
  render();
});

if (cloud.user() || emailCallback) {
  (async () => {
    if (emailCallback === 'signup') await cloud.confirmEmail(openingLink);
    if (emailCallback === 'recovery') {
      try {
        setRecoveredPassword = await cloud.openPasswordReset(openingLink);
        passwordView = 'reset';
      } catch (error) {
        passwordView = 'forgot';
        accountMessage = error.status === 401 || error.status === 403
          ? 'This reset link has expired. Request a new one.' : error.message;
      }
    }
    if (cloud.user()) await connectFamily();
  })().catch(error => {
    leaveShared();
    accountMessage = error.message;
  }).finally(() => {
    openingLink.delete('access_token');
    openingLink.delete('refresh_token');
    accountReady = true;
    render();
    window.finishWelcome?.();
    if (linkedTrip) openLinkedTrip();
  });
} else accountReady = true;
function tripFromHash(hash) {
  return /^trip=([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i.exec(hash)?.[1]?.toLowerCase();
}

async function openLinkedTrip() {
  const target = linkedTrip;
  if (!target || !accountReady) return;
  if (!membership) {
    selectPage('family');
    render();
    return;
  }
  await syncShared();
  if (linkedTrip !== target) return;
  const trip = data.trips.find(t => t.id === target && t.travellers?.includes(cloud.user()));
  linkedTrip = null;
  if (!trip) {
    selectPage('trips');
    render();
    notify('This trip is unavailable. Check your connection or ask the organiser.');
    return;
  }
  if (editor.open) editor.close();
  data.active = trip.id;
  guide = currentTripGuide();
  mode = 'out';
  packView = BAG;
  selectPage('packing');
  render();
  window.scrollTo(0, 0);
}

navigator.serviceWorker?.addEventListener('message', event => {
  if (event.data?.type === 'OPEN_TRIP_TASK' && typeof event.data.hash === 'string') {
    linkedTrip = tripFromHash(event.data.hash);
    if (linkedTrip) openLinkedTrip();
    else openTaskFromNotification(event.data.hash);
  }
});
editor.addEventListener('close', showLinkedTask);
function syncFamily() {
  if (page === 'trips' && calendarDate() !== homeDay && !editor.open) render();
  syncShared();
  syncTasks();
}
window.addEventListener('hashchange',()=>{
  const code=new URLSearchParams(location.hash.slice(1)).get('join');
  if (!/^[a-f0-9]{64}$/.test(code || '')) return;
  inviteCode=code;
  try { localStorage.setItem(pendingInviteKey,JSON.stringify({code})); } catch {}
  history.replaceState(null,'',location.pathname+location.search+'#family');
  selectPage('family');
  render();
});
window.addEventListener('online', syncFamily);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) syncFamily();
});
setInterval(() => {
  if (!document.hidden) syncFamily();
}, 6000);
render();
if (accountReady) window.finishWelcome?.();
