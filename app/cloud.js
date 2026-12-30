'use strict';

const cloud = (() => {
  const origin = 'https://nwzjnghywwotikmbtcma.supabase.co';
  const key = 'sb_publishable_MZkDfIiAj9mepp5z3fMiJQ_LoLmI_9w';
  const landing = 'https://sarahannkuhn97-hub.github.io/little-luggage/app/';
  const sessionKey = 'little-luggage-auth';
  let session;
  let refreshing;

  function storeSession(next) {
    session = next;
    if (next) localStorage.setItem(sessionKey, JSON.stringify(next));
    else localStorage.removeItem(sessionKey);
  }

  try {
    session = JSON.parse(localStorage.getItem(sessionKey));
  } catch {
    session = null;
  }

  async function request(path, { method = 'GET', body, token, headers = {} } = {}) {
    let response;
    try {
      response = await fetch(origin + path, {
        method, cache: 'no-store',
        headers: { apikey: key, ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new Error('Couldn’t reach Little Luggage. Check your connection and try again.');
    }
    const result = await response.json().catch(() => null);
    if (!response.ok) {
      const error = new Error(result?.msg || result?.message || result?.error_description || 'Little Luggage could not complete that request.');
      error.code = result?.error_code || result?.code;
      error.status = response.status;
      throw error;
    }
    return result;
  }

  function acceptSession(result) {
    if (result?.access_token && result.refresh_token && result.user?.id) {
      storeSession({ access_token: result.access_token, refresh_token: result.refresh_token,
        user: { id: result.user.id, email: result.user.email }, expires_at: Math.floor(Date.now() / 1000) + result.expires_in });
    }
    return !!session;
  }

  function token() {
    if (!session) throw new Error('Sign in to access shared trips.');
    if (session.expires_at > Date.now() / 1000 + 45) return session.access_token;
    const previous = session;
    refreshing ??= request('/auth/v1/token?grant_type=refresh_token', {
      method: 'POST', body: { refresh_token: session.refresh_token },
    }).then(result => {
      if (session === previous) acceptSession(result);
      if (!session) throw new Error('Sign in to access shared trips.');
      return session.access_token;
    }).catch(error => {
      if (session === previous && (error.status === 400 || error.status === 401)) storeSession(null);
      throw error;
    }).finally(() => { refreshing = null; });
    return refreshing;
  }

  const auth = (path, body) => request('/auth/v1/' + path, { method: 'POST', body });
  const api = async (path, options) => request(path, { ...options, token: await token() });
  const rpc = (name, body) => api('/rest/v1/rpc/' + name, { method: 'POST', body });
  const tripsPath = '/rest/v1/ll_trips';
  const tasksPath = '/rest/v1/ll_trip_tasks';

  async function readAccountEmail() {
    const account = session?.user?.id;
    const user = await api('/auth/v1/user');
    if (!account || user?.id !== account || session?.user?.id !== account) throw new Error('Sign in again to view your account.');
    if (user.email) storeSession({ ...session, user: { id: account, email: user.email } });
    return user.email;
  }

  async function callbackAccount(params) {
    const accessToken = params.get('access_token');
    if (!accessToken || !params.get('refresh_token')) throw new Error('This email link is incomplete. Request a new one.');
    const user = await request('/auth/v1/user', { token: accessToken });
    if (!user?.id || !user.email_confirmed_at) throw new Error('This email link could not be verified. Request a new one.');
    return user;
  }

  return {
    user: () => session?.user?.id,
    email: () => session?.user?.email,
    landing,
    accountEmail: readAccountEmail,
    profile: async () => (await api('/rest/v1/ll_profile_photos?select=photo&limit=1'))[0]?.photo ?? '',
    saveProfile: (user_id, photo) => api('/rest/v1/ll_profile_photos?on_conflict=user_id', {
      method:'POST', body:{user_id, photo:photo || null}, headers:{Prefer:'resolution=merge-duplicates,return=minimal'},
    }),
    async changePassword(current, password) {
      const account = session?.user?.id;
      const email = session?.user?.email ?? await readAccountEmail();
      if (!email || account !== session?.user?.id) throw new Error('Sign in again to change your password.');
      let verified;
      try {
        verified = await auth('token?grant_type=password', { email, password: current });
      } catch (error) {
        if (error.code === 'invalid_credentials') throw new Error('Your current password is incorrect.');
        throw error;
      }
      try {
        if (verified?.user?.id !== account || !verified.access_token || !verified.refresh_token || session?.user?.id !== account) {
          throw new Error('Sign in again to change your password.');
        }
        const user = await request('/auth/v1/user', {
          method: 'PUT', token: verified.access_token, body: { password, current_password: current },
        });
        if (session?.user?.id === account) acceptSession({ ...verified, user });
      } catch (error) {
        if (verified?.access_token) {
          await request('/auth/v1/logout?scope=local', { method: 'POST', token: verified.access_token }).catch(() => {});
        }
        throw error;
      }
    },
    async signup(email, password) {
      const result = await auth('signup?redirect_to=' + encodeURIComponent(landing), { email, password });
      if (result?.access_token) throw new Error('Email confirmation must be enabled by the project administrator.');
    },
    async login(email, password) {
      acceptSession(await auth('token?grant_type=password', { email, password }));
    },
    async confirmEmail(params) {
      const user = await callbackAccount(params);
      acceptSession({ user, access_token: params.get('access_token'), refresh_token: params.get('refresh_token'), expires_in: Number(params.get('expires_in')) || 3600 });
    },
    requestPasswordReset: email => auth('recover?redirect_to=' + encodeURIComponent(landing), { email }),
    async openPasswordReset(params) {
      const accessToken = params.get('access_token');
      const user = await callbackAccount(params);
      return async password => {
        await request('/auth/v1/user', { method: 'PUT', token: accessToken, body: { password } });
        if (session?.user?.id === user.id) storeSession(null);
        await request('/auth/v1/logout?scope=local', { method: 'POST', token: accessToken }).catch(() => {});
      };
    },
    resend: email => auth('resend?redirect_to=' + encodeURIComponent(landing), { type: 'signup', email }),
    async logout() {
      try { if (session) await api('/auth/v1/logout?scope=local', { method: 'POST' }); }
      finally { storeSession(null); }
    },
    membership: async () => (await api('/rest/v1/ll_members?select=family_id,role,task_access&limit=1'))[0] ?? null,
    create: () => rpc('ll_create_family', {}),
    invite: (email, name, allowTasks, guest) => rpc('ll_create_invitation', {
      invite_email:email, member_name:name, allow_tasks:allowTasks,
      trip:guest?.trip ?? null, shopping:guest?.shopping ?? null, meals:guest?.meals ?? null,
    }),
    invitations: () => rpc('ll_pending_invitations', {}),
    cancelInvitation: code => rpc('ll_cancel_invitation', {invite_code:code}),
    sendInvitation: code => api('/functions/v1/family-invite', { method:'POST',body:{code} }),
    join: code => rpc('ll_join', { invite_code: code }),
    async trips(family) {
      const [full, guests] = await Promise.all([
        api(`${tripsPath}?family_id=eq.${family}&select=id,revision,content`),
        rpc('ll_guest_trips', {}),
      ]);
      // A role change between the two reads must never merge personal and shared lists.
      return [...guests, ...full.filter(row => !guests.some(g => g.id === row.id))];
    },
    tasks: family => api(`${tasksPath}?family_id=eq.${family}&order=due_on.asc.nullslast,created_at.asc,id.asc`),
    familyPeople: () => rpc('ll_family_people', {}),
    editFamilyPerson: (id, name, allowTasks) => rpc('ll_edit_family_person', {
      person_id: id, member_name: name, allow_tasks: allowTasks,
    }),
    enablePush: (device, subscription) => rpc('ll_push_enable', {
      device, url: subscription.endpoint, public_key: subscription.keys.p256dh, secret: subscription.keys.auth,
    }),
    disablePush: device => rpc('ll_push_disable', { device }),
    async pushKey() {
      const response = await fetch(origin + '/functions/v1/task-push', { cache: 'no-store' });
      if (!response.ok) throw new Error('Couldn’t reach task notifications. Try again in a moment.');
      return (await response.json()).publicKey;
    },
    assignTasks: rows => api(tasksPath + '?on_conflict=id', {
      method: 'POST', body: rows, headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
    }),
    async setTaskComplete(id, completed) {
      const rows = await api(`${tasksPath}?id=eq.${encodeURIComponent(id)}`, {
        method: 'PATCH', body: { completed }, headers: { Prefer: 'return=representation' },
      });
      if (!rows.length) throw new Error('This task is no longer available.');
      return rows[0];
    },
    async write(family, trip, revision) {
      if (trip.guestAccess) return rpc('ll_save_guest', {trip:trip.id, expected:revision, payload:trip});
      const method = revision === undefined ? 'POST' : 'PATCH';
      const filter = `?id=eq.${encodeURIComponent(trip.id)}&family_id=eq.${family}&revision=eq.${revision}`;
      const body = { content: trip, revision: (revision ?? 0) + 1 };
      if (method === 'POST') Object.assign(body, { id: trip.id, family_id: family });
      const rows = await api(tripsPath + (method === 'PATCH' ? filter : ''), {
        method, body, headers: { Prefer: 'return=representation' },
      });
      return rows[0] ?? null;
    },
  };
})();

function accountEmail(raw) {
  const email = raw.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.');
  return email;
}

function mergeTrip(base, local, remote) {
  if (!base || !remote) return local;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const changes = (old, edited, latest) => {
    const merged = { ...latest };
    for (const key of Object.keys(edited)) {
      if (!same(old?.[key], edited[key])) merged[key] = edited[key];
    }
    // A checkmark covers only the amount this device actually displayed.
    if (edited.doneQuantity!=null && edited.quantity!==latest.quantity &&
        (edited.doneQuantity!==old?.doneQuantity || edited.bought!==old?.bought || edited.packed!==old?.packed)) {
      merged.doneQuantity=Math.min(edited.doneQuantity,latest.quantity);
      const field='mealKey' in latest && !latest.needsBuying?'packed':'bought';
      merged[field]=merged.doneQuantity>=latest.quantity;
    }
    return merged;
  };
  const items = (old = [], edited = [], latest = []) => {
    const before = new Map(old.map(item => [item.id, item]));
    const current = new Map(edited.map(item => [item.id, item]));
    const merged = latest.filter(item => !before.has(item.id) || current.has(item.id))
      .map(item => current.has(item.id) ? changes(before.get(item.id), current.get(item.id), item) : item);
    return merged.concat(edited.filter(item => !before.has(item.id) && !merged.some(other => other.id === item.id)));
  };
  const merged = changes(base, local, remote);
  merged.items = items(base.items, local.items, remote.items);
  if (local.meals || remote.meals) {
    merged.meals = items(base.meals, local.meals, remote.meals);
    if (!merged.guestAccess && !same(local.meals, remote.meals)) reconcileGroceries(merged);
  }
  if (local.shopping || remote.shopping) merged.shopping = items(base.shopping, local.shopping, remote.shopping);
  if (remote.sharedShopping) merged.sharedShopping = items(base.sharedShopping, local.sharedShopping, remote.sharedShopping);
  // Only apply deliberate roster edits. A stale phone must not re-add a removed
  // traveller while selecting someone else or promote a guest on a conflict.
  if (base.travellers && local.travellers && remote.travellers && !remote.guestAccess) {
    const full = new Set(remote.travellers);
    merged.guests = {...remote.guests};
    const role = (t,id) => t.travellers.includes(id) ? 'full' : t.guests?.[id];
    for (const id of new Set([...base.travellers,...local.travellers,...Object.keys(base.guests || {}), ...Object.keys(local.guests || {})])) {
      if (same(role(base,id),role(local,id)) || !same(role(base,id),role(remote,id))) continue;
      if (local.travellers.includes(id)) full.add(id);
      else full.delete(id);
      if (local.guests?.[id]) merged.guests[id] = local.guests[id];
      else delete merged.guests[id];
    }
    merged.travellers = [...full];
  }
  merged.returnExcluded = [...new Set([...(remote.returnExcluded ?? []), ...(local.returnExcluded ?? [])])];
  if (local.returning || remote.returning) {
    merged.returning = items(base.returning ?? [], local.returning ?? [], remote.returning ?? []);
  }
  return merged;
}
