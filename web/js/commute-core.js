// Door-to-Door Commute & Route Cost Analyzer - calculation core (pure ES module, no DOM).
// Used by the web app and by the Node test suite.

export const MODES = [
  { id: "drive", label: "Drive", color: "var(--s1)" },
  { id: "transit", label: "Transit / Rail", color: "var(--s2)" },
  { id: "bike", label: "Bike / E-Bike", color: "var(--s3)" },
  { id: "rideshare", label: "Rideshare", color: "var(--s4)" },
  { id: "walktransit", label: "Walk + Transit", color: "var(--s5)" },
];
export const MODE_IDS = MODES.map((m) => m.id);
export const FREE_MODES = ["drive", "transit", "bike"];
export const MODE_LABEL = Object.fromEntries(MODES.map((m) => [m.id, m.label]));

// Segment classes drive the stacked timeline colors and the reliability model.
export const SEGMENTS = {
  walk: { label: "Walk access / egress", color: "#8d99a8" },
  wait: { label: "Wait / pickup", color: "#d9a441" },
  ride: { label: "In vehicle", color: "#4c8dff" },
  transfer: { label: "Transfer", color: "#b48cff" },
  park: { label: "Parking search & walk", color: "#e5685c" },
  prep: { label: "Prep / secure", color: "#3fb27f" },
};

// Coefficient of variation (std dev / mean) per segment class. Independent segments
// combine in quadrature; the P90 uses the normal 90th-percentile z-score.
export const SEGMENT_CV = { walk: 0.10, wait: 0.45, ride: 0.16, transfer: 0.35, park: 0.50, prep: 0.15 };
export const Z90 = 1.2815515655446004;

export const DEFAULT_PROFILE = {
  name: "Home to Downtown office",
  distanceMi: 11.5,
  daysPerWeek: 5,
  weeksPerYear: 48,
  valueOfTime: 28,
  travelers: 1,
  drive: {
    avgSpeedMph: 27, congestion: 1.15, accessWalkMin: 2, parkingSearchMin: 6, parkingWalkMin: 3,
    parkingDaily: 14, tollsOneWay: 0, costBasis: "fuel", vehicle: "gas",
    mpg: 27, fuelPrice: 3.45, miPerKwh: 3.5, kwhPrice: 0.17, irsRate: 0.70,
    maintenancePerMile: 0.10, fixedMonthly: 0,
  },
  transit: {
    avgSpeedMph: 22, accessWalkMin: 7, egressWalkMin: 5, headwayMin: 10, transfers: 1, transferWaitMin: 5,
    fareOneWay: 3.25, passMonthly: 110, usePass: false,
  },
  bike: {
    type: "ebike", speedMph: 14, prepMin: 3, secureMin: 2, costPerMile: 0.06, fixedMonthly: 0,
  },
  rideshare: {
    avgSpeedMph: 24, pickupWaitMin: 5, walkMin: 1, baseFare: 2.5, perMile: 1.35, perMinute: 0.32,
    bookingFee: 2.75, surge: 1.1, tipPct: 15,
  },
  walktransit: {
    avgSpeedMph: 20, accessWalkMin: 14, egressWalkMin: 9, headwayMin: 12, transfers: 0, transferWaitMin: 5,
    fareOneWay: 2.5, passMonthly: 90, usePass: false,
  },
};

export const SAMPLE_PROFILES = [
  DEFAULT_PROFILE,
  {
    name: "Suburb to tech campus", distanceMi: 18.2, daysPerWeek: 4, weeksPerYear: 47, valueOfTime: 42, travelers: 1,
    drive: { avgSpeedMph: 34, congestion: 1.3, accessWalkMin: 1, parkingSearchMin: 3, parkingWalkMin: 4, parkingDaily: 0, tollsOneWay: 2.5, costBasis: "irs", vehicle: "gas", mpg: 31, fuelPrice: 3.6, miPerKwh: 3.6, kwhPrice: 0.16, irsRate: 0.70, maintenancePerMile: 0.09, fixedMonthly: 0 },
    transit: { avgSpeedMph: 30, accessWalkMin: 9, egressWalkMin: 12, headwayMin: 20, transfers: 1, transferWaitMin: 8, fareOneWay: 6.5, passMonthly: 190, usePass: true },
    bike: { type: "ebike", speedMph: 16, prepMin: 4, secureMin: 3, costPerMile: 0.05, fixedMonthly: 0 },
    rideshare: { avgSpeedMph: 32, pickupWaitMin: 6, walkMin: 1, baseFare: 3, perMile: 1.5, perMinute: 0.35, bookingFee: 3, surge: 1.25, tipPct: 18 },
    walktransit: { avgSpeedMph: 28, accessWalkMin: 18, egressWalkMin: 15, headwayMin: 20, transfers: 1, transferWaitMin: 8, fareOneWay: 6.5, passMonthly: 190, usePass: true },
  },
  {
    name: "City apartment to hospital", distanceMi: 4.6, daysPerWeek: 5, weeksPerYear: 49, valueOfTime: 24, travelers: 1,
    drive: { avgSpeedMph: 16, congestion: 1.25, accessWalkMin: 4, parkingSearchMin: 9, parkingWalkMin: 4, parkingDaily: 22, tollsOneWay: 0, costBasis: "fuel", vehicle: "ev", mpg: 28, fuelPrice: 3.5, miPerKwh: 3.4, kwhPrice: 0.19, irsRate: 0.70, maintenancePerMile: 0.06, fixedMonthly: 0 },
    transit: { avgSpeedMph: 14, accessWalkMin: 5, egressWalkMin: 4, headwayMin: 7, transfers: 1, transferWaitMin: 4, fareOneWay: 2.9, passMonthly: 100, usePass: true },
    bike: { type: "bike", speedMph: 11, prepMin: 2, secureMin: 2, costPerMile: 0.04, fixedMonthly: 0 },
    rideshare: { avgSpeedMph: 15, pickupWaitMin: 4, walkMin: 1, baseFare: 2.5, perMile: 1.6, perMinute: 0.4, bookingFee: 2.75, surge: 1.0, tipPct: 15 },
    walktransit: { avgSpeedMph: 13, accessWalkMin: 9, egressWalkMin: 6, headwayMin: 7, transfers: 0, transferWaitMin: 4, fareOneWay: 2.9, passMonthly: 100, usePass: true },
  },
];

const num = (v, fallback, lo = 0, hi = Infinity) => {
  const n = typeof v === "string" && v.trim() === "" ? NaN : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(hi, Math.max(lo, n));
};
const pick = (v, allowed, fallback) => (allowed.includes(v) ? v : fallback);

/** Merge arbitrary (possibly partial or corrupt) input over the defaults with clamping. */
export function normalizeProfile(input) {
  const d = DEFAULT_PROFILE;
  const s = input && typeof input === "object" ? input : {};
  const g = (k) => (s[k] && typeof s[k] === "object" ? s[k] : {});
  const dr = g("drive"), tr = g("transit"), bk = g("bike"), rs = g("rideshare"), wt = g("walktransit");
  const transitBlock = (src, def) => ({
    avgSpeedMph: num(src.avgSpeedMph, def.avgSpeedMph, 2, 120),
    accessWalkMin: num(src.accessWalkMin, def.accessWalkMin, 0, 120),
    egressWalkMin: num(src.egressWalkMin, def.egressWalkMin, 0, 120),
    headwayMin: num(src.headwayMin, def.headwayMin, 1, 180),
    transfers: Math.round(num(src.transfers, def.transfers, 0, 6)),
    transferWaitMin: num(src.transferWaitMin, def.transferWaitMin, 0, 90),
    fareOneWay: num(src.fareOneWay, def.fareOneWay, 0, 200),
    passMonthly: num(src.passMonthly, def.passMonthly, 0, 2000),
    usePass: src.usePass === true || src.usePass === "true",
  });
  return {
    name: typeof s.name === "string" && s.name.trim() ? s.name.trim().slice(0, 60) : d.name,
    distanceMi: num(s.distanceMi, d.distanceMi, 0.1, 500),
    daysPerWeek: num(s.daysPerWeek, d.daysPerWeek, 1, 7),
    weeksPerYear: num(s.weeksPerYear, d.weeksPerYear, 1, 52),
    valueOfTime: num(s.valueOfTime, d.valueOfTime, 0, 1000),
    travelers: Math.round(num(s.travelers, d.travelers, 1, 6)),
    drive: {
      avgSpeedMph: num(dr.avgSpeedMph, d.drive.avgSpeedMph, 3, 90),
      congestion: num(dr.congestion, d.drive.congestion, 1, 3),
      accessWalkMin: num(dr.accessWalkMin, d.drive.accessWalkMin, 0, 60),
      parkingSearchMin: num(dr.parkingSearchMin, d.drive.parkingSearchMin, 0, 90),
      parkingWalkMin: num(dr.parkingWalkMin, d.drive.parkingWalkMin, 0, 60),
      parkingDaily: num(dr.parkingDaily, d.drive.parkingDaily, 0, 200),
      tollsOneWay: num(dr.tollsOneWay, d.drive.tollsOneWay, 0, 100),
      costBasis: pick(dr.costBasis, ["fuel", "irs"], d.drive.costBasis),
      vehicle: pick(dr.vehicle, ["gas", "ev"], d.drive.vehicle),
      mpg: num(dr.mpg, d.drive.mpg, 5, 150),
      fuelPrice: num(dr.fuelPrice, d.drive.fuelPrice, 0, 20),
      miPerKwh: num(dr.miPerKwh, d.drive.miPerKwh, 0.5, 10),
      kwhPrice: num(dr.kwhPrice, d.drive.kwhPrice, 0, 5),
      irsRate: num(dr.irsRate, d.drive.irsRate, 0, 5),
      maintenancePerMile: num(dr.maintenancePerMile, d.drive.maintenancePerMile, 0, 5),
      fixedMonthly: num(dr.fixedMonthly, d.drive.fixedMonthly, 0, 5000),
    },
    transit: transitBlock(tr, d.transit),
    bike: {
      type: pick(bk.type, ["bike", "ebike"], d.bike.type),
      speedMph: num(bk.speedMph, d.bike.speedMph, 3, 35),
      prepMin: num(bk.prepMin, d.bike.prepMin, 0, 60),
      secureMin: num(bk.secureMin, d.bike.secureMin, 0, 60),
      costPerMile: num(bk.costPerMile, d.bike.costPerMile, 0, 5),
      fixedMonthly: num(bk.fixedMonthly, d.bike.fixedMonthly, 0, 2000),
    },
    rideshare: {
      avgSpeedMph: num(rs.avgSpeedMph, d.rideshare.avgSpeedMph, 3, 90),
      pickupWaitMin: num(rs.pickupWaitMin, d.rideshare.pickupWaitMin, 0, 60),
      walkMin: num(rs.walkMin, d.rideshare.walkMin, 0, 30),
      baseFare: num(rs.baseFare, d.rideshare.baseFare, 0, 50),
      perMile: num(rs.perMile, d.rideshare.perMile, 0, 20),
      perMinute: num(rs.perMinute, d.rideshare.perMinute, 0, 10),
      bookingFee: num(rs.bookingFee, d.rideshare.bookingFee, 0, 30),
      surge: num(rs.surge, d.rideshare.surge, 1, 5),
      tipPct: num(rs.tipPct, d.rideshare.tipPct, 0, 100),
    },
    walktransit: transitBlock(wt, d.walktransit),
  };
}

const seg = (cls, label, min) => ({ cls, label, min: Math.max(0, min) });

function driveSegments(p) {
  const d = p.drive;
  return [
    seg("walk", "Walk to vehicle", d.accessWalkMin),
    seg("ride", "Drive", (p.distanceMi / d.avgSpeedMph) * 60 * d.congestion),
    seg("park", "Parking search", d.parkingSearchMin),
    seg("park", "Walk from parking", d.parkingWalkMin),
  ];
}
function transitSegments(p, t, rideLabel) {
  const out = [seg("walk", "Walk to stop", t.accessWalkMin), seg("wait", "Wait for service", t.headwayMin / 2)];
  out.push(seg("ride", rideLabel, (p.distanceMi / t.avgSpeedMph) * 60));
  if (t.transfers > 0) out.push(seg("transfer", t.transfers + " transfer" + (t.transfers > 1 ? "s" : ""), t.transfers * t.transferWaitMin));
  out.push(seg("walk", "Walk to destination", t.egressWalkMin));
  return out;
}
function bikeSegments(p) {
  const b = p.bike;
  return [
    seg("prep", "Prep", b.prepMin),
    seg("ride", b.type === "ebike" ? "E-bike ride" : "Bike ride", (p.distanceMi / b.speedMph) * 60),
    seg("prep", "Secure bike", b.secureMin),
  ];
}
function rideshareSegments(p) {
  const r = p.rideshare;
  return [
    seg("wait", "Pickup wait", r.pickupWaitMin),
    seg("ride", "Ride", (p.distanceMi / r.avgSpeedMph) * 60),
    seg("walk", "Walk from drop-off", r.walkMin),
  ];
}

export function segmentsFor(mode, profile) {
  const p = normalizeProfile(profile);
  switch (mode) {
    case "drive": return driveSegments(p);
    case "transit": return transitSegments(p, p.transit, "Transit ride");
    case "bike": return bikeSegments(p);
    case "rideshare": return rideshareSegments(p);
    case "walktransit": return transitSegments(p, p.walktransit, "Transit ride");
    default: throw new Error("Unknown mode: " + mode);
  }
}

/** Reliability: P50 is the sum of segment means; sigma combines segment std devs in quadrature. */
export function reliability(segments) {
  const p50 = segments.reduce((a, s) => a + s.min, 0);
  const variance = segments.reduce((a, s) => a + Math.pow((SEGMENT_CV[s.cls] ?? 0.15) * s.min, 2), 0);
  const sigma = Math.sqrt(variance);
  return { p50, sigma, p90: p50 + Z90 * sigma, buffer: Z90 * sigma };
}

export function commuteDays(p) { return p.daysPerWeek * p.weeksPerYear; }

/** Cost breakdown for one commute day (round trip) in dollars, by category. */
export function dailyCost(mode, profile) {
  const p = normalizeProfile(profile);
  const days = commuteDays(p);
  const monthsPerDay = 12 / days;
  const rt = p.distanceMi * 2;
  const out = { vehicle: 0, parking: 0, tolls: 0, fare: 0, fixed: 0 };
  if (mode === "drive") {
    const d = p.drive;
    if (d.costBasis === "irs") out.vehicle = rt * d.irsRate;
    else if (d.vehicle === "ev") out.vehicle = (rt / d.miPerKwh) * d.kwhPrice + rt * d.maintenancePerMile;
    else out.vehicle = (rt / d.mpg) * d.fuelPrice + rt * d.maintenancePerMile;
    out.parking = d.parkingDaily;
    out.tolls = d.tollsOneWay * 2;
    out.fixed = d.fixedMonthly * monthsPerDay;
  } else if (mode === "transit" || mode === "walktransit") {
    const t = p[mode];
    if (t.usePass) out.fixed = t.passMonthly * monthsPerDay;
    else out.fare = t.fareOneWay * 2;
  } else if (mode === "bike") {
    out.vehicle = rt * p.bike.costPerMile;
    out.fixed = p.bike.fixedMonthly * monthsPerDay;
  } else if (mode === "rideshare") {
    const r = p.rideshare;
    const rideMin = (p.distanceMi / r.avgSpeedMph) * 60;
    const fare = (r.baseFare + r.bookingFee + r.perMile * p.distanceMi + r.perMinute * rideMin) * r.surge;
    out.fare = fare * (1 + r.tipPct / 100) * 2 / p.travelers;
  }
  out.total = out.vehicle + out.parking + out.tolls + out.fare + out.fixed;
  return out;
}

/** Full analysis of every mode for a profile. */
export function analyze(profile, modes = MODE_IDS) {
  const p = normalizeProfile(profile);
  const days = commuteDays(p);
  const rows = modes.map((mode) => {
    const segments = segmentsFor(mode, p);
    const rel = reliability(segments);
    const cost = dailyCost(mode, p);
    const annualDays = days;
    const annualHoursP50 = (rel.p50 * 2 * annualDays) / 60;
    const annualHoursP90 = (rel.p90 * 2 * annualDays) / 60;
    const annualCost = cost.total * annualDays;
    const annualTimeValue = annualHoursP50 * p.valueOfTime;
    return {
      mode, label: MODE_LABEL[mode], segments, ...rel,
      dailyCost: cost.total, costBreakdown: cost,
      oneWayCost: cost.total / 2,
      annualDays, annualHoursP50, annualHoursP90, annualCost, annualTimeValue,
      annualGeneralized: annualCost + annualTimeValue,
      costPerMile: cost.total / (p.distanceMi * 2),
    };
  });
  const fastest = rows.reduce((a, b) => (b.p50 < a.p50 ? b : a), rows[0]);
  const cheapest = rows.reduce((a, b) => (b.annualCost < a.annualCost ? b : a), rows[0]);
  const bestGeneralized = rows.reduce((a, b) => (b.annualGeneralized < a.annualGeneralized ? b : a), rows[0]);
  const mostReliable = rows.reduce((a, b) => (b.p90 < a.p90 ? b : a), rows[0]);
  return { profile: p, days, rows, fastest: fastest.mode, cheapest: cheapest.mode, bestGeneralized: bestGeneralized.mode, mostReliable: mostReliable.mode };
}

/** Generalized one-way cost of a mode at a given one-way distance (for the distance sweep). */
export function sweepDistance(profile, modes = MODE_IDS, from = 1, to = 30, step = 1) {
  const p = normalizeProfile(profile);
  const points = [];
  for (let d = from; d <= to + 1e-9; d += step) {
    const a = analyze({ ...p, distanceMi: d }, modes);
    points.push({ distanceMi: d, rows: a.rows.map((r) => ({ mode: r.mode, p50: r.p50, p90: r.p90, dailyCost: r.dailyCost, generalizedOneWay: r.p50 / 60 * p.valueOfTime + r.dailyCost / 2 })) });
  }
  return points;
}

export const fmtMin = (m) => {
  const t = Math.round(m);
  if (t < 60) return t + " min";
  return Math.floor(t / 60) + " h " + String(t % 60).padStart(2, "0") + " min";
};
export const fmtMoney = (n, digits = 2) => (n < 0 ? "-$" : "$") + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const fmtMoney0 = (n) => fmtMoney(Math.round(n), 0);

const csvCell = (v) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };

export function exportCsv(result) {
  const head = ["mode", "p50_one_way_min", "p90_one_way_min", "buffer_min", "sigma_min", "daily_cost_usd", "cost_per_mile_usd", "annual_hours_p50", "annual_cost_usd", "annual_time_value_usd", "annual_generalized_usd"];
  const lines = [head.join(",")];
  for (const r of result.rows) {
    lines.push([r.label, r.p50.toFixed(1), r.p90.toFixed(1), r.buffer.toFixed(1), r.sigma.toFixed(1), r.dailyCost.toFixed(2), r.costPerMile.toFixed(3), r.annualHoursP50.toFixed(1), r.annualCost.toFixed(2), r.annualTimeValue.toFixed(2), r.annualGeneralized.toFixed(2)].map(csvCell).join(","));
  }
  lines.push("");
  lines.push(["mode", "segment", "class", "minutes"].join(","));
  for (const r of result.rows) for (const s of r.segments) lines.push([r.label, s.label, s.cls, s.min.toFixed(1)].map(csvCell).join(","));
  return lines.join("\n") + "\n";
}

export function exportJson(result) {
  const p = result.profile;
  return JSON.stringify({
    application: "Door-to-Door Commute & Route Cost Analyzer",
    profile: p,
    commuteDaysPerYear: result.days,
    summary: { fastest: result.fastest, cheapest: result.cheapest, mostReliableP90: result.mostReliable, lowestGeneralizedCost: result.bestGeneralized },
    modes: result.rows.map((r) => ({
      mode: r.mode, label: r.label,
      oneWay: { p50Min: +r.p50.toFixed(2), p90Min: +r.p90.toFixed(2), sigmaMin: +r.sigma.toFixed(2), segments: r.segments.map((s) => ({ label: s.label, class: s.cls, minutes: +s.min.toFixed(2) })) },
      dailyCostUsd: +r.dailyCost.toFixed(2), costBreakdownDaily: Object.fromEntries(Object.entries(r.costBreakdown).map(([k, v]) => [k, +v.toFixed(2)])),
      annual: { hoursP50: +r.annualHoursP50.toFixed(1), hoursP90: +r.annualHoursP90.toFixed(1), costUsd: +r.annualCost.toFixed(2), timeValueUsd: +r.annualTimeValue.toFixed(2), generalizedUsd: +r.annualGeneralized.toFixed(2) },
    })),
  }, null, 2) + "\n";
}

export function exportMarkdown(result) {
  const p = result.profile;
  const lines = [
    "# Commute analysis: " + p.name, "",
    "One-way distance " + p.distanceMi + " mi · " + p.daysPerWeek + " days/week · " + p.weeksPerYear + " weeks/year (" + result.days + " commute days) · value of time " + fmtMoney(p.valueOfTime) + "/h", "",
    "| Mode | P50 one-way | P90 one-way | Daily cost | Annual hours | Annual cost | Annual time value | Generalized annual |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
  ];
  for (const r of result.rows) lines.push("| " + r.label + " | " + fmtMin(r.p50) + " | " + fmtMin(r.p90) + " | " + fmtMoney(r.dailyCost) + " | " + r.annualHoursP50.toFixed(0) + " h | " + fmtMoney0(r.annualCost) + " | " + fmtMoney0(r.annualTimeValue) + " | " + fmtMoney0(r.annualGeneralized) + " |");
  lines.push("", "Fastest (P50): " + MODE_LABEL[result.fastest] + " · Most reliable (P90): " + MODE_LABEL[result.mostReliable] + " · Lowest cash cost: " + MODE_LABEL[result.cheapest] + " · Lowest generalized cost: " + MODE_LABEL[result.bestGeneralized], "");
  return lines.join("\n");
}
