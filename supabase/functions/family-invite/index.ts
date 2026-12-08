const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const publicKey = Deno.env.get('SUPABASE_ANON_KEY')!;
const adminKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const origins = new Set([
  'https://sarahannkuhn97-hub.github.io',
  'https://appassets.androidplatform.net',
]);

Deno.serve(async (request) => {
  const origin = request.headers.get('origin') ?? '';
  const headers = {
    'Access-Control-Allow-Origin': origins.has(origin) ? origin : 'https://sarahannkuhn97-hub.github.io',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
  };
  const reply = (body: object, status = 200) => Response.json(body, { status, headers });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return reply({ message: 'Use POST.' }, 405);
  const authorization = request.headers.get('authorization');
  if (!authorization?.startsWith('Bearer ')) return reply({ message: 'Sign in first.' }, 401);
  try {
    const { email } = await request.json();
    if (typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return reply({ message: 'Enter a valid email address.' }, 400);
    }
    // This RPC validates the caller's JWT, confirmed email and family ownership.
    const permission = await fetch(supabaseUrl + '/rest/v1/rpc/ll_invite_email', {
      method: 'POST',
      headers: { apikey: publicKey, Authorization: authorization, 'Content-Type': 'application/json' },
      body: JSON.stringify({ invite_email: email }),
    });
    const code = await permission.json();
    if (!permission.ok || typeof code !== 'string') {
      return reply({ message: code?.message ?? 'The invite could not be created.' }, permission.status);
    }
    // Invite links can activate unconfirmed accounts. Never generate a magic
    // link for a confirmed account on behalf of a different user.
    const response = await fetch(supabaseUrl + '/auth/v1/admin/generate_link', {
      method: 'POST',
      headers: { apikey: adminKey, Authorization: 'Bearer ' + adminKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'invite', email }),
    });
    const invite = await response.json();
    if (!response.ok) {
      if (invite.error_code === 'email_exists' || invite.error_code === 'user_already_exists') return reply({ code });
      return reply({ message: 'The account invite could not be created. Try again in a moment.' }, 502);
    }
    if (typeof invite.hashed_token !== 'string') return reply({ message: 'The account invite is missing its activation code.' }, 502);
    return reply({ code, activation: invite.hashed_token });
  } catch {
    return reply({ message: 'The invite could not be created.' }, 400);
  }
});
