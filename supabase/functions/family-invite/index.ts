import nodemailer from 'npm:nodemailer@11.4.1';

const sender = 'luggage@tellyho.co.za';
const landing = 'https://sarahannkuhn97-hub.github.io/little-luggage/app/';
const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const publicKey = Deno.env.get('SUPABASE_ANON_KEY')!;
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
  const password = Deno.env.get('LL_INVITE_SMTP_PASSWORD');
  if (!password) return reply({ message: 'Email delivery needs setup. Your link is ready to share.' }, 503);
  try {
    const { code } = await request.json();
    if (typeof code !== 'string' || !/^[0-9a-f]{64}$/.test(code)) {
      return reply({ message: 'Choose a pending invitation.' }, 400);
    }
    // Verify the user and claim a rate-limited delivery. Never take an address,
    // subject, HTML, or destination URL from the caller.
    const claim = await fetch(supabaseUrl + '/rest/v1/rpc/ll_claim_invite_email', {
      method: 'POST',
      headers: { apikey: publicKey, Authorization: authorization, 'Content-Type': 'application/json' },
      body: JSON.stringify({ invite_code: code }),
    });
    const email = await claim.json();
    if (!claim.ok) return reply({message:email?.message || 'Cannot send this invitation.'},claim.status);
    if (typeof email !== 'string' || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) {
      return reply({message:'Check the invited address.'},400);
    }
    const transport = nodemailer.createTransport({
      host:'mail.tellyho.co.za',port:465,secure:true,
      auth:{user:sender,pass:password},
      connectionTimeout:12000,greetingTimeout:10000,socketTimeout:20000,
      disableFileAccess:true,disableUrlAccess:true,
    });
    const link = landing + '#join=' + code;
    const delivery = await transport.sendMail({
      from:{name:'Little Luggage',address:sender},
      to:{name:'',address:email},
      subject:'You’re invited to join a family on Little Luggage',
      text:'Plan trips together on Little Luggage. Join your family and get the app:\n\n'+link+
        '\n\nUse the address this invitation was sent to. Sign in or create an account, confirm your email and tap Accept invite. You can install the app from My account. This invitation stays open until accepted or cancelled. If you didn’t expect it, you can ignore it.',
      html:`<div style="background:#faf6ed;padding:24px;font:16px/1.55 Arial,sans-serif;color:#233226">
        <div style="max-width:460px;margin:auto;background:white;padding:26px;border-radius:20px">
        <b style="color:#406437">Little Luggage</b>
        <h1 style="font: bold 28px Georgia,serif">You’re invited!</h1>
        <p>Join your family to plan trips together. You’ll only see trips they share with you.</p>
        <p style="margin:28px 0"><a style="background:#385936;color:white;padding:14px 18px;border-radius:22px;text-decoration:none" href="${link}">Join family &amp; get the app</a></p>
        <p>Sign in with this email address or create an account and confirm your email. Then tap <b>Accept invite</b>.</p>
        <p>To install Little Luggage, open <b>My account</b> and choose <b>Install app</b>.</p>
        <small>This invitation stays open until accepted or cancelled. If you didn’t expect it, you can ignore it.</small></div></div>`,
    });
    if (!delivery.accepted?.length) throw new Error('Delivery not accepted');
    return reply({sent:true});
  } catch {
    return reply({message:'Email delivery couldn’t be confirmed. Copy the link or retry in a minute.'},502);
  }
});
