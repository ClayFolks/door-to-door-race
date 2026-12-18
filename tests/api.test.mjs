import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createApp, loadData } from "../api/server.js";

const db = loadData();
const server = await new Promise((resolve) => {
  const s = createApp({ data: db }).listen(0, "127.0.0.1", () => resolve(s));
});
const base = "http://127.0.0.1:" + server.address().port;
after(() => server.close());

test("GET /api/health returns service summary", async () => {
  const res = await fetch(base + "/api/health");
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.service, "door-to-door-race");
  assert.equal(body.cities, db.cities.length);
});

test("GET /api/cities supports search and country filters", async () => {
  const all = await (await fetch(base + "/api/cities")).json();
  assert.equal(all.count, db.cities.length);
  const ca = await (await fetch(base + "/api/cities?country=CA")).json();
  assert.equal(ca.count, 3);
  const q = await (await fetch(base + "/api/cities?q=seattle")).json();
  assert.equal(q.count, 1);
  const one = await fetch(base + "/api/cities/boston");
  assert.equal((await one.json()).airport, "BOS");
  assert.equal((await fetch(base + "/api/cities/atlantis")).status, 404);
});

test("GET /api/presets, /api/routes, /api/modes return data", async () => {
  assert.equal((await (await fetch(base + "/api/presets")).json()).count, 8);
  assert.equal((await (await fetch(base + "/api/routes")).json()).count, db.routes.length);
  assert.ok((await (await fetch(base + "/api/modes")).json()).fly);
});

test("GET /api/race returns three mode results and a winner", async () => {
  const res = await fetch(base + "/api/race?from=washington-dc&to=new-york&travelers=2");
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual(body.results.map((r) => r.mode), ["fly", "drive", "train"]);
  assert.equal(body.distances.roadMiles, 226);
  assert.ok(body.winner.headline);
});

test("GET /api/race applies settings and validates input", async () => {
  const a = await (await fetch(base + "/api/race?from=austin&to=dallas&travelers=1")).json();
  const b = await (await fetch(base + "/api/race?from=austin&to=dallas&travelers=5&precheck=1")).json();
  assert.equal(b.settings.travelers, 5);
  assert.equal(b.settings.precheck, true);
  assert.ok(b.results[0].cost > a.results[0].cost);
  assert.equal((await fetch(base + "/api/race?from=austin&to=austin")).status, 400);
  assert.equal((await fetch(base + "/api/race?from=nowhere&to=dallas")).status, 404);
});

test("GET /api/breakeven returns curve and break-even mileage", async () => {
  const body = await (await fetch(base + "/api/breakeven?from=boston&to=new-york")).json();
  assert.equal(body.points.length, 111);
  assert.ok(body.breakEvenMiles > 0);
  assert.equal(body.current.roadMiles, 215);
  const generic = await (await fetch(base + "/api/breakeven")).json();
  assert.equal(generic.current, null);
});

test("serves the web app and returns JSON 404 for unknown API routes", async () => {
  const page = await fetch(base + "/");
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Door-to-Door Race/);
  const missing = await fetch(base + "/api/unknown");
  assert.equal(missing.status, 404);
  assert.equal((await missing.json()).error, "not_found");
});
