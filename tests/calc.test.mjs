import { summarizeCustomLegs } from "../web/js/calc.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as calc from "../web/js/calc.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rd = (n) => JSON.parse(readFileSync(path.join(root, "data", n + ".json"), "utf8"));
const data = { cities: rd("cities"), routes: rd("routes"), presets: rd("presets"), modes: rd("modes") };
const by = (id) => data.cities.find((c) => c.id === id);
const sum = (res) => Math.round(res.segments.reduce((s, x) => s + x.minutes, 0) * 10) / 10;

test("haversine distance DC to NYC is about 204 miles", () => {
  const d = calc.haversineMiles(by("washington-dc"), by("new-york"));
  assert.ok(d > 195 && d < 212, "got " + d);
});

test("curated routes supply road miles in both directions", () => {
  const a = calc.tripDistances(by("washington-dc"), by("new-york"), data.routes, data.modes);
  const b = calc.tripDistances(by("new-york"), by("washington-dc"), data.routes, data.modes);
  assert.equal(a.roadMiles, 226);
  assert.equal(b.roadMiles, 226);
  const c = calc.tripDistances(by("denver"), by("phoenix"), data.routes, data.modes);
  assert.equal(c.route, null);
  assert.ok(c.roadMiles > c.straightMiles, "estimated road miles exceed straight-line");
});

test("normalizeSettings clamps travelers to 1-6 and validates enums", () => {
  const s = calc.normalizeSettings({ travelers: 12, traffic: "storm", vehicle: "diesel", mpg: "abc", precheck: "true", parkingDays: -3 }, data.modes);
  assert.equal(s.travelers, 6);
  assert.equal(s.traffic, "typical");
  assert.equal(s.vehicle, "gas");
  assert.equal(s.mpg, data.modes.defaults.mpg);
  assert.equal(s.precheck, true);
  assert.equal(s.parkingDays, 0);
  assert.equal(calc.normalizeSettings({ travelers: 0 }, data.modes).travelers, 1);
});

test("door-to-door minutes equal the sum of timeline segments", () => {
  const r = calc.race(by("boston"), by("new-york"), {}, data);
  for (const res of r.results.filter((x) => x.available)) {
    assert.ok(Math.abs(sum(res) - res.minutes) < 0.2, res.mode);
    assert.ok(res.minutes > 0);
  }
});

test("fly timeline includes airport drive, security, boarding, flight, and transfer", () => {
  const fly = calc.race(by("washington-dc"), by("new-york"), {}, data).results[0];
  const keys = fly.segments.map((s) => s.key);
  for (const k of ["toAirport", "security", "boarding", "flight", "fromAirport"]) assert.ok(keys.includes(k), k);
  assert.equal(keys[0], "toAirport");
  assert.equal(keys[keys.length - 1], "fromAirport");
});

test("TSA PreCheck and carry-on reduce fly time; checked bags add cost", () => {
  const base = calc.race(by("chicago"), by("detroit"), {}, data).results[0];
  const pre = calc.race(by("chicago"), by("detroit"), { precheck: true }, data).results[0];
  const bags = calc.race(by("chicago"), by("detroit"), { checkedBags: true }, data).results[0];
  assert.ok(pre.minutes < base.minutes);
  assert.ok(bags.minutes > base.minutes);
  assert.equal(Math.round(bags.cost - base.cost), data.modes.fly.checkedBagFee * 2);
});

test("more travelers raise per-person flight cost totals but not driving fuel much", () => {
  const one = calc.race(by("los-angeles"), by("san-francisco"), { travelers: 1 }, data);
  const four = calc.race(by("los-angeles"), by("san-francisco"), { travelers: 4 }, data);
  assert.ok(four.results[0].cost > one.results[0].cost * 2);
  assert.equal(four.results[1].cost, one.results[1].cost);
  assert.ok(Math.abs(four.results[0].costPerPerson * 4 - four.results[0].cost) < 0.05);
});

test("EV driving has lower fuel cost and CO2 than a gas car", () => {
  const gas = calc.race(by("washington-dc"), by("atlanta"), { vehicle: "gas" }, data).results[1];
  const ev = calc.race(by("washington-dc"), by("atlanta"), { vehicle: "ev" }, data).results[1];
  assert.ok(ev.cost < gas.cost);
  assert.ok(ev.co2Kg < gas.co2Kg);
});

test("heavy traffic makes every mode slower", () => {
  const typ = calc.race(by("seattle"), by("portland"), { traffic: "typical" }, data);
  const heavy = calc.race(by("seattle"), by("portland"), { traffic: "heavy" }, data);
  typ.results.forEach((res, i) => {
    if (res.available) assert.ok(heavy.results[i].minutes > res.minutes, res.mode);
  });
});

test("long drives add rest stops", () => {
  const short = calc.race(by("los-angeles"), by("san-diego"), {}, data).results[1];
  const long = calc.race(by("washington-dc"), by("atlanta"), {}, data).results[1];
  assert.ok(!short.segments.some((s) => s.key === "rest"));
  assert.ok(long.segments.some((s) => s.key === "rest"));
});

test("train is unavailable where no practical rail corridor exists", () => {
  const tx = calc.race(by("austin"), by("dallas"), {}, data).results[2];
  assert.equal(tx.available, false);
  assert.equal(tx.minutes, null);
  const nec = calc.race(by("washington-dc"), by("new-york"), {}, data).results[2];
  assert.equal(nec.available, true);
  assert.match(nec.name, /Acela/);
  const cross = calc.race(by("washington-dc"), by("chicago"), {}, data).results[2];
  assert.equal(cross.available, false);
});

test("winner summary names the fastest mode and produces a readable headline", () => {
  const r = calc.race(by("austin"), by("dallas"), {}, data);
  const avail = r.results.filter((x) => x.available);
  const fastest = avail.slice().sort((a, b) => a.minutes - b.minutes)[0];
  assert.equal(r.winner.fastest, fastest.mode);
  assert.ok(r.winner.headline.length > 10);
  const atl = calc.race(by("washington-dc"), by("atlanta"), {}, data);
  assert.equal(atl.winner.fastest, "fly");
  const sea = calc.race(by("seattle"), by("portland"), {}, data);
  assert.equal(sea.winner.fastest, "drive");
  assert.match(sea.winner.headline, /Driving/);
});

test("formatters render durations and money", () => {
  assert.equal(calc.formatDuration(65), "1h 05m");
  assert.equal(calc.formatDuration(42), "42 min");
  assert.equal(calc.formatDuration(null), "—");
  assert.equal(calc.formatMoney(1234.4), "$1,234");
});

test("summarizeCustomLegs aggregates custom multi-mode legs", () => {
  const res = summarizeCustomLegs([
    { mode: "walk", label: "To station", minutes: 10, cost: 0 },
    { mode: "transit", label: "Rail", minutes: 120, cost: 45 },
    { mode: "bike", label: "Last mile", minutes: 15, cost: 3 },
  ]);
  assert.equal(res.legs.length, 3);
  assert.equal(res.totalMinutes, 145);
  assert.equal(res.totalCost, 48);
});
