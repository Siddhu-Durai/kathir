// Kathir price relay - runs on Cloudflare Workers (free plan, no card).
// wrangler.toml pins it to the data centre nearest Mumbai, so the government price API
// sees an Indian address. GitHub Actions calls this relay once a day.
//
// Secrets (set by the deploy workflow, never in the code):
//   PROXY_TOKEN       shared password between GitHub and this relay
//   DATA_GOV_API_KEY  your data.gov.in key (added here, so GitHub never needs it)
//
// Paths:  /probe   shows where this relay runs and whether data.gov.in answers
//         /resource/<dataset-id>?filters[State]=...   passes the request on

const UPSTREAM = "https://api.data.gov.in";
const TRACE = "https://www.cloudflare.com/cdn-cgi/trace";

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj, null, 2), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function sameText(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

async function timed(url, init, ms) {
  const t0 = Date.now();
  try {
    const r = await fetch(url, { ...init, signal: AbortSignal.timeout(ms) });
    return { r, ms: Date.now() - t0 };
  } catch (e) {
    return { err: String(e && e.message ? e.message : e), ms: Date.now() - t0 };
  }
}

async function probe(env) {
  const out = { has_data_gov_key: Boolean(env.DATA_GOV_API_KEY) };

  const tr = await timed(TRACE, {}, 8000);
  if (tr.r) {
    const t = Object.fromEntries((await tr.r.text()).split("\n").filter(Boolean).map((l) => l.split("=")));
    // colo = Cloudflare city code (BOM Mumbai, MAA Chennai, DEL Delhi, HYD Hyderabad ...)
    out.relay = { colo: t.colo, country_seen_by_websites: t.loc };
  } else {
    out.relay = { error: tr.err };
  }

  const q = new URLSearchParams({
    "api-key": env.DATA_GOV_API_KEY || "test",
    format: "json",
    limit: "1",
    "filters[State]": "Tamil Nadu",
  });
  const up = await timed(UPSTREAM + "/resource/9ef84268-d588-465a-a308-a864a43d0070?" + q, {
    headers: { "user-agent": "kathir-relay/1.0", accept: "application/json" },
  }, 20000);
  if (up.r) {
    const body = (await up.r.text()).slice(0, 400);
    out.data_gov_in = { reachable: true, http_status: up.r.status, ms: up.ms, answer_starts_with: body };
  } else {
    out.data_gov_in = { reachable: false, ms: up.ms, error: up.err };
  }
  out.how_to_read =
    "reachable:true means the government site answered (even an 'invalid key' message is good news). " +
    "reachable:false with a timeout means it is still blocking this address.";
  return json(out);
}

export default {
  async fetch(request, env) {
    if (request.method !== "GET") return json({ error: "GET only" }, 405);
    const url = new URL(request.url);

    const given = request.headers.get("x-kathir-key") || url.searchParams.get("k") || "";
    if (!env.PROXY_TOKEN || !sameText(given, env.PROXY_TOKEN)) return json({ error: "forbidden" }, 403);

    if (url.pathname === "/probe") return probe(env);

    const m = url.pathname.match(/^\/resource\/([0-9a-fA-F-]{36})$/);
    if (!m) return json({ error: "not found" }, 404);
    if (!env.DATA_GOV_API_KEY) return json({ error: "DATA_GOV_API_KEY secret is not set" }, 500);

    const q = new URLSearchParams(url.search);
    q.delete("k");
    q.set("api-key", env.DATA_GOV_API_KEY);
    q.set("format", "json");
    const lim = parseInt(q.get("limit") || "100", 10);
    q.set("limit", String(Math.min(Math.max(lim || 100, 1), 1000)));

    const up = await timed(UPSTREAM + "/resource/" + m[1] + "?" + q, {
      headers: { "user-agent": "kathir-relay/1.0", accept: "application/json" },
    }, 25000);
    if (!up.r) return json({ error: "data.gov.in did not answer", detail: up.err, ms: up.ms }, 504);

    return new Response(up.r.body, {
      status: up.r.status,
      headers: { "content-type": up.r.headers.get("content-type") || "application/json", "cache-control": "no-store" },
    });
  },
};
