'use strict';

const mealTypes = {breakfast:'Breakfast', lunch:'Lunch', supper:'Supper'};
const mealPeople = {family:'Family', baby:'Baby'};
let mealCursor = {};

function mealBanner(cover) {
  if (cover==='Mountains' || cover==='Family' || tripPicture(cover).startsWith('data:image/jpeg')) {
    return `<img class="meal-scenery" alt="" src="${tripPicture(cover)}">`;
  }
  return `<svg class="meal-scenery" aria-hidden="true" viewBox="0 0 600 110" preserveAspectRatio="none">
    <defs>
      <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#b1bad3"/><stop offset=".55" stop-color="#ffd6b9"/><stop offset="1" stop-color="#ef9c79"/></linearGradient>
      <radialGradient id="light"><stop stop-color="#fffed8"/><stop offset=".45" stop-color="#ffe8a6" stop-opacity=".85"/><stop offset="1" stop-color="#ffca9a" stop-opacity="0"/></radialGradient>
      <path id="frond" d="M0 0Q15-23 39-5L28-8l3 4-11-5 3 4-10-3 2 3Z"/>
      <g id="palm" fill="#343539">
        <path d="M-2 0Q20 33 27 79h9Q23 33 0 0Z"/>
        <use href="#frond"/><use href="#frond" transform="rotate(48)"/><use href="#frond" transform="rotate(-43)"/>
        <use href="#frond" transform="scale(-1 1)"/><use href="#frond" transform="scale(-1 1) rotate(48)"/><use href="#frond" transform="scale(-1 1) rotate(86)"/>
      </g>
    </defs>
    <rect width="600" height="110" fill="url(#sky)"/>
    <ellipse cx="455" cy="69" rx="92" ry="66" fill="url(#light)"/>
    <circle cx="455" cy="66" r="8" fill="#fffef0"/>
    <path fill="#fff4eb" opacity=".6" d="M310 47l93-6 36 6 61 2zM390 60l77-2 28 4zM456 31l68-6 47 4z"/>
    <path fill="#807e91" opacity=".62" d="M0 85h600v25H0z"/>
    <path stroke="#ffe6ba" stroke-width="2" d="M423 86h65m-52 4h42m-29 4h19m-40 4h41m-22 4h22m-40 5h23"/>
    <use href="#palm" transform="translate(521 21) scale(.98)"/><use href="#palm" transform="translate(577 8) scale(-1.15 1.16)"/>
    <path fill="#393741" d="M476 110q34-7 55-18l12-5 5-8 9 4 18-11 25-4v42Z"/>
  </svg>`;
}

function mealOptions(trip) {
  const groups = trip.mealGroups ?? [];
  return `<fieldset class="trip-extra meal-options"><legend>Meal plan</legend>
    <label class="check"><input type="checkbox" data-plan ${groups.length?'checked':''}> Plan meals for this trip</label>
    <div data-plan-options ${groups.length?'':'hidden'}>
      <small>Choose one or both.</small>
      <div class="meal-choices">${Object.entries(mealPeople).map(([key,title]) => `<label class="check">
        <input type="checkbox" name="mealGroup" value="${key}" ${groups.includes(key)?'checked':''}>${title}</label>`).join('')}</div>
    </div>${trip.meals?.length?'<small>Turning a plan off hides it. Saved meals and groceries stay on this trip.</small>':''}
  </fieldset>`;
}

function bindMealOptions(form) {
  const toggle = form.querySelector('[data-plan]');
  const panel = form.querySelector('[data-plan-options]');
  const checks = [...panel.querySelectorAll('input')];
  function update() {
    panel.hidden = !toggle.checked;
    checks.forEach(input => input.disabled = !toggle.checked);
    toggle.setCustomValidity(toggle.checked && !checks.some(c=>c.checked) ? 'Choose Family, Baby or both.' : '');
  }
  toggle.onchange = () => {
    if (toggle.checked && !checks.some(c=>c.checked)) checks[0].checked = true;
    update();
  };
  panel.onchange = update;
  update();
}

function mealRange(trip) {
  const valid = value => typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && shift(value,0)===value;
  const start = valid(trip.departure) ? trip.departure : calendarDate();
  const end = valid(trip.returnDate) && trip.returnDate>=start ? trip.returnDate : start;
  const focus = mealCursor.trip === trip.id ? mealCursor.date : calendarDate();
  const date = valid(focus) && focus >= start && focus <= end ? focus : start;
  return {start,end,date};
}

function mealsPage(trip) {
  if (!trip?.mealGroups?.length) return `<section class="card"><h2>Meal plan</h2>
    <button class="button list-foot" ${trip?'data-action="dates"':'data-page="trips"'}>${trip?'Set up meals':'Choose a trip'}</button></section>`;
  const {start,end,date} = mealRange(trip);
  const plan = trip.meals ?? [];
  const days = [];
  // Show a week at a time. The date picker can jump to any day of a longer trip.
  let first = date;
  for (let i=0; i<3 && first>start; i++) first=shift(first,-1);
  while (first>start && shift(first,6)>end) first=shift(first,-1);
  for (let d=first; d<=end && days.length<7; d=shift(d,1)) {
    const filled = plan.some(m=>m.date===d && trip.mealGroups.includes(m.group));
    days.push(`<button data-day="${d}" aria-pressed="${date===d}" aria-label="${formatDate(d,{weekday:'long',day:'numeric',month:'long'})}${filled?', meals planned':''}">
      ${formatDate(d,{weekday:'short'})}<strong>${Number(d.slice(-2))}</strong><i class="${filled?'filled':''}"></i></button>`);
  }
  const outside = plan.filter(m=>m.date<start || m.date>end);
  const sections = Object.entries(mealPeople).filter(([key])=>trip.mealGroups.includes(key)).map(([group,title])=>{
    const daily = plan.filter(m=>m.date===date && m.group===group);
    return `<section class="meal-card card meal-${group}"><h3>${icon(group)}${title}<small>${daily.length} of 3 planned</small></h3><div class="meal-rows">
      ${Object.entries(mealTypes).map(([key,label])=>{
        const meal = daily.find(m=>m.slot===key);
        return `<button class="meal-row" data-slot="${key}" data-group="${group}" data-date="${date}" aria-label="${meal?'Edit':'Add'} ${title} ${label}">
          <span class="meal-label ${key}">${icon(key)}${label}</span><span class="meal-choice"><span>${meal?`<strong>${escapeHtml(meal.name)}</strong><small>${meal.prepared?'Pre-packed':meal.ingredients.length===1?'1 ingredient':meal.ingredients.length+' ingredients'}</small>`:'Add meal'}</span>${icon(meal?'edit':'plus')}</span></button>`;
      }).join('')}</div></section>`;
  }).join('');
  return `<div class="meal-page">
    <div class="meal-title"><h2>${icon('meals')}Meal Plan</h2>${trip.guestAccess?'':`<button class="button" data-action="dates">${icon('edit')}Edit plan</button>`}</div>
    <div class="meal-day"><button class="icon-button" aria-label="Previous day" data-day="${shift(date,-1)}" ${date===start?'disabled':''}>${icon('chevron')}</button>
      <label>${icon('calendar')} ${formatDate(date,{weekday:'long',day:'2-digit',month:'short'})}
        <input type="date" aria-label="Choose meal date" data-meal-date min="${start}" max="${end}" value="${date}"></label>
      <button class="icon-button" aria-label="Next day" data-day="${shift(date,1)}" ${date===end?'disabled':''}>${icon('chevron')}</button></div>
    <div class="day-strip">${days.join('')}</div>
    ${!trip.guestAccess && !trip.returnDate?'<button class="text-button" data-action="dates">Add a return date to plan more days</button>':''}
    ${sections}
    ${outside.length?`<details class="card"><summary>Outside your trip dates (${outside.length})</summary>${outside.map(m=>`<button class="button list-foot" data-date="${escapeHtml(m.date)}" data-group="${escapeHtml(m.group)}" data-slot="${escapeHtml(m.slot)}">${escapeHtml(m.date)} · ${escapeHtml(m.name)}</button>`).join('')}</details>`:''}
    </div>`;
}

function ingredientLine(item={}) {
  return `<div class="ingredient"><input aria-label="Ingredient name" placeholder="e.g. Oats or milk" maxlength="100" value="${escapeHtml(item.name)}">
    <select aria-label="Pack or buy"><option value="pack">Pack</option><option value="buy" ${item.buy?'selected':''}>Buy</option></select>
    <button type="button" class="icon-button" data-minus aria-label="Remove ingredient">×</button></div>`;
}

function mealKey(date,group,slot) {
  return [date,group,slot].join('/');
}

function updateMeal(trip, key, replacement, dates = replacement ? [replacement.date] : []) {
  const days = new Set(dates);
  const meals = trip.meals ?? [];
  if (!replacement) trip.meals = meals.filter(m=>m.id!==key);
  else {
    const {start,end} = mealRange(trip);
    const targets = new Set();
    for (const day of days) {
      if (day!==replacement.date && (day<start || day>end)) return false;
      targets.add(day===replacement.date ? key : mealKey(day,replacement.group,replacement.slot));
    }
    if (!days.size || meals.some(m=>m.id!==key && targets.has(m.id))) return false;
    trip.meals = meals.filter(m=>!targets.has(m.id));
    for (const day of days) {
      const id = day===replacement.date ? key : mealKey(day,replacement.group,replacement.slot);
      trip.meals.push({...replacement,id,date:day,ingredients:replacement.ingredients.map(i=>({...i}))});
    }
  }
  if (!trip.guestAccess) reconcileGroceries(trip);
  return true;
}

function mealDayPicker(trip,date,group,slot) {
  const {start,end} = mealRange(trip);
  if (start===end || date<start || date>end) return '';
  const planned = new Map((trip.meals ?? []).filter(m=>m.slot===slot && m.group===group).map(m=>[m.date,m.name]));
  const days = [];
  // Bound the rendered choices even if a return year was mistyped.
  const limited = Date.parse(end)-Date.parse(start)>365*86400000;
  const first = limited && shift(date,-182)>start ? shift(date,-182) : start;
  for (let d=first; d<=end && days.length<366; d=shift(d,1)) {
    const taken = d!==date && planned.has(d);
    days.push(`<label class="check"><input type="checkbox" name="mealDay" value="${d}" ${d===date?'checked':''} ${taken?'disabled':''}>
      <span>${formatDate(d,{weekday:'short',day:'numeric',month:'short'})}${taken?`<small>${escapeHtml(planned.get(d))}</small>`:''}</span></label>`);
    if (d===end) break;
  }
  return `<fieldset class="meal-days"><legend>Which days?</legend>
    ${limited?'<small>Showing up to a year of dates. Open another day in Meals to change the range.</small>':''}
    <div class="day-actions"><span data-count></span><button type="button" class="text-button" data-all-days>Select all available</button></div>
    <div class="day-options">${days.join('')}</div>
    ${planned.size>Number(planned.has(date))?'<small>Days with another meal are already planned.</small>':''}
    </fieldset>`;
}

function reconcileGroceries(trip) {
  const links = new Map();
  for (const meal of trip.meals) {
    const category = meal.group==='baby' ? BAG : PARENT;
    const entries = meal.prepared ? [{name:meal.name,buy:false}] : meal.ingredients;
    for (const entry of entries) {
      const token = category + ':' + entry.name.toLowerCase().trim().replace(/\s+/g,' ');
      if (!links.has(token)) links.set(token, {category, name:entry.name, buy:false});
      if (entry.buy) links.get(token).buy = true;
    }
  }
  // A grocery used by several meals stays until the last reference is removed.
  // Hand-entered groceries are never removed or reset by the planner.
  const seen = new Map();
  trip.items = trip.items.filter(item => {
    if (!item.mealKey) return true;
    if (!links.has(item.mealKey)) return false;
    const prior = seen.get(item.mealKey);
    if (prior) {
      prior.packed ||= item.packed;
      prior.bought ||= item.bought;
      return false;
    }
    seen.set(item.mealKey,item);
    return true;
  });
  for (const [token,entry] of links) {
    const existing = seen.get(token);
    if (existing) {
      if (existing.mealBuy !== entry.buy) {
        existing.mealBuy = existing.needsBuying = entry.buy;
        existing.bought = false;
      }
      continue;
    }
    const manual = trip.items.find(i=>!i.mealKey && i.category===entry.category && i.heading==='Groceries' &&
      i.name.trim().toLowerCase()===entry.name.trim().toLowerCase());
    if (manual) {
      if (entry.buy) manual.needsBuying = true;
      continue;
    }
    trip.items.push({id:id(), name:entry.name, category:entry.category, heading:'Groceries', quantity:1,
      mealKey:token, mealBuy:entry.buy, needsBuying:entry.buy, packed:false, bought:false, returnable:false, timing:DAY, note:''});
  }
}

function mealForm(trip, {date,group,slot}) {
  if (!Object.hasOwn(mealPeople,group) || !Object.hasOwn(mealTypes,slot)) return;
  const key = mealKey(date,group,slot);
  const meal = trip.meals?.find(m=>m.id===key);
  const prepared = meal?.prepared ?? true;
  const account = sharedKey;
  const picker = mealDayPicker(trip,date,group,slot);
  const range = [trip.departure,trip.returnDate];
  function commit(next,days) {
    const current = currentTrip();
    if (account!==sharedKey || current?.id!==trip.id || !current.mealGroups?.includes(group) ||
        current.departure!==range[0] || current.returnDate!==range[1] ||
        JSON.stringify(current.meals?.find(m=>m.id===key))!==JSON.stringify(meal)) {
      editor.close(); render(); notify('The meal plan changed. Please reopen it.'); return;
    }
    const copy = structuredClone(current);
    if (!updateMeal(copy,key,next,days)) {
      form.querySelector('[role=status]').textContent = 'A selected day already has a meal. Reopen the plan to see the changes.';
      return;
    }
    const json = JSON.stringify(copy).replace(/"(?:[^"\\]|\\.)*"|[,:]/g, token=>token.length===1?token+' ':token);
    if (sharedKey && new TextEncoder().encode(json).length>256000) {
      form.querySelector('[role=status]').textContent = 'This trip is too large. Try a smaller trip picture or fewer ingredients.';
      return;
    }
    current.items = copy.items;
    current.meals = copy.meals;
    if (next && !days.includes(date)) mealCursor = {trip:trip.id,date:days[0]};
    finish(!next?'Meal removed. Groceries updated.':days.length>1?`Meal saved for ${days.length} days. Groceries updated.`:'Meal saved. Groceries updated.');
  }
  const form = openForm(`${mealPeople[group]} · ${mealTypes[slot]}`, `
    <p class="muted">${formatDate(date,{weekday:'long',day:'numeric',month:'long'})}</p>
    <label>Meal<input name="dish" maxlength="100" required placeholder="e.g. Porridge" value="${escapeHtml(meal?.name)}"></label>
    ${picker}
    <fieldset class="meal-method"><legend>What are you packing?</legend>
      <label class="check"><input type="radio" name="method" value="ready" ${prepared?'checked':''}>Pre-packed meal</label>
      <label class="check"><input type="radio" name="method" value="ingredients" ${prepared?'':'checked'}>Ingredients</label>
    </fieldset>
    <div data-ingredients><p class="muted">${trip.guestAccess?'Pack adds it to the organiser’s groceries. Buy also adds it to shared trip shopping.':'Pack adds it to Groceries. Buy also adds it to trip shopping.'}</p>
      <div data-lines>${(meal?.ingredients?.length?meal.ingredients:[{}]).map(ingredientLine).join('')}</div>
      <button class="button" type="button" data-more>${icon('plus')} Add ingredient</button>
    </div>
    <small data-ready>${trip.guestAccess?'The meal goes on the organiser’s packing list.':`The meal will appear under Groceries in ${categories[group==='baby'?BAG:PARENT]}.`}</small>
    <p role="status" class="task-form-message"></p>`, values=>{
      const name = values.get('dish').trim();
      const prepared = values.get('method')==='ready';
      const ingredients = prepared ? [] : [...form.querySelectorAll('.ingredient')].map(row=>({
        name:row.querySelector('input').value.trim(), buy:row.querySelector('select').value==='buy',
      })).filter(item=>item.name);
      if (!name || (!prepared && !ingredients.length)) {
        form.querySelector('[role=status]').textContent = !name?'Enter a meal name.':'Add at least one ingredient.';
        return;
      }
      const days = picker ? values.getAll('mealDay') : [date];
      if (!days.length) {
        form.querySelector('[role=status]').textContent = 'Choose at least one day.';
        return;
      }
      commit({id:key,date,group,slot,name,prepared,ingredients},days);
    }, {label:'Save meal',remove:meal && (()=> {
      const remove = form.querySelector('[data-remove]');
      if (remove.dataset.confirm) commit(null);
      else { remove.dataset.confirm='yes'; remove.textContent='Confirm removal'; }
    })});
  const lines = form.querySelector('[data-lines]');
  const add = () => {
    lines.insertAdjacentHTML('beforeend',ingredientLine());
    lines.lastElementChild.querySelector('input').focus();
  };
  form.querySelector('[data-more]').onclick = add;
  lines.onclick = event=>{
    if (event.target.closest('[data-minus]')) {
      event.target.closest('.ingredient').remove();
      if (!lines.children.length) add();
    }
  };
  if (meal) form.querySelector('[data-remove]').textContent = 'Remove meal';
  if (picker) {
    const boxes = [...form.querySelectorAll('[name=mealDay]:enabled')];
    const all = form.querySelector('[data-all-days]');
    const saveButton = form.querySelector('[type=submit]');
    const refresh = () => {
      const count = boxes.filter(box=>box.checked).length;
      form.querySelector('[data-count]').textContent = count+' selected';
      all.textContent = count===boxes.length ? 'Clear selection' : 'Select all available';
      saveButton.disabled = !count;
      saveButton.textContent = count>1 ? `Save for ${count} days` : 'Save meal';
      if (meal) form.querySelector('[data-remove]').hidden = count!==1 || !boxes.find(box=>box.value===date)?.checked;
    };
    all.onclick = () => {
      const choose = boxes.some(box=>!box.checked);
      boxes.forEach(box=>box.checked=choose);
      refresh();
    };
    form.querySelector('.day-options').onchange = refresh;
    refresh();
  }
  form.onchange = () => {
    const ready = form.elements.method.value==='ready';
    form.querySelector('[data-ingredients]').hidden = ready;
    form.querySelector('[data-ready]').hidden = !ready;
  };
  form.onchange();
}

function selectMealDay(date) {
  const trip = currentTrip();
  if (!trip || date<trip.departure || date>(trip.returnDate || trip.departure)) return;
  mealCursor = {trip:trip.id,date};
  render();
}

document.addEventListener('click', event=>{
  const button = event.target.closest('button');
  if (!button || page!=='meals' || !app.contains(button)) return;
  if (button.dataset.day) selectMealDay(button.dataset.day);
  if (button.dataset.slot) mealForm(currentTrip(),button.dataset);
});
document.addEventListener('change', event=>{
  if (event.target.hasAttribute('data-meal-date')) selectMealDay(event.target.value);
});
