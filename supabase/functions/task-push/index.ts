import webpush from "npm:web-push@3.6.7";

const supabase = Deno.env.get("SUPABASE_URL")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const origin = "https://sarahannkuhn97-hub.github.io";
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
let vapid: Promise<{ publicKey: string; privateKey: string }> | undefined;

async function rpc(name: string, body: object) {
  const response = await fetch(supabase + "/rest/v1/rpc/" + name, {
    method: "POST",
    headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error("Push database request failed");
  return response.status === 204 ? null : await response.json();
}

function keys() {
  vapid ??= (async () => await rpc("ll_push_key", {}) ??
    await rpc("ll_push_key", { candidate: webpush.generateVAPIDKeys() }))()
    .catch(error => {
      vapid = undefined;
      throw error;
    });
  return vapid;
}

function trustedEndpoint(value: string) {
  const url = new URL(value);
  const host = url.hostname;
  return url.protocol === "https:" && !url.port && !url.username && !url.password &&
    (host === "fcm.googleapis.com" || host === "updates.push.services.mozilla.com" ||
      host === "push.apple.com" || host.endsWith(".push.apple.com"));
}

Deno.serve(async request => {
  try {
    if (request.method === "GET") {
      const { publicKey } = await keys();
      return Response.json({ publicKey }, {
        headers: { "Access-Control-Allow-Origin": origin, "Cache-Control": "no-store" },
      });
    }
    if (request.method !== "POST") return new Response(null, { status: 405 });
    const body = await request.text();
    if (body.length > 256) return new Response(null, { status: 400 });
    const { job, ticket } = JSON.parse(body) ?? {};
    if (typeof job !== "string" || typeof ticket !== "string" || !uuid.test(job) || !uuid.test(ticket)) {
      return new Response(null, { status: 400 });
    }
    const claim = { job, delivery_ticket: ticket };
    const device = await rpc("ll_claim_push", claim);
    if (!device) return new Response(null, { status: 204 });
    if (device.skip) {
      await rpc("ll_finish_push", { ...claim, expired: false });
      return new Response(null, { status: 204 });
    }
    if (!trustedEndpoint(device.endpoint)) {
      await rpc("ll_finish_push", { ...claim, expired: true });
      return new Response(null, { status: 204 });
    }
    const vapidDetails = { subject: origin + "/little-luggage/app/", ...await keys() };
    const message = webpush.generateRequestDetails({
      endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth },
    }, JSON.stringify({ task: device.task }), {
      vapidDetails, contentEncoding: "aes128gcm", TTL: 86400, urgency: "high",
      topic: device.task.replaceAll("-", ""),
    });
    const delivery = await fetch(message.endpoint, {
      method: "POST", headers: message.headers, body: new Uint8Array(message.body),
      redirect: "error", signal: AbortSignal.timeout(10000),
    });
    await delivery.body?.cancel();
    if (delivery.status === 429 || delivery.status >= 500) {
      console.warn("Push provider temporarily unavailable", delivery.status);
      return new Response(null, { status: 503 });
    }
    if (!delivery.ok) console.warn("Push provider rejected delivery", delivery.status);
    await rpc("ll_finish_push", { ...claim, expired: [404, 410].includes(delivery.status) });
    return new Response(null, { status: 204 });
  } catch {
    console.error("Little Luggage push request failed");
    return new Response(null, { status: 500 });
  }
});
