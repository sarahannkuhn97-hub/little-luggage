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
        user: { id: result.user.id }, expires_at: Math.floor(Date.now() / 1000) + result.expires_in });
    }
    return !!session;
  }

  function token() {
    if (!session) throw new Error('Sign in to access shared trips.');
    if (session.expires_at > Date.now() / 1000 + 45) return session.access_token;
    refreshing ??= request('/auth/v1/token?grant_type=refresh_token', {
      method: 'POST', body: { refresh_token: session.refresh_token },
    }).then(result => {
      acceptSession(result);
      return session.access_token;
    }).catch(error => {
      if (error.status === 400 || error.status === 401) storeSession(null);
      throw error;
    }).finally(() => { refreshing = null; });
    return refreshing;
  }

  const auth = (path, body) => request('/auth/v1/' + path, { method: 'POST', body });
  const api = async (path, options) => request(path, { ...options, token: await token() });
  const rpc = (name, body) => api('/rest/v1/rpc/' + name, { method: 'POST', body });
  const tripsPath = '/rest/v1/ll_trips';
  const downloadName = 'Little-Luggage.apk';
  return {
    user: () => session?.user?.id,
    landing,
    async signup(phone, password) {
      const result = await auth('signup', { phone, password, channel: 'sms' });
      if (result?.access_token) throw new Error('Phone confirmation must be enabled by the project administrator.');
    },
    async login(phone, password) {
      acceptSession(await auth('token?grant_type=password', { phone, password }));
    },
    async verify(phone, code) {
      acceptSession(await auth('verify', { type: 'sms', phone, token: code }));
    },
    resend: phone => auth('resend', { type: 'sms', phone }),
    async logout() {
      try { if (session) await api('/auth/v1/logout?scope=local', { method: 'POST' }); }
      finally { storeSession(null); }
    },
    membership: async () => (await api('/rest/v1/ll_members?select=family_id,role&limit=1'))[0] ?? null,
    create: () => rpc('ll_create_family', {}),
    invite: phone => rpc('ll_invite', { invite_phone: phone }),
    join: code => rpc('ll_join', { invite_code: code }),
    trips: family => api(`${tripsPath}?family_id=eq.${family}&select=id,revision,content`),
    async write(family, trip, revision) {
      const method = revision === undefined ? 'POST' : 'PATCH';
      const filter = `?id=eq.${encodeURIComponent(trip.id)}&family_id=eq.${family}&revision=eq.${revision}`;
      const body = { content: trip, revision: (revision ?? 0) + 1 };
      if (method === 'POST') Object.assign(body, { id: trip.id, family_id: family });
      const rows = await api(tripsPath + (method === 'PATCH' ? filter : ''), {
        method, body, headers: { Prefer: 'return=representation' },
      });
      return rows[0] ?? null;
    },
    async download(family) {
      const path = `little-luggage-builds/${family}/${downloadName}`;
      const { signedURL } = await api('/storage/v1/object/sign/' + path, {
        method: 'POST', body: { expiresIn: 120 },
      });
      const link = new URL('/storage/v1' + signedURL, origin);
      if (link.origin !== origin || link.pathname !== '/storage/v1/object/sign/' + path) {
        throw new Error('Could not verify the APK download link.');
      }
      link.searchParams.set('download', downloadName);
      return link.href;
    },
  };
})();

function internationalPhone(raw) {
  const phone = raw.trim().replace(/[\s().-]/g, '');
  const e164 = /^0[1-9]\d{8}$/.test(phone) ? '+27' + phone.slice(1) : phone.replace(/^00/, '+');
  if (!/^\+[1-9]\d{7,14}$/.test(e164)) throw new Error('Enter a South African mobile number or include your country code, for example +27.');
  return e164;
}

function mergeTrip(base, local, remote) {
  if (!base || !remote) return local;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const changes = (old, edited, latest) => {
    const merged = { ...latest };
    for (const key of Object.keys(edited)) {
      if (!same(old?.[key], edited[key])) merged[key] = edited[key];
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
  merged.returnExcluded = [...new Set([...(remote.returnExcluded ?? []), ...(local.returnExcluded ?? [])])];
  if (local.returning || remote.returning) {
    merged.returning = items(base.returning ?? [], local.returning ?? [], remote.returning ?? []);
  }
  return merged;
}
