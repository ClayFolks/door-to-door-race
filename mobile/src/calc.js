// Door-to-Door Race shared calculation engine: true door-to-door time, cost, CO2,
// winner selection, and the fly-vs-drive break-even distance curve.
// Shared by the web PWA (web/js), the REST API (api/server.js), tests, and the Expo app (mobile/src).

export const MODE_LABELS = { fly: "Fly", drive: "Drive", train: "Train" };
export const MODE_COLORS = { fly: "#2563eb", drive: "#0d9488", train: "#d97706" };

export function defaultSettings(modes) {
  return Object.assign({}, modes.defaults);
}

export function normalizeSettings(input, modes) {
  const src = input || {};
  const d = modes.defaults;
  const num = (v, fallback, min, max) => {
    const n = Number(v);
    if (v === undefined || v === null || v === "" || !Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  };
  const bool = (v, fallback) => {
    if (v === undefined || v === null || v === "") return fallback;
    if (typeof v === "boolean") return v;
    const s = String(v).toLowerCase();
    if (["1", "true", "yes", "on"].includes(s)) return true;
    if (["0", "false", "no", "off"].includes(s)) return false;
    return fallback;
  };
  return {
    travelers: Math.round(num(src.travelers, d.travelers, 1, 6)),
    precheck: bool(src.precheck, d.precheck),
    checkedBags: bool(src.checkedBags, d.checkedBags),
    vehicle: src.vehicle === "ev" ? "ev" : src.vehicle === "gas" ? "gas" : d.vehicle,
    mpg: num(src.mpg, d.mpg, 10, 60),
    gasPrice: num(src.gasPrice, d.gasPrice, 1, 10),
    evMilesPerKwh: num(src.evMilesPerKwh, d.evMilesPerKwh, 1.5, 6),
    electricityPrice: num(src.electricityPrice, d.electricityPrice, 0.05, 0.8),
    parkingDays: Math.round(num(src.parkingDays, d.parkingDays, 0, 14)),
    traffic: modes.trafficLevels[src.traffic] ? src.traffic : d.traffic,
  };
}

export function haversineMiles(a, b) {
  const R = 3958.8;
  const toRad = (x) => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export function findRoute(routes, fromId, toId) {
  return (
    (routes || []).find(
      (r) => (r.from === fromId && r.to === toId) || (r.from === toId && r.to === fromId)
    ) || null
  );
}

export function tripDistances(origin, dest, routes, modes) {
  const straight = haversineMiles(origin, dest);
  const route = findRoute(routes, origin.id, dest.id);
  const roadMiles = route && route.roadMiles ? route.roadMiles : straight * modes.drive.roadFactor;
  return {
    straightMiles: straight,
    airMiles: straight,
    roadMiles,
    railMiles: straight * modes.train.railFactor,
    route,
  };
}

export function trainAvailability(origin, dest, route) {
  if (!origin.railNetwork || !dest.railNetwork) {
    return { available: false, reason: "No intercity passenger rail station serves one of these cities." };
  }
  if (origin.railNetwork !== dest.railNetwork) {
    return { available: false, reason: "These cities are not linked by a practical direct passenger rail corridor." };
  }
  return { available: true, name: (route && route.trainName) || null };
}

const round1 = (n) => Math.round(n * 10) / 10;
const money = (n) => Math.round(n * 100) / 100;

function seg(key, label, minutes, kind) {
  return { key, label, minutes: round1(minutes), kind };
}

/** Fly one-way door-to-door. origin/dest may be null for generic curve distances. */
export function flyTrip(dist, settings, modes, origin, dest) {
  const f = modes.fly;
  const t = modes.trafficLevels[settings.traffic];
  const oDrive = origin ? origin.airportDriveMin : 22;
  const dDrive = dest ? dest.airportDriveMin : 22;
  const parkingRate = origin ? origin.airportParkingPerDay : 26;
  const segs = [
    seg("toAirport", "Drive to airport", oDrive * t.accessMultiplier, "access"),
    settings.parkingDays > 0
      ? seg("park", "Park & shuttle", f.parkAndShuttleMin, "wait")
      : seg("dropoff", "Drop-off", f.dropOffMin, "wait"),
    settings.checkedBags
      ? seg("bagDrop", "Bag drop", f.bagDropMin, "wait")
      : seg("checkIn", "Check-in", f.checkInNoBagsMin, "wait"),
    seg("security", settings.precheck ? "Security (PreCheck)" : "TSA security",
      settings.precheck ? f.securityPrecheckMin : f.securityStandardMin, "wait"),
    seg("boarding", "Gate & boarding", f.boardingMin + t.bufferMin, "wait"),
    seg("flight", "Flight", f.taxiAndClimbMin + (dist.airMiles / f.cruiseMph) * 60, "move"),
    seg("deplane", "Deplane", f.deplaneMin, "wait"),
    settings.checkedBags
      ? seg("bags", "Baggage claim", f.baggageClaimMin, "wait")
      : seg("exit", "Exit terminal", f.carryOnExitMin, "wait"),
    seg("fromAirport", "Airport to destination", dDrive * t.accessMultiplier, "access"),
  ];
  const minutes = segs.reduce((s, x) => s + x.minutes, 0);

  const fareEach = dist.route && dist.route.airfare
    ? dist.route.airfare
    : Math.min(f.fareCap, Math.max(f.fareFloor, f.fareBase + f.farePerMile * dist.airMiles));
  const n = settings.travelers;
  const costs = [{ label: "Airfare", amount: money(fareEach * n) }];
  if (settings.checkedBags) costs.push({ label: "Checked bags", amount: money(f.checkedBagFee * n) });
  if (settings.parkingDays > 0) {
    costs.push({ label: "Airport parking (" + settings.parkingDays + " d)", amount: money(settings.parkingDays * parkingRate) });
  } else {
    costs.push({ label: "Rideshare to airport", amount: money(origin ? origin.rideshareToDowntown * 1.1 : 70) });
  }
  costs.push({ label: "Rideshare from airport", amount: money(dest ? dest.rideshareToDowntown * 1.1 : 70) });
  const cost = costs.reduce((s, c) => s + c.amount, 0);
  return {
    mode: "fly",
    available: true,
    segments: segs,
    minutes: round1(minutes),
    cost: money(cost),
    costPerPerson: money(cost / n),
    costs,
    co2Kg: round1(f.co2KgPerPassengerMile * dist.airMiles * n),
  };
}

export function driveTrip(dist, settings, modes) {
  const d = modes.drive;
  const t = modes.trafficLevels[settings.traffic];
  const driveMin = (dist.roadMiles / d.avgMph) * 60 * t.driveMultiplier;
  const stops = Math.max(0, Math.floor(driveMin / d.restEveryMin));
  const segs = [
    seg("prep", "Load car & depart", d.prepMin, "access"),
    seg("drive", "Road trip", driveMin, "move"),
  ];
  if (stops > 0) segs.push(seg("rest", stops + " rest stop" + (stops > 1 ? "s" : ""), stops * d.restStopMin, "wait"));
  segs.push(seg("arrive", "Arrive & park", d.arriveParkMin, "access"));
  const minutes = segs.reduce((s, x) => s + x.minutes, 0);

  const vehicles = Math.max(1, Math.ceil(settings.travelers / d.seatsPerVehicle));
  const costs = [];
  let co2;
  if (settings.vehicle === "ev") {
    const kwh = (dist.roadMiles / settings.evMilesPerKwh) * vehicles;
    costs.push({ label: "Charging (" + Math.round(kwh) + " kWh)", amount: money(kwh * settings.electricityPrice) });
    co2 = d.evCo2KgPerMile * dist.roadMiles * vehicles;
  } else {
    const gal = (dist.roadMiles / settings.mpg) * vehicles;
    costs.push({ label: "Gas (" + gal.toFixed(1) + " gal)", amount: money(gal * settings.gasPrice) });
    co2 = (gal * d.gasKgCo2PerGallon);
  }
  costs.push({ label: "Tolls & wear", amount: money(dist.roadMiles * d.wearPerMile * vehicles) });
  const cost = costs.reduce((s, c) => s + c.amount, 0);
  return {
    mode: "drive",
    available: true,
    vehicles,
    segments: segs,
    minutes: round1(minutes),
    cost: money(cost),
    costPerPerson: money(cost / settings.travelers),
    costs,
    co2Kg: round1(co2),
  };
}

export function trainTrip(dist, settings, modes, origin, dest) {
  const tr = modes.train;
  const t = modes.trafficLevels[settings.traffic];
  const avail = origin && dest ? trainAvailability(origin, dest, dist.route) : { available: true };
  if (!avail.available) {
    return { mode: "train", available: false, reason: avail.reason, segments: [], minutes: null, cost: null, costPerPerson: null, costs: [], co2Kg: null };
  }
  const network = origin && dest ? tr.networks[origin.railNetwork] : null;
  const mph = network ? network.avgMph : tr.avgMph;
  const oMin = origin ? origin.stationDriveMin : 8;
  const dMin = dest ? dest.stationDriveMin : 8;
  const segs = [
    seg("toStation", "To station", oMin * t.accessMultiplier + tr.toStationExtraMin, "access"),
    seg("platform", "Arrive early & board", tr.arriveEarlyMin, "wait"),
    seg("ride", "Train ride", (dist.railMiles / mph) * 60, "move"),
    seg("exit", "Exit station", tr.exitStationMin, "wait"),
    seg("fromStation", "Station to destination", dMin * t.accessMultiplier, "access"),
  ];
  const minutes = segs.reduce((s, x) => s + x.minutes, 0);
  const fareEach = dist.route && dist.route.trainFare
    ? dist.route.trainFare
    : Math.min(tr.fareCap, Math.max(tr.fareFloor, tr.fareBase + tr.farePerMile * dist.railMiles));
  const n = settings.travelers;
  const localEach = 6;
  const costs = [
    { label: "Train fare", amount: money(fareEach * n) },
    { label: "Local transit / rideshare", amount: money(localEach * n) },
  ];
  const cost = costs.reduce((s, c) => s + c.amount, 0);
  return {
    mode: "train",
    available: true,
    name: avail.name || (network ? network.name : "Intercity rail"),
    segments: segs,
    minutes: round1(minutes),
    cost: money(cost),
    costPerPerson: money(cost / n),
    costs,
    co2Kg: round1(tr.co2KgPerPassengerMile * dist.railMiles * n),
  };
}

export function formatDuration(mins) {
  if (mins === null || mins === undefined || !Number.isFinite(mins)) return "—";
  const m = Math.round(mins);
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return r + " min";
  return h + "h " + String(r).padStart(2, "0") + "m";
}

export function formatMoney(n) {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return "$" + Math.round(n).toLocaleString("en-US");
}

function winnerSummary(results, travelers) {
  const avail = results.filter((r) => r.available);
  const byTime = avail.slice().sort((a, b) => a.minutes - b.minutes || a.cost - b.cost);
  const fastest = byTime[0];
  const runnerUp = byTime[1] || null;
  const cheapest = avail.slice().sort((a, b) => a.cost - b.cost || a.minutes - b.minutes)[0];
  const people = travelers + " traveler" + (travelers > 1 ? "s" : "");
  let headline;
  let detail = "";
  if (!runnerUp) {
    headline = MODE_LABELS[fastest.mode] + " is the only option";
  } else {
    const dt = Math.round(runnerUp.minutes - fastest.minutes);
    const dc = Math.round(runnerUp.cost - fastest.cost);
    const vs = MODE_LABELS[runnerUp.mode].toLowerCase();
    if (dt <= 1) {
      headline = MODE_LABELS[fastest.mode] + " and " + vs + " are basically tied on time";
    } else if (dc > 0) {
      headline = MODE_LABELS[fastest.mode] === "Drive"
        ? "Driving saves " + dt + " min & " + formatMoney(dc) + " vs " + vs + " for " + people
        : MODE_LABELS[fastest.mode] + " saves " + dt + " min & " + formatMoney(dc) + " vs " + vs + " for " + people;
    } else if (dc < 0) {
      headline = MODE_LABELS[fastest.mode] + " is " + dt + " min faster than " + vs + ", but costs " + formatMoney(-dc) + " more for " + people;
    } else {
      headline = MODE_LABELS[fastest.mode] + " saves " + dt + " min vs " + vs + " for " + people;
    }
    detail = "Fastest: " + MODE_LABELS[fastest.mode] + " (" + formatDuration(fastest.minutes) + "). Cheapest: " +
      MODE_LABELS[cheapest.mode] + " (" + formatMoney(cheapest.cost) + " total).";
  }
  return { fastest: fastest.mode, cheapest: cheapest.mode, runnerUp: runnerUp ? runnerUp.mode : null, headline, detail };
}

export function race(origin, dest, settingsInput, data) {
  const modes = data.modes;
  const settings = normalizeSettings(settingsInput, modes);
  const dist = tripDistances(origin, dest, data.routes, modes);
  const results = [
    flyTrip(dist, settings, modes, origin, dest),
    driveTrip(dist, settings, modes),
    trainTrip(dist, settings, modes, origin, dest),
  ];
  return {
    origin: { id: origin.id, name: origin.name, state: origin.state, airport: origin.airport },
    destination: { id: dest.id, name: dest.name, state: dest.state, airport: dest.airport },
    distances: {
      straightMiles: Math.round(dist.straightMiles),
      roadMiles: Math.round(dist.roadMiles),
      railMiles: Math.round(dist.railMiles),
      curated: Boolean(dist.route),
    },
    settings,
    results,
    winner: winnerSummary(results, settings.travelers),
  };
}

/** Generic corridor model for the curve: same friction settings, distance varies. */
function genericTimes(roadMiles, settings, modes, origin, dest) {
  const straight = roadMiles / modes.drive.roadFactor;
  const dist = { straightMiles: straight, airMiles: straight, roadMiles, railMiles: straight * modes.train.railFactor, route: null };
  const trainOk = origin && dest ? trainAvailability(origin, dest, null).available : true;
  return {
    fly: flyTrip(dist, settings, modes, origin, dest).minutes,
    drive: driveTrip(dist, settings, modes).minutes,
    train: trainOk ? trainTrip(dist, settings, modes, origin, dest).minutes : null,
    flyCost: flyTrip(dist, settings, modes, origin, dest).cost,
    driveCost: driveTrip(dist, settings, modes).cost,
  };
}

function crossing(points, key) {
  // First road-mile distance where fly time drops to or below the other mode's time.
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (p[key] === null) return null;
    const diff = p.fly - p[key];
    if (diff <= 0) {
      if (i === 0) return p.miles;
      const prev = points[i - 1];
      const prevDiff = prev.fly - prev[key];
      const frac = prevDiff === diff ? 0 : prevDiff / (prevDiff - diff);
      return Math.round(prev.miles + frac * (p.miles - prev.miles));
    }
  }
  return null;
}

export function breakevenCurve(settingsInput, data, origin, dest) {
  const modes = data.modes;
  const settings = normalizeSettings(settingsInput, modes);
  const c = modes.curve;
  const points = [];
  for (let m = c.minMiles; m <= c.maxMiles; m += c.stepMiles) {
    points.push(Object.assign({ miles: m }, genericTimes(m, settings, modes, origin || null, dest || null)));
  }
  const flyVsDrive = crossing(points, "drive");
  const flyVsTrain = crossing(points, "train");
  let costBreakEven = null;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1].flyCost - points[i - 1].driveCost;
    const cur = points[i].flyCost - points[i].driveCost;
    if (prev > 0 && cur <= 0) {
      costBreakEven = Math.round(points[i - 1].miles + (prev / (prev - cur)) * c.stepMiles);
      break;
    }
  }
  let current = null;
  if (origin && dest) {
    const dist = tripDistances(origin, dest, data.routes, modes);
    current = { roadMiles: Math.round(dist.roadMiles), label: origin.name + " to " + dest.name };
  }
  return {
    settings,
    points,
    breakEvenMiles: flyVsDrive,
    flyVsTrainMiles: flyVsTrain,
    costBreakEvenMiles: costBreakEven,
    trainShown: points[0].train !== null,
    current,
  };
}

export const LEG_MODE_COLORS = {
  walk: "#10b981",
  bike: "#06b6d4",
  transit: "#8b5cf6",
  drive: "#f59e0b",
  flight: "#2563eb",
};

export function summarizeCustomLegs(legs) {
  const valid = (Array.isArray(legs) ? legs : []).map((l) => ({
    mode: LEG_MODE_COLORS[l.mode] ? l.mode : "transit",
    label: String(l.label || l.mode || "Leg").slice(0, 40),
    minutes: Math.max(0, Math.round(Number(l.minutes) || 0)),
    cost: Math.max(0, Number(l.cost) || 0),
    color: LEG_MODE_COLORS[l.mode] || "#64748b",
  }));
  const totalMinutes = valid.reduce((a, l) => a + l.minutes, 0);
  const totalCost = Math.round(valid.reduce((a, l) => a + l.cost, 0) * 100) / 100;
  return { legs: valid, totalMinutes, totalCost };
}
