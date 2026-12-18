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

test("curve spans 100 to 1200 miles in 10-mile steps", () => {
  const b = calc.breakevenCurve({}, data, by("washington-dc"), by("new-york"));
  assert.equal(b.points[0].miles, 100);
  assert.equal(b.points[b.points.length - 1].miles, 1200);
  assert.equal(b.points.length, 111);
  for (let i = 1; i < b.points.length; i++) assert.equal(b.points[i].miles - b.points[i - 1].miles, 10);
});

test("driving is faster at 100 miles and flying is faster at 1200 miles", () => {
  const b = calc.breakevenCurve({}, data, null, null);
  const first = b.points[0];
  const last = b.points[b.points.length - 1];
  assert.ok(first.drive < first.fly);
  assert.ok(last.fly < last.drive);
});

test("break-even mileage sits where fly and drive times cross", () => {
  const b = calc.breakevenCurve({}, data, null, null);
  assert.ok(b.breakEvenMiles > 120 && b.breakEvenMiles < 500, "got " + b.breakEvenMiles);
  const below = b.points.filter((p) => p.miles < b.breakEvenMiles - 10);
  const above = b.points.filter((p) => p.miles > b.breakEvenMiles + 10);
  assert.ok(below.every((p) => p.drive < p.fly));
  assert.ok(above.every((p) => p.fly < p.drive));
});

test("fly time grows much more slowly with distance than drive time", () => {
  const b = calc.breakevenCurve({}, data, null, null);
  const flySlope = b.points[b.points.length - 1].fly - b.points[0].fly;
  const driveSlope = b.points[b.points.length - 1].drive - b.points[0].drive;
  assert.ok(driveSlope > flySlope * 4);
});

test("settings shift the break-even distance", () => {
  const base = calc.breakevenCurve({}, data, null, null).breakEvenMiles;
  const pre = calc.breakevenCurve({ precheck: true }, data, null, null).breakEvenMiles;
  const bags = calc.breakevenCurve({ checkedBags: true }, data, null, null).breakEvenMiles;
  assert.ok(pre < base, "PreCheck lowers airport overhead so flying wins sooner");
  assert.ok(bags > base, "checked bags add airport time so flying wins later");
});

test("curve reports the current trip distance and train availability", () => {
  const nec = calc.breakevenCurve({}, data, by("washington-dc"), by("new-york"));
  assert.equal(nec.current.roadMiles, 226);
  assert.equal(nec.trainShown, true);
  assert.ok(nec.flyVsTrainMiles > 0);
  const tx = calc.breakevenCurve({}, data, by("austin"), by("dallas"));
  assert.equal(tx.trainShown, false);
  assert.equal(tx.flyVsTrainMiles, null);
  assert.ok(tx.points.every((p) => p.train === null));
});
