/**
 * Door-to-Door Race REST API.
 * Serves city, route, corridor, and mode data plus door-to-door race and break-even results.
 * Also hosts the static /web PWA when run via "npm start".
 */
// Made by Farbod Yekta.
import express from "express";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import * as calc from "../web/js/calc.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

export function loadData(dir) {
  const base = dir || path.join(root, "data");
  const read = (name) => JSON.parse(readFileSync(path.join(base, name + ".json"), "utf8"));
  return {
    cities: read("cities"),
    routes: read("routes"),
    presets: read("presets"),
    modes: read("modes"),
  };
}

class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const SETTING_KEYS = [
  "travelers", "precheck", "checkedBags", "vehicle", "mpg", "gasPrice",
  "evMilesPerKwh", "electricityPrice", "parkingDays", "traffic",
];

function settingsFromQuery(query) {
  const out = {};
  for (const k of SETTING_KEYS) if (query[k] !== undefined) out[k] = query[k];
  return out;
}

export function createApp(options) {
  const opts = options || {};
  const db = opts.data || loadData();
  const app = express();
  app.disable("x-powered-by");

  const cityById = (id) => db.cities.find((c) => c.id === String(id || "").toLowerCase());

  function pair(query) {
    const fromId = String(query.from || "washington-dc").toLowerCase();
    const toId = String(query.to || "new-york").toLowerCase();
    const origin = cityById(fromId);
    const dest = cityById(toId);
    if (!origin) throw new HttpError(404, "not_found", "Unknown from city: " + fromId);
    if (!dest) throw new HttpError(404, "not_found", "Unknown to city: " + toId);
    if (origin.id === dest.id) throw new HttpError(400, "bad_request", "from and to must be different cities");
    return { origin, dest };
  }

  app.use("/api", (req, res, next) => {
    res.set("Access-Control-Allow-Origin", "*");
    res.set("Cache-Control", "no-store");
    next();
  });

  app.get("/api/health", (req, res) => {
    res.json({
      ok: true,
      service: "door-to-door-race",
      cities: db.cities.length,
      routes: db.routes.length,
      presets: db.presets.length,
    });
  });

  app.get("/api/cities", (req, res) => {
    let list = db.cities;
    if (req.query.country) {
      const c = String(req.query.country).toUpperCase();
      list = list.filter((x) => x.country === c);
    }
    if (req.query.q) {
      const q = String(req.query.q).toLowerCase();
      list = list.filter(
        (x) =>
          x.name.toLowerCase().includes(q) ||
          x.state.toLowerCase().includes(q) ||
          x.airport.toLowerCase().includes(q) ||
          x.id.includes(q)
      );
    }
    res.json({ count: list.length, cities: list });
  });

  app.get("/api/cities/:id", (req, res, next) => {
    const city = cityById(req.params.id);
    if (!city) return next(new HttpError(404, "not_found", "Unknown city: " + req.params.id));
    res.json(city);
  });

  app.get("/api/routes", (req, res) => {
    res.json({ count: db.routes.length, routes: db.routes });
  });

  app.get("/api/modes", (req, res) => {
    res.json(db.modes);
  });

  app.get("/api/presets", (req, res) => {
    res.json({ count: db.presets.length, presets: db.presets });
  });

  app.get("/api/race", (req, res, next) => {
    try {
      const { origin, dest } = pair(req.query);
      res.json(calc.race(origin, dest, settingsFromQuery(req.query), db));
    } catch (err) {
      next(err);
    }
  });

  app.get("/api/breakeven", (req, res, next) => {
    try {
      let origin = null;
      let dest = null;
      if (req.query.from || req.query.to) ({ origin, dest } = pair(req.query));
      res.json(calc.breakevenCurve(settingsFromQuery(req.query), db, origin, dest));
    } catch (err) {
      next(err);
    }
  });

  app.use("/api", (req, res) => {
    res.status(404).json({ error: "not_found", message: "Unknown API endpoint: " + req.path });
  });

  app.use((err, req, res, _next) => {
    const status = err instanceof HttpError ? err.status : 500;
    res.status(status).json({
      error: err.code || "internal_error",
      message: err.message || "Unexpected server error",
    });
  });

  app.use(express.static(path.join(root, "web")));
  return app;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 3000);
  const app = createApp();
  app.listen(port, () => {
    console.log("Door-to-Door Race running at http://localhost:" + port);
  });
}
