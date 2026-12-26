// Made by Farbod Yekta.
// Door-to-Door Commute & Route Cost Analyzer - UI controller.
import * as C from "./commute-core.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const STORE = { profile: "ddr.profile.v3", saved: "ddr.savedProfiles.v3", theme: "ddr.theme" };
const MODE_COLOR = { drive: "var(--s1)", transit: "var(--s2)", bike: "var(--s3)", rideshare: "var(--s4)", walktransit: "var(--s5)" };
const SEG_COLOR = { walk: "#8d99a8", wait: "#d9a441", ride: "#4c8dff", transfer: "#b48cff", park: "#e5685c", prep: "#3fb27f" };

let pro = null;
const isPro = () => !!(pro && pro.isUnlocked());
const state = { profile: C.normalizeProfile(loadJSON(STORE.profile, C.DEFAULT_PROFILE)), view: "compare", saved: loadJSON(STORE.saved, []) };

function loadJSON(k, fb) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fb; } catch { return fb; } }
function saveJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

let toastTimer;
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2200); }

function activeModes() { return isPro() ? C.MODE_IDS : C.FREE_MODES; }
function result() { return C.analyze(state.profile, activeModes()); }

/* ---------- inputs ---------- */
function getPath(obj, path) { return path.split(".").reduce((o, k) => (o ? o[k] : undefined), obj); }
function setPath(obj, path, v) { const ks = path.split("."); const last = ks.pop(); const t = ks.reduce((o, k) => o[k], obj); t[last] = v; }

function fillInputs() {
  const p = state.profile;
  $("#pName").value = p.name;
  $("#pDistance").value = p.distanceMi;
  $("#pVot").value = p.valueOfTime;
  $("#pDays").value = p.daysPerWeek;
  $("#pWeeks").value = p.weeksPerYear;
  $("#pTravelers").value = p.travelers;
  $$("[data-k]").forEach((el) => {
    const v = getPath(p, el.dataset.k);
    if (el.type === "checkbox") el.checked = !!v; else el.value = v;
  });
}

function readInputs() {
  const raw = JSON.parse(JSON.stringify(state.profile));
  raw.name = $("#pName").value;
  raw.distanceMi = $("#pDistance").value;
  raw.valueOfTime = $("#pVot").value;
  raw.daysPerWeek = $("#pDays").value;
  raw.weeksPerYear = $("#pWeeks").value;
  raw.travelers = $("#pTravelers").value;
  $$("[data-k]").forEach((el) => setPath(raw, el.dataset.k, el.type === "checkbox" ? el.checked : el.value));
  state.profile = C.normalizeProfile(raw);
  saveJSON(STORE.profile, state.profile);
}

/* ---------- SVG helpers ---------- */
const NS = "http://www.w3.org/2000/svg";
function svgEl(tag, attrs = {}, text) { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text != null) e.textContent = text; return e; }
function niceTicks(max, count = 5) {
  if (!(max > 0)) return [0, 1];
  const raw = max / count; const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag; const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  const ticks = []; for (let v = 0; v <= max + step * 0.999; v += step) ticks.push(+v.toFixed(10));
  return ticks;
}
function chartWidth(el) { return Math.max(300, Math.floor(el.clientWidth || 600)); }

/* Stacked horizontal timeline with P90 marker. */
function drawTimeline(el, res, showP90) {
  const W = chartWidth(el), rows = res.rows, rowH = 34, top = 26, left = W < 480 ? 92 : 130, right = 64, bottom = 30;
  const H = top + rows.length * rowH + bottom;
  const maxT = Math.max(...rows.map((r) => (showP90 ? r.p90 : r.p50))) * 1.05;
  const ticks = niceTicks(maxT, W < 480 ? 4 : 6);
  const xMax = ticks[ticks.length - 1];
  const x = (t) => left + (t / xMax) * (W - left - right);
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Door-to-door timeline by segment" });
  for (const t of ticks) {
    svg.appendChild(svgEl("line", { class: "gridline", x1: x(t), x2: x(t), y1: top - 6, y2: H - bottom }));
    svg.appendChild(svgEl("text", { x: x(t), y: H - bottom + 16, "text-anchor": "middle" }, t + " min"));
  }
  rows.forEach((r, i) => {
    const y = top + i * rowH + 6, h = rowH - 14;
    svg.appendChild(svgEl("text", { class: "lbl", x: left - 10, y: y + h / 2 + 4, "text-anchor": "end" }, r.label));
    let acc = 0;
    for (const s of r.segments) {
      const x0 = x(acc), x1 = x(acc + s.min);
      const rect = svgEl("rect", { x: x0, y, width: Math.max(0, x1 - x0 - 1), height: h, fill: SEG_COLOR[s.cls], rx: 1.5 });
      rect.appendChild(svgEl("title", {}, s.label + ": " + s.min.toFixed(1) + " min"));
      svg.appendChild(rect);
      if (x1 - x0 > 34) svg.appendChild(svgEl("text", { x: (x0 + x1) / 2, y: y + h / 2 + 4, "text-anchor": "middle", fill: "#fff", style: "fill:#fff;font-size:10.5px" }, Math.round(s.min)));
      acc += s.min;
    }
    if (showP90) {
      svg.appendChild(svgEl("line", { x1: x(r.p50), x2: x(r.p90), y1: y + h / 2, y2: y + h / 2, stroke: "var(--text)", "stroke-width": 1.2, "stroke-dasharray": "2 2" }));
      svg.appendChild(svgEl("line", { x1: x(r.p90), x2: x(r.p90), y1: y - 3, y2: y + h + 3, stroke: "var(--text)", "stroke-width": 2 }));
    }
    svg.appendChild(svgEl("text", { class: "val", x: x(showP90 ? r.p90 : r.p50) + 6, y: y + h / 2 + 4 }, C.fmtMin(r.p50)));
  });
  el.replaceChildren(svg);
}

function drawLegend(el, items) {
  el.innerHTML = items.map(([label, color]) => `<span><i style="background:${color}"></i>${esc(label)}</span>`).join("");
}

/* Scatter: x = P50 one-way minutes, y = daily cost. */
function drawScatter(el, res) {
  const W = chartWidth(el), H = 280, left = 56, right = 20, top = 16, bottom = 40;
  const xs = res.rows.map((r) => r.p50), ys = res.rows.map((r) => r.dailyCost);
  const xt = niceTicks(Math.max(...xs) * 1.15, 5), yt = niceTicks(Math.max(...ys) * 1.15, 5);
  const xMax = xt[xt.length - 1], yMax = yt[yt.length - 1];
  const x = (v) => left + (v / xMax) * (W - left - right), y = (v) => H - bottom - (v / yMax) * (H - top - bottom);
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Cost versus time scatter" });
  for (const t of yt) { svg.appendChild(svgEl("line", { class: "gridline", x1: left, x2: W - right, y1: y(t), y2: y(t) })); svg.appendChild(svgEl("text", { x: left - 8, y: y(t) + 4, "text-anchor": "end" }, "$" + t)); }
  for (const t of xt) { svg.appendChild(svgEl("line", { class: "gridline", x1: x(t), x2: x(t), y1: top, y2: H - bottom })); svg.appendChild(svgEl("text", { x: x(t), y: H - bottom + 16, "text-anchor": "middle" }, t)); }
  svg.appendChild(svgEl("line", { class: "axis", x1: left, x2: W - right, y1: H - bottom, y2: H - bottom }));
  svg.appendChild(svgEl("text", { x: (left + W - right) / 2, y: H - 6, "text-anchor": "middle" }, "P50 one-way door-to-door time (min)"));
  svg.appendChild(svgEl("text", { x: 14, y: (top + H - bottom) / 2, "text-anchor": "middle", transform: `rotate(-90 14 ${(top + H - bottom) / 2})` }, "Daily cost ($)"));
  const placed = [];
  for (const r of res.rows) {
    const c = svgEl("circle", { cx: x(r.p50), cy: y(r.dailyCost), r: 6, fill: MODE_COLOR[r.mode], stroke: "var(--surface)", "stroke-width": 1.5 });
    c.appendChild(svgEl("title", {}, `${r.label}: ${C.fmtMin(r.p50)}, ${C.fmtMoney(r.dailyCost)}/day`));
    svg.appendChild(c);
    const anchor = x(r.p50) > W - right - 90 ? "end" : "start";
    // place the label above the point, or below if it would collide with an earlier label or the top edge
    const lx = x(r.p50) + (anchor === "end" ? -10 : 10);
    let ly = y(r.dailyCost) - 9;
    if (ly < top + 10) ly = y(r.dailyCost) + 18;
    for (const [ox, oy] of placed) if (Math.abs(ox - lx) < 80 && Math.abs(oy - ly) < 13) ly = y(r.dailyCost) + 18;
    placed.push([lx, ly]);
    svg.appendChild(svgEl("text", { class: "lbl", x: lx, y: ly, "text-anchor": anchor }, r.label));
  }
  el.replaceChildren(svg);
}

function drawSweep(el, res) {
  if (!isPro()) {
    el.innerHTML = '<div class="locked-note">Distance sweep across 1–30 miles is a Pro feature. <button type="button" class="small" data-unlock="Distance sweep">Unlock Pro</button></div>';
    return;
  }
  const W = chartWidth(el), H = 280, left = 60, right = 16, top = 16, bottom = 40;
  const to = Math.max(10, Math.ceil(res.profile.distanceMi * 1.8));
  const pts = C.sweepDistance(res.profile, activeModes(), 1, to, Math.max(0.5, to / 30));
  const maxY = Math.max(...pts.flatMap((p) => p.rows.map((r) => r.generalizedOneWay)));
  const yt = niceTicks(maxY * 1.05, 5), yMax = yt[yt.length - 1];
  const x = (d) => left + ((d - 1) / (to - 1)) * (W - left - right), y = (v) => H - bottom - (v / yMax) * (H - top - bottom);
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Generalized cost by distance" });
  for (const t of yt) { svg.appendChild(svgEl("line", { class: "gridline", x1: left, x2: W - right, y1: y(t), y2: y(t) })); svg.appendChild(svgEl("text", { x: left - 8, y: y(t) + 4, "text-anchor": "end" }, "$" + t)); }
  for (const t of niceTicks(to, 6).filter((t) => t >= 1 && t <= to)) svg.appendChild(svgEl("text", { x: x(t), y: H - bottom + 16, "text-anchor": "middle" }, t));
  svg.appendChild(svgEl("line", { class: "axis", x1: left, x2: W - right, y1: H - bottom, y2: H - bottom }));
  svg.appendChild(svgEl("text", { x: (left + W - right) / 2, y: H - 6, "text-anchor": "middle" }, "One-way distance (mi)"));
  svg.appendChild(svgEl("line", { class: "hover-line", x1: x(res.profile.distanceMi), x2: x(res.profile.distanceMi), y1: top, y2: H - bottom }));
  for (const m of activeModes()) {
    const d = pts.map((p) => `${x(p.distanceMi).toFixed(1)},${y(p.rows.find((r) => r.mode === m).generalizedOneWay).toFixed(1)}`).join(" ");
    svg.appendChild(svgEl("polyline", { points: d, fill: "none", stroke: MODE_COLOR[m], "stroke-width": 2 }));
  }
  let lx = left + 8;
  for (const m of activeModes()) { svg.appendChild(svgEl("line", { x1: lx, x2: lx + 14, y1: top + 4, y2: top + 4, stroke: MODE_COLOR[m], "stroke-width": 3 })); svg.appendChild(svgEl("text", { class: "legend", x: lx + 18, y: top + 8 }, C.MODE_LABEL[m])); lx += 18 + C.MODE_LABEL[m].length * 6.2 + 12; }
  el.replaceChildren(svg);
}

/* Reliability: P50 bar with extension to P90. */
function drawReliability(el, res) {
  const W = chartWidth(el), rows = res.rows, rowH = 38, top = 24, left = W < 480 ? 92 : 130, right = 80, bottom = 30;
  const H = top + rows.length * rowH + bottom;
  const ticks = niceTicks(Math.max(...rows.map((r) => r.p90)) * 1.08, W < 480 ? 4 : 6), xMax = ticks[ticks.length - 1];
  const x = (t) => left + (t / xMax) * (W - left - right);
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "P50 versus P90 arrival time" });
  for (const t of ticks) { svg.appendChild(svgEl("line", { class: "gridline", x1: x(t), x2: x(t), y1: top - 6, y2: H - bottom })); svg.appendChild(svgEl("text", { x: x(t), y: H - bottom + 16, "text-anchor": "middle" }, t + " min")); }
  rows.forEach((r, i) => {
    const y = top + i * rowH + 8, h = rowH - 18;
    svg.appendChild(svgEl("text", { class: "lbl", x: left - 10, y: y + h / 2 + 4, "text-anchor": "end" }, r.label));
    svg.appendChild(svgEl("rect", { x: x(0), y, width: x(r.p50) - x(0), height: h, fill: MODE_COLOR[r.mode], rx: 1.5 }));
    svg.appendChild(svgEl("rect", { x: x(r.p50), y, width: x(r.p90) - x(r.p50), height: h, fill: MODE_COLOR[r.mode], opacity: 0.35, rx: 1.5 }));
    svg.appendChild(svgEl("line", { x1: x(r.p90), x2: x(r.p90), y1: y - 3, y2: y + h + 3, stroke: "var(--text)", "stroke-width": 2 }));
    svg.appendChild(svgEl("text", { class: "val", x: x(r.p90) + 7, y: y + h / 2 + 4 }, `${Math.round(r.p50)} / ${Math.round(r.p90)}`));
  });
  el.replaceChildren(svg);
}

function drawHBars(el, res, series, fmt) {
  const W = chartWidth(el), rows = res.rows, rowH = 36, top = 12, left = W < 480 ? 92 : 130, right = 76, bottom = 30;
  const H = top + rows.length * rowH + bottom;
  const totals = rows.map((r) => series.reduce((a, s) => a + s.value(r), 0));
  const ticks = niceTicks(Math.max(...totals) * 1.05, W < 480 ? 3 : 5), xMax = ticks[ticks.length - 1] || 1;
  const x = (t) => left + (t / xMax) * (W - left - right);
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img" });
  for (const t of ticks) { svg.appendChild(svgEl("line", { class: "gridline", x1: x(t), x2: x(t), y1: top, y2: H - bottom })); svg.appendChild(svgEl("text", { x: x(t), y: H - bottom + 16, "text-anchor": "middle" }, fmt(t))); }
  rows.forEach((r, i) => {
    const y = top + i * rowH + 6, h = rowH - 14;
    svg.appendChild(svgEl("text", { class: "lbl", x: left - 10, y: y + h / 2 + 4, "text-anchor": "end" }, r.label));
    let acc = 0;
    for (const s of series) {
      const v = s.value(r); if (v <= 0) continue;
      const rect = svgEl("rect", { x: x(acc), y, width: Math.max(0, x(acc + v) - x(acc) - 1), height: h, fill: s.color });
      rect.appendChild(svgEl("title", {}, s.label + ": " + fmt(v)));
      svg.appendChild(rect); acc += v;
    }
    svg.appendChild(svgEl("text", { class: "val", x: x(acc) + 6, y: y + h / 2 + 4 }, fmt(acc)));
  });
  el.replaceChildren(svg);
}

/* ---------- views ---------- */
const kpi = (k, v, s, good) => `<div class="kpi${good ? " good" : ""}"><div class="k">${esc(k)}</div><div class="v">${esc(v)}</div><div class="s">${esc(s || "")}</div></div>`;
const modeCell = (r) => `<span class="mode-name"><span class="swatch" style="background:${MODE_COLOR[r.mode]}"></span>${esc(r.label)}</span>`;

function renderCompare(res) {
  const by = (m) => res.rows.find((r) => r.mode === m);
  const f = by(res.fastest), c = by(res.cheapest), g = by(res.bestGeneralized);
  const lockedModes = !isPro() ? `<div class="kpi"><div class="k">Rideshare &amp; Walk + Transit</div><div class="v" style="font-size:15px">Pro modes</div><div class="s"><button type="button" class="small" data-unlock="Rideshare and Walk + Transit modes">Unlock Pro</button></div></div>` : "";
  $("#kpis").innerHTML =
    kpi("Fastest door-to-door (P50)", C.fmtMin(f.p50), f.label, true) +
    kpi("Lowest daily cost", C.fmtMoney(c.dailyCost), c.label + " · round trip") +
    kpi("Lowest generalized annual cost", C.fmtMoney0(g.annualGeneralized), g.label + " · cash + time value") +
    kpi("Commute days / year", String(res.days), res.profile.daysPerWeek + " days/week × " + res.profile.weeksPerYear + " weeks") +
    lockedModes;
  $("#compareNote").textContent = res.profile.distanceMi + " mi one-way · " + res.rows.length + " modes";
  const head = `<thead><tr><th>Mode</th><th class="num">P50 one-way</th><th class="num">P90 one-way</th><th class="num">Round trip</th><th class="num">Daily cost</th><th class="num">Cost / mile</th><th class="num">Generalized one-way</th><th>Notes</th></tr></thead>`;
  const body = res.rows.map((r) => {
    const gen = r.p50 / 60 * res.profile.valueOfTime + r.dailyCost / 2;
    const tags = [r.mode === res.fastest ? "Fastest" : "", r.mode === res.cheapest ? "Lowest cost" : "", r.mode === res.bestGeneralized ? "Best overall" : ""].filter(Boolean);
    return `<tr class="${r.mode === res.bestGeneralized ? "best" : ""}"><td>${modeCell(r)}</td><td class="num">${C.fmtMin(r.p50)}</td><td class="num">${isPro() ? C.fmtMin(r.p90) : '<span class="muted">Pro</span>'}</td><td class="num">${C.fmtMin(r.p50 * 2)}</td><td class="num">${C.fmtMoney(r.dailyCost)}</td><td class="num">${C.fmtMoney(r.costPerMile, 3)}</td><td class="num">${C.fmtMoney(gen)}</td><td class="tag-best">${tags.join(" · ")}</td></tr>`;
  }).join("");
  $("#compareTable").innerHTML = head + "<tbody>" + body + "</tbody>";
  drawTimeline($("#timeline"), res, isPro());
  drawLegend($("#timelineLegend"), Object.entries(C.SEGMENTS).map(([k, v]) => [v.label, SEG_COLOR[k]]).concat(isPro() ? [["P90 arrival (tick)", "var(--text)"]] : []));
  drawScatter($("#scatter"), res);
  drawSweep($("#sweep"), res);
}

function lockedPanel(el, feature) {
  el.innerHTML = `<div class="card"><div class="locked-note"><strong>${esc(feature)}</strong> is part of Pro. <button type="button" class="small" data-unlock="${esc(feature)}">Unlock Pro</button></div></div>`;
}

function renderReliability(res) {
  const view = $("#view-reliability");
  if (!isPro()) { if (!view.dataset.locked) { view.dataset.locked = "1"; } lockedPanel(view, "P50 / P90 reliability analysis"); return; }
  if (view.dataset.locked) { delete view.dataset.locked; view.innerHTML = RELIABILITY_HTML; }
  const best = res.rows.find((r) => r.mode === res.mostReliable);
  const worst = res.rows.reduce((a, b) => (b.buffer > a.buffer ? b : a), res.rows[0]);
  $("#relKpis").innerHTML =
    kpi("Most reliable (lowest P90)", best.label, "P90 " + C.fmtMin(best.p90) + " one-way", true) +
    kpi("Largest reliability buffer", "+" + worst.buffer.toFixed(1) + " min", worst.label + " · P90 − P50") +
    kpi("Recommended departure buffer", Math.ceil(best.buffer) + " min", "Extra time beyond P50 for " + best.label) +
    kpi("Fastest median (P50)", C.MODE_LABEL[res.fastest], C.fmtMin(res.rows.find((r) => r.mode === res.fastest).p50));
  drawReliability($("#relChart"), res);
  $("#relTable").innerHTML = `<thead><tr><th>Mode</th><th class="num">P50</th><th class="num">σ</th><th class="num">P90</th><th class="num">Buffer</th><th class="num">P90 round trip</th></tr></thead><tbody>` +
    res.rows.map((r) => `<tr class="${r.mode === res.mostReliable ? "best" : ""}"><td>${modeCell(r)}</td><td class="num">${r.p50.toFixed(1)} min</td><td class="num">${r.sigma.toFixed(1)}</td><td class="num">${r.p90.toFixed(1)} min</td><td class="num">+${r.buffer.toFixed(1)} min</td><td class="num">${C.fmtMin(r.p90 * 2)}</td></tr>`).join("") + "</tbody>";
  $("#cvTable").innerHTML = "<thead><tr><th>Segment class</th><th class=\"num\">CV</th></tr></thead><tbody>" +
    Object.entries(C.SEGMENTS).map(([k, v]) => `<tr><td><span class="mode-name"><span class="swatch" style="background:${SEG_COLOR[k]}"></span>${esc(v.label)}</span></td><td class="num">${C.SEGMENT_CV[k].toFixed(2)}</td></tr>`).join("") + "</tbody>";
}

function renderAnnual(res) {
  const g = res.rows.find((r) => r.mode === res.bestGeneralized);
  const drive = res.rows.find((r) => r.mode === "drive");
  const save = drive ? drive.annualGeneralized - g.annualGeneralized : 0;
  $("#annualKpis").innerHTML =
    kpi("Lowest annual cash cost", C.fmtMoney0(Math.min(...res.rows.map((r) => r.annualCost))), C.MODE_LABEL[res.cheapest], true) +
    kpi("Lowest generalized annual cost", C.fmtMoney0(g.annualGeneralized), g.label) +
    kpi("Generalized savings vs. driving", C.fmtMoney0(save), save > 0 ? g.label + " vs. Drive" : "Driving is lowest") +
    kpi("Annual commute hours (best overall)", Math.round(g.annualHoursP50) + " h", g.label + " · P50 round trips");
  $("#annualNote").textContent = res.days + " commute days per year · value of time " + C.fmtMoney(res.profile.valueOfTime) + "/h";
  $("#annualTable").innerHTML = `<thead><tr><th>Mode</th><th class="num">Annual hours (P50)</th><th class="num">Annual hours (P90)</th><th class="num">Vehicle / operating</th><th class="num">Parking</th><th class="num">Tolls</th><th class="num">Fares</th><th class="num">Passes / fixed</th><th class="num">Annual cash cost</th><th class="num">Time value</th><th class="num">Generalized</th></tr></thead><tbody>` +
    res.rows.map((r) => { const b = r.costBreakdown, d = r.annualDays; return `<tr class="${r.mode === res.bestGeneralized ? "best" : ""}"><td>${modeCell(r)}</td><td class="num">${r.annualHoursP50.toFixed(0)} h</td><td class="num">${isPro() ? r.annualHoursP90.toFixed(0) + " h" : '<span class="muted">Pro</span>'}</td><td class="num">${C.fmtMoney0(b.vehicle * d)}</td><td class="num">${C.fmtMoney0(b.parking * d)}</td><td class="num">${C.fmtMoney0(b.tolls * d)}</td><td class="num">${C.fmtMoney0(b.fare * d)}</td><td class="num">${C.fmtMoney0(b.fixed * d)}</td><td class="num">${C.fmtMoney0(r.annualCost)}</td><td class="num">${C.fmtMoney0(r.annualTimeValue)}</td><td class="num">${C.fmtMoney0(r.annualGeneralized)}</td></tr>`; }).join("") + "</tbody>";
  const cats = [["Vehicle / operating", "vehicle", "#4c8dff"], ["Parking", "parking", "#e5685c"], ["Tolls", "tolls", "#d9a441"], ["Fares", "fare", "#3fb27f"], ["Passes / fixed", "fixed", "#b48cff"]];
  drawHBars($("#costStack"), res, cats.map(([label, k, color]) => ({ label, color, value: (r) => r.costBreakdown[k] * r.annualDays })), C.fmtMoney0);
  drawLegend($("#costLegend"), cats.map(([l, , c]) => [l, c]));
  drawHBars($("#genChart"), res, [{ label: "Cash cost", color: "#4c8dff", value: (r) => r.annualCost }, { label: "Time value", color: "#8d99a8", value: (r) => r.annualTimeValue }], C.fmtMoney0);
  drawLegend($("#genLegend"), [["Annual cash cost", "#4c8dff"], ["Annual time value", "#8d99a8"]]);
}

function renderProfiles() {
  const t = $("#profileTable");
  if (!state.saved.length) { t.innerHTML = '<tbody><tr><td class="muted">No saved profiles yet.' + (isPro() ? " Use “Save current profile” to keep this commute." : " Saving profiles is a Pro feature.") + "</td></tr></tbody>"; return; }
  t.innerHTML = "<thead><tr><th>Profile</th><th class=\"num\">Distance</th><th class=\"num\">Days / year</th><th>Fastest</th><th>Lowest generalized</th><th>Saved</th><th></th></tr></thead><tbody>" +
    state.saved.map((s, i) => { const a = C.analyze(s.profile); return `<tr><td>${esc(s.profile.name)}</td><td class="num">${s.profile.distanceMi} mi</td><td class="num">${a.days}</td><td>${C.MODE_LABEL[a.fastest]}</td><td>${C.MODE_LABEL[a.bestGeneralized]}</td><td class="muted">${esc(s.savedAt || "")}</td><td><div class="row-actions"><button type="button" class="small" data-load="${i}">Load</button><button type="button" class="small" data-del="${i}">Delete</button></div></td></tr>`; }).join("") + "</tbody>";
}

function renderStatus(res) {
  $("#stProfile").textContent = res.profile.name + " · " + res.profile.distanceMi + " mi one-way";
  $("#stDays").textContent = res.days + " commute days/year";
  $("#stBest").textContent = "Lowest generalized cost: " + C.MODE_LABEL[res.bestGeneralized];
}

function renderAll() {
  const res = result();
  renderCompare(res);
  renderReliability(res);
  renderAnnual(res);
  renderProfiles();
  renderStatus(res);
  $$("[data-pro-tag]").forEach((t) => { t.hidden = isPro(); });
  $$("details.mode-params").forEach((d) => {
    const locked = !isPro() && !C.FREE_MODES.includes(d.dataset.mode);
    $$("input, select", d).forEach((i) => { i.disabled = locked; });
  });
}

let RELIABILITY_HTML = "";
function setView(v) {
  if (!["compare", "reliability", "annual", "profiles"].includes(v)) v = "compare";
  state.view = v;
  $$(".views button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.view === v)));
  $$(".view").forEach((s) => { s.hidden = s.id !== "view-" + v; });
  renderAll();
  if (location.hash !== "#" + v) history.replaceState(null, "", "#" + v);
}

/* ---------- profiles & export ---------- */
function saveProfile() {
  if (!isPro()) { pro && pro.requirePro("Saved commute profiles"); return; }
  const name = state.profile.name;
  const entry = { profile: JSON.parse(JSON.stringify(state.profile)), savedAt: new Date().toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }) };
  const idx = state.saved.findIndex((s) => s.profile.name === name);
  if (idx >= 0) state.saved[idx] = entry; else state.saved.push(entry);
  saveJSON(STORE.saved, state.saved);
  renderProfiles();
  toast("Saved profile “" + name + "”");
}

function download(name, text, type) {
  const blob = new Blob([text], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "commute";

function doExport(kind) {
  if (!isPro()) { pro && pro.requirePro("CSV / JSON / Markdown export"); return; }
  const res = C.analyze(state.profile, C.MODE_IDS);
  const base = "commute-" + slug(res.profile.name);
  if (kind === "csv") download(base + ".csv", C.exportCsv(res), "text/csv");
  else if (kind === "json") download(base + ".json", C.exportJson(res), "application/json");
  else download(base + ".md", C.exportMarkdown(res), "text/markdown");
  toast("Exported " + kind.toUpperCase());
}

function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  $("#themeBtn").textContent = t === "dark" ? "Light" : "Dark";
  try { localStorage.setItem(STORE.theme, t); } catch {}
}

function bind() {
  $(".portfolio").addEventListener("input", (e) => { if (e.target.matches("input, select")) { readInputs(); renderAll(); } });
  $(".portfolio").addEventListener("change", (e) => { if (e.target.matches("input, select")) { readInputs(); fillInputs(); renderAll(); } });
  $$(".views button").forEach((b) => b.addEventListener("click", () => setView(b.dataset.view)));
  $("#themeBtn").addEventListener("click", () => { applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"); renderAll(); });
  $$("[data-export]").forEach((b) => b.addEventListener("click", () => doExport(b.dataset.export)));
  $("#saveProfileBtn").addEventListener("click", saveProfile);
  $("#saveProfileBtn2").addEventListener("click", saveProfile);
  $("#sampleSelect").addEventListener("change", (e) => {
    const s = C.SAMPLE_PROFILES[+e.target.value];
    if (s) { state.profile = C.normalizeProfile(s); saveJSON(STORE.profile, state.profile); fillInputs(); renderAll(); }
  });
  $("#profileTable").addEventListener("click", (e) => {
    const l = e.target.closest("[data-load]"), d = e.target.closest("[data-del]");
    if (l) { state.profile = C.normalizeProfile(state.saved[+l.dataset.load].profile); saveJSON(STORE.profile, state.profile); fillInputs(); setView("compare"); toast("Loaded profile"); }
    if (d) { state.saved.splice(+d.dataset.del, 1); saveJSON(STORE.saved, state.saved); renderProfiles(); }
  });
  $("#downloadProfile").addEventListener("click", () => {
    if (!isPro()) { pro && pro.requirePro("Profile JSON download"); return; }
    download("commute-profile-" + slug(state.profile.name) + ".json", JSON.stringify({ type: "clayfolks-commute-profile", version: 3, profile: state.profile }, null, 2), "application/json");
  });
  $("#openProfile").addEventListener("click", () => $("#profileFile").click());
  $("#profileFile").addEventListener("change", async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { const j = JSON.parse(await f.text()); state.profile = C.normalizeProfile(j.profile || j); saveJSON(STORE.profile, state.profile); fillInputs(); renderAll(); toast("Profile loaded"); }
    catch { toast("That file is not a valid profile JSON."); }
    e.target.value = "";
  });
  document.addEventListener("click", (e) => { const u = e.target.closest("[data-unlock]"); if (u && pro) pro.requirePro(u.dataset.unlock); });
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches("input, select, textarea")) return;
    if (["1", "2", "3", "4"].includes(e.key)) setView(["compare", "reliability", "annual", "profiles"][+e.key - 1]);
    else if (e.key.toLowerCase() === "t") { applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"); renderAll(); }
    else if (e.key.toLowerCase() === "s") { e.preventDefault(); saveProfile(); }
  });
  let rt; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(renderAll, 120); });
}

function init() {
  RELIABILITY_HTML = $("#view-reliability").innerHTML;
  if (window.ClayFolksPro && window.ClayFolksProConfig) {
    const cfg = window.ClayFolksProConfig;
    pro = window.ClayFolksPro.init({ app: cfg.slug, buyAppUrl: cfg.buyAppUrl, buyAllUrl: cfg.buyAllUrl, mount: "#pro-slot", freeLabel: "Free Tier · 3 of 5 modes", onChange: () => renderAll() });
  }
  $("#sampleSelect").innerHTML = '<option value="">Load a sample…</option>' + C.SAMPLE_PROFILES.map((s, i) => `<option value="${i}">${esc(s.name)}</option>`).join("");
  applyTheme(document.documentElement.dataset.theme === "light" ? "light" : "dark");
  fillInputs();
  bind();
  setView(location.hash.replace("#", "") || "compare");
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
}
init();
