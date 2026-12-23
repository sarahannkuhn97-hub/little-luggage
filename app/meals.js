'use strict';

const mealTypes = {breakfast:'Breakfast', lunch:'Lunch', supper:'Supper'};
const mealPeople = {family:'Family', baby:'Baby'};
let mealCursor = {};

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
    return `<section class="meal-card card"><h3>${title}<small>${daily.length} of 3 planned</small></h3>
      ${Object.entries(mealTypes).map(([key,label])=>{
        const meal = daily.find(m=>m.slot===key);
        return `<button class="meal-row" data-slot="${key}" data-group="${group}" data-date="${date}" aria-label="${meal?'Edit':'Add'} ${title} ${label}">
          <span>${label}</span><span>${meal?`<strong>${escapeHtml(meal.name)}</strong><small>${meal.prepared?'Pre-packed':meal.ingredients.length===1?'1 ingredient':meal.ingredients.length+' ingredients'}</small>`:'Add meal'}</span>${icon(meal?'edit':'plus')}</button>`;
      }).join('')}</section>`;
  }).join('');
  return `<div class="meal-page">
    <div class="meal-title"><h2>Meal plan</h2><button class="text-button" data-action="dates">Edit plan</button></div>
    <div class="meal-day"><button class="icon-button" aria-label="Previous day" data-day="${shift(date,-1)}" ${date===start?'disabled':''}>${icon('chevron')}</button>
      <label>${icon('calendar')} ${formatDate(date,{weekday:'long',day:'numeric',month:'short'})}
        <input type="date" aria-label="Choose meal date" data-meal-date min="${start}" max="${end}" value="${date}"></label>
      <button class="icon-button" aria-label="Next day" data-day="${shift(date,1)}" ${date===end?'disabled':''}>${icon('chevron')}</button></div>
    <div class="day-strip">${days.join('')}</div>
    ${!trip.returnDate?'<button class="text-button" data-action="dates">Add a return date to plan more days</button>':''}
    ${sections}
    ${outside.length?`<details class="card"><summary>Outside your trip dates (${outside.length})</summary>${outside.map(m=>`<button class="button list-foot" data-date="${escapeHtml(m.date)}" data-group="${escapeHtml(m.group)}" data-slot="${escapeHtml(m.slot)}">${escapeHtml(m.date)} · ${escapeHtml(m.name)}</button>`).join('')}</details>`:''}
    <p class="muted">Find groceries in Packing under Baby or For you. Items marked Buy also appear in trip shopping.</p></div>`;
}

function ingredientLine(item={}) {
  return `<div class="ingredient"><input aria-label="Ingredient and amount" placeholder="e.g. Oats, 250 g" maxlength="100" value="${escapeHtml(item.name)}">
    <select aria-label="Pack or buy"><option value="pack">Pack</option><option value="buy" ${item.buy?'selected':''}>Buy</option></select>
    <button type="button" class="icon-button" data-minus aria-label="Remove ingredient">×</button></div>`;
}

function mealKey(date,group,slot) {
  return [date,group,slot].join('/');
}

function updateMeal(trip, key, replacement) {
  const meals = (trip.meals ?? []).filter(m=>m.id !== key);
  if (replacement) meals.push(replacement);
  trip.meals = meals;
  reconcileGroceries(trip);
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
  function commit(next) {
    const current = currentTrip();
    if (account!==sharedKey || current?.id!==trip.id || !current.mealGroups?.includes(group) ||
        JSON.stringify(current.meals?.find(m=>m.id===key))!==JSON.stringify(meal)) {
      editor.close(); render(); notify('The meal plan changed. Please reopen it.'); return;
    }
    const copy = structuredClone(current);
    updateMeal(copy,key,next);
    const json = JSON.stringify(copy).replace(/"(?:[^"\\]|\\.)*"|[,:]/g, token=>token.length===1?token+' ':token);
    if (sharedKey && new TextEncoder().encode(json).length>256000) {
      form.querySelector('[role=status]').textContent = 'This trip is too large. Try a smaller trip picture or fewer ingredients.';
      return;
    }
    current.items = copy.items;
    current.meals = copy.meals;
    finish(next?'Meal saved. Groceries updated.':'Meal removed. Groceries updated.');
  }
  const form = openForm(`${mealPeople[group]} · ${mealTypes[slot]}`, `
    <p class="muted">${formatDate(date,{weekday:'long',day:'numeric',month:'long'})}</p>
    <label>Meal<input name="dish" maxlength="100" required placeholder="e.g. Porridge" value="${escapeHtml(meal?.name)}"></label>
    <fieldset class="meal-method"><legend>What are you packing?</legend>
      <label class="check"><input type="radio" name="method" value="ready" ${prepared?'checked':''}>Pre-packed meal</label>
      <label class="check"><input type="radio" name="method" value="ingredients" ${prepared?'':'checked'}>Ingredients</label>
    </fieldset>
    <div data-ingredients><p class="muted">Include amounts in the name. Choose Buy to add it to trip shopping too.</p>
      <div data-lines>${(meal?.ingredients?.length?meal.ingredients:[{}]).map(ingredientLine).join('')}</div>
      <button class="button" type="button" data-more>${icon('plus')} Add ingredient</button>
    </div>
    <small data-ready>The meal will appear under Groceries in ${categories[group==='baby'?BAG:PARENT]}.</small>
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
      commit({id:key,date,group,slot,name,prepared,ingredients});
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
