// Core calculation tests for the Door-to-Door Commute & Route Cost Analyzer.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as C from "../web/js/commute-core.js";

test("default profile analyzes all five modes with consistent segments", () => {
  const r = C.analyze(C.DEFAULT_PROFILE);
  assert.deepEqual(r.rows.map((x) => x.mode), C.MODE_IDS);
  for (const row of r.rows) {
    const sum = row.segments.reduce((a, s) => a + s.min, 0);
    assert.ok(Math.abs(sum - row.p50) < 1e-9, row.mode + " segments sum to P50");
    assert.ok(row.p90 > row.p50, row.mode + " P90 exceeds P50");
    assert.ok(row.dailyCost >= 0);
  }
  assert.equal(r.days, 240);
});

test("drive time includes congestion, parking search and walking", () => {
  const p = C.normalizeProfile(C.DEFAULT_PROFILE);
  const segs = C.segmentsFor("drive", p);
  const drive = segs.find((s) => s.label === "Drive");
  assert.ok(Math.abs(drive.min - (p.distanceMi / p.drive.avgSpeedMph) * 60 * p.drive.congestion) < 1e-9);
  assert.equal(segs.find((s) => s.label === "Parking search").min, p.drive.parkingSearchMin);
  const noCong = C.segmentsFor("drive", { ...p, drive: { ...p.drive, congestion: 1 } }).find((s) => s.label === "Drive");
  assert.ok(noCong.min < drive.min);
});

test("transit wait equals half the headway and transfers add waiting", () => {
  const p = C.normalizeProfile({ ...C.DEFAULT_PROFILE, transit: { ...C.DEFAULT_PROFILE.transit, headwayMin: 12, transfers: 2, transferWaitMin: 4 } });
  const segs = C.segmentsFor("transit", p);
  assert.equal(segs.find((s) => s.cls === "wait").min, 6);
  assert.equal(segs.find((s) => s.cls === "transfer").min, 8);
});

test("reliability combines segment variance in quadrature", () => {
  const rel = C.reliability([{ cls: "ride", min: 10 }, { cls: "ride", min: 10 }]);
  const sigma1 = C.SEGMENT_CV.ride * 10;
  assert.ok(Math.abs(rel.sigma - Math.SQRT2 * sigma1) < 1e-9);
  assert.ok(Math.abs(rel.p90 - (20 + C.Z90 * rel.sigma)) < 1e-9);
});

test("driving cost basis switches between fuel, EV and IRS mileage", () => {
  const base = C.normalizeProfile(C.DEFAULT_PROFILE);
  const rt = base.distanceMi * 2;
  const gas = C.dailyCost("drive", base);
  assert.ok(Math.abs(gas.vehicle - ((rt / base.drive.mpg) * base.drive.fuelPrice + rt * base.drive.maintenancePerMile)) < 1e-9);
  const ev = C.dailyCost("drive", { ...base, drive: { ...base.drive, vehicle: "ev" } });
  assert.ok(Math.abs(ev.vehicle - ((rt / base.drive.miPerKwh) * base.drive.kwhPrice + rt * base.drive.maintenancePerMile)) < 1e-9);
  const irs = C.dailyCost("drive", { ...base, drive: { ...base.drive, costBasis: "irs" } });
  assert.ok(Math.abs(irs.vehicle - rt * base.drive.irsRate) < 1e-9);
  assert.equal(gas.parking, base.drive.parkingDaily);
});

test("monthly passes are spread across commute days and rideshare splits by riders", () => {
  const p = C.normalizeProfile({ ...C.DEFAULT_PROFILE, transit: { ...C.DEFAULT_PROFILE.transit, usePass: true, passMonthly: 120 } });
  const t = C.dailyCost("transit", p);
  assert.equal(t.fare, 0);
  assert.ok(Math.abs(t.fixed - (120 * 12) / 240) < 1e-9);
  const one = C.dailyCost("rideshare", { ...C.DEFAULT_PROFILE, travelers: 1 }).fare;
  const two = C.dailyCost("rideshare", { ...C.DEFAULT_PROFILE, travelers: 2 }).fare;
  assert.ok(Math.abs(one / 2 - two) < 1e-9);
});

test("normalization clamps invalid input to safe ranges", () => {
  const p = C.normalizeProfile({ distanceMi: -5, daysPerWeek: 99, valueOfTime: "abc", drive: { congestion: 0.2 } });
  assert.equal(p.distanceMi, 0.1);
  assert.equal(p.daysPerWeek, 7);
  assert.equal(p.valueOfTime, C.DEFAULT_PROFILE.valueOfTime);
  assert.equal(p.drive.congestion, 1);
});

test("exports produce CSV, JSON and Markdown with every analyzed mode", () => {
  const r = C.analyze(C.DEFAULT_PROFILE);
  const csv = C.exportCsv(r);
  assert.match(csv.split("\n")[0], /^mode,p50_one_way_min,p90_one_way_min/);
  for (const row of r.rows) assert.ok(csv.includes(row.label));
  const json = JSON.parse(C.exportJson(r));
  assert.equal(json.modes.length, 5);
  assert.ok(json.modes[0].oneWay.p90Min >= json.modes[0].oneWay.p50Min);
  const md = C.exportMarkdown(r);
  assert.match(md, /\| Mode \| P50 one-way \| P90 one-way/);
  assert.equal(md.split("\n").filter((l) => l.startsWith("| ") && !l.startsWith("| Mode") && !l.startsWith("| ---")).length, 5);
});

test("distance sweep is monotonic in distance for driving time", () => {
  const pts = C.sweepDistance(C.DEFAULT_PROFILE, C.MODE_IDS, 1, 10, 1);
  assert.equal(pts.length, 10);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1].rows.find((r) => r.mode === "drive").p50;
    const b = pts[i].rows.find((r) => r.mode === "drive").p50;
    assert.ok(b > a);
  }
});
