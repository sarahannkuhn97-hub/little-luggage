'use strict';

const QUICK_GROUPS = [
  [BAG, 'Sleep', EARLY, [
    ['Cot', 'Travel cot|Bassinet'], ['Baby monitor', 'Monitor'], ['Bedding (Nuture 1)', 'Bedding|Nurture One|Nurture 1'],
    'Night light', ['Sound machine', 'White noise machine'], 'Blankets', 'Swaddle',
  ]],
  [BAG, 'Nappy changes', NIGHT, [
    ['Changing station', 'Changing mat|Change mat'], ['Nappies', 'Diapers', 1, false],
    ['Wet wipes', 'Wipes|Baby wipes', 1, false], ['Rash cream', 'Nappy rash cream'], ['Cotton pads', '', 1, false],
    ['Nappy waste bags', 'Nappy bags|Diaper bags', 1, false], 'Nappy organiser',
  ]],
  [BAG, 'Feeding', DAY, [
    'Bottles', 'Bottle warmer', ['Frozen milk', 'Expressed milk|Breast milk', 2, false], ['Milton', 'Sterilising tablets'],
    'Burp cloths', 'Bibs', ['Dummies', 'Dummy|Pacifiers'], 'Breast pump', ['Milk storage containers', 'Milk containers'],
    ['Feeding pillows', 'Feeding pillow|Nursing pillow'], ['Cooler bag', 'Cool bag'], 'Bottle warmer sleeve',
    'Glass bowls',
  ]],
  [BAG, 'Bath and care', EARLY, [
    'Creams', 'Shampoo', ['Baby towel', 'Towel'], ['Face cloths', 'Facecloths|Washcloths'], ['Baby brush', 'Brush'],
    'Dummy syringe', 'Saline spray', ['Nasal aspirator', 'Snot sucker'], 'Telament', 'Gripe water', 'Angelcare', 'Bath soaps',
  ]],
  [BAG, 'Clothes', EARLY, [
    'Beanie', 'Socks', ['Onesies', 'Onesie|Bodysuits'], 'Vests', 'Gloves', ['Very thick onesie', 'Thick onesie'], 'Tights',
  ]],
  [BAG, 'Out and about', DAY, [
    ['Pram and cover', 'Pram (cover)|Pram cover|Pram'], ['Ubuntu baby carrier', 'Ubuntu|Ubuntu carrier'],
    ['Snuggle Roo baby carrier', 'Snuggleroo|Snuggle Roo|Snuggle Roo carrier'], ['Infant car seat', 'Car seat'],
  ]],
  [BAG, 'Play', EARLY, [['Seat rocker', 'Rocker'], 'Play gym', 'Books']],
  [PARENT, 'Toiletries and care', NIGHT, [
    'Vitamins', ['Hair straightener', 'Straightener'], 'Hairdryer', ['Hairbrush', 'Brush'], ['Breast pads', '', 1, false],
    'Toiletries', ['Hair ties', 'Hairties|Hair elastics'], 'Brufen and Panado',
  ]],
  [PARENT, 'Comfort and travel', EARLY, [
    ['Water for the road', 'Water for road|Water', 1, false], ['Biltong', '', 1, false], 'Pillows',
    'Umbrella', 'Laundry bag', ['Chargers', 'Charger|Phone charger'], 'Jacket', 'Hot water bottle',
  ]],
  [TODO, 'Before you leave', DAY, [['Fill up the car', 'Fill up car|Fill the car']]],
];

const QUICK_CATALOGUE = QUICK_GROUPS.flatMap(([category, heading, timing, names]) => names.map(entry => {
  const [name, aliases = '', quantity = 1, returnable = true] = typeof entry === 'string' ? [entry] : entry;
  return { name, aliases: aliases.split('|').filter(Boolean), category, heading, timing, quantity, returnable: category !== TODO && returnable };
}));

const packingName = text => text.toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const ITEM_INDEX = new Map();
for (const entry of QUICK_CATALOGUE) {
  for (const name of [entry.name, ...entry.aliases]) {
    const key = packingName(name);
    if (!ITEM_INDEX.has(key)) ITEM_INDEX.set(key, []);
    ITEM_INDEX.get(key).push(entry);
  }
}

function lookupPacking(text, category) {
  const matches = ITEM_INDEX.get(packingName(text)) ?? [];
  return matches.find(entry => entry.category === category) ?? matches[0];
}

function itemKey(item) {
  const match = lookupPacking(item.name, item.category);
  return item.category + ':' + packingName(match?.category === item.category ? match.name : item.name);
}

const SPOKEN_QUANTITIES = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };

function packingQuantity(text) {
  const prefix = text.match(/^(\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:[x×]\s*)?(.+)$/i);
  const suffix = text.match(/^(.+?)(?:\s+x\s*|\s*×\s*)(\d{1,3})$/i);
  if (suffix) return [suffix[1].trim(), Number(suffix[2])];
  if (prefix) return [prefix[2], SPOKEN_QUANTITIES[prefix[1].toLowerCase()] ?? Number(prefix[1])];
  return [text, undefined];
}

function splitSpokenPacking(line, category) {
  const parts = line.match(/[^\s]+/g);
  if (!parts?.length || parts.length > 120) return [line];
  const phrases = [];
  for (let index = 0; index < parts.length;) {
    if (/^(and|then)$/i.test(parts[index])) {
      index++;
      continue;
    }
    let end = Math.min(parts.length, index + 9);
    while (end > index && !lookupPacking(packingQuantity(parts.slice(index, end).join(' '))[0], category)) end--;
    if (end === index) return [line];
    phrases.push(parts.slice(index, end).join(' '));
    index = end;
  }
  return phrases.length > 1 ? phrases : [line];
}

function packingDrafts(text, defaultCategory, spoken = false) {
  let category = defaultCategory;
  let section = '';
  const output = [];
  const namedCategories = { baby: BAG, 'for baby': BAG, parent: PARENT, parents: PARENT, 'for you': PARENT, 'for me': PARENT, sarah: PARENT, 'to do': TODO, todo: TODO, tasks: TODO };
  const source = spoken ? text.replace(/\b(?:next item|new line|comma)\b/gi, '\n') : text;
  for (const line of source.split(/\r\n?|\n/)) {
    let cleaned = line.trim().replace(/^(?:[-*•]\s*|[☐☑☒✓✔]\s*|\[[ xX]\]\s*|\d+[.)]\s+)+/, '').trim();
    const inline = cleaned.match(/^([^:]+):\s*(\S.+)$/);
    if (inline && Object.hasOwn(namedCategories, packingName(inline[1]))) {
      category = namedCategories[packingName(inline[1])];
      section = '';
      cleaned = inline[2];
    }
    const label = packingName(cleaned);
    if (!cleaned || /^\d+\s*\/\s*\d+$/.test(cleaned)) continue;
    if (Object.hasOwn(namedCategories, label)) {
      category = namedCategories[label];
      section = '';
      continue;
    }
    if (cleaned.endsWith(':')) {
      section = cleaned.slice(0, -1).trim().slice(0, 60);
      continue;
    }
    for (const part of cleaned.split(/\s*[,;]\s*/)) {
      const phrases = spoken || /\s+and\s+/i.test(part) ? splitSpokenPacking(part, category) : [part];
      for (const phrase of phrases) {
        const [rawName, amount] = packingQuantity(phrase.trim().replace(/^(?:and|then)\s+/i, '').replace(/\.$/, ''));
        if (!rawName || output.length >= 150) continue;
        const match = lookupPacking(rawName, category);
        const itemCategory = category ?? match?.category ?? BAG;
        output.push({
          name: (match?.name ?? rawName).slice(0, 100), quantity: Math.min(999, Math.max(1, amount ?? match?.quantity ?? 1)),
          category: itemCategory, originalCategory: itemCategory, heading: section || (match?.category === itemCategory ? match.heading : ''),
          timing: match?.timing ?? EARLY, returnable: match?.returnable ?? true, selected: true,
        });
      }
    }
  }
  return output;
}

const NOTE_LIMIT = 12000;
let quickAddState;
let sharedNoteDraft = '';

function openHeadingAdd(trip, category, heading) {
  const returning = page !== 'todo' && mode === 'back';
  const form = openForm(`Add items under ${escapeHtml(heading)}`, `
    <label for="heading-items">Item names</label>
    <p id="heading-items-help" class="muted">Use a new line or comma between items.</p>
    <textarea id="heading-items" name="headingItems" aria-describedby="heading-items-help"
      rows="5" maxlength="${NOTE_LIMIT}" required placeholder="Camp cot&#10;Mattress&#10;Sheets"></textarea>
    ${!returning && category === TODO ? todoAssignmentField() : ''}
    ${returning ? '' : '<label class="check"><input type="checkbox" name="needsBuying"> Need to buy these items</label>'}`,
  (values, form) => {
    const field = form.elements.headingItems;
    const latest = data.trips.find(entry => entry.id === trip.id);
    const list = returning ? latest?.returning : latest?.items;
    if (!list) {
      field.setCustomValidity('This checklist is unavailable. Close this form and open the trip again.');
      field.reportValidity();
      return;
    }
    const entries = values.get('headingItems').split(/[\r\n,]+/)
      .map(name => name.trim()).filter(Boolean).map(packingQuantity);
    if (!entries.length || entries.some(([name]) => name.length > 100)) {
      field.setCustomValidity(entries.length ? 'Keep each item name to 100 characters or fewer.' : 'Enter at least one item name.');
      field.reportValidity();
      return;
    }
    const items = entries.map(([name, quantity]) => {
      const suggestion = lookupPacking(name, category);
      const match = suggestion?.category === category ? suggestion : null;
      return {
        id: id(), name, heading, category, quantity: Math.max(1, quantity ?? 1),
        timing: match?.timing ?? EARLY, note: '', packed: false, home: false,
        returnable: category !== TODO && (match?.returnable ?? true),
        ...(returning ? { returnOnly: true } : {}),
        ...(values.has('needsBuying') ? { needsBuying: true } : {}),
        ...(category === TODO && values.get('assignedTo') ? { assignedTo: values.get('assignedTo') } : {}),
      };
    });
    list.push(...items);
    if (!returning) refreshReturnItems(latest);
    collapsedHeadings.delete(headingKey(latest, returning, category, heading));
    const firstItem = 'item-' + items[0].id;
    finish(`${items.length} ${items.length === 1 ? 'item' : 'items'} added under ${heading}.`, firstItem);
    document.getElementById(firstItem)?.scrollIntoView({ block: 'nearest' });
  }, { label: 'Add items' });
  showTodoAssignment(form, !returning && category === TODO);
  form.elements.headingItems.oninput = event => event.target.setCustomValidity('');
}

function openQuickAdd(trip, category, notes = '') {
  if (editor.open) editor.close();
  quickAddState = {
    tripId: trip.id, returning: page !== 'todo' && mode === 'back', category, filter: category ?? 'all', search: '',
    tab: notes ? 'notes' : 'suggestions', notes: notes.slice(0, NOTE_LIMIT), review: null, chosen: new Set(),
  };
  editor.classList.add('quick-add-dialog');
  editor.innerHTML = `<div class="quick-head"><div class="card-header"><h2 id="dialog-title">Add to checklist</h2>
      <button class="icon-button" aria-label="Close add items" data-quick-action="close">×</button></div>
    <button type="button" class="button primary quick-saved" data-quick-action="saved">
      ${icon('tasks')} <span>Add from checklist<small>${quickAddState.returning ? 'Add to Going away' : 'Saved checklists &amp; previous trips'}</small></span> ${icon('chevron')}
    </button>
    <div class="mode" aria-label="Ways to add items">
      <button data-quick-tab="suggestions">Pick items</button>
      <button data-quick-tab="notes">Paste or speak</button>
    </div></div>
    <div class="quick-body"></div>
    <p class="quick-message muted" role="status"></p>
    <footer class="quick-footer"><button class="button quick-custom" data-quick-action="custom" aria-labelledby="quick-custom-label" aria-describedby="quick-custom-help">
      ${icon('plus')} <span id="quick-custom-label">Add New Item</span><small id="quick-custom-help">Create an item that isn’t in the suggestions.</small></button>
      ${quickAddState.returning ? '' : todoAssignmentField()}
      ${quickAddState.returning ? '' : '<label class="check quick-buy" hidden><input type="checkbox" data-quick-buy> Need to buy the selected items</label>'}
      <button class="button primary" data-quick-action="add">Add items</button></footer>`;
  renderQuickTab(quickAddState);
  editor.showModal();
  editor.querySelector('[aria-pressed=true]').focus();
}

function quickGroups(state) {
  const groups = state.returning ? { baby: categories.baby, parent: categories.parent } : {...categories};
  if (activeQuickTrip(state)?.withBaby===false) delete groups.baby;
  return groups;
}

function activeQuickTrip(state) {
  return data.trips.find(trip => trip.id === state.tripId);
}

function quickTripItems(state) {
  const trip = activeQuickTrip(state);
  return (state.returning ? trip?.returning : trip?.items) ?? [];
}

function quickMessage(message) {
  editor.querySelector('.quick-message').textContent = message;
}

function renderQuickTab(state) {
  for (const button of editor.querySelectorAll('[data-quick-tab]')) {
    button.setAttribute('aria-pressed', String(button.dataset.quickTab === state.tab));
  }
  const body = editor.querySelector('.quick-body');
  body.scrollTop = 0;
  if (state.tab === 'suggestions') {
    const groups = { all: 'Everyone', ...quickGroups(state) };
    body.innerHTML = `<label class="quick-label">Find an item<input type="search" placeholder="Search, e.g. nappies" data-quick-search value="${escapeHtml(state.search)}"></label>
      <div class="quick-filters" aria-label="Filter suggestions">${Object.entries(groups).map(([key, label]) =>
        `<button class="button" data-quick-filter="${key}" aria-pressed="${key === state.filter}">${label}</button>`).join('')}</div>
      <div data-quick-results></div>`;
    renderQuickSuggestions(state);
  } else if (state.review) {
    const groups = quickGroups(state);
    body.innerHTML = `<p class="muted">Edit any item or untick it to leave it out.</p>
      <button class="button list-foot" data-quick-action="revise">Back to note</button>
      <div class="quick-review">${state.review.map((entry, index) =>
        `<div class="review-row" data-review="${index}">
          <input type="checkbox" aria-label="Include item ${index + 1}" data-field="selected" ${entry.selected ? 'checked' : ''}>
          <div><input type="text" maxlength="100" aria-label="Item ${index + 1} name" data-field="name" value="${escapeHtml(entry.name)}">
          <div class="review-fields"><select aria-label="Item ${index + 1} category" data-field="category">
            ${selectOptions(groups, entry.category in groups ? entry.category : (groups.baby ? BAG : PARENT))}</select>
            <label>Qty <input type="number" min="1" max="999" data-field="quantity" value="${entry.quantity}"></label></div></div>
        </div>`).join('')}</div>`;
  } else {
    body.innerHTML = `<label class="quick-label">Your list
      <textarea data-quick-notes maxlength="${NOTE_LIMIT}" rows="6" placeholder="Nappies&#10;Frozen milk x2&#10;Ubuntu">${escapeHtml(state.notes)}</textarea></label>
      <p class="muted">Copy text from Notes, use commas or new lines, or say “next item” between items.</p>
      <div class="quick-filters"><button class="button" data-quick-action="speak">Speak list</button>
      <label class="button quick-file">Import .txt<input type="file" accept=".txt,text/plain" aria-label="Import text file" data-quick-file></label>
      <button class="button" data-quick-action="review" ${state.notes.trim() ? '' : 'disabled'}>Review list</button></div>`;
  }
  updateQuickCount(state);
}

function renderQuickSuggestions(state) {
  const existing = new Set(quickTripItems(state).map(itemKey));
  const groups = new Map();
  const query = packingName(state.search);
  QUICK_CATALOGUE.forEach((entry, index) => {
    if (!quickGroups(state)[entry.category] || (state.filter !== 'all' && state.filter !== entry.category)) return;
    if (query && !packingName([entry.name, entry.heading, ...entry.aliases].join(' ')).includes(query)) return;
    const group = categories[entry.category] + ' · ' + entry.heading;
    if (!groups.has(group)) groups.set(group, []);
    const added = existing.has(itemKey(entry));
    groups.get(group).push(`<label class="quick-option"><input type="checkbox" data-quick-pick="${index}"
      ${state.chosen.has(index) ? 'checked' : ''} ${added ? 'disabled' : ''}>
      <span>${entry.name}${entry.quantity > 1 ? ` <small>×${entry.quantity}</small>` : ''}${added ? ' <small>Already added</small>' : ''}</span></label>`);
  });
  editor.querySelector('[data-quick-results]').innerHTML = [...groups].map(([name, entries]) =>
    `<section class="quick-group"><h3>${name}</h3>${entries.join('')}</section>`).join('') || '<p class="empty">No matches. You can add a new item below.</p>';
}

function selectedQuickEntries(state) {
  const reviewed = (state.review ?? []).filter(entry => entry.selected && entry.name.trim());
  return [...reviewed, ...[...state.chosen].map(index => QUICK_CATALOGUE[index])];
}

function updateQuickCount(state) {
  const entries = selectedQuickEntries(state);
  const count = entries.length;
  const button = editor.querySelector('[data-quick-action="add"]');
  const buy = editor.querySelector('.quick-buy');
  if (buy) buy.hidden = !count;
  showTodoAssignment(editor, !state.returning && entries.some(entry => entry.category === TODO));
  button.disabled = !count;
  button.textContent = count ? `Add ${count} ${count === 1 ? 'item' : 'items'}` : 'Add items';
}

function addQuickItems(state) {
  const trip = activeQuickTrip(state);
  if (!trip) {
    quickMessage('Open a trip before adding items.');
    return;
  }
  const list = quickTripItems(state);
  const seen = new Set(list.map(itemKey));
  const needsBuying = editor.querySelector('[data-quick-buy]')?.checked;
  const assignee = editor.querySelector('#todo-assignee:not(:disabled)')?.value;
  let count = 0;
  for (const draft of selectedQuickEntries(state)) {
    const match = lookupPacking(draft.name, draft.category);
    const category = draft.category in quickGroups(state) ? draft.category : (quickGroups(state).baby ? BAG : PARENT);
    const heading = category === (draft.originalCategory ?? draft.category) ? draft.heading
      : match?.category === category ? match.heading : '';
    const entry = {
      id: id(), name: draft.name.trim(), category, heading: packingHeading({ name: draft.name.trim(), category, heading }),
      quantity: Math.max(1, Math.min(999, Number.parseInt(draft.quantity, 10) || 1)),
      timing: draft.timing, note: '', packed: false, home: false, returnable: category !== TODO && draft.returnable,
      ...(needsBuying ? { needsBuying: true } : {}),
      ...(category === TODO && assignee ? { assignedTo: assignee } : {}),
    };
    if (seen.has(itemKey(entry))) continue;
    seen.add(itemKey(entry));
    if (state.returning) entry.returnOnly = true;
    list.push(entry);
    count++;
  }
  if (!count) {
    quickMessage('Those items are already on this list.');
    return;
  }
  if (!state.returning) refreshReturnItems(trip);
  finish(`${count} ${count === 1 ? 'item' : 'items'} added.`);
}

function updateNotes(state, value) {
  state.notes = value.slice(0, NOTE_LIMIT);
  const field = editor.querySelector('[data-quick-notes]');
  if (field) field.value = state.notes;
  const review = editor.querySelector('[data-quick-action="review"]');
  if (review) review.disabled = !state.notes.trim();
}

function addSpokenPacking(text) {
  const state = quickAddState;
  if (!editor.open || !editor.classList.contains('quick-add-dialog') || state?.tab !== 'notes' || state.review) return;
  if (!text) {
    quickMessage('Voice input is unavailable. Try the microphone on your keyboard or paste your note.');
    editor.querySelector('[data-quick-notes]').focus();
    return;
  }
  const spoken = packingDrafts(text, state.category, true)
    .map(entry => entry.quantity > 1 ? `${entry.name} x${entry.quantity}` : entry.name).join('\n');
  updateNotes(state, [state.notes.trim(), spoken].filter(Boolean).join('\n'));
  quickMessage('Voice entries are ready to review.');
}

function speakPacking() {
  if (device?.recognizePacking) {
    device.recognizePacking();
    return;
  }
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Speech) {
    addSpokenPacking('');
    return;
  }
  const recognition = new Speech();
  const state = quickAddState;
  recognition.lang = 'en-ZA';
  recognition.onresult = event => {
    if (quickAddState === state) addSpokenPacking(Array.from(event.results, result => result[0].transcript).join(', '));
  };
  recognition.onerror = () => { if (quickAddState === state) addSpokenPacking(''); };
  try {
    recognition.start();
    quickMessage('Listening…');
  } catch {
    addSpokenPacking('');
  }
}

function receiveSharedPackingText(text) {
  if (typeof text !== 'string' || !text.trim()) return;
  const trip = currentTrip();
  if (trip) {
    page = 'packing';
    mode = 'out';
    render();
    openQuickAdd(trip, undefined, text);
  } else {
    sharedNoteDraft = text.slice(0, NOTE_LIMIT);
    page = 'packing';
    render();
    notify('Create a trip, then review the note you shared.');
  }
}

editor.addEventListener('click', event => {
  if (!editor.classList.contains('quick-add-dialog')) return;
  const button = event.target.closest('button');
  if (!button) return;
  const state = quickAddState;
  const { quickAction, quickFilter, quickTab } = button.dataset;
  if (quickTab) {
    state.tab = quickTab;
    renderQuickTab(state);
    quickMessage('');
  }
  if (quickFilter) {
    state.filter = quickFilter;
    renderQuickTab(state);
    editor.querySelector(`[data-quick-filter="${quickFilter}"]`).focus();
  }
  if (quickAction === 'close') editor.close();
  if (quickAction === 'saved') {
    const trip = activeQuickTrip(state);
    if (!trip) return quickMessage('Reopen the trip to add items.');
    // Keep the unsaved picks and note intact if Back is tapped.
    const previous = [...editor.childNodes];
    quickAddState = null;
    const back = () => {
      editor.classList.add('quick-add-dialog');
      editor.replaceChildren(...previous);
      quickAddState = state;
      button.focus();
    };
    if (!checklistSources(trip, true).length) {
      editor.classList.remove('quick-add-dialog');
      editor.innerHTML = `<div class="reuse-prompt">
        <h2 id="dialog-title">Add from checklist</h2>
        <p>No other checklists are available yet.</p>
        <p>Open a trip with items and tap <strong>Save checklist</strong> at the bottom of Packing. If someone else created the trip, ask them to add you as a traveller.</p>
        <button type="button" class="button primary" data-back>Back to Add</button></div>`;
      const goBack = editor.querySelector('[data-back]');
      goBack.onclick = back;
      goBack.focus();
    } else useChecklist(trip, back, state.returning);
    return;
  }
  if (quickAction === 'speak') speakPacking();
  if (quickAction === 'add') addQuickItems(state);
  if (quickAction === 'custom') {
    const trip = activeQuickTrip(state);
    if (!trip) return;
    editor.close();
    itemForm(trip, undefined, state.filter === 'all' ? BAG : state.filter);
  }
  if (quickAction === 'review') {
    const items = packingDrafts(state.notes, state.category).filter(entry => !state.returning || entry.category !== TODO);
    if (!items.length) {
      quickMessage('Add an item name to review the list.');
      return;
    }
    state.review = items;
    renderQuickTab(state);
    editor.querySelector('[data-field="name"]').focus();
    quickMessage('');
  }
  if (quickAction === 'revise') {
    state.review = null;
    renderQuickTab(state);
    editor.querySelector('[data-quick-notes]').focus();
  }
});

editor.addEventListener('input', event => {
  if (!editor.classList.contains('quick-add-dialog')) return;
  const field = event.target;
  const state = quickAddState;
  if (field.hasAttribute('data-quick-search')) {
    state.search = field.value;
    renderQuickSuggestions(state);
  }
  if (field.hasAttribute('data-quick-notes')) updateNotes(state, field.value);
  if (field.hasAttribute('data-quick-pick')) {
    const key = Number(field.dataset.quickPick);
    if (field.checked) state.chosen.add(key);
    else state.chosen.delete(key);
    updateQuickCount(state);
  }
  if (field.dataset.field) {
    const index = Number(field.closest('[data-review]').dataset.review);
    state.review[index][field.dataset.field] = field.type === 'checkbox' ? field.checked : field.value;
    updateQuickCount(state);
  }
});

editor.addEventListener('change', async event => {
  if (!event.target.hasAttribute('data-quick-file')) return;
  const state = quickAddState;
  const [file] = event.target.files;
  if (!file) return;
  if (!file.name.toLowerCase().endsWith('.txt') || file.size > NOTE_LIMIT * 4) {
    quickMessage('Select a text (.txt) file with a packing list.');
    return;
  }
  try {
    const contents = await file.text();
    if (quickAddState !== state || !editor.open || state.tab !== 'notes' || state.review) return;
    if (contents.length > NOTE_LIMIT) {
      quickMessage('This note is too long. Import it in smaller sections.');
      return;
    }
    updateNotes(state, [state.notes.trim(), contents].filter(Boolean).join('\n'));
    quickMessage('Text imported. Review the list before adding it.');
  } catch {
    if (quickAddState === state && editor.open) quickMessage('Couldn’t read the file. Try pasting the text instead.');
  } finally {
    event.target.value = '';
  }
});
