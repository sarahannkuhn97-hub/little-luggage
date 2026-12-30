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

function mealDateControl(trip) {
  const {date,start,end}=mealRange(trip);
  let first=date;
  for(let i=0;i<3 && first>start;i++) first=shift(first,-1);
  while(first>start && shift(first,6)>end) first=shift(first,-1);
  const days=[];
  for(let day=first;day<=end && days.length<7;day=shift(day,1)){
    days.push(`<button data-day="${day}" aria-pressed="${date===day}">${formatDate(day,{weekday:'short',day:'numeric'})}</button>`);
  }
  return `<div class="date-browse">
    <button data-day="${shift(date,-1)}" aria-label="Previous day" ${date===start?'disabled':''}>${icon('chevron')}</button>
    <label>${icon('calendar')}${formatDate(date,{weekday:'long',day:'numeric',month:'long'})}
      <input type="date" aria-label="Choose meal date" data-meal-date min="${start}" max="${end}" value="${date}"></label>
    <button data-day="${shift(date,1)}" aria-label="Next day" ${date===end?'disabled':''}>${icon('chevron')}</button>
  </div>
  ${days.length>1?`<details class="week"><summary>Jump to day</summary><div>${days.join('')}</div></details>`:''}`;
}

function mealGroupsFor(t) {
  return Object.keys(mealPeople).filter(k=>t.mealGroups?.includes(k));
}

// Rows on the bundled sheets run left to right. Test specific dishes before
// general ingredients so "chicken pie" and "chicken burger" have distinct art.
const mealArtRules=[
  ['hearty',5,'ox ?tails?|beesstert'],
  ['home',2,'bunny chows?|bunnies'],
  ['home',5,'(?:boerewors|wors) ?rolls?|boeries?|boerie ?rolls?'],
  ['hearty',0,'hamburgers?|(?:ham|cheese|beef|chicken|veggie|smash)?burgers?|sliders?'],
  ['hearty',1,'hot ?dogs?|vienna rolls?'],
  ['hearty',3,'tacos?'],
  ['garden',7,'burritos?|enchiladas?'],
  ['hearty',2,'wraps?|fajitas?|shawarmas?|gyros?'],
  ['garden',6,'nachos?'],
  ['garden',5,'chill?i (?:con carne|beans)|beef chill?i'],
  ['home',4,'bobotie'],
  ['hearty',6,'potjie(?:kos|s)?'],
  ['hearty',7,'(?:shepherds?|cottage) pie|herderspastei'],
  ['treats',0,'pies?|pastei|pasties'],
  ['treats',1,'sausage rolls?|worsrolletjies'],
  ['treats',2,'samoosas?|samosas?'],
  ['treats',3,'vetkoek|fat cakes?|amagwinya'],
  ['home',7,'b[iy]r[iy]ani|briyani|breyani'],
  ['home',3,'butter chicken|murgh makhani|chicken tikka(?: masala)?'],
  ['garden',3,'da+h?l|dhal|lentil curry'],
  ['garden',2,'(?:veg|vegetable|veggie|chickpea|bean) curr(?:y|ies)|chana masala'],
  ['home',1,'(?:lamb|mutton|beef|goat|mince) curr(?:y|ies)|lamskerrie|rogan josh'],
  ['home',0,'curr(?:y|ies)|korma|kerrie|kerriehoender'],
  ['hearty',4,'stews?|bredie|tamatiebredie|waterblommetjiebredie|beesvleisbredie|goulash|casseroles?|beef bourguignon'],
  ['home',6,'pap (?:and |en )?(?:wors|boerewors|sous|chakalaka)|wors (?:and |en )?pap|stywe ?pap'],
  ['home',8,'lasagn[ae]s?'],
  ['home',9,'mac(?:aroni)? (?:and |n )?cheese|macaroni bake|macaroni'],
  ['home',10,'alfredo|carbonara|fettuccine|creamy (?:chicken )?pasta'],
  ['home',11,'meat ?balls?|frikkadelle?'],
  ['home',15,'sushi|maki|nigiri|california rolls?'],
  ['home',13,'ramen|pho|noodle soup'],
  ['home',14,'fried rice|egg rice'],
  ['home',12,'stir ?fr(?:y|ies)|noodles?|chow mein|pad thai|lo mein'],
  ['light',14,'potato salad|aartappelslaai'],
  ['light',13,'caesar|chicken salad'],
  ['light',10,'fruit salad|fruit platter|vrugteslaai|mixed fruit'],
  ['light',12,'(?:greek|green|garden|pasta|tuna|mixed) salad'],
  ['light',15,'quiches?|frittatas?'],
  ['light',3,'eggs? (?:benedict|benny)'],
  ['light',0,'scrambled eggs?|roereiers?'],
  ['light',1,'omelett?es?|omelets?|omelet'],
  ['light',2,'avo(?:cado)? (?:on )?toast'],
  ['light',5,'french toast|eggy bread'],
  ['light',4,'waffles?|wafels?'],
  ['light',6,'croissants?'],
  ['light',7,'muffins?'],
  ['light',11,'smoothies?|milk ?shakes?|protein shakes?'],
  ['light',9,'yog[hu]?urt|yoghurt|jogurt|parfaits?'],
  ['little',5,'(?:baby|infant|rice) cereal|baby rice|cerelac|purity cereal'],
  ['light',8,'corn ?flakes|cereal|weet ?bix|weetabix|rice krispies|all bran'],
  ['little',2,'(?:apple|pear|fruit) (?:puree|sauce|mash)|apple ?sauce|pureed apples?'],
  ['little',3,'(?:mashed|pureed) bananas?|banana (?:mash|puree)'],
  ['little',1,'(?:pea|peas|spinach|broccoli|green bean) puree|pureed peas'],
  ['little',0,'puree|pureed|baby food|butternut mash|mashed (?:pumpkin|butternut)'],
  ['little',6,'formula|breast ?milk|milk bottles?|bottle of milk'],
  ['little',7,'(?:steamed|soft|boiled) (?:vegetables|veg|veggies)|finger foods?'],
  ['little',8,'nuggets?|chicken strips?|chicken tenders?'],
  ['little',9,'fish (?:fingers?|sticks?)|visvingers'],
  ['little',11,'crackers?|cheese cubes?'],
  ['hearty',13,'fish (?:and |n )?chips|hake|battered fish'],
  ['hearty',14,'prawns?|shrimp'],
  ['hearty',15,'calamari|squid'],
  ['hearty',12,'salmon|trout|snoek|kingklip|grilled fish'],
  ['hearty',11,'schnitzels?|crumbed chicken'],
  ['hearty',9,'(?:spare ?)?ribs|ribbetjies'],
  ['hearty',8,'chops?|tjops?|lamb cutlets?'],
  ['hearty',10,'roast (?:beef|pork|lamb)|beef roast|silverside|brisket|sunday roast'],
  ['garden',4,'kebabs?|sosaties?|skewers?'],
  ['garden',0,'ho?umm?us|pitt?a bread'],
  ['garden',1,'falafels?'],
  ['treats',4,'biltong|droe ?wors'],
  ['treats',5,'scones?'],
  ['treats',6,'rusks?|beskuit'],
  ['treats',7,'popcorn'],
  ['treats',9,'cookies|cookie|biscuits?|koekies'],
  ['treats',10,'ice ?cream|sundaes?|roomys'],
  ['treats',11,'brownies?'],
  ['treats',12,'malva(?: pudding)?|malvapoeding'],
  ['treats',13,'milk ?tart|melktert'],
  ['treats',14,'cheese ?cake'],
  ['treats',15,'banana (?:bread|loaf)|piesangbrood'],
  ['treats',8,'cakes?|koek'],
  ['food',8,'pizzas?'],
  ['food',6,'soups?|sop'],
  ['food',2,'pancakes?|flapjacks?|crepes?|pannekoek'],
  ['food',3,'sandwich(?:es)?|toasties?|toast|toasted|broodjies?|braaibroodjies?|panini|jaffles?'],
  ['food',4,'spaghetti|bolognese|spag bol|pasta|penne|linguine'],
  ['food',1,'porridge|oats?|oatmeal|muesli|granola|pap|mieliepap'],
  ['food',0,'bacon|eggs?|eiers?'],
  ['food',5,'braai|boerewors|steaks?|bbq|barbecue|grill'],
  ['food',7,'chicken|drumsticks?|hoender'],
  ['light',12,'salads?|slaai'],
  ['hearty',12,'fish|vis'],
  ['little',4,'avo(?:cado)?s?|guacamole'],
  ['little',10,'mashed potatoes|mash|potato mash'],
  ['little',15,'watermelon|waatlemoen'],
  ['little',14,'berries|strawberries|blueberries|raspberries'],
  ['little',12,'bananas?|piesangs?'],
  ['little',13,'apples?|appels?'],
  ['garden',10,'(?:baked|jacket|loaded) potato(?:es)?'],
  ['garden',9,'roast(?:ed)? potato(?:es)?|potato wedges'],
  ['garden',11,'fries|chips|slap chips'],
  ['garden',13,'broccoli'],
  ['garden',14,'corn|sweetcorn|mielies?'],
  ['garden',15,'baked beans|beans'],
  ['garden',12,'vegetables|veg|veggies|butternut'],
  ['garden',8,'rice|rys']
].map(([sheet,index,terms])=>({sheet,index,test:new RegExp('(?:^| )(?:'+terms+')(?: |$)')}));

function mealPicture(name) {
  const text=String(name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .toLowerCase().replace(/['’]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
  const rule=mealArtRules.find(r=>r.test.test(text));
  if(!rule)return '';
  const {sheet,index}=rule;
  const original=sheet==='food';
  const position=original?'food-'+index:`atlas col-${index%4} row-${Math.floor(index/4)}`;
  return `<span aria-hidden="true" class="food-art ${position}"><img alt="" src="meal-${sheet}.${original?'png':'jpg'}"></span>`;
}

function mealsPage(trip) {
  if (!trip || !mealGroupsFor(trip).length) return `<section class="card"><h2>Meal plan</h2>
    <button class="button list-foot" ${trip&&!trip.guestAccess?'data-action="dates"':'data-page="trips"'}>${trip&&!trip.guestAccess?'Set up meals':'Choose a trip'}</button></section>`;
  const {date,start,end}=mealRange(trip);
  const groups=mealGroupsFor(trip);
  const group=mealCursor.trip===trip.id && groups.includes(mealCursor.group) ? mealCursor.group : '';
  const meals=trip.meals||[];
  const day=meals.filter(m=>m.date===date);
  const outside=meals.filter(m=>m.date<start || m.date>end);
  const art=(key)=>`<img alt="" src="meal-${key}.png">`;
  const cards=groups.map(key=>{
    return `<button class="menu-card ${key}" data-open-group="${key}">
      ${art(key)}<span><strong>${mealPeople[key]} meals</strong></span>${icon('chevron')}</button>`;
  }).join('');
  const slots=Object.entries(mealTypes).map(([slot,label])=>{
    const dishes=day.filter(m=>m.group===group && m.slot===slot);
    return `<section class="dish-card ${slot} ${dishes.length?'filled':''}">
      ${mealPicture(dishes[0]?.name)||art(group+'-'+slot)}
      <div><h2>${icon(slot)}${label}</h2>${dishes.length?'':'<p>No meal added yet</p>'}</div>
      <button class="round-add" data-slot="${slot}" data-group="${group}" data-date="${date}" aria-label="Add ${mealPeople[group]} ${label}">${icon('plus')}</button>
      ${dishes.map(m=>`<button class="dish-edit" data-dish="${escapeHtml(m.id)}">${dishes.length>1?mealPicture(m.name):''}<span><b>${escapeHtml(m.name)}</b><small>${dishSummary(m)}</small></span>${icon('edit')}</button>`).join('')}
    </section>`;
  }).join('');
  const banner=`<div class="holiday"><span><strong>${escapeHtml(trip.name)}</strong>
    <small>${icon('calendar')}${escapeHtml(datesLabel(trip))}</small></span></div>`;
  return `<div class="meal-page planner ${group||'overview'}">
    ${group?`<div class="group-heading"><button data-open-group="" aria-label="Back to meal plan">${icon('chevron')}Back</button><h1>${icon(group)}${mealPeople[group]} meals</h1></div>`:
      banner+`<div class="meal-title"><h1 class="meal-script">${date===calendarDate()?'<img alt="Today" src="meal-today.png">':'Meal plan'}</h1>${trip.guestAccess?'':`<button class="edit-plan" aria-label="Edit plan" data-action="dates">${icon('edit')}</button>`}</div>`}
    ${mealDateControl(trip)}
    <div class="meal-stack">${group?slots:cards+pantryCard(trip)}</div>
    ${outside.length && !group?`<details><summary>Outside your trip dates (${outside.length})</summary>${outside.map(m=>`<button class="button" data-dish="${escapeHtml(m.id)}">${escapeHtml(m.date)} · ${escapeHtml(m.name)}</button>`).join('')}</details>`:''}
    ${group?'':'<button type="button" class="button primary meal-download" data-meal-pdf><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 2v13m-6-6 6 6 6-6M3 15v6h18v-6"/></svg> Download PDF</button>'}
    <div class="meal-land" aria-hidden="true">${group==='baby'?art('bear'):group?art('island'):''}</div>
  </div>`;
}

function dishSummary(m) {
  if(m.prepared) return 'Pre-packed';
  const count=m.ingredients?.length||0;
  return `${count} ingredient${count===1?'':'s'}${m.supplies?.length?' · '+m.supplies.length+' extra':''}`;
}

function quickMeal(trip){
  openForm('Plan meals',`<label>Who’s eating?<select name="group">${mealGroupsFor(trip).map(k=>`<option value="${k}">${mealPeople[k]}</option>`).join('')}</select></label>
    <label>Meal<select name="slot">${selectOptions(mealTypes,'breakfast')}</select></label>`,values=>{
    editor.close();
    const group=values.get('group'),slot=values.get('slot'),date=mealRange(trip).date;
    mealCursor={trip:trip.id,group,date};
    render();
    mealForm(trip,{group,slot,date});
  },{label:'Add meal'});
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

function ingredientText(value){
  return String(value||'').toLowerCase().trim().replace(/\s+/g,' ');
}
function breadEntry(item){
  const loaf=ingredientText(item.name).match(/^(?:(?:a|one|1) )?loaf of (.*\bbread)$/);
  if(!loaf || item.unit)return item;
  const name=loaf[1];
  return {...item,name:name[0].toUpperCase()+name.slice(1),quantity:item.quantity||1,unit:'loaf'};
}
function portionId(m,x,i){
  return x.share || (x.reusable || (!x.quantity&&!x.extra) ? 'common' : m.id+':'+(x.id||'ingredient-'+i));
}
function ingredientMatches(trip,draft,item,anyAmount=false){
  const matches=[];
  const meals=(trip.meals||[]).filter(m=>m.id!==draft.id).concat(draft);
  for(const m of meals){
    if(m.prepared)continue;
    (m.ingredients||[]).forEach((x,i)=>{
      if(m===draft && item.id===x.id)return;
      if(ingredientText(item.name)!==ingredientText(x.name))return;
      if(!anyAmount && item.quantity && !x.quantity)return;
      if(!anyAmount && item.unit && ingredientText(item.unit).replace(/^loaves$/,'loaf')!==ingredientText(x.unit).replace(/^loaves$/,'loaf'))return;
      matches.push({m,x,group:x.sourceGroup||m.group,share:portionId(m,x,i)});
    });
  }
  return matches.sort((a,b)=>Number(!!b.x.buy===item.buy)-Number(!!a.x.buy===item.buy));
}
function usePortion(next,match,more){
  const {x,group,share}=match;
  return {...next,reusable:!!x.reusable,condimentId:more?undefined:x.condimentId,name:x.name,buy:!!x.buy,unit:x.unit||'',quantity:more?(x.quantity?(next.quantity||1):null):x.quantity||null,
    sourceGroup:group,share:more?'':share,extra:more&&!x.quantity};
}
function quantityText(quantity,unit){
  return [quantity,quantity>1&&unit==='loaf'?'loaves':unit].filter(Boolean).join(' ');
}

// Use thousandths so adding decimal amounts never produces phantom leftovers.
// Keep separate bags, units, unmeasured entries and purchase decisions distinct.
function mealRequirements(t) {
  const rows=new Map(),portions=new Map();
  const normal=s=>String(s||'').trim().replace(/\s+/g,' ').toLowerCase();
  for(const m of t.meals||[]){
    const ingredients=m.prepared?[{name:m.name,id:'prepared'}]:m.ingredients||[];
    for(const [kind,list] of [['ingredient',ingredients],['supply',m.supplies||[]]]){
      list.forEach((x,i)=>{
        if(x.condimentId && t.items?.some(i=>i.condiment && i.id===x.condimentId))return;
        const name=normal(x.name),unit=normal(x.unit);
        const category=(x.sourceGroup||m.group)==='baby'?BAG:PARENT;
        const key=[category,kind,+!!x.buy,+!!x.reusable,+!!x.quantity,unit.replaceAll('%','%25').replaceAll('|','%7C'),name].join('|');
        if(!rows.has(key)) rows.set(key,{mealKey:key,category,kind,name:x.name.trim(),unit,measured:!!x.quantity,
          heading:kind==='supply'?'Extra supplies':'Groceries',mealBuy:!!x.buy,needsBuying:!!x.buy,
          reusable:!!x.reusable,quantity:0,sources:[]});
        const row=rows.get(key);
        const amount=Math.round((Number(x.quantity)||1)*1000);
        const portion=kind==='ingredient'?portionId(m,x,i):x.reusable||!x.quantity?'common':m.id+':'+(x.id||i);
        if(!portions.has(key))portions.set(key,new Map());
        const totals=portions.get(key),before=totals.get(portion)||0;
        row.quantity+=Math.max(0,amount-before);
        totals.set(portion,Math.max(before,amount));
        row.sources.push({meal:m.id,item:x.id||kind+'-'+i,quantity:amount/1000});
      });
    }
  }
  for(const r of rows.values())r.quantity/=1000;
  return rows;
}

function reconcileGroceries(trip) {
  const old=new Map(trip.items.filter(x=>x.mealKey).map(x=>[x.mealKey,x]));
  const result=trip.items.filter(x=>!x.mealKey);
  for(const row of mealRequirements(trip).values()){
    const legacy=old.get(row.category+':'+row.name.trim().toLowerCase().replace(/\s+/g,' '));
    const prior=old.get(row.mealKey)||(row.kind==='ingredient' && legacy?.mealBuy===row.mealBuy?legacy:null);
    const done=row.needsBuying?'bought':'packed';
    const completed=Math.min(row.quantity,prior?.[done]?prior.quantity||1:prior?.doneQuantity||0);
    result.push({id:prior?.id||id(),timing:DAY,note:'',returnable:false,packed:false,bought:false,...prior,...row,
      doneQuantity:completed,[done]:completed>=row.quantity});
  }
  trip.items=result;
}

function requirementChanges(before,after) {
  const a=mealRequirements(before),b=mealRequirements(after);
  const counts={pack:0,shop:0};
  for(const k of new Set([...a.keys(),...b.keys()])){
    if(JSON.stringify(a.get(k))!==JSON.stringify(b.get(k)))counts[(b.get(k)||a.get(k)).needsBuying?'shop':'pack']++;
  }
  return counts;
}

function requirementLabel(item){
  const qty=item.measured||item.quantity>1 ? quantityText(item.quantity,item.unit) : item.unit||'';
  const left=item.doneQuantity>0 && item.quantity>item.doneQuantity ?
    ` · ${Math.round((item.quantity-item.doneQuantity)*1000)/1000} ${item.unit||''} left`:'';
  return `${escapeHtml(item.name)}<small>${escapeHtml([qty,item.reusable?'Reusable':'',item.sources?.length>1?item.sources.length+' uses':''].filter(Boolean).join(' · ')+left)}</small>`;
}

function requirementDetails(trip,item){
  const rows=item.sources.map(s=>{
    const meal=trip.meals.find(m=>m.id===s.meal);
    return meal?`<button class="button" type="button" data-source-meal="${escapeHtml(meal.id)}">
      ${escapeHtml(meal.name)} · ${formatDate(meal.date)} ${item.measured?' · '+escapeHtml(s.quantity+' '+item.unit):''} ${icon('edit')}</button>`:'';
  });
  const form=openForm(escapeHtml(item.name),`<p>${item.needsBuying?'Buy':'Bring'} · Edit the meal to change this item.</p><div class="stack">${rows.join('')}</div>`,()=>editor.close(),{label:'Done'});
  form.querySelector('[data-close]').hidden=true;
  form.onclick=e=>{
    const b=e.target.closest('[data-source-meal]');
    if(!b)return;
    const m=trip.meals.find(x=>x.id===b.dataset.sourceMeal);
    editor.close();
    if(m)mealForm(trip,m);
  };
}

function selectMealDay(date) {
  const trip = currentTrip();
  if (!trip || date<trip.departure || date>(trip.returnDate || trip.departure)) return;
  mealCursor = {...mealCursor,trip:trip.id,date};
  render();
}

document.addEventListener('click', event=>{
  const button = event.target.closest('button');
  if (!button || page!=='meals' || !app.contains(button)) return;
  if (button.dataset.day) selectMealDay(button.dataset.day);
  if (button.hasAttribute('data-open-group')) {
    const t=currentTrip();
    mealCursor={trip:t.id,date:mealRange(t).date,group:button.dataset.openGroup};
    render(); window.scrollTo(0,0);
  }

  if(button.dataset.dish){
    const t=currentTrip(),m=t.meals?.find(m=>m.id===button.dataset.dish);
    if(m)mealForm(t,m);
  }
  if (button.dataset.slot) mealForm(currentTrip(),button.dataset);
});
document.addEventListener('change', event=>{
  if (event.target.hasAttribute('data-meal-date')) selectMealDay(event.target.value);
});

// Keep the existing condiment flag so previously packed items keep their IDs and status.
const pantryGroups={
 'Tea & coffee':['Tea','Coffee','Sugar','Milk','Rooibos','Herbal tea','Coffee pods','Ground coffee','Instant coffee','Hot chocolate','Sweetener','Coffee creamer','Long-life milk','Oat milk'],
 'Cooking essentials':['Salt','Black pepper','Butter','Olive oil','Cooking oil','Vinegar','Lemon juice','Flour','Baking powder','Cornflour','Baking soda','Stock cubes'],
 'Breakfast & spreads':['Bread','Eggs','Oats','Cereal','Rusks','Granola','Yoghurt','Peanut butter','Jam','Honey','Syrup','Marmite','Margarine','Chocolate spread'],
 'Condiments & sauces':['Pickles','Tomato sauce','Mayonnaise','Mustard','Chutney','Braai sauce','Peri-peri sauce','Sweet chilli sauce','Soy sauce','Worcestershire sauce','Salad dressing','Pesto','Hot sauce'],
 'Spices & herbs':['Braai spice','Garlic','Paprika','Cinnamon','Mixed herbs','Curry powder','Chilli flakes','Rosemary','Oregano','Cumin','Turmeric','Garlic powder','Basil','Parsley','Bay leaves','Steak spice','Chicken spice'],
 'Pantry staples':['Rice','Pasta','Pap','Couscous','Noodles','Wraps','Tinned tomatoes','Baked beans','Tinned tuna','Chickpeas','Soup','Pasta sauce','Crackers'],
 'Fridge & fresh food':['Cheese','Cold meats','Bacon','Chicken','Mince','Fruit','Salad leaves','Tomatoes','Cucumber','Potatoes','Carrots','Onions','Avocados'],
 'Drinks & snacks':['Drinking water','Sparkling water','Juice','Squash','Cold drinks','Ice','Biltong','Nuts','Dried fruit','Biscuits','Chips','Popcorn','Snack bars'],
 'Braai supplies':['Charcoal','Braai wood','Briquettes','Firelighters','Matches','Lighter','Braai grid','Braai tongs','Skewers','Braai dish','Grid brush'],
 'Cooking & serving':['Sharp knife','Chopping board','Vegetable peeler','Tin opener','Bottle opener','Corkscrew','Scissors','Spatula','Serving spoon','Mixing bowl','Colander','Grater','Frying pan','Pot','Baking tray','Oven gloves','Coffee plunger','Coffee filters','Travel mugs','Water bottles','Plates','Bowls','Cutlery'],
 'Storage & leftovers':['Foil','Cling wrap','Baking paper','Zip-lock bags','Food containers','Cooler box','Ice packs','Bag clips','Lunch boxes'],
 'Cleaning & laundry':['Dishwashing liquid','Dishwasher tablets','Sponge','Pot scourer','Dishcloths','Tea towels','Paper towels','Bin bags','Hand soap','Surface cleaner','Laundry detergent','Pegs','Laundry bag'],
 'Household extras':['Toilet paper','Tissues','Serviettes','Beach towels','Bath towels','Bedding','Torch','Batteries','Power bank','Plug adaptor','Extension lead','Insect repellent']
};
// Match complete names only. For example, pepper steak is a dish, not pepper.
function condimentName(name,items=[]){
 const key=ingredientText(name);
 const aliases={
   'pepper':'Black pepper','ground pepper':'Black pepper','ground black pepper':'Black pepper',
   'sea salt':'Salt','table salt':'Salt','coarse salt':'Salt','mayo':'Mayonnaise',
   'ketchup':'Tomato sauce','tomato ketchup':'Tomato sauce','oil':'Cooking oil',
   'extra virgin olive oil':'Olive oil','soya sauce':'Soy sauce','peri peri sauce':'Peri-peri sauce',
   'bbq sauce':'Braai sauce','barbecue sauce':'Braai sauce'
 };
 // Ordinary recipe ingredients (bread, eggs, etc.) retain the usual duplicate dialog.
 const known=['Condiments & sauces','Spices & herbs'].flatMap(group=>pantryGroups[group]).concat(
   ['Salt','Black pepper','Butter','Olive oil','Cooking oil','Vinegar','Lemon juice','Stock cubes',
    'Tea','Coffee','Sugar','Rooibos','Honey','Syrup','Jam','Peanut butter','Margarine','Marmite','Chocolate spread',
    'White pepper','Coriander','Thyme','Cayenne pepper','Chilli powder','Mixed spice','Dijon mustard','Balsamic vinegar','Garlic salt','Onion powder']);
 return items.find(i=>i.condiment&&ingredientText(i.name)===key)?.name ||
   (Object.hasOwn(aliases,key)?aliases[key]:known.find(n=>ingredientText(n)===key));
}

function pantrySection(name){
 const key=ingredientText(name);
 return Object.keys(pantryGroups).find(section=>pantryGroups[section].some(n=>ingredientText(n)===key)) || 'Your extras';
}
function pantrySupply(section){
 return ['Braai supplies','Cooking & serving','Storage & leftovers','Cleaning & laundry','Household extras'].includes(section);
}
function applyCondiments(trip,choices){
 for(const item of choices){
   const existing=trip.items.find(i=>i.condiment&&ingredientText(i.name)===ingredientText(item.name));
   if(existing){
     if(item.buy && !existing.needsBuying){existing.needsBuying=true;existing.bought=false;if(existing.kind!=='supply')existing.food=true}
     continue;
   }
   const heading=pantrySection(item.name);
   const supply=pantrySupply(heading);
   trip.items.push({id:item.id,name:item.name,heading,category:PARENT,food:!supply,
     ...(supply?{kind:'supply'}:{}),
     condiment:true,quantity:item.quantity||1,unit:item.unit||'',measured:!!item.quantity,
     timing:DAY,returnable:(heading==='Cooking & serving' && item.name!=='Coffee filters') ||
       ['Braai grid','Braai tongs','Braai dish','Grid brush','Food containers','Cooler box','Ice packs','Bag clips','Lunch boxes','Tea towels','Dishcloths','Pegs','Laundry bag','Beach towels','Bath towels','Bedding','Torch','Power bank','Plug adaptor','Extension lead'].includes(item.name),
     packed:false,needsBuying:!!item.buy,bought:false});
 }
}
function pantryCard(trip){
 const count=(trip.items||[]).filter(i=>i.condiment).length;
 return `<button class="menu-card pantry" data-action="condiments"><img src="groceries.png" alt=""><span><strong>Self-catering</strong><small>${count?count+' selected · Packing → Food':'Tea, coffee, condiments & more'}</small></span>${icon('chevron')}</button>`;
}
function pantryForm(trip,openSection){
 const selected=trip.items.filter(i=>i.condiment);
 const names=new Set(selected.map(i=>ingredientText(i.name)));
 const groups={...pantryGroups};
 const known=Object.values(groups).flat().map(ingredientText);
 const custom=selected.filter(i=>!known.includes(ingredientText(i.name)));
 if(custom.length)groups['Your extras']=custom.map(i=>i.name);
 const choices=Object.entries(groups).map(([title,options])=>`<details ${title===openSection?'open':''}>
   <summary><span>${escapeHtml(title)}</span><small></small>${icon('chevron')}</summary>
   <div class="spice-grid">${options.map(name=>`<label><input type="checkbox" name="spice" value="${escapeHtml(name)}" ${names.has(ingredientText(name))?'checked':''}><span>${escapeHtml(name)}</span></label>`).join('')}</div>
 </details>`).join('');
 const form=openForm('Self-catering',`<p class="pantry-intro" tabindex="-1" autofocus>Choose what to bring. Check what your accommodation provides first.</p>
   <input type="search" aria-label="Search self-catering items" placeholder="Search tea, salt, dishcloths…">
   <div class="pantry-options">${choices}<p hidden class="no-pantry">No matches. Add your own item below.</p></div>
   <div class="custom-spices"></div><button type="button" class="button add-spice">+ Add your own item</button>`,values=>{
   if(currentTrip()?.id!==trip.id)return;
   const active=currentTrip();
   const wanted=new Map();
   for(const name of [...values.getAll('spice'),...values.getAll('custom')]){
     if(name.trim())wanted.set(ingredientText(name),name.trim());
   }
   active.items=active.items.filter(i=>!i.condiment||!names.has(ingredientText(i.name))||wanted.has(ingredientText(i.name)));
   const added=[...wanted].filter(([key])=>!names.has(key)).map(([,name])=>({id:id(),name,buy:false}));
   applyCondiments(active,added);
   if(!active.guestAccess)reconcileGroceries(active);
   refreshReturnItems(active);
   finish('Food packing list updated.');
 },{label:'Save to Food'});
 const area=form.querySelector('.pantry-options');
 const search=form.querySelector('[type=search]');
 const sections=[...area.querySelectorAll('details')];
 const priorOpen=new Map();
 let searching=false;
 function refreshCounts(){
   for(const section of sections){
     const n=section.querySelectorAll(':checked').length;
     section.querySelector('summary small').textContent=n?String(n):'';
   }
 }
 area.onchange=refreshCounts;
 refreshCounts();
 search.onkeydown=e=>{if(e.key==='Enter')e.preventDefault()};
 search.oninput=()=>{
   const key=ingredientText(search.value);
   for(const section of sections){
     if(!searching)priorOpen.set(section,section.open);
     const whole=ingredientText(section.querySelector('summary span').textContent).includes(key);
     for(const label of section.querySelectorAll('label')){
       label.hidden=!whole&&!ingredientText(label.textContent).includes(key);
     }
     section.hidden=!section.querySelector('label:not([hidden])');
     section.open=key?!section.hidden:priorOpen.get(section);
   }
   searching=!!key;
   area.querySelector('.no-pantry').hidden=sections.some(section=>!section.hidden);
   area.scrollTop=0;
 };
 if(openSection)area.querySelector('[open]')?.scrollIntoView({block:'nearest'});
 const rows=form.querySelector('.custom-spices');
 const add=form.querySelector('.add-spice');
 add.onclick=()=>{
   const row=document.createElement('div');
   row.innerHTML='<input name="custom" maxlength="90" placeholder="Item name" aria-label="Item name"><button type="button" aria-label="Remove item">×</button>';
   const input=row.querySelector('input');
   row.querySelector('button').onclick=()=>{row.remove();add.focus()};
   input.onkeydown=e=>{
     if(e.key==='Enter'&&!e.isComposing){e.preventDefault();add.click()}
   };
   rows.append(row);
   if(search.value && !area.querySelector('.no-pantry').hidden){
     input.value=search.value.trim();
     search.value='';
     search.oninput();
   }
   input.focus();
   rows.scrollTop=rows.scrollHeight;
 };
}
