'use strict';

// Keep edits outside the active trip until the complete meal has been saved.
function mealForm(trip, seed) {
  const previous = seed.id ? trip.meals?.find(m=>m.id===seed.id) : null;
  const account = sharedKey;
  const range = mealRange(trip);
  const draft = structuredClone(previous || {
    id:id(), group:seed.group, slot:seed.slot, date:seed.date, name:'',
    servings:seed.group==='baby'?1:null, ingredients:[], supplies:[]
  });
  for (const list of ['ingredients','supplies']) {
    draft[list] = (draft[list]||[]).map(item=>({...item,id:item.id||id()}));
  }
  let dates=[draft.date], dirty=false, busy=false, saved=false;
  const copies=new Map();
  const pendingSpices=new Map();
  const box=document.createElement('dialog');
  box.className='meal-dialog';
  box.setAttribute('aria-labelledby','meal-heading');
  document.body.append(box);
  const esc=escapeHtml;
  const btn=(action,text,label='')=>`<button type="button" data-step="${action}" ${label?`aria-label="${esc(label)}"`:''}>${text}</button>`;
  const input=(name,value,attrs='')=>`<input name="${name}" value="${esc(value)}" ${attrs}>`;
  function close(){
    if(!busy && (saved || !dirty || confirm('Discard your unsaved meal changes?')))box.close();
  }
  box.oncancel=e=>{e.preventDefault();close()};
  box.onclose=()=>box.remove();
  box.oninput=()=>{dirty=true};
  function screen(title,html,actions,submit,back=close) {
    box.innerHTML=`<form class="meal-flow">
      <div class="meal-top">${btn('back',icon('chevron'),'Back')}<h2 tabindex="-1" id="meal-heading">${title}</h2>${btn('cancel','Cancel')}</div>
      <div class="meal-context">${esc(trip.name)} · ${formatDate(draft.date,{weekday:'short',day:'numeric',month:'short'})} · ${mealPeople[draft.group]}</div>
      ${html}
      <p class="meal-error" role="alert"></p>
      <div class="flow-actions">${actions}</div>
      <div class="flow-art"><img alt="" src="meal-island.png"></div>
    </form>`;
    if (!box.open) box.showModal();
    const form=box.querySelector('form');
    form.onsubmit=e=>{e.preventDefault();if(!busy)submit(new FormData(form))};
    form.querySelector('[data-step=back]').onclick=()=>{if(!busy)back()};
    form.querySelector('[data-step=cancel]').onclick=close;
    box.scrollTop=0;
    form.querySelector('h2').focus({preventScroll:true});
    return form;
  }
  const primary=label=>`<button type="submit" class="plan-primary">${label}</button>`;
  const error=msg=>{const el=box.querySelector('.meal-error');el.textContent=msg;el.scrollIntoView({block:'nearest'})};
  function details() {
    const allowed=draft.date>=range.start && draft.date<=range.end;
    const form=screen(`${previous?'Edit':'Add'} ${mealTypes[draft.slot]}`,`
      <label>Meal name${input('name',draft.name,'required maxlength="100" placeholder="e.g. Berry oats"')}</label>
      <div class="dish-preview"></div>
      <label>Date${input('date',draft.date,`type="date" required ${allowed?'min="'+range.start+'" max="'+range.end+'"':''}`)}</label>
      <div class="repeat-choices"></div>
      <label>Servings <small>Optional</small><span class="serving-step">
        ${btn('less','−','Fewer servings')}${input('servings',draft.servings,'type="number" min="1" max="999" inputmode="numeric" aria-label="Servings" placeholder="–"')}${btn('more','+','More servings')}
      </span></label>
      <label>Category<select name="slot">${selectOptions(mealTypes,draft.slot)}</select></label>
      <label>${draft.group==='baby'?'Preparation notes':'Notes'} <small>Optional</small><textarea name="notes" rows="2" maxlength="500">${esc(draft.notes)}</textarea></label>
      <label class="check"><input type="checkbox" name="prepared" ${draft.prepared?'checked':''}> Tick if this meal is already prepared and ready to pack.</label><small>Pack the finished meal instead of the individual ingredients.</small>`,
      primary('Next · Ingredients →')+(previous?btn('delete','Delete meal'):''),values=>{
        const name=values.get('name').trim(),date=values.get('date');
        if(!name)return error('Enter a meal name.');
        if(date!==previous?.date && (date<range.start||date>range.end))return error('Choose a date on this trip.');
        const other=values.getAll('mealDay');
        dates=[...new Set([date,...other])];
        if(!draft.prepared && values.has('prepared') && draft.ingredients.length &&
           !confirm('Packing the prepared meal replaces its ingredients. Keep going?'))return;
        Object.assign(draft,{name,date,slot:values.get('slot'),notes:values.get('notes').trim(),servings:Number(values.get('servings'))||null,prepared:values.has('prepared')});
        dirty=true;
        review();
      });
    const picture=()=>{form.querySelector('.dish-preview').innerHTML=mealPicture(form.elements.name.value)};
    form.elements.name.oninput=picture;
    picture();
    const repeat=()=>{
      const d=form.elements.date.value;
      const container=form.querySelector('.repeat-choices');
      if(!d || range.start===range.end || d<range.start || d>range.end){container.innerHTML='';return}
      const days=[];
      let first=d;
      for(let i=0;i<182 && first>range.start;i++)first=shift(first,-1);
      for(let day=first;day<=range.end && days.length<366;day=shift(day,1)){
        if(day!==d)days.push(`<label class="check"><input type="checkbox" name="mealDay" value="${day}" ${dates.includes(day)?'checked':''}>${formatDate(day,{weekday:'short',day:'numeric',month:'short'})}</label>`);
        if(day===range.end)break;
      }
      container.innerHTML=`<details><summary>Repeat on other days</summary>${btn('all','Select all days')}<div class="repeat-grid">${days.join('')}</div></details>`;
      container.querySelector('button').onclick=e=>{
        const entries=[...container.querySelectorAll('input')],on=entries.some(i=>!i.checked);
        entries.forEach(i=>i.checked=on);
        e.currentTarget.textContent=on?'Clear extra days':'Select all days';
        dirty=true;
      };
    };
    repeat();
    form.elements.date.onchange=()=>{dates=[];repeat()};
    for(const step of ['less','more'])form.querySelector('[data-step='+step+']').onclick=()=>{
      const field=form.elements.servings;
      field.value=Math.max(1,Math.min(999,Number(field.value)+(step==='less'?-1:1)));
      dirty=true;
    };
    if(previous)form.querySelector('[data-step=delete]').onclick=()=>{
      if(confirm('Delete this dish and remove its contributions to your lists?'))commit(true);
    };
  }
  function pantryNote(){
    const names=currentTrip().items.filter(i=>i.condiment && i.kind!=='supply').map(i=>esc(i.name));
    const waiting=[...pendingSpices.values()].map(i=>`<div>${esc(i.name)} · ${i.buy?'Buy':'Bring'} <button type="button" data-undo-spice="${esc(i.id)}" aria-label="Remove ${esc(i.name)} from Self-catering">×</button></div>`).join('');
    return names.length||waiting?`<div class="pantry-note"><details><summary>Self-catering · ${names.length} food item${names.length===1?'':'s'}</summary>${names.join(' · ')}</details>
      ${waiting?'<strong>When you save this meal</strong>'+waiting:''}</div>`:'';

  }
  box.addEventListener('click',e=>{
    const remove=e.target.closest('[data-undo-spice]');
    if(!remove)return;
    pendingSpices.delete(remove.dataset.undoSpice);
    remove.parentElement.remove();
    dirty=true;
  });
  function review(){
    const section=(list,label,action)=>{
      const rows=draft[list].map((item,n)=>`<div class="meal-line">
        ${btn('edit-'+list+'-'+n,`<b>${esc(item.name)}</b><small>${esc([item.quantity,item.unit,item.reusable?'Reusable':item.share?'Shared':''].filter(Boolean).join(' '))}</small>`,'Edit '+item.name)}
        ${btn('toggle-'+list+'-'+n,icon(item.buy?'basket':'bag')+(item.buy?'Buy':'Bring'),(item.buy?'Buy ':'Bring ')+item.name+' · switch')}
        ${btn('remove-'+list+'-'+n,'×','Remove '+item.name)}
      </div>`).join('');
      return `<section class="supply-card"><h3>${icon(list==='ingredients'?'basket':'bag')}${label}</h3>
        ${rows}${btn('add-'+list,icon('plus')+action)}</section>`;
    };
    const form=screen(esc(draft.name),`${/braai|barbecue|grill/i.test(draft.name)?'<img alt="" class="grill" src="meal-grill.png">':mealPicture(draft.name)}<div class="dish-subtitle">${mealTypes[draft.slot]}${draft.servings?' · Serves '+esc(draft.servings):''}${dates.length>1?' · '+dates.length+' days':''}</div>
      ${draft.prepared?'<p class="supply-card">Bring the prepared meal</p>':section('ingredients','Ingredients','Add ingredient')}
      ${pantryNote()}
      ${section('supplies','Extra supplies','Add extra supply')}
      <small>Bring goes to Packing. Buy goes to trip Shopping.</small>`,primary('Save meal'),()=>commit(false),details);
    form.addEventListener('click',event=>{
      const button=event.target.closest('[data-step]');
      if(!button||busy)return;
      const [op,list,n]=button.dataset.step.split('-');
      if(!['ingredients','supplies'].includes(list))return;
      if(op==='edit'||op==='add')return itemFormForMeal(list,n);
      if(op==='toggle' && list==='ingredients'){
        const {share,extra,sourceGroup,...item}=draft[list][n];
        return chooseIngredient({...item,buy:!item.buy},n);
      }
      if(op==='toggle')draft[list][n].buy=!draft[list][n].buy;
      if(op==='remove') draft[list].splice(Number(n),1);
      dirty=true;
      review();
    });
  }

  function chooseIngredient(next,n,original,skipCondiment=false){
    const items=currentTrip().items;
    const condiment=condimentName(next.name,items.filter(i=>i.kind!=='supply'));
    const isStaple=['Tea & coffee','Breakfast & spreads','Your extras'].includes(pantrySection(condiment));
    if(condiment && !skipCondiment && original && (!original.id || ingredientText(original.name)!==ingredientText(next.name))){
      const existing=items.find(i=>i.condiment&&ingredientText(i.name)===ingredientText(condiment));
      const queued=[...pendingSpices.values()].find(i=>ingredientText(i.name)===ingredientText(condiment));
      const already=existing||queued;
      const needBuy=next.buy && !(existing?.needsBuying||queued?.buy);
      const panel=document.createElement('dialog');
      panel.className='meal-dialog portion-dialog';
      panel.setAttribute('aria-labelledby','condiment-title');
      panel.innerHTML=`<div class="meal-flow"><div class="duplicate-choice supply-card">
        <h3 id="condiment-title">${esc(condiment)} is ${already?'already in Self-catering':isStaple?'a self-catering item':'a condiment'}</h3>
        <p>${already?'Use it for the whole trip instead of listing it in this meal?':'Add it to Self-catering instead of this meal?'}</p>
        <p>${needBuy?'It will also go on your shopping list.':'You’ll find it in Packing → Food.'}</p>
        ${btn('yes',already?'Yes, use this item':'Yes, add to Self-catering')}
        ${btn('no','Keep in this meal')}
        ${btn('back','Go back')}
      </div></div>`;
      box.append(panel);
      panel.oncancel=e=>e.stopPropagation();
      panel.onclose=()=>panel.remove();
      panel.onclick=e=>{
        e.stopPropagation();
        const op=e.target.closest('button')?.dataset.step;
        if(!op)return;
        panel.close();
        if(op==='back')return;
        if(op==='no')return chooseIngredient(next,n,original,true);
        if(!already||needBuy){
          const key=queued?.id||existing?.id||id();
          pendingSpices.set(key,{...next,name:condiment,id:key});
        }
        if(n!==undefined)draft.ingredients.splice(Number(n),1);
        dirty=true;
        review();
      };
      panel.showModal();
      return;
    }
    next=breadEntry(next);
    const apply=value=>{
      if(n===undefined)draft.ingredients.push(value);
      else draft.ingredients[n]=value;
      dirty=true;
      review();
    };
    const unchanged=original?.id && ingredientText(original.name)===ingredientText(next.name) &&
        ingredientText(original.unit)===ingredientText(next.unit) && !!original.buy===next.buy &&
        !!original.reusable===next.reusable && !!original.quantity===!!next.quantity;
    if(unchanged && original.quantity!==next.quantity)return apply({...original,...next});
    const matches=ingredientMatches(currentTrip(),draft,next,true);
    const spice=!skipCondiment && currentTrip().items.find(i=>i.condiment&&ingredientText(i.name)===ingredientText(next.name));
    if(!matches.length && !spice)return apply(unchanged?{...original,...next}:next);
    const match=matches[0]||{m:{name:'Self-catering'},x:{name:spice.name,buy:false,condimentId:spice.id},group:'family',share:'common'};
    const {m,x}=match;
    const sameList=matches.filter(a=>!!a.x.buy===!!x.buy && a.group===match.group &&
      ingredientText(a.x.unit)===ingredientText(x.unit) && !!a.x.quantity===!!x.quantity);
    const portions=new Map();
    for(const a of sameList)portions.set(a.share,Math.max(portions.get(a.share)||0,a.x.quantity||1));
    const total=Math.round([...portions.values()].reduce((sum,n)=>sum+n,0)*1000)/1000;
    const amount=quantityText(total,x.unit);
    const different=!!next.unit && ingredientText(next.unit)!==ingredientText(x.unit) || next.quantity&&!x.quantity;
    const more=different?{...next,extra:true,reusable:false}:{...usePortion(next,match,true),reusable:false,extra:true};
    const where=x.buy?'shopping':'packing';
    const extraLabel=(x.buy?'Buy ':'Pack ')+(more.quantity && (more.quantity!==1 || (x.unit && x.unit!=='loaf'))?quantityText(more.quantity,more.unit)+' more':'another '+(x.unit||'one'));
    const panel=document.createElement('dialog');
    panel.className='meal-dialog portion-dialog';
    panel.setAttribute('aria-labelledby','portion-title');
    panel.innerHTML=`<div class="meal-flow"><div class="duplicate-choice supply-card">
      <h3 id="portion-title">${esc(x.name)} is already on your ${where} list</h3>
      <p>${m.slot?esc(amount)+' · '+esc(m.name)+' · '+mealTypes[m.slot]+' · '+formatDate(m.date):'Self-catering · Food'}</p>
      <p>Will you have enough for this meal?</p>
      ${btn('same','Yes, use what I have')}
      ${btn('more','No, '+esc(extraLabel.toLowerCase()))}
      ${next.buy!==!!x.buy?btn('separate',next.buy?'Buy separately':'Pack separately'):''}
      ${btn('cancel','Go back')}
    </div></div>`;
    box.append(panel);
    panel.oncancel=e=>e.stopPropagation();
    panel.onclose=()=>panel.remove();
    panel.onclick=e=>{
      e.stopPropagation();
      const op=e.target.closest('button')?.dataset.step;
      if(!op)return;
      panel.close();
      if(op==='cancel')return;
      if(op==='separate'){
        const other=matches.find(v=>!!v.x.buy===next.buy);
        return apply(other?usePortion(next,other,true):next);
      }
      apply(op==='more'?more:usePortion(next,match,false));
    };
    panel.showModal();
  }

  function itemFormForMeal(list,n) {
    const supply=list==='supplies', item=draft[list][n]||{};
    let changed=false;
    const title=supply?'extra supply':'ingredient';
    const form=screen((item.id?'Edit ':'Add ')+title,`
      ${supply?'':pantryNote()}
      <label>Item name${input('name',item.name,`required maxlength="90" placeholder="${supply?'e.g. Charcoal':'e.g. Oats'}"`)}</label>
      <div class="amount-fields">
        <label>Quantity${input('quantity',item.quantity,'type="number" inputmode="decimal" min="0.001" step="0.001" max="999999" placeholder="Optional"')}</label>
        <label>Unit${input('unit',item.unit,'maxlength="24" placeholder="kg, cups, bags"')}</label>
      </div>
      <fieldset><legend>Where does it go?</legend><div class="source-picker">
        ${['Bring','Buy'].map((label,i)=>`<label><input type="radio" name="source" value="${label}" ${!!item.buy===!!i?'checked':''}>${icon(i?'basket':'bag')}${label}</label>`).join('')}
      </div></fieldset>
      <label class="check"><input type="checkbox" name="reusable" ${item.reusable?'checked':''}> Reusable across meals</label>`,
      primary(item.id?'Save item':'Add '+title),values=>{
        const name=values.get('name').trim();
        if(!name)return error('Enter the item name.');
        const next={id:item.id||id(),name,quantity:Number(values.get('quantity'))||null,unit:values.get('unit').trim(),buy:values.get('source')==='Buy',reusable:values.has('reusable')};
        if(!supply)return chooseIngredient(next,n,item);
        if(item.id) draft[list][n]=next;
        else draft[list].push(next);
        dirty=true;
        review();
      },()=>{if(!changed||confirm('Discard changes to this item?'))review()});
    form.oninput=()=>{changed=true};
    form.elements.name.focus();
  }

  async function commit(removing) {
    if(busy)return;
    busy=true;
    const submit=box.querySelector('[type=submit]');
    const label=submit.textContent;
    const controls=box.querySelectorAll('button,input,textarea,select');
    controls.forEach(c=>c.disabled=true);
    submit.textContent='Saving…';
    const versions=removing?[]:dates.map((date,index)=>{
      if(!copies.has(date))copies.set(date,id());
      return {...structuredClone(draft),date,id:index?copies.get(date):draft.id,ingredients:draft.prepared?[]:structuredClone(draft.ingredients)};
    });
    try {
      const counts=await saveDishes({trip,account,previous,versions,condiments:removing?[]:[...pendingSpices.values()]});
      if(!box.open)return;
      saved=true;
      selectPage('meals');
      mealCursor={trip:trip.id,date:draft.date,group:draft.group};
      render();
      if(removing){box.close();notify('Meal removed.');return}
      const done=screen('Meal saved!',`<div class="meal-success">${icon('check')}</div>
        <p>${esc(draft.name)} · ${dates.length===1?formatDate(draft.date):dates.length+' days'}</p>
        <div class="supply-card"><h3>${icon('bag')}Packing list</h3>${counts.pack} requirement${counts.pack===1?'':'s'} updated</div>
        <div class="supply-card"><h3>${icon('basket')}Shopping list</h3>${counts.shop} requirement${counts.shop===1?'':'s'} updated</div>`,
        primary('Back to meal plan')+btn('another','Plan another meal'),()=>box.close());
      done.querySelector('[data-step=cancel]').hidden=true;
      done.querySelector('[data-step=another]').onclick=()=>{box.close();quickMeal(currentTrip())};
    } catch(e) {
      controls.forEach(c=>c.disabled=false);
      submit.textContent=label;
      error(e.message||'Couldn’t save. Try again.');
    } finally { busy=false }
  }
  details();
}

async function saveDishes({trip,account,previous,versions,condiments=[]}) {
  const same=()=>account===sharedKey && currentTrip()?.id===trip.id;
  if(!same()) throw new Error('Reopen this trip before saving.');
  if(account){
    if(!navigator.onLine) throw new Error('Offline. Reconnect and tap Save again.');
    if(syncWork)await syncWork;
    if(!same() || pending[trip.id])throw new Error('Waiting for trip changes to sync. Try again.');
  }
  const active=currentTrip();
  const base=account?baseline.get(trip.id):null;
  const next=structuredClone(active);
  const meals=next.meals||[];
  const existing=meals.find(m=>m.id===previous?.id);
  if(accessChanged(trip,next) ||
    next.departure!==trip.departure || next.returnDate!==trip.returnDate ||
    !mealGroupsFor(next).includes(previous?.group||versions[0]?.group))throw new Error('The plan changed. Reopen it to see the latest version.');
  if(account && (!base || JSON.stringify(base.content)!==JSON.stringify(active)))throw new Error('Refresh the trip and try again.');
  // Postgres JSONB can reorder keys. A response lost after commit is a successful retry.
  const canonical=value=>JSON.stringify(value,(_,v)=>v && typeof v==='object' && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))) : v);
  const pantrySaved=condiments.every(c=>active.items.some(i=>i.condiment &&
    ingredientText(i.name)===ingredientText(c.name) && (!c.buy||i.needsBuying)));
  if(pantrySaved && (versions.length ? versions.every(v=>canonical(meals.find(m=>m.id===v.id))===canonical(v)) : previous && !existing))
    return requirementChanges(trip,active);
  if(canonical(existing)!==canonical(previous||undefined) ||
    versions.some(v=>v.id!==previous?.id && meals.some(m=>m.id===v.id)))
    throw new Error('This dish changed. Reopen the plan to see the latest version.');
  const ids=new Set(versions.map(m=>m.id));
  next.meals=meals.filter(m=>m.id!==previous?.id&&!ids.has(m.id)).concat(versions);
  if(condiments.length)applyCondiments(next,condiments);
  if(!next.guestAccess)reconcileGroceries(next);
  const counts=requirementChanges(active,next);
  for(const c of condiments){
    const old=active.items.find(i=>i.condiment&&ingredientText(i.name)===ingredientText(c.name));
    if(!old)counts.pack++;
    if(c.buy&&!old?.needsBuying)counts.shop++;
  }
  if(account){
    const body=JSON.stringify(next);
    if(new TextEncoder().encode(body).length>256000)throw new Error('Trip too large. Reduce the number of repeat dates.');
    let row;
    mealWriting=true;
    try {row=await cloud.write(membership.family_id,next,base.revision)}
    finally {mealWriting=false}
    if(!row)throw new Error('Another device updated this trip. Retry after it syncs.');
    if(!same())throw new Error('Trip changed. Check the saved plan.');
    baseline.set(trip.id,row);
    if(pending[trip.id]) {
      pending[trip.id].local=mergeTrip(active,pending[trip.id].local,row.content);
      pending[trip.id].base=structuredClone(row.content);
      persistPending();
    }
    data.trips[data.trips.indexOf(currentTrip())]=structuredClone(pending[trip.id]?.local||row.content);
    try{localStorage.setItem(sharedKey,cacheForDevice())}catch{notify('Saved online. Local storage is full.')}
  } else {
    const updated={...data,trips:data.trips.map(t=>t.id===trip.id?next:t)};
    localStorage.setItem(localKey,JSON.stringify(updated));
    data=updated;
  }
  return counts;
}
