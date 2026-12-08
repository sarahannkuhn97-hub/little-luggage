'use strict';

const ICONS = {
  bag: '<rect x="3" y="7" width="18" height="14" rx="3"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M8 10v8m8-8v8"/>',
  book: '<path d="M12 7c-3-3-6-3-10-2v14c4-1 7-1 10 2 3-3 6-3 10-2V5c-4-1-7-1-10 2zm0 0v14"/>',
  people: '<circle cx="9" cy="7" r="3"/><path d="M3 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m2-16a3 3 0 0 1 0 6m1 4a4 4 0 0 1 3 4v2"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  star: '<path d="M12 2v4m0 12v4M2 12h4m12 0h4M5 5l3 3m8 8 3 3m0-14-3 3m-8 8-3 3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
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
const app = document.querySelector('#app');
const editor = document.querySelector('#editor');
const status = document.querySelector('#status');
const device = window.LittleLuggageDevice;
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

function itemFromGuide([name, category, timing, note = '', returnable = true]) {
  return { id: id(), name, category, timing, note, quantity: 1, returnable: category !== TODO && returnable, packed: false };
}

function id() {
  return globalThis.crypto.randomUUID?.() ?? Array.from(globalThis.crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, '0')).join('');
}

function example() {
  const today = calendarDate();
  const items = [TRAVEL[0], TRAVEL[1], TRAVEL[3], TRAVEL[4], TRAVEL[10], TRAVEL[13], TRAVEL[17], TRAVEL[19], TRAVEL[22]].map(itemFromGuide);
  items[2].quantity = 4;
  items[2].packed = true;
  items[3].packed = true;
  const trip = { id: id(), name: 'A weekend away', type: 'travel', age: '2', departure: shift(today, 7), returnDate: shift(today, 9), items, returning: null, sample: true };
  return { trips: [trip], active: trip.id };
}

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(localKey));
    if (Array.isArray(saved?.trips)) return saved;
  } catch {
    return example();
  }
  return example();
}

let data = load();
let page = 'packing';
let mode = data.trips.find(trip => trip.id === data.active)?.returning ? 'back' : 'out';
let filter = 'all';
let guide = '1';

const currentTrip = () => data.trips.find(trip => trip.id === data.active);

function notify(message) {
  status.textContent = message;
  status.hidden = false;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { status.hidden = true; }, 4500);
}

function save() {
  try {
    localStorage.setItem(localKey, JSON.stringify(data));
  } catch {
    notify('This device could not save your change.');
  }
  if (device) {
    device.schedule(JSON.stringify(data.trips.filter(trip => !trip.sample).flatMap(remindersFor)));
  }
}

function remindersFor(trip) {
  if (trip.returning) {
    const open = trip.returning.filter(item => !item.home).length;
    return open ? [{ date: trip.returnDate, hour: 8, title: trip.name, message: `Check ${open} remaining items before heading home.` }] : [];
  }
  const dates = scheduleDates(trip);
  const reminders = Object.keys(timings).flatMap(timing => {
    const open = trip.items.filter(item => item.timing === timing && !item.packed).length;
    return open ? [{ date: dates[timing], hour: timing === NIGHT ? 18 : 8, title: trip.name, message: `${timings[timing]} · ${open} things to check.` }] : [];
  });
  if (trip.returnDate) {
    reminders.push({ date: trip.returnDate, hour: 8, title: trip.name, message: 'Start your return checklist before heading home.' });
  }
  return reminders;
}

function scheduleDates(trip) {
  return { early: shift(trip.departure, trip.type === 'hospital' ? -21 : -3), night: shift(trip.departure, -1), day: trip.departure };
}

function datePill(iso, fallback) {
  return `<span class="pill">${icon('calendar')} ${iso ? formatDate(iso) : fallback}</span>`;
}

function render(focus) {
  const nav = [
    ['packing', 'Packing', 'bag'], ['guides', 'Guides', 'book'], ['family', 'Family', 'people'],
  ].map(([key, label, symbol]) => `<button data-page="${key}" ${page === key ? 'aria-current="page"' : ''}>${icon(symbol)}${label}</button>`).join('');
  const trip = currentTrip();
  const title = { packing: 'Packing planner', guides: 'Packing guides', family: 'Family packing' }[page];
  const body = page === 'packing' ? packingPage(trip) : page === 'guides' ? guidesPage(trip) : familyPage();
  app.innerHTML = `<div class="layout">
    <aside class="sidebar"><div class="brand"><div class="brand-mark">${icon('bag')}</div><div><div class="brand-name">Little Luggage</div><small>Baby &amp; family packing</small></div></div>
      <nav class="nav" aria-label="Main navigation">${nav}</nav>
      <div class="device"><strong>${icon('phone')} On this device</strong>Trip lists save as you go.</div>
    </aside>
    <main><div class="top"><span class="top-title">${title}</span><button class="button primary" data-action="new">${icon('plus')} New trip</button></div>${body}</main>
  </div>`;
  if (focus) document.getElementById(focus)?.focus({ preventScroll: true });
}

function packingPage(trip) {
  if (!trip) {
    return `<div class="hero"><div><h1>Pack for your next trip</h1><p>Choose your dates, add what you need and check everything off as you go.</p></div><img src="suitcase.webp" alt=""></div>`;
  }
  const hospital = trip.type === 'hospital';
  const age = AGES[trip.age] ?? AGES.other;
  return `<section class="hero"><div>
      <span class="eyebrow">${icon(hospital ? 'heart' : 'bag')} ${hospital ? 'Hospital bag' : 'Trip checklist'}</span>
      <h1>${escapeHtml(trip.name)}</h1><p>${hospital ? 'Plan what to bring for you, baby and your support person.' : 'Pack for baby and yourself, with a checklist for the way home.'}</p>
      <div class="hero-meta">${datePill(trip.departure)}${datePill(trip.returnDate, 'Return open')}<span class="pill">${hospital ? 'Newborn' : age.label}</span></div>
    </div><img src="suitcase.webp" alt=""></section>
    ${trip.sample ? `<p class="sample">${icon('info')} This is an example trip. Select New trip to make your own.</p>` : ''}
    <div class="work">
      <div class="stack">${checklist(trip)}${tripList()}</div>
      <div class="stack">${progressCard(trip)}${scheduleCard(trip)}
        <section class="card tip"><h3 class="heading-icon">${icon('star')} ${hospital ? 'Hospital bag tip' : trip.age === 'other' ? 'Packing for your baby' : `Packing at ${age.label.toLowerCase()}`}</h3>
        <p>${hospital ? 'Check what your maternity unit provides and aim to have the bag ready ahead of the due date.' : age.tip}</p></section>
      </div>
    </div>`;
}

function checklist(trip) {
  const returning = mode === 'back';
  const list = returning ? (trip.returning ?? []) : trip.items;
  const filtered = list.filter(item => filter === 'all' || item.category === filter);
  let empty = 'Nothing in this category yet.';
  if (returning && !trip.returning) empty = 'Choose your return date and start a return list from the things you packed.';
  else if (returning && !list.length) empty = 'No return items yet. You can add things you picked up during the trip.';
  const row = item => {
    const checked = returning ? item.home : item.packed;
    const canEdit = returning || !trip.returning;
    return `<li class="item ${checked ? 'checked' : ''}"><label><input type="checkbox" id="item-${item.id}" data-item="${item.id}" ${checked ? 'checked' : ''} ${canEdit ? '' : 'disabled'}>
      <span><span class="item-name">${item.quantity > 1 ? `${item.quantity} × ` : ''}${escapeHtml(item.name)}</span><small>${categories[item.category]}${item.note ? ` · ${escapeHtml(item.note)}` : ''}</small></span></label>
      ${returning ? '' : `<span class="timing">${timings[item.timing]}</span>`}
      ${canEdit ? `<button class="icon-button" data-edit="${item.id}" aria-label="Edit ${escapeHtml(item.name)}">${icon('edit')}</button>` : ''}</li>`;
  };
  const footer = returning
    ? (trip.returning ? 'Add item' : 'Start return checklist')
    : (trip.returning ? '' : 'Add item');
  return `<section class="card checklist"><div class="card-header"><div><h2>Checklist</h2><small>${returning ? 'Check each item as it goes back into your bag.' : trip.returning ? 'Departure list saved when you started the return checklist.' : 'Check things off as you pack or finish them.'}</small></div>
  ${footer === 'Add item'
    ? `<button class="button add-item" data-action="add">${icon('plus')} Add item</button>`
    : `<button class="icon-button" data-action="dates" aria-label="Edit trip dates">${icon('calendar')}</button>`}</div>
  <div class="mode" aria-label="Packing direction">
    <button data-mode="out" aria-pressed="${!returning}">Packing to go</button><button data-mode="back" aria-pressed="${returning}">Coming home</button>
  </div>
  ${list.length ? `<div class="filters" aria-label="Checklist categories">${Object.entries({ all: 'All', ...categories }).filter(([name]) => !returning || name !== TODO).map(([name, label]) => `<button class="filter" data-filter="${name}" aria-pressed="${filter === name}">${label}</button>`).join('')}</div>` : ''}
  ${filtered.length ? `<ul class="items">${filtered.map(row).join('')}</ul>` : `<p class="empty">${empty}</p>`}
  ${footer === 'Start return checklist' ? `<div class="list-foot"><button class="button" data-action="start-return">${icon('plus')} ${footer}</button></div>` : ''}
  </section>`;
}

function progressCard(trip) {
  const returning = mode === 'back';
  const list = returning ? (trip.returning ?? []) : trip.items;
  const count = list.filter(item => returning ? item.home : item.packed).length;
  return `<section class="card progress-card">
    <h3 class="heading-icon">${icon('check')} ${returning ? 'Return progress' : 'Packing progress'}</h3>
    <div class="progress-line"><span>${count} of ${list.length} checked</span><strong>${list.length ? Math.round(count / list.length * 100) : 0}%</strong></div>
    <progress aria-label="Checklist progress" value="${count}" max="${list.length || 1}"></progress>
    <a class="schedule-link" href="#packing-schedule">${returning ? 'Return date and reminders' : 'See when to pack'}</a>
    </section>`;
}

function scheduleCard(trip) {
  const returning = mode === 'back';
  const today = calendarDate();
  const dates = scheduleDates(trip);
  const steps = [[EARLY, 'Pack spares you can leave in the bag.'], [NIGHT, 'Set aside things you only need again tomorrow.'], [DAY, 'Grab the essentials you’re still using.']];
  const rows = steps.map(([stage, detail]) => {
    const due = dates[stage];
    const open = trip.items.filter(item => item.timing === stage && !item.packed).length;
    return `<li><span class="dot"></span><div><strong>${timings[stage]}</strong><small>${formatDate(due)}${open ? ` · ${open} to do${due <= today ? ' · Ready now' : ''}` : ''}</small><small>${detail}</small></div></li>`;
  }).join('');
  return `<section class="card" id="packing-schedule"><div class="card-header"><h3 class="heading-icon">${icon('clock')} ${returning ? 'Heading home' : 'When to pack'}</h3></div>
    ${returning ? `<p class="muted">${trip.returnDate ? `Leaving on ${formatDate(trip.returnDate, { weekday: 'long', day: 'numeric', month: 'short' })}.${shift(trip.returnDate, -1) <= today ? ' Time to check drawers, chargers and the cot area.' : ''}` : 'Pick a return date when you know your plans.'}</p>` : `<ul class="schedule">${rows}</ul>`}
    <div class="list-foot"><button class="button" data-action="dates">${icon('calendar')} Edit dates</button></div>
    ${device ? '<div class="list-foot"><button class="button" data-action="notifications">Phone reminders</button></div>' : ''}</section>`;
}

function tripList() {
  return `<section class="card"><div class="card-header"><h3 class="heading-icon">${icon('bag')} Your trips</h3></div>
    ${data.trips.map(trip => `<div class="trip-row"><div><strong>${escapeHtml(trip.name)}</strong><small>${formatDate(trip.departure)} · ${trip.type === 'hospital' ? 'Hospital' : 'Travel'}${trip.sample ? ' · Example' : ''}</small></div><button class="button" data-trip="${trip.id}" ${data.active === trip.id ? 'disabled' : ''}>${data.active === trip.id ? 'Current' : 'Open'}</button></div>`).join('')}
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
      ${trip && !trip.returning && !trip.sample && trip.type === (hospital ? 'hospital' : 'travel') ? '<div class="list-foot"><button class="button" data-action="guide-add">Add suggestions to current trip</button></div>' : ''}
      </section>
      ${Object.entries(categories).map(([group, title]) => `<section class="card"><h3>${title}</h3><ul>${items.filter(item => item[1] === group).map(([name, , , note]) => `<li><strong>${name}</strong>${note ? ` <span class="muted">· ${note}</span>` : ''}</li>`).join('')}</ul></section>`).join('')}
      <section class="card"><h3>Sources</h3><p class="muted">Suggestions by month are starting points. Fit, routines and trip length help you decide what to bring.</p><ul class="sources">${SOURCES.map(([publisher, title, url]) => `<li>${publisher} · <a href="${url}" rel="noopener noreferrer">${title}</a></li>`).join('')}</ul></section>
    </div>`;
}

function familyPage() {
  return `<h1 class="page-title">Family packing</h1><div class="stack subpage"><section class="card">
    <div class="card-header"><h2 class="heading-icon">${icon('people')} Shared trips</h2></div>
    <p>Family accounts will let you and your partner use separate logins to check off the same trip.</p>
    <p class="muted list-foot">This preview saves trips on this device. Shared trips require the Supabase setup.</p>
  </section></div>`;
}

function openForm(title, body, submit, options = {}) {
  editor.innerHTML = `<form><h2 id="dialog-title">${title}</h2>${body}<div class="actions">
    ${options.remove ? '<button type="button" class="button danger" data-remove>Delete item</button>' : ''}
    <button type="button" class="button" data-close>Cancel</button><button class="button primary" type="submit">${options.label ?? 'Save'}</button></div></form>`;
  const form = editor.querySelector('form');
  editor.querySelector('[data-close]').onclick = () => editor.close();
  if (options.remove) editor.querySelector('[data-remove]').onclick = options.remove;
  form.onsubmit = event => {
    event.preventDefault();
    submit(new FormData(form), form);
  };
  editor.showModal();
  return form;
}

function selectOptions(entries, selected) {
  return Object.entries(entries).map(([key, title]) => `<option value="${key}" ${selected === key ? 'selected' : ''}>${title}</option>`).join('');
}

function tripForm(template) {
  const hospital = template === 'hospital';
  const dates = `<div class="columns"><label>Departure or due date<input type="date" name="departure" required value="${shift(calendarDate(), 7)}"></label>
    <label>Return date <small>Optional</small><input type="date" name="returnDate"></label></div>`;
  const body = `<label>Trip name<input name="name" maxlength="70" placeholder="e.g. Weekend with Granny" required value="${hospital ? 'Hospital bag' : ''}"></label>
  <label>Trip type<select name="type">${selectOptions({ travel: 'Travel', hospital: 'Hospital bag' }, hospital ? 'hospital' : 'travel')}</select></label>${dates}
  <label data-age>Baby’s age on the trip<select name="age">${selectOptions(Object.fromEntries(Object.entries(AGES).map(([key, age]) => [key, age.label])), AGES[template] ? template : '1')}</select></label>
  <label class="check"><input name="starter" type="checkbox" checked> Add packing suggestions</label>`;
  const form = openForm('New trip', body, (values, form) => {
    const { name, type, age, departure, returnDate, starter } = Object.fromEntries(values);
    if (!name.trim()) {
      form.elements.name.setCustomValidity('Enter a trip name.');
      form.elements.name.reportValidity();
      return;
    }
    const suggestions = type === 'hospital' ? HOSPITAL : [...TRAVEL, ...AGES[age].items];
    const trip = { id: id(), name: name.trim(), type, age, departure, returnDate, items: starter ? suggestions.map(itemFromGuide) : [], returning: null };
    data.trips.unshift(trip);
    data.active = trip.id;
    navigateToTrip(trip);
    notify('Trip created.');
  }, { label: 'Create trip' });
  const update = () => { form.querySelector('[data-age]').hidden = form.elements.type.value === 'hospital'; };
  form.elements.type.onchange = update;
  form.elements.name.oninput = () => form.elements.name.setCustomValidity('');
  update();
  dateLimits(form);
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
    ? '<p class="muted">Your return list starts with the items checked as packed. Tasks and items marked to stay behind are skipped. The departure checklist is saved for reference.</p>'
    : `<label>${trip.type === 'hospital' ? 'Due date' : 'Departure date'}<input type="date" name="departure" value="${trip.departure}" required></label>`}
    <label>Return date<input type="date" name="returnDate" min="${trip.departure}" value="${trip.returnDate}" ${startReturn || trip.returning ? 'required' : ''}></label>`;
  const form = openForm(startReturn ? 'Start return checklist' : 'Edit trip dates', body, values => {
    trip.departure = values.get('departure') ?? trip.departure;
    trip.returnDate = values.get('returnDate');
    if (startReturn) {
      trip.returning = trip.items.filter(item => item.packed && item.returnable && item.category !== TODO).map(item => ({ ...item, home: false }));
      filter = 'all';
    }
    finish(startReturn ? 'Return checklist started.' : 'Dates saved.');
  }, { label: startReturn ? 'Start checklist' : 'Save dates' });
  dateLimits(form);
}

function itemForm(trip, itemId) {
  const returning = mode === 'back';
  const list = returning ? trip.returning : trip.items;
  if (!list || (!returning && trip.returning)) return;
  const item = list.find(entry => entry.id === itemId);
  const groups = returning ? { baby: categories.baby, parent: categories.parent } : categories;
  const body = `<label>Item name<input name="name" maxlength="100" value="${escapeHtml(item?.name)}" required></label>
    <div class="columns"><label>Category<select name="category">${selectOptions(groups, item?.category ?? filter)}</select></label>
      <label>Quantity<input name="quantity" type="number" min="1" max="999" value="${item?.quantity ?? 1}" required></label></div>
    ${returning ? '' : `<label>When to pack<select name="timing">${selectOptions(timings, item?.timing ?? EARLY)}</select></label>`}
    <label>Note <small>Optional</small><input name="note" maxlength="230" value="${escapeHtml(item?.note)}"></label>
    ${returning ? '' : `<label class="check" data-returnable><input type="checkbox" name="returnable" ${(item?.returnable ?? true) ? 'checked' : ''}> Include on the return checklist if packed</label>`}`;
  const form = openForm(item ? 'Edit item' : 'Add item', body, (values, form) => {
    const name = values.get('name').trim();
    if (!name) {
      form.elements.name.setCustomValidity('Enter an item name.');
      form.elements.name.reportValidity();
      return;
    }
    const category = values.get('category');
    const entry = item ?? { id: id(), packed: false, home: false };
    Object.assign(entry, { name, category, quantity: Number(values.get('quantity')), timing: values.get('timing') ?? DAY, note: values.get('note').trim(), returnable: category !== TODO && values.has('returnable') });
    if (!item) list.push(entry);
    if (filter !== 'all') filter = category;
    finish(item ? 'Item saved.' : 'Item added.', `item-${entry.id}`);
  }, { label: item ? 'Save item' : 'Add to checklist', remove: item && (() => {
    list.splice(list.indexOf(item), 1);
    finish('Item removed.');
  }) });
  form.elements.name.oninput = () => form.elements.name.setCustomValidity('');
  if (!returning) {
    const update = () => { form.querySelector('[data-returnable]').hidden = form.elements.category.value === TODO; };
    form.elements.category.onchange = update;
    update();
  }
}

function finish(message, focus) {
  if (editor.open) editor.close();
  save();
  render(focus);
  if (message) notify(message);
}

function navigateToTrip(trip) {
  data.active = trip.id;
  page = 'packing';
  mode = trip.returning ? 'back' : 'out';
  filter = 'all';
  finish();
  window.scrollTo(0, 0);
}

app.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const trip = currentTrip();
  const next = button.dataset;
  if (next.page) {
    page = next.page;
    render();
    app.querySelector(`[data-page="${page}"]`).focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  if (next.mode) {
    mode = next.mode;
    filter = 'all';
    render();
    app.querySelector(`[data-mode="${mode}"]`).focus({ preventScroll: true });
  }
  if (next.filter) {
    filter = next.filter;
    render();
    app.querySelector(`[data-filter="${filter}"]`).focus({ preventScroll: true });
  }
  if (next.guide) {
    guide = next.guide;
    render();
    app.querySelector(`[data-guide="${guide}"]`).focus({ preventScroll: true });
  }
  if (next.trip) navigateToTrip(data.trips.find(entry => entry.id === next.trip));
  if (next.edit) itemForm(trip, next.edit);
  if (next.action === 'new') tripForm();
  if (next.action === 'guide-new') tripForm(guide);
  if (next.action === 'dates') datesForm(trip);
  if (next.action === 'start-return') datesForm(trip, true);
  if (next.action === 'add') itemForm(trip);
  if (next.action === 'notifications') {
    if (device.remindersEnabled()) notify('Phone reminders are on.');
    else device.enableReminders();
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
  const { item: itemId } = event.target.dataset;
  if (!itemId) return;
  const trip = currentTrip();
  const returning = mode === 'back';
  if (!returning && trip.returning) return;
  const item = (returning ? trip.returning : trip.items).find(entry => entry.id === itemId);
  item[returning ? 'home' : 'packed'] = event.target.checked;
  finish(null, event.target.id);
});

window.addEventListener('storage', event => {
  if (event.key !== localKey || editor.open) return;
  data = load();
  render();
});

save();
render();
