import { summarizeCustomLegs } from "./calc.js";
// Door-to-Door Race web app: loads JSON data (REST API first, bundled files as fallback),
// renders the timeline race, break-even SVG curve, corridor presets, and saved trips.
// Made by Farbod Yekta.
import * as calc from "./calc.js";

const STORAGE_KEY = "door-to-door-race.savedTrips.v1";

/* ---------- Free vs Pro ----------
 * Free: door-to-door timeline race between any two cities with default settings, winner banner, 2 of 8 popular corridors.
 * Pro (license key): traveler and friction controls, cost / cost per person / CO2 comparison,
 * break-even distance curve, the other 6 corridors, and saved trips.
 */
const FREE_CORRIDOR_COUNT = 2;
const gate = window.ClayFolksGate;
let pro = null;
function isPro() { return !!(pro && pro.isUnlocked()); }
function unlock(feature) { if (pro) pro.requirePro(feature); }
const MODES = ["fly", "drive", "train"];
const GLYPH = { fly: "✈", drive: "🚗", train: "🚆" };

const state = {
  tab: "race",
  cities: [],
  routes: [],
  presets: [],
  modes: null,
  from: "washington-dc",
  to: "new-york",
  settings: null,
  saved: [],
  source: "local",
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function data() {
  return { cities: state.cities, routes: state.routes, presets: state.presets, modes: state.modes };
}
const cityById = (id) => state.cities.find((c) => c.id === id) || state.cities[0];
const cityLabel = (c) => c.name + ", " + c.state;

async function fetchJson(url) {
  const res = await fetch(url, { cache: "no-cache" });
  if (!res.ok) throw new Error("HTTP " + res.status + " for " + url);
  return res.json();
}

async function loadData() {
  try {
    const health = await fetchJson("api/health");
    if (!health || health.service !== "door-to-door-race") throw new Error("no api");
    const [cities, routes, presets, modes] = await Promise.all([
      fetchJson("api/cities"),
      fetchJson("api/routes"),
      fetchJson("api/presets"),
      fetchJson("api/modes"),
    ]);
    Object.assign(state, { cities: cities.cities, routes: routes.routes, presets: presets.presets, modes });
    state.source = "api";
    return;
  } catch (_) {
    /* GitHub Pages or offline: fall back to bundled JSON files. */
  }
  const [cities, routes, presets, modes] = await Promise.all([
    fetchJson("data/cities.json"),
    fetchJson("data/routes.json"),
    fetchJson("data/presets.json"),
    fetchJson("data/modes.json"),
  ]);
  Object.assign(state, { cities, routes, presets, modes });
  state.source = "local";
}

function loadSaved() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    state.saved = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(state.saved)) state.saved = [];
  } catch (_) {
    state.saved = [];
  }
}
function persistSaved() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.saved));
  } catch (_) {}
}

let toastTimer;
function toast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2200);
}

function setTab(tab) {
  if (!["race", "breakeven", "corridors", "saved"].includes(tab)) tab = "race";
  if (!isPro() && (tab === "breakeven" || tab === "saved")) {
    unlock(tab === "breakeven" ? "The break-even distance curve" : "Saved trips");
    tab = "race";
  }
  state.tab = tab;
  $$(".nav-tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  $$(".view").forEach((v) => v.classList.toggle("active", v.id === "view-" + tab));
  if (location.hash.replace("#", "") !== tab) history.replaceState(null, "", "#" + tab);
  if (tab === "breakeven") renderBreakeven();
  window.scrollTo({ top: 0 });
}

function populateSelects() {
  const opts = state.cities
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((c) => '<option value="' + c.id + '">' + esc(cityLabel(c)) + "</option>")
    .join("");
  $("#from-select").innerHTML = opts;
  $("#to-select").innerHTML = opts;
}

function syncControls() {
  const s = state.settings;
  $("#from-select").value = state.from;
  $("#to-select").value = state.to;
  $("#travelers-range").value = s.travelers;
  $("#travelers-readout").textContent = s.travelers;
  $("#mpg-range").value = s.mpg;
  $("#mpg-readout").textContent = s.mpg + " mpg";
  $("#gas-range").value = s.gasPrice;
  $("#gas-readout").textContent = "$" + Number(s.gasPrice).toFixed(2) + " / gal";
  $("#parking-range").value = s.parkingDays;
  $("#parking-readout").textContent = s.parkingDays === 0 ? "Drop-off" : s.parkingDays + (s.parkingDays === 1 ? " day" : " days");
  $$(".segmented").forEach((g) => {
    const key = g.dataset.control;
    g.querySelectorAll("button").forEach((b) => b.classList.toggle("active", String(s[key]) === b.dataset.value));
  });
  const ev = s.vehicle === "ev";
  $("#mpg-control").style.opacity = ev ? "0.45" : "1";
  $("#gas-control").style.opacity = ev ? "0.45" : "1";
  $("#mpg-range").disabled = ev;
  $("#gas-range").disabled = ev;
}

function currentRace() {
  return calc.race(cityById(state.from), cityById(state.to), state.settings, data());
}

function settingsSummary(s) {
  const parts = [s.travelers + " traveler" + (s.travelers > 1 ? "s" : "")];
  parts.push(s.precheck ? "PreCheck" : "standard TSA");
  parts.push(s.checkedBags ? "checked bags" : "carry-on");
  parts.push(s.vehicle === "ev" ? "EV" : s.mpg + " mpg");
  parts.push(s.parkingDays + " parking days");
  parts.push(s.traffic + " traffic");
  return parts.join(" · ");
}

function renderTripMeta(r) {
  $("#trip-meta").innerHTML =
    "<strong>" + r.distances.roadMiles + " mi</strong> by road · " + r.distances.straightMiles + " mi straight-line" +
    (r.distances.curated ? " · curated route" : "");
}

function renderRace() {
  const r = currentRace();
  renderTripMeta(r);
  const w = r.winner;
  const banner = $("#winner-banner");
  banner.className = "winner-banner " + w.fastest;
  banner.innerHTML =
    '<div class="trophy" aria-hidden="true">' + GLYPH[w.fastest] + "</div>" +
    "<div><h2>" + esc(isPro() ? w.headline : w.headline.replace(/ & \$[\d,.]+ /, " ").replace(/, but costs \$[\d,.]+ more for /, " more for ")) + "</h2><p>" + esc(r.origin.name + " → " + r.destination.name) +
    (w.detail ? " · " + esc(isPro() ? w.detail : w.detail.replace(/\s*Cheapest:.*$/, "")) : "") +
    (isPro() ? "" : ' · <span data-cf-locked="1" data-cf-feature="Cost comparison" role="button" tabindex="0" style="cursor:pointer">Cheapest ' + gate.pill + "</span>") + "</p></div>";

  const maxMin = Math.max(...r.results.filter((x) => x.available).map((x) => x.minutes));
  const scale = Math.ceil((maxMin * 1.05) / 60) * 60;
  $("#timeline-legend").innerHTML =
    '<span><i class="dot access"></i>Door ↔ terminal</span><span><i class="dot wait"></i>Waiting &amp; checks</span>' +
    MODES.map((m) => '<span><i class="dot ' + m + '"></i>' + calc.MODE_LABELS[m] + " in motion</span>").join("");

  $("#timeline").innerHTML = r.results
    .map((res) => {
      const isWin = res.available && res.mode === w.fastest;
      let track;
      if (!res.available) {
        track = '<div class="tl-na">' + esc(res.reason) + "</div>";
      } else {
        let acc = 0;
        track = res.segments
          .map((sg) => {
            const left = (acc / scale) * 100;
            const width = (sg.minutes / scale) * 100;
            acc += sg.minutes;
            const label = width > 7 ? Math.round(sg.minutes) + "m" : "";
            return (
              '<div class="tl-seg ' + sg.kind + " " + res.mode + '" style="left:' + left + "%;width:" + width + '%" title="' +
              esc(sg.label + ": " + Math.round(sg.minutes) + " min") + '">' + label + "</div>"
            );
          })
          .join("");
      }
      const sub = res.mode === "fly" ? res.available ? r.origin.airport + " → " + r.destination.airport : "" : res.mode === "train" && res.available ? esc(res.name) : res.mode === "drive" ? r.distances.roadMiles + " road mi" : "";
      return (
        '<div class="tl-row" data-mode="' + res.mode + '">' +
        '<div class="tl-mode"><div class="tl-badge ' + res.mode + '">' + GLYPH[res.mode] + '</div><div><div class="tl-name">' +
        calc.MODE_LABELS[res.mode] + (isWin ? '<span class="tl-win-tag">Fastest</span>' : "") + '</div><div class="tl-sub">' + sub + "</div></div></div>" +
        '<div class="tl-track">' + track + "</div>" +
        '<div class="tl-total"><strong>' + (res.available ? calc.formatDuration(res.minutes) : "—") + "</strong><span>" +
        (res.available ? (isPro() ? calc.formatMoney(res.cost) + " total · " + calc.formatMoney(res.costPerPerson) + "/person"
          : '<span data-cf-locked="1" data-cf-feature="Cost comparison" role="button" tabindex="0" style="cursor:pointer" title="Cost comparison is a Pro feature">Cost ' + gate.pill + "</span>") : "Not available") +
        "</span></div></div>"
      );
    })
    .join("");

  const ticks = [];
  const step = scale > 600 ? 120 : 60;
  for (let m = 0; m <= scale; m += step) {
    ticks.push('<span style="left:' + (m / scale) * 100 + '%">' + (m === 0 ? "0" : m % 60 === 0 ? m / 60 + "h" : calc.formatDuration(m)) + "</span>");
  }
  $("#timeline-axis").innerHTML = ticks.join("");

  $("#results-grid").innerHTML = r.results
    .map((res) => {
      const isWin = res.available && res.mode === w.fastest;
      if (!res.available) {
        return (
          '<article class="result-card ' + res.mode + '"><div class="result-head"><h3>' + GLYPH[res.mode] + " " + calc.MODE_LABELS[res.mode] +
          '</h3></div><p class="na-note">' + esc(res.reason) + "</p></article>"
        );
      }
      return (
        '<article class="result-card ' + res.mode + (isWin ? " is-winner" : "") + '">' +
        '<div class="result-head"><h3>' + GLYPH[res.mode] + " " + calc.MODE_LABELS[res.mode] + "</h3>" +
        (isWin ? '<span class="tl-win-tag">Fastest</span>' : isPro() && res.mode === w.cheapest ? '<span class="tl-win-tag">Cheapest</span>' : "") + "</div>" +
        '<div class="result-metrics">' +
        '<div class="metric"><span>Door-to-door</span><strong>' + calc.formatDuration(res.minutes) + "</strong></div>" +
        (isPro()
          ? '<div class="metric"><span>Total cost</span><strong>' + calc.formatMoney(res.cost) + "</strong></div>" +
            '<div class="metric"><span>Per person</span><strong>' + calc.formatMoney(res.costPerPerson) + "</strong></div>" +
            '<div class="metric"><span>CO₂ estimate</span><strong>' + Math.round(res.co2Kg) + " kg</strong></div>"
          : '<div class="metric" data-cf-locked="1" data-cf-feature="Cost, cost per person and CO₂ comparison" role="button" tabindex="0" style="cursor:pointer"><span>Cost · per person · CO₂</span><strong>' + gate.pill + "</strong></div>") +
        "</div>" +
        '<ul class="breakdown">' +
        res.segments.map((sg) => "<li><span>" + esc(sg.label) + "</span><b>" + Math.round(sg.minutes) + " min</b></li>").join("") +
        "</ul>" +
        (isPro() ? '<ul class="breakdown costs">' +
        res.costs.map((c) => "<li><span>" + esc(c.label) + "</span><b>" + calc.formatMoney(c.amount) + "</b></li>").join("") +
        "</ul>" : "") + "</article>"
      );
    })
    .join("");
}

/* ---------- Break-even SVG chart ---------- */
const CH = { w: 900, h: 440, l: 64, r: 24, t: 24, b: 52 };

function renderBreakeven() {
  const origin = cityById(state.from);
  const dest = cityById(state.to);
  const b = calc.breakevenCurve(state.settings, data(), origin, dest);
  const svg = $("#breakeven-chart");
  const pts = b.points;
  const xMin = pts[0].miles;
  const xMax = pts[pts.length - 1].miles;
  const maxT = Math.max(...pts.flatMap((p) => [p.fly, p.drive, p.train || 0]));
  const yMax = Math.ceil(maxT / 120) * 120;
  const X = (m) => CH.l + ((m - xMin) / (xMax - xMin)) * (CH.w - CH.l - CH.r);
  const Y = (t) => CH.t + (1 - t / yMax) * (CH.h - CH.t - CH.b);

  let out = "";
  for (let t = 0; t <= yMax; t += 120) {
    out += '<line class="grid" x1="' + CH.l + '" x2="' + (CH.w - CH.r) + '" y1="' + Y(t) + '" y2="' + Y(t) + '"/>';
    out += '<text x="' + (CH.l - 10) + '" y="' + (Y(t) + 4) + '" text-anchor="end">' + (t / 60) + "h</text>";
  }
  for (let m = xMin; m <= xMax; m += 100) {
    out += '<text x="' + X(m) + '" y="' + (CH.h - CH.b + 22) + '" text-anchor="middle">' + m + "</text>";
  }
  out += '<line class="axis-line" x1="' + CH.l + '" x2="' + (CH.w - CH.r) + '" y1="' + Y(0) + '" y2="' + Y(0) + '"/>';
  out += '<text x="' + ((CH.l + CH.w - CH.r) / 2) + '" y="' + (CH.h - 8) + '" text-anchor="middle" style="font-weight:600">Road distance (miles)</text>';

  const line = (key, color) => {
    const d = pts.filter((p) => p[key] !== null).map((p, i) => (i ? "L" : "M") + X(p.miles).toFixed(1) + " " + Y(p[key]).toFixed(1)).join(" ");
    return '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>';
  };
  out += line("drive", calc.MODE_COLORS.drive);
  if (b.trainShown) out += line("train", calc.MODE_COLORS.train);
  out += line("fly", calc.MODE_COLORS.fly);

  // Shade the region where flying wins on time
  if (b.breakEvenMiles !== null && b.breakEvenMiles < xMax) {
    out += '<rect x="' + X(b.breakEvenMiles) + '" y="' + CH.t + '" width="' + (X(xMax) - X(b.breakEvenMiles)) + '" height="' + (Y(0) - CH.t) + '" fill="#2563eb" opacity="0.05"/>';
  }

  if (b.current) {
    const cm = Math.min(xMax, Math.max(xMin, b.current.roadMiles));
    out += '<line x1="' + X(cm) + '" x2="' + X(cm) + '" y1="' + CH.t + '" y2="' + Y(0) + '" stroke="#64748b" stroke-width="1.5" stroke-dasharray="4 5"/>';
    out += '<text x="' + (X(cm) + 6) + '" y="' + (CH.t + 14) + '" style="fill:#334155;font-weight:600">' + esc(b.current.label) + " · " + b.current.roadMiles + " mi</text>";
  }

  if (b.breakEvenMiles !== null) {
    const be = b.breakEvenMiles;
    const near = pts.reduce((a, p) => (Math.abs(p.miles - be) < Math.abs(a.miles - be) ? p : a), pts[0]);
    const cy = Y((near.fly + near.drive) / 2);
    out += '<line x1="' + X(be) + '" x2="' + X(be) + '" y1="' + cy + '" y2="' + Y(0) + '" stroke="#0f172a" stroke-width="1.5"/>';
    out += '<circle cx="' + X(be) + '" cy="' + cy + '" r="8" fill="#fff" stroke="#0f172a" stroke-width="3"/>';
    const labelLeft = X(be) > CH.w - 220;
    out +=
      '<g transform="translate(' + (X(be) + (labelLeft ? -12 : 12)) + " " + (cy + 34) + ')">' +
      '<rect x="' + (labelLeft ? -176 : 0) + '" y="-18" width="176" height="28" rx="7" fill="#0f172a"/>' +
      '<text x="' + (labelLeft ? -88 : 88) + '" y="1" text-anchor="middle" style="fill:#fff;font-weight:700">Break-even ≈ ' + be + " mi</text></g>";
  }
  out += '<line id="hover-line" x1="0" x2="0" y1="' + CH.t + '" y2="' + Y(0) + '" stroke="#94a3b8" stroke-width="1" visibility="hidden"/>';
  svg.innerHTML = out;
  svg._scale = { X, Y, xMin, xMax, pts };

  const banner = $("#breakeven-banner");
  banner.className = "winner-banner";
  const beText = b.breakEvenMiles === null
    ? "With these settings, driving stays faster than flying across the whole 100–1,200 mile range"
    : "Flying beats driving on door-to-door time beyond about " + b.breakEvenMiles + " road miles";
  banner.innerHTML =
    '<div class="trophy" aria-hidden="true">📈</div><div><h2>' + esc(beText) + "</h2><p>" + esc(settingsSummary(state.settings)) +
    (b.current ? " · current trip: " + esc(b.current.label) + " (" + b.current.roadMiles + " mi)" : "") + "</p></div>";

  const cur = b.current ? b.current.roadMiles : null;
  $("#breakeven-stats").innerHTML =
    '<div class="stat"><span>Fly vs. drive break-even</span><strong>' + (b.breakEvenMiles === null ? "None" : "≈ " + b.breakEvenMiles + " mi") + "</strong><small>Distance where flying becomes faster door to door</small></div>" +
    '<div class="stat"><span>Fly vs. train break-even</span><strong>' + (b.flyVsTrainMiles === null ? (b.trainShown ? "None" : "No rail") : "≈ " + b.flyVsTrainMiles + " mi") + "</strong><small>" + (b.trainShown ? "Distance where flying becomes faster than rail" : "No practical rail on this corridor") + "</small></div>" +
    '<div class="stat"><span>Current trip</span><strong>' + (cur === null ? "—" : cur + " mi") + "</strong><small>" + (cur !== null && b.breakEvenMiles !== null ? (cur >= b.breakEvenMiles ? "Beyond break-even: flying is faster" : "Below break-even: driving is faster") : "Pick two cities on the Race tab") + "</small></div>" +
    '<div class="stat"><span>Long-haul check (1,200 mi)</span><strong>' + calc.formatDuration(pts[pts.length - 1].fly) + "</strong><small>Flying vs. " + calc.formatDuration(pts[pts.length - 1].drive) + " driving, door to door</small></div>";
}

function chartPointer(evt) {
  const svg = $("#breakeven-chart");
  const sc = svg._scale;
  if (!sc) return;
  const rect = svg.getBoundingClientRect();
  const clientX = evt.touches ? evt.touches[0].clientX : evt.clientX;
  const vx = ((clientX - rect.left) / rect.width) * CH.w;
  const miles = sc.xMin + ((vx - CH.l) / (CH.w - CH.l - CH.r)) * (sc.xMax - sc.xMin);
  const p = sc.pts.reduce((a, q) => (Math.abs(q.miles - miles) < Math.abs(a.miles - miles) ? q : a), sc.pts[0]);
  const tip = $("#chart-tip");
  tip.hidden = false;
  tip.innerHTML =
    "<b>" + p.miles + " road miles</b>Fly: " + calc.formatDuration(p.fly) + "<br>Drive: " + calc.formatDuration(p.drive) +
    (p.train !== null ? "<br>Train: " + calc.formatDuration(p.train) : "");
  const wrap = svg.parentElement.getBoundingClientRect();
  const px = (sc.X(p.miles) / CH.w) * rect.width + (rect.left - wrap.left);
  tip.style.left = Math.min(wrap.width - 170, Math.max(0, px + 12)) + "px";
  tip.style.top = "12px";
  const hl = svg.querySelector("#hover-line");
  if (hl) {
    hl.setAttribute("x1", sc.X(p.miles));
    hl.setAttribute("x2", sc.X(p.miles));
    hl.setAttribute("visibility", "visible");
  }
}
function chartLeave() {
  $("#chart-tip").hidden = true;
  const hl = $("#breakeven-chart").querySelector("#hover-line");
  if (hl) hl.setAttribute("visibility", "hidden");
}

/* ---------- Corridors ---------- */
function renderCorridors() {
  $("#corridor-count-pill").textContent = state.presets.length;
  $("#corridor-grid").innerHTML = state.presets
    .map((p, pi) => {
      const locked = !isPro() && pi >= FREE_CORRIDOR_COUNT;
      const r = calc.race(cityById(p.from), cityById(p.to), state.settings, data());
      const max = Math.max(...r.results.filter((x) => x.available).map((x) => x.minutes));
      const bars = r.results
        .map(
          (res) =>
            '<div class="mini"><span>' + calc.MODE_LABELS[res.mode] + '</span><div class="mini-track">' +
            (res.available ? '<div class="mini-fill ' + res.mode + '" style="width:' + (res.minutes / max) * 100 + '%"></div>' : "") +
            '</div><span class="t">' + (res.available ? calc.formatDuration(res.minutes) : "n/a") + "</span></div>"
        )
        .join("");
      const fastest = r.results.find((x) => x.mode === r.winner.fastest);
      const cheapest = r.results.find((x) => x.mode === r.winner.cheapest);
      return (
        '<article class="corridor' + (locked ? " cf-locked-item" : "") + '" data-preset="' + p.id + '"' + (locked ? ' data-cf-locked="1" data-cf-feature="More popular corridors"' : "") + ">" +
        '<div class="corridor-top"><h3>' + esc(cityById(p.from).name + " → " + cityById(p.to).name) + (locked ? " " + gate.pill : "") + '</h3><span class="miles">' + r.distances.roadMiles + " road mi</span></div>" +
        "<p>" + esc(p.note) + "</p>" +
        '<div class="mini-bars">' + bars + "</div>" +
        '<div class="corridor-foot"><span><span class="tag ' + fastest.mode + '">Fastest: ' + calc.MODE_LABELS[fastest.mode] + '</span> ' + (isPro() ? '<span class="tag ' + cheapest.mode + '">Cheapest: ' + calc.MODE_LABELS[cheapest.mode] + "</span>" : '<span class="tag" data-cf-locked="1" data-cf-feature="Cost comparison" style="cursor:pointer">Cheapest ' + gate.pill + "</span>") + "</span>" +
        (locked ? '<button class="btn-ghost btn-sm" type="button" data-cf-locked="1" data-cf-feature="More popular corridors">Unlock 🔒 Pro</button>'
          : '<button class="btn-ghost btn-sm" type="button" data-open="' + p.id + '">Open race</button>') + "</div></article>"
      );
    })
    .join("");
}

/* ---------- Saved trips ---------- */
function renderSaved() {
  $("#saved-count-pill").textContent = state.saved.length;
  const list = $("#saved-list");
  if (!state.saved.length) {
    list.innerHTML = '<div class="empty">No saved trips yet. Choose two cities, tune the settings, and press <strong>Save trip</strong>.</div>';
    return;
  }
  list.innerHTML = state.saved
    .map((t) => {
      const r = calc.race(cityById(t.from), cityById(t.to), t.settings, data());
      return (
        '<div class="saved-item" data-id="' + esc(t.id) + '">' +
        "<div><h3>" + esc(cityById(t.from).name + " → " + cityById(t.to).name) + "</h3><p>" + esc(settingsSummary(r.settings)) + " · saved " + esc(t.savedAt) + "</p></div>" +
        '<div><span class="tag ' + r.winner.fastest + '">Fastest: ' + calc.MODE_LABELS[r.winner.fastest] + "</span></div>" +
        '<button class="btn-ghost btn-sm" type="button" data-load="' + esc(t.id) + '">Load</button>' +
        '<button class="btn-danger btn-sm" type="button" data-delete="' + esc(t.id) + '">Delete</button>' +
        "</div>"
      );
    })
    .join("");
}

function saveTrip() {
  const from = cityById(state.from);
  const to = cityById(state.to);
  const dup = state.saved.find((t) => t.from === from.id && t.to === to.id && JSON.stringify(t.settings) === JSON.stringify(state.settings));
  if (dup) {
    toast("This trip is already saved");
    return;
  }
  state.saved.unshift({
    id: "t" + Date.now().toString(36),
    from: from.id,
    to: to.id,
    settings: Object.assign({}, state.settings),
    savedAt: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
  });
  persistSaved();
  renderSaved();
  toast("Saved " + from.name + " → " + to.name);
}

function applyGating() {
  const locked = !isPro();
  $$(".nav-tab").forEach((b) => { if (gate) gate.markTab(b, locked && (b.dataset.tab === "breakeven" || b.dataset.tab === "saved")); });
  const controls = $(".controls");
  if (controls && gate) {
    if (locked) gate.overlay(controls, "Traveler and friction controls", "Travelers, PreCheck, bags, EV, parking and traffic settings.");
    else gate.removeOverlay(controls);
  }
  const saveBtn = $("#save-trip-btn");
  if (saveBtn && gate) gate.markTab(saveBtn, locked);
  if (locked && !state.modes) return;
  if (locked) {
    // Free tier always races with the default traveler settings.
    const d = calc.defaultSettings(state.modes);
    if (JSON.stringify(state.settings) !== JSON.stringify(d)) state.settings = d;
  }
}

function renderAll() {
  applyGating();
  syncControls();
  renderRace();
  renderCorridors();
  renderSaved();
  if (state.tab === "breakeven") renderBreakeven();
}

function bindEvents() {
  $$(".nav-tab").forEach((b) => b.addEventListener("click", () => setTab(b.dataset.tab)));
  document.addEventListener("click", (e) => {
    const el = e.target.closest && e.target.closest("[data-cf-locked]");
    if (el && !isPro()) {
      e.preventDefault();
      e.stopPropagation();
      unlock(el.getAttribute("data-cf-feature") || "This");
    }
  }, true);
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const el = e.target.closest && e.target.closest('[data-cf-locked][role="button"]');
    if (el && !isPro()) { e.preventDefault(); unlock(el.getAttribute("data-cf-feature") || "This"); }
  });
  $("#from-select").addEventListener("change", (e) => {
    state.from = e.target.value;
    if (state.from === state.to) state.to = state.cities.find((c) => c.id !== state.from).id;
    renderAll();
  });
  $("#to-select").addEventListener("change", (e) => {
    state.to = e.target.value;
    if (state.from === state.to) state.from = state.cities.find((c) => c.id !== state.to).id;
    renderAll();
  });
  $("#swap-btn").addEventListener("click", () => {
    [state.from, state.to] = [state.to, state.from];
    renderAll();
  });
  $("#travelers-range").addEventListener("input", (e) => {
    state.settings.travelers = Number(e.target.value);
    renderAll();
  });
  $("#mpg-range").addEventListener("input", (e) => {
    state.settings.mpg = Number(e.target.value);
    renderAll();
  });
  $("#gas-range").addEventListener("input", (e) => {
    state.settings.gasPrice = Number(e.target.value);
    renderAll();
  });
  $("#parking-range").addEventListener("input", (e) => {
    state.settings.parkingDays = Number(e.target.value);
    renderAll();
  });
  $$(".segmented button").forEach((b) =>
    b.addEventListener("click", () => {
      const key = b.parentElement.dataset.control;
      const v = b.dataset.value;
      state.settings[key] = v === "true" ? true : v === "false" ? false : v;
      renderAll();
    })
  );
  $("#save-trip-btn").addEventListener("click", () => { if (!isPro()) { unlock("Saved trips"); return; } saveTrip(); });
  $("#corridor-grid").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-open]");
    if (!btn) return;
    const p = state.presets.find((x) => x.id === btn.dataset.open);
    if (!p) return;
    state.from = p.from;
    state.to = p.to;
    renderAll();
    setTab("race");
  });
  $("#saved-list").addEventListener("click", (e) => {
    const load = e.target.closest("[data-load]");
    const del = e.target.closest("[data-delete]");
    if (load) {
      const t = state.saved.find((x) => x.id === load.dataset.load);
      if (!t) return;
      state.from = t.from;
      state.to = t.to;
      state.settings = calc.normalizeSettings(t.settings, state.modes);
      renderAll();
      setTab("race");
      toast("Loaded saved trip");
    } else if (del) {
      state.saved = state.saved.filter((x) => x.id !== del.dataset.delete);
      persistSaved();
      renderSaved();
      toast("Deleted saved trip");
    }
  });
  const chart = $("#breakeven-chart");
  chart.addEventListener("mousemove", chartPointer);
  chart.addEventListener("touchstart", chartPointer, { passive: true });
  chart.addEventListener("mouseleave", chartLeave);
  window.addEventListener("hashchange", () => {
    const h = location.hash.replace("#", "");
    if (!isPro() && (h === "breakeven" || h === "saved")) { setTab("race"); return; }
    setTab(h);
  });
  window.addEventListener("resize", () => {
    if (state.tab === "breakeven") renderBreakeven();
  });
}

async function init() {
  if (window.ClayFolksPro && window.ClayFolksProConfig) {
    const cfg = window.ClayFolksProConfig;
    pro = window.ClayFolksPro.init({
      app: cfg.slug, buyAppUrl: cfg.buyAppUrl, buyAllUrl: cfg.buyAllUrl,
      freeLabel: "Free · timeline race",
      onChange: function () {
        if (!state.cities.length || !state.settings) return;
        renderAll();
        if (!isPro() && (state.tab === "breakeven" || state.tab === "saved")) setTab("race");
      }
    });
  }
  try {
    await loadData();
  } catch (err) {
    $("#data-badge").textContent = "Could not load data";
    return;
  }
  const badge = $("#data-badge");
  badge.textContent = state.source === "api" ? "REST API · " + state.cities.length + " cities" : "Offline data · " + state.cities.length + " cities";
  badge.classList.add(state.source === "api" ? "api" : "local");
  state.settings = calc.defaultSettings(state.modes);
  loadSaved();
  populateSelects();
  bindEvents();
  renderAll();
  setTab(location.hash.replace("#", "") || "race");
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
}

init();

// ---------- v2 Custom Leg Builder, Summary Copy & Theme ----------
(function wireDdrV2() {
  try {
    const t = localStorage.getItem("ddr.theme");
    if (t === "dark" || t === "light") document.documentElement.setAttribute("data-theme", t);
  } catch {}
  const themeBtn = document.getElementById("theme-toggle");
  if (themeBtn) themeBtn.addEventListener("click", () => {
    const cur = document.documentElement.getAttribute("data-theme");
    const next = cur === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try { localStorage.setItem("ddr.theme", next); } catch {}
  });

  const LEG_KEY = "ddr.customLegs";
  let legs = [
    { mode: "walk", label: "Walk to station", minutes: 12, cost: 0 },
    { mode: "transit", label: "Regional rail", minutes: 145, cost: 48 },
    { mode: "walk", label: "Walk to destination", minutes: 10, cost: 0 }
  ];
  try {
    const saved = JSON.parse(localStorage.getItem(LEG_KEY) || "null");
    if (Array.isArray(saved) && saved.length) legs = saved;
  } catch {}

  function renderLegs() {
    const sum = summarizeCustomLegs(legs);
    const totalEl = document.getElementById("custom-leg-total");
    const barEl = document.getElementById("custom-leg-bar");
    const listEl = document.getElementById("custom-leg-list");
    if (totalEl) totalEl.textContent = Math.floor(sum.totalMinutes / 60) + "h " + (sum.totalMinutes % 60) + "m · $" + Math.round(sum.totalCost);
    if (barEl) {
      barEl.innerHTML = sum.totalMinutes > 0
        ? sum.legs.map(l => '<div class="custom-leg-seg" style="width:' + ((l.minutes / sum.totalMinutes) * 100).toFixed(1) + '%;background:' + l.color + '" title="' + l.label + ': ' + l.minutes + ' min"></div>').join("")
        : "";
    }
    if (listEl) {
      listEl.innerHTML = sum.legs.map((l, idx) =>
        '<li><span><i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:' + l.color + ';margin-right:8px"></i><b>' + l.mode.toUpperCase() + '</b> · ' + l.label + '</span>' +
        '<span><strong class="num">' + l.minutes + ' min · $' + Math.round(l.cost) + '</strong> <button type="button" class="rm-leg" data-rm="' + idx + '" aria-label="Remove leg">✕</button></span></li>'
      ).join("");
      listEl.querySelectorAll("[data-rm]").forEach(btn => {
        btn.addEventListener("click", () => {
          legs.splice(Number(btn.getAttribute("data-rm")), 1);
          try { localStorage.setItem(LEG_KEY, JSON.stringify(legs)); } catch {}
          renderLegs();
        });
      });
    }
  }
  renderLegs();

  const form = document.getElementById("leg-form");
  if (form) form.addEventListener("submit", (e) => {
    e.preventDefault();
    const mode = document.getElementById("leg-mode").value;
    const label = document.getElementById("leg-label").value.trim() || (mode[0].toUpperCase() + mode.slice(1) + " leg");
    const minutes = Number(document.getElementById("leg-min").value) || 15;
    const cost = Number(document.getElementById("leg-cost").value) || 0;
    legs.push({ mode, label, minutes, cost });
    document.getElementById("leg-label").value = "";
    try { localStorage.setItem(LEG_KEY, JSON.stringify(legs)); } catch {}
    renderLegs();
  });
  const clr = document.getElementById("leg-clear");
  if (clr) clr.addEventListener("click", () => {
    legs = [];
    try { localStorage.setItem(LEG_KEY, "[]"); } catch {}
    renderLegs();
  });
  const copyBtn = document.getElementById("copy-race-btn");
  if (copyBtn) copyBtn.addEventListener("click", async () => {
    const from = document.getElementById("from-select")?.selectedOptions[0]?.textContent || "Origin";
    const to = document.getElementById("to-select")?.selectedOptions[0]?.textContent || "Destination";
    const tripInfo = document.getElementById("trip-meta")?.textContent || "";
    const sum = summarizeCustomLegs(legs);
    const txt = "Door-to-Door Race: " + from + " -> " + to + "\n" + tripInfo + "\nCustom Itinerary: " + sum.totalMinutes + " min · $" + sum.totalCost;
    try { await navigator.clipboard.writeText(txt); copyBtn.textContent = "Copied!"; setTimeout(() => copyBtn.textContent = "Copy Summary", 1800); } catch {}
  });
})();
