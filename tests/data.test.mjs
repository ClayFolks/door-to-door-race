import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rd = (n) => JSON.parse(readFileSync(path.join(root, "data", n + ".json"), "utf8"));
const cities = rd("cities");
const routes = rd("routes");
const presets = rd("presets");
const modes = rd("modes");
const ids = new Set(cities.map((c) => c.id));

test("cities.json has 30+ unique North American cities with required fields", () => {
  assert.ok(cities.length >= 30, "expected 30+ cities, got " + cities.length);
  const seen = new Set();
  for (const c of cities) {
    assert.ok(!seen.has(c.id), "duplicate " + c.id);
    seen.add(c.id);
    assert.ok(["US", "CA"].includes(c.country), c.id);
    assert.ok(Number.isFinite(c.lat) && Number.isFinite(c.lon));
    assert.match(c.airport, /^[A-Z]{3}$/);
    assert.ok(c.airportDriveMin > 0 && c.airportParkingPerDay > 0 && c.rideshareToDowntown > 0);
    if (c.railNetwork) {
      assert.ok(modes.train.networks[c.railNetwork], "unknown rail network " + c.railNetwork);
      assert.ok(c.stationDriveMin > 0);
    }
  }
});

test("routes.json references valid cities and positive road miles", () => {
  assert.ok(routes.length >= 20);
  for (const r of routes) {
    assert.ok(ids.has(r.from), r.from);
    assert.ok(ids.has(r.to), r.to);
    assert.notEqual(r.from, r.to);
    assert.ok(r.roadMiles > 0);
    if (r.trainFare !== undefined) assert.ok(r.trainFare > 0);
  }
});

test("presets.json contains the eight iconic corridors", () => {
  const want = ["dc-nyc", "la-sf", "boston-nyc", "chicago-detroit", "austin-dallas", "seattle-portland", "miami-orlando", "dc-atlanta"];
  assert.deepEqual(presets.map((p) => p.id), want);
  for (const p of presets) {
    assert.ok(ids.has(p.from) && ids.has(p.to));
    assert.ok(p.label && p.note);
  }
});

test("modes.json defines defaults, traffic levels, and mode constants", () => {
  assert.deepEqual(Object.keys(modes.trafficLevels), ["light", "typical", "heavy"]);
  assert.equal(modes.defaults.travelers, 2);
  assert.ok(modes.fly.securityPrecheckMin < modes.fly.securityStandardMin);
  assert.ok(modes.curve.minMiles === 100 && modes.curve.maxMiles === 1200);
});

test("web/data and mobile/data stay synced with canonical data/ and calc engine", () => {
  for (const name of ["cities.json", "routes.json", "presets.json", "modes.json"]) {
    const canon = readFileSync(path.join(root, "data", name), "utf8");
    assert.equal(readFileSync(path.join(root, "web/data", name), "utf8"), canon, "web/data/" + name);
    assert.equal(readFileSync(path.join(root, "mobile/data", name), "utf8"), canon, "mobile/data/" + name);
  }
  assert.equal(
    readFileSync(path.join(root, "mobile/src/calc.js"), "utf8"),
    readFileSync(path.join(root, "web/js/calc.js"), "utf8"),
    "mobile/src/calc.js out of sync"
  );
});
