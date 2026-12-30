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
  ...parentGroups.map(([heading,timing,basics,extras])=>[PARENT,heading,timing,[...basics,...extras].map(name=>name==='Snacks'?[name,'',1,false]:name)]),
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

function openHeadingAdd(trip,category,heading){
  openQuickAdd(trip,category,'',heading);
}

function openQuickAdd(trip,category,notes='',heading=''){
  if(editor.open)editor.close();
  category=category || (trip.withBaby===false ? PARENT : packView);
  const returning=page==='packing' && mode==='back';
  const catalogue=QUICK_CATALOGUE.filter(item=>item.category===category).map(item=>({...item}));
  const seen=new Set(catalogue.map(itemKey));
  for(const item of packingSuggestions(trip)){
    if(item.category===category&&!seen.has(itemKey(item))){
      catalogue.push({...item});
      seen.add(itemKey(item));
    }
  }
  const list=(returning?trip.returning:trip.items)||[];
  const headings=[...new Set([...list.filter(i=>i.category===category).map(packingHeading),...catalogue.map(i=>i.heading)])];
  const state=quickAddState={tripId:trip.id,category,returning,catalogue,headings,chosen:new Set(),buy:new Set(),
    expanded:new Set(),heading:heading||'',rows:[],tab:heading||notes?'custom':'suggestions'};
  if(notes)state.rows=packingDrafts(notes,category).map(i=>({name:i.name+(i.quantity>1?' x'+i.quantity:''),heading:i.heading}));
  if(!state.rows.length)state.rows.push({name:''});
  editor.classList.add('quick-add-dialog');
  drawPicker(state);
  editor.showModal();
}

function activeQuickTrip(state){return data.trips.find(t=>t.id===state.tripId)}
function quickTripItems(state){
 const trip=activeQuickTrip(state);
 return (state.returning?trip?.returning:trip?.items)||[];
}
function quickMessage(text){editor.querySelector('.quick-message').textContent=text}
function buyButton(s,idx,active){
 return s.returning?'':`<button type="button" class="buy-chip" data-buy-index="${idx}" aria-pressed="${!!active}">${icon('basket')}Buy</button>`;
}
function drawPicker(s){
 const custom=s.tab==='custom';
 const trip=activeQuickTrip(s);
 const existing=new Set(quickTripItems(s).filter(i=>!i.mealKey).map(itemKey));
 const groups=new Map();
 s.catalogue.forEach((entry,i)=>{
   if(!groups.has(entry.heading))groups.set(entry.heading,[]);
   const added=existing.has(itemKey(entry));
   groups.get(entry.heading).push(`<div class="pick-line"><label><input type="checkbox" data-pick="${i}" ${added?'disabled checked':s.chosen.has(i)?'checked':''}><span>${escapeHtml(entry.name)}${entry.quantity>1?' ×'+entry.quantity:''}${added?'<small>Already added</small>':''}</span></label>${added?'':buyButton(s,i,s.buy.has(i))}</div>`);
 });
 const suggestions=[...groups].map(([name,options],i)=>`<details class="pick-group" ${s.expanded.has(i)?'open':''}><summary>${icon('chevron')}${escapeHtml(name)}<small></small></summary>${options.join('')}</details>`).join('');
 editor.innerHTML=`<div class="quick-head"><div class="card-header">
 <div><small class="pick-caption">${categories[s.category]}</small><h2 id="dialog-title">${custom?(s.category===TODO?'Add to-do':'Add new item'):'Suggested list'}</h2></div>
 <button class="icon-button" data-act="close" aria-label="Close">×</button></div>
 ${custom?'<button class="text-button pick-back" data-act="back">‹ Suggested list</button>':`<button class="button primary pick-new" data-act="custom">${icon('plus')} Add new item</button>`}</div>
 <div class="quick-body pick-body">${custom?`<label class="quick-label">Heading<select data-heading-choice>
 <option value="">Choose a heading</option>${s.headings.map(h=>`<option value="${escapeHtml(h)}" ${h===s.heading?'selected':''}>${escapeHtml(h)}</option>`).join('')}
 <option value="__new" ${s.heading==='__new'?'selected':''}>+ New heading</option></select></label>
 <input data-new-heading aria-label="New heading" maxlength="60" placeholder="Name your heading" value="${escapeHtml(s.newHeading||'')}" ${s.heading==='__new'?'':'hidden'}>
 <strong class="entry-label">Items</strong>
 <div data-lines></div><button class="button more-line" data-act="more">${icon('plus')} Add another item</button>`:
 `${suggestions}${trip&&checklistSources(trip,true).length?'<button class="text-button saved-link" data-quick-action="saved">Add from checklist</button>':''}`}</div>
 <footer class="quick-footer">${s.category===TODO?todoAssignmentField():''}<small class="quick-message" role="status"></small>
 <button class="button primary" data-act="save">${s.category===TODO?'Add to list':'Add to checklist'}</button></footer>`;
 showTodoAssignment(editor,s.category===TODO);
 if(custom)drawLines(s);
 editor.querySelectorAll('.pick-group').forEach((g,i)=>g.ontoggle=()=>g.open?s.expanded.add(i):s.expanded.delete(i));
 updatePicker(s);
}
function drawLines(s){
 editor.querySelector('[data-lines]').innerHTML=s.rows.map((row,i)=>`<div class="pick-line"><input type="text" data-line="${i}" aria-label="Item ${i+1}" maxlength="100" placeholder="Item ${i+1}" value="${escapeHtml(row.name)}">${buyButton(s,i,row.buy)}<button class="remove-line" aria-label="Remove item ${i+1}" data-remove-line="${i}">×</button></div>`).join('');
}
function updatePicker(s){
 const count=s.chosen.size+s.rows.filter(row=>row.name.trim()).length;
 const save=editor.querySelector('[data-act=save]');
 save.disabled=!count;
 save.textContent=(s.category===TODO?'Add to list':'Add to checklist')+(count?' ('+count+')':'');
 for(const group of editor.querySelectorAll('.pick-group')){
   const n=group.querySelectorAll('input:checked:enabled').length;
   group.querySelector('summary small').textContent=n?n+' selected':'';
 }
}
function insertLines(s,names,index){
 const rows=names.filter(Boolean).map(name=>({name:name.slice(0,100)}));
 if(!rows.length)return;
 if(index===undefined)index=s.rows.findIndex(r=>!r.name.trim());
 if(index<0)s.rows.push(...rows);
 else {rows[0].buy=s.rows[index].buy;s.rows.splice(index,1,...rows)}
 drawLines(s);updatePicker(s);
}
function savePicker(s){
 const trip=activeQuickTrip(s);
 if(!trip||trip!==currentTrip()||(s.returning&&!trip.returning))return quickMessage('Reopen this trip to add items.');
 const list=quickTripItems(s),category=s.category;
 const heading=s.heading==='__new'?(s.newHeading||'').trim():s.heading;
 const drafts=[...s.chosen].map(i=>({...s.catalogue[i],buy:s.buy.has(i)}));
 for(const row of s.rows){
   if(!row.name.trim())continue;
   const [name,quantity]=packingQuantity(row.name.trim());
   if(!name.trim())return quickMessage('Enter an item name.');
   const match=lookupPacking(name,category);
   drafts.push({name,quantity:quantity||1,category,heading:heading||row.heading||'Essentials',timing:match?.timing||EARLY,returnable:match?.returnable??true,shopNames:row.shopNames,buy:row.buy});
 }
 const seen=new Set(list.filter(i=>!i.mealKey).map(itemKey));
 const assigned=editor.querySelector('#todo-assignee:enabled')?.value;
 const entries=[];
 for(const item of drafts){
   if(seen.has(itemKey(item)))return quickMessage(item.name+' is already on the list. Remove the duplicate to continue.');
   seen.add(itemKey(item));
   entries.push({id:id(),category,name:item.name,heading:item.heading,quantity:item.quantity||1,packed:false,home:false,note:item.note||'',timing:item.timing,returnable:category!==TODO&&item.returnable!==false,
   ...(s.returning?{returnOnly:true}:{}),...(item.buy?{needsBuying:true,shopNames:item.shopNames||[]}:{}),...(assigned==='mine'?{todoOwner:cloud.user()||'device'}:assigned?{assignedTo:assigned}:{})});
 }
 if(!entries.length)return;
 if(category===TODO)todoView.filter='all';
 list.push(...entries);
 for(const item of entries)collapsedHeadings.delete(headingKey(trip,s.returning,category,item.heading));
 if(!s.returning)refreshReturnItems(trip);
 finish(entries.length===1?'Item added.':entries.length+' items added.','item-'+entries[0].id);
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
  const {quickAction}=button.dataset;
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
  const s=state,action=button.dataset.act;
  if(action==='close')editor.close();
  if(action==='back'||action==='custom'){
    s.tab=action==='back'?'suggestions':'custom';drawPicker(s);
  }
  if(action==='save')savePicker(s);

  if(action==='more'){
    s.rows.push({name:''});drawLines(s);editor.querySelector('[data-lines] .pick-line:last-child input').focus();
  }
  if(button.hasAttribute('data-remove-line')){
    s.rows.splice(+button.dataset.removeLine,1);if(!s.rows.length)s.rows.push({name:''});
    drawLines(s);updatePicker(s);
  }
  if(button.hasAttribute('data-buy-index')){
    const i=+button.dataset.buyIndex,active=button.getAttribute('aria-pressed')!=='true';
    button.setAttribute('aria-pressed',String(active));
    const draft=s.tab==='custom'?s.rows[i]:s.catalogue[i];
    if(active)assignStores(draft,names=>{
      draft.shopNames=names;
      button.title=storeLabel(names);
    });
    if(s.tab==='custom')s.rows[i].buy=active;
    else {
      if(active){s.buy.add(i);s.chosen.add(i);button.parentElement.querySelector('input').checked=true}
      else s.buy.delete(i);
    }
    updatePicker(s);
  }
});
editor.addEventListener('input',e=>{
 const s=quickAddState,field=e.target;
 if(!s||!field.closest('.pick-body'))return;
 if(field.hasAttribute('data-heading-choice')){
   s.heading=field.value;
   const input=editor.querySelector('[data-new-heading]');
   input.hidden=s.heading!=='__new';if(!input.hidden)input.focus();
 }
 if(field.hasAttribute('data-new-heading'))s.newHeading=field.value;
 if(field.hasAttribute('data-line'))s.rows[+field.dataset.line].name=field.value;
 if(field.hasAttribute('data-pick')){
   const i=+field.dataset.pick;
   if(field.checked)s.chosen.add(i);
   else {s.chosen.delete(i);s.buy.delete(i);field.closest('.pick-line').querySelector('button')?.setAttribute('aria-pressed','false')}
 }
 quickMessage('');updatePicker(s);
});
editor.addEventListener('keydown',e=>{
 if(e.key==='Enter'&&e.target.hasAttribute('data-line')){e.preventDefault();editor.querySelector('[data-act=more]').click()}
});
editor.addEventListener('paste',e=>{
 if(!e.target.hasAttribute('data-line'))return;
 const names=e.clipboardData.getData('text').split(/[\n,;]+/).map(v=>v.trim()).filter(Boolean);
 if(names.length>1){e.preventDefault();insertLines(quickAddState,names,+e.target.dataset.line)}
});
