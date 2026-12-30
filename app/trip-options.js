'use strict';

// Self-contained illustrations also work when the app is offline.
function postcard(sky, scene) {
  return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 144">
    <rect width="160" height="144" fill="${sky}"/>${scene}</svg>`);
}
const tripPictures = {
  Suitcase: 'suitcase.webp',
  Beach: postcard('#9cdedb', `
    <circle cx="111" cy="39" r="21" fill="#fff2b8"/>
    <path fill="#288e97" d="M0 65h160v79H0z"/>
    <path fill="#60c5bd" d="M0 78q40 12 84 0t76 6v60H0"/>
    <path fill="#f7d499" stroke="#fffae4" stroke-width="5" d="M-8 102Q40 87 92 103t75 1v50H-8Z"/>
    <g transform="rotate(-16 64 80)"><path stroke="#875541" stroke-width="4" d="M64 44v78"/>
    <path fill="#d9603a" d="M17 68a48 38 0 0 1 94 0Z"/>
    <path fill="#fff2d0" d="M41 68Q47 32 64 37Q82 32 87 68Z"/></g>
    <path fill="#e48352" d="M89 120l28-4 18 10-27 4z"/>`),
  Mountains: postcard('#bfded9', `
    <circle cx="46" cy="36" r="20" fill="#ffd580"/>
    <path fill="#61888b" d="M-8 105L52 46l25 25 28-48 65 86Z"/>
    <path fill="#fff9e7" d="M82 62l23-39 26 34-18-7-7 10-8-8Z"/>
    <path fill="#81995e" d="M0 73Q92 103 160 89v55H0"/>
    <path fill="#345b4d" d="M0 132Q88 96 160 101v43H0M23 122l18-46 18 46m48-14 14-49 16 49"/>
    <path fill="#efae54" d="M58 130l23-34 30 34Z"/><path fill="#773e2d" d="M72 130l9-23 10 23Z"/>`),
  Family: postcard('#f6dab2', `
    <circle cx="116" cy="36" r="21" fill="#f6a449"/>
    <path fill="#9da96d" d="M0 85Q60 60 160 89v55H0"/>
    <rect x="44" y="62" width="72" height="54" fill="#fff3d5"/>
    <path fill="#ad5037" d="M31 66L80 24l49 42Z"/>
    <path fill="#37766d" d="M68 116V92a12 12 0 0 1 24 0v24Z"/>
    <path fill="#c05234" d="M80 64q-18-12-9-17 5-3 9 2 4-5 9-2 9 5-9 17"/>
    <path fill="#536d48" d="M0 115Q80 99 160 121v23H0"/>
    <path fill="#f3ca86" d="M70 111h20l31 33H53Z"/>
    <g fill="#305a48"><ellipse cx="32" cy="89" rx="15" ry="28"/><ellipse cx="129" cy="92" rx="13" ry="22"/></g>`),
};

function tripPicture(key) {
  if (typeof key === 'string' && /^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(key)) return key;
  return Object.hasOwn(tripPictures, key) ? tripPictures[key] : tripPictures.Suitcase;
}

function babyChoice(included=true){
 return `<fieldset class="baby-choice"><legend>Are you packing for a baby?</legend><div>${['Yes','No'].map(a=>`<label><input type="radio" name="withBaby" value="${a}" ${included===(a==='Yes')?'checked':''}><span>${a}</span></label>`).join('')}</div></fieldset>`;
}
function tripExtras(trip = {}) {
  const choices = Object.entries(tripPictures);
  if (tripPicture(trip.cover).startsWith('data:image/jpeg')) choices.push(['Photo', trip.cover]);
  return `${trip.id?babyChoice(trip.withBaby!==false):''}
<details class="cover-choice"><summary><img data-thumbnail src="${tripPicture(trip.cover)}" alt=""><strong>Trip picture</strong><span>Change</span>${icon('chevron')}</summary>
    <div class="cover-grid">${choices.map(([label, src]) => `<button type="button" data-cover="${label}" aria-pressed="${tripPicture(trip.cover) === src}"><img src="${src}" alt="">${label}</button>`).join('')}
    <label class="pick-photo">${icon('plus')} Photo<input type="file" accept="image/*" aria-label="Choose your own photo"></label></div>
    <small role="status" data-photo-status></small></details>
    ${mealOptions(trip)}
    <fieldset class="trip-extra"><legend>Who’s going?</legend>
    <div data-people></div><small>${membership ? 'Only the organiser and selected travellers can see this trip. Guests use their own packing, to-dos and shopping. Full access shares all trip lists.' : 'Saved on this device. Set up Family from Home to choose other travellers and sync trips.'}</small></fieldset>`;
}

async function thumbnail(file, width = 360, height = 324) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const scale = Math.max(canvas.width / image.width, canvas.height / image.height);
    const w = image.width * scale, h = image.height * scale;
    canvas.getContext('2d').drawImage(image, (width-w)/2, (height-h)/2, w, h);
    for (const quality of [.82, .64, .45, .3]) {
      const src = canvas.toDataURL('image/jpeg', quality);
      if (src.length < 48000 && src.startsWith('data:image/jpeg')) return src;
    }
    throw new Error();
  } finally { URL.revokeObjectURL(url); }
}

function bindExtras(form, trip = {}) {
  bindMealOptions(form);
  const grid = form.querySelector('.cover-grid');
  const file = grid.querySelector('input');
  const status = form.querySelector('[data-photo-status]');
  const submit = form.querySelector('[type=submit]');
  const key = sharedKey;
  const user = cloud.user();
  let cover = trip.cover || 'Suitcase';
  function choose(button) {
    for (const other of grid.querySelectorAll('button')) other.setAttribute('aria-pressed', String(button === other));
    cover = button.dataset.cover === 'Photo' ? button.querySelector('img').src : button.dataset.cover;
    form.querySelector('[data-thumbnail]').src=tripPicture(cover); grid.closest('details').open=false; status.textContent = '';
  }
  grid.onclick = event => {
    const button = event.target.closest('button');
    if (button) choose(button);
  };
  file.onchange = async () => {
    if (!file.files.length) return;
    submit.disabled = file.disabled = true;
    status.textContent = 'Preparing photo…';
    try {
      const src = await thumbnail(file.files[0]);
      let photo = grid.querySelector('[data-cover="Photo"]');
      if (!photo) {
        photo = grid.firstElementChild.cloneNode(true);
        photo.dataset.cover = 'Photo';
        photo.lastChild.textContent = 'My photo';
        grid.insertBefore(photo, file.parentElement);
      }
      photo.querySelector('img').src = src;
      choose(photo);
    } catch { status.textContent = 'Couldn’t read this photo. Try a JPEG or PNG.'; }
    finally { file.value = ''; submit.disabled = file.disabled = false; }
  };

  const roster = form.querySelector('[data-people]');
  let ready = false;
  if (membership && trip.organiser && trip.organiser !== user) {
    roster.textContent = 'You’re on this trip. Only the organiser can change who’s going.';
  } else if (membership && canManageTasks()) {
    roster.textContent = 'Loading family…';
    familyPeople(true).then(people => {
      if (!form.isConnected || key !== sharedKey) return;
      const others = people.filter(person => person.user_id !== user);
      const organiser = trip.organiser || user;
      roster.innerHTML = people.map(person => {
        const id = person.user_id;
        if (id===organiser) return '<p>You · Organiser</p>';
        const full = trip.travellers?.includes(id);
        const guest = trip.guests?.[id];
        return `<div class="person-access">
          <label class="check"><input type="checkbox" name="traveller" value="${escapeHtml(id)}" ${full||guest?'checked':''}>${escapeHtml(familyPersonName(person))}</label>
          <div class="access-options">
            <label>Trip access<select name="role-${id}">${selectOptions({guest:'Guest · private lists',full:'Full access · all trip lists'},full?'full':'guest')}</select></label>
            ${guestFields(id,guest)}
          </div></div>`;
      }).join('') + (others.length ? '' : '<small>Invite someone from Home → Family to add them here.</small>');
      ready = people.some(person => person.user_id === user);
    }).catch(() => { roster.textContent = 'Family unavailable. Reconnect to edit travellers.'; });
  } else roster.textContent = membership ? 'Just you. A family manager can enable family selection by giving you task access.' : 'You';

  form.readExtras = values => {
    if (file.disabled || key !== sharedKey || user !== cloud.user()) {
      status.textContent = 'Please reopen the trip form after your account finishes loading.';
      return null;
    }
    const extras = { cover, withBaby:values.get('withBaby')==='Yes', mealGroups: values.getAll('mealGroup') };
    if (key && !trip.id) Object.assign(extras, { organiser:user, travellers:[user] });
    if (ready && canManageTasks()) {
      extras.organiser = trip.organiser || user;
      extras.travellers = [extras.organiser];
      extras.guests = {};
      for (const id of values.getAll('traveller')) {
        if (values.get('role-'+id)==='full') extras.travellers.push(id);
        else extras.guests[id] = guestSettings(values,id);
      }
    }
    return extras;
  };
}

function guestFields(key,options={shopping:'food',meals:true}) {
  return `<div class="guest-fields">
    <label>Shared shopping<select name="shopping-${key}">${selectOptions({food:'Food only',all:'All trip shopping',none:'None'},options.shopping)}</select></label>
    <small>Food includes meal groceries, items under Groceries and purchases marked Food. Ticks are shared.</small>
    <label class="check"><input type="checkbox" name="meals-${key}" ${options.meals?'checked':''}> View and edit planned meals</label>
    <small>When meal planning is on, guests can change meals and their ingredients.</small>
  </div>`;
}

function guestSettings(values,key) {
  return {shopping:values.get('shopping-'+key),meals:values.has('meals-'+key)};
}

function inviteTripField() {
  const trips = data.trips.filter(t=>t.organiser===cloud.user() && !t.sample);
  if (!trips.length) return '';
  return `<div class="invite-access"><label>Invite as a guest on<select name="guestTrip">
    <option value="">Family only · no trips</option>
    ${trips.map(t=>`<option value="${escapeHtml(t.id)}">${escapeHtml(t.name)} · ${escapeHtml(datesLabel(t))}</option>`).join('')}
  </select></label>${guestFields('invite')}</div>`;
}

function guestPackingChoice(trip) {
  return `<section class="card guest-intro"><h2>Who are you packing for?</h2>
    <p>Your packing, to-dos and personal shopping are private. Use the pencil to change this later.</p>
    <div class="direction"><button data-baby="no" aria-pressed="${trip.withBaby===false}">Just me</button>
    <button data-baby="yes" aria-pressed="${trip.withBaby===true}">With a baby</button></div></section>`;
}

function sharedShopping(trip) {
  if (!trip.guestAccess || trip.guestAccess.shopping==='none') return '';
  const rows = trip.sharedShopping || [];
  const row = x => `<li class="item ${x.bought?'checked':''}"><label>
    <input type="checkbox" data-shared-buy="${escapeHtml(x.id)}" ${x.bought?'checked':''}>
    <span class="item-name">${x.quantity>1?escapeHtml(x.quantity)+' × ':''}${escapeHtml(x.name)}</span></label></li>`;
  return `<section class="card"><h2>Shared ${trip.guestAccess.shopping==='food'?'food ':''}shopping</h2>
    <small>Ticking an item marks it bought for everyone.</small>
    ${rows.length?`<ul class="items">${rows.filter(x=>!x.bought).map(row).join('')}</ul>`:'<p>No shared items yet.</p>'}
    ${completedList('shared:'+trip.id,'Bought',rows.filter(x=>x.bought).map(row),'shopping-bought')}</section>`;
}
