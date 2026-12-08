const storagePath = 'little-luggage-builds/Little-Luggage.apk';
const publicOrigin = 'https://nwzjnghywwotikmbtcma.supabase.co';

Deno.serve(async (request) => {
  const headers = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' };
  const supplied = new URL(request.url).searchParams.get('ticket') ?? '';
  const [expiry, ticket] = (Deno.env.get('LL_APK_DOWNLOAD_TICKET') ?? '').split(':');
  if (request.method !== 'GET' || !/^[a-f0-9]{64}$/.test(supplied)
      || supplied !== ticket || !(Date.now() < Number(expiry))) {
    return new Response('This download link is unavailable or has expired.', { status: 404, headers });
  }
  try {
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const response = await fetch(Deno.env.get('SUPABASE_URL') + '/storage/v1/object/sign/' + storagePath, {
      method: 'POST',
      headers: { apikey: serviceKey, Authorization: 'Bearer ' + serviceKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ expiresIn: 120 }),
    });
    if (!response.ok) throw new Error('Signing failed.');
    const { signedURL } = await response.json();
    const link = new URL('/storage/v1' + signedURL, publicOrigin);
    if (link.origin !== publicOrigin || link.pathname !== '/storage/v1/object/sign/' + storagePath || !link.searchParams.get('token')) {
      throw new Error('Invalid storage response.');
    }
    link.searchParams.set('download', 'Little-Luggage.apk');
    return new Response(null, { status: 302, headers: { ...headers, Location: link.href } });
  } catch {
    return new Response('The APK download is temporarily unavailable.', { status: 503, headers });
  }
});
