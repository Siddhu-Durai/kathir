import worker from "../cloudflare/worker.js";
import assert from "node:assert/strict";

const env = { PROXY_TOKEN: "pw", DATA_GOV_API_KEY: "REALKEY" };
const calls = [];
globalThis.fetch = async (url, init) => {
  calls.push(String(url));
  if (String(url).includes("cdn-cgi/trace")) return new Response("colo=BOM\nloc=IN\nip=1.2.3.4\n");
  return new Response(JSON.stringify({ total: 1, records: [{ Market: "x" }] }), { status: 200, headers: { "content-type": "application/json" } });
};
const get = (path, headers = {}) => worker.fetch(new Request("https://r.example" + path, { headers }), env);

let r = await get("/resource/9ef84268-d588-465a-a308-a864a43d0070?limit=500");
assert.equal(r.status, 403, "no password -> forbidden");
r = await get("/resource/9ef84268-d588-465a-a308-a864a43d0070?limit=500", { "x-kathir-key": "bad" });
assert.equal(r.status, 403);
r = await get("/etc/passwd", { "x-kathir-key": "pw" });
assert.equal(r.status, 404, "only /resource/<id> allowed");
r = await worker.fetch(new Request("https://r.example/probe?k=pw", { method: "POST" }), env);
assert.equal(r.status, 405);

calls.length = 0;
r = await get("/resource/9ef84268-d588-465a-a308-a864a43d0070?limit=99999&filters%5BState%5D=Tamil%20Nadu&api-key=EVIL", { "x-kathir-key": "pw" });
assert.equal(r.status, 200);
const up = new URL(calls[0]);
assert.equal(up.host, "api.data.gov.in");
assert.equal(up.searchParams.get("api-key"), "REALKEY", "client key replaced by the secret");
assert.equal(up.searchParams.get("limit"), "1000", "limit capped");
assert.equal(up.searchParams.get("filters[State]"), "Tamil Nadu");
assert.ok(!up.searchParams.has("k"));
assert.equal((await r.json()).total, 1);

r = await get("/probe?k=pw");
const p = await r.json();
assert.equal(p.relay.colo, "BOM");
assert.equal(p.data_gov_in.reachable, true);
assert.ok(!JSON.stringify(p).includes("REALKEY"), "key never printed");

// upstream blocked -> clear 504
globalThis.fetch = async () => { throw new Error("The operation timed out"); };
r = await get("/resource/9ef84268-d588-465a-a308-a864a43d0070", { "x-kathir-key": "pw" });
assert.equal(r.status, 504);
r = await get("/probe?k=pw");
assert.equal((await r.json()).data_gov_in.reachable, false);
console.log("worker tests passed");
