# Door-to-Door Race

Compare **flying vs. driving vs. taking the train** between North American cities by *true* door-to-door time — the drive to the airport, parking or drop-off, bag drop, TSA security, gate and boarding, the flight, deplaning, baggage claim, and the ride from the airport to the destination — and by total cost per traveler. A break-even distance curve shows the mileage where flying actually starts to beat driving.

**Live Demo:** [https://clayfolks.github.io/door-to-door-race/](https://clayfolks.github.io/door-to-door-race/)

## Free vs. Pro

The web app is free for its core features (about 25% of the features). A one-time license key unlocks the rest.

**Free for everyone:**

- Door-to-door timeline race between any two of the 34 cities, with default settings
- Winner banner
- 2 of 8 popular corridors

**Pro unlocks:**

- Traveler and friction controls (travelers, PreCheck, bags, EV, parking, traffic)
- Cost, cost per person and CO₂ comparison
- Break-even distance curve
- The other 6 corridors
- Saved trips

- [$4.99 App Pro License](https://payhip.com/b/FOQac)
- [$19.99 ClayFolks All-Access Pass (All 12 Apps)](https://payhip.com/b/DQT94)

To activate, click **Unlock Pro** in the app and paste the license key from your Payhip download PDF.
The key is checked on your device, and Pro stays unlocked in that browser until you click **Clear / Lock**.

## Key Features

- **True Door-to-Door Timeline Race:** Pick any two of **34 US and Canadian cities** and see side-by-side stacked timeline bars for Fly, Drive, and Train, minute by minute from front door to destination door. A winner banner sums it up, for example *"Driving saves 35 min & $49 vs train for 2 travelers"*, and flags the cheapest option.
- **Traveler & Friction Controls:** Adjust travelers (1–6), TSA PreCheck, checked bags, gas vs. EV, fuel economy, gas price, airport parking days (0 = drop-off), and traffic/buffer level (light, typical, heavy). Time, total cost, cost per person, and a CO₂ estimate recalculate live.
- **Break-Even Distance Curve:** An interactive SVG chart plots Fly, Drive, and Train door-to-door time from 100 to 1,200 road miles, highlights the live break-even mileage for your current settings, and marks your current trip.
- **Popular Corridors & Saved Trips:** Eight iconic corridors (DC → NYC, LA → SF, Boston → NYC, Chicago → Detroit, Austin → Dallas, Seattle → Portland, Miami → Orlando, DC → Atlanta) scored with your settings, plus custom trips saved in `localStorage`.
- **Realistic rail coverage:** Train results appear only where a practical passenger rail corridor links both cities (Northeast Corridor, Cascades, Brightline, VIA Rail, Midwest and California corridors).

## Screenshots

| Door-to-Door Race | Break-Even Curve |
| --- | --- |
| ![Door-to-door timeline race](docs/screenshots/race.png) | ![Break-even distance curve](docs/screenshots/breakeven.png) |

| Popular Corridors | Saved Trips |
| --- | --- |
| ![Popular corridors](docs/screenshots/corridors.png) | ![Saved trips](docs/screenshots/saved.png) |

| Mobile Viewport |
| --- |
| <img src="docs/screenshots/mobile.png" alt="Mobile view" width="320"> |

## Stack & Project Structure

- `web/` — Zero-build plain HTML, CSS, and ES-module JavaScript PWA with relative paths, `manifest.webmanifest`, offline `sw.js`, and SVG/PNG icons.
- `data/` — Canonical JSON datasets (`cities.json`, `routes.json`, `presets.json`, `modes.json`), synced to `web/data/` and `mobile/data/` via `npm run sync`.
- `api/` — Express RESTful API (`/api/health`, `/api/cities`, `/api/cities/:id`, `/api/routes`, `/api/modes`, `/api/presets`, `/api/race`, `/api/breakeven`) that also serves `/web`. The web app uses the API when available and falls back to bundled JSON on GitHub Pages or offline.
- `mobile/` — React Native (Expo) app with Race, Break-Even, Corridors, and Saved tabs, sharing the same calculation engine and JSON data.
- `tests/` — Node built-in test runner suite covering door-to-door time/cost math, break-even crossover math, data integrity, REST API endpoints, and PWA/manifest checks.

## Running Locally

### 1. Web App + REST API
```bash
npm install
npm test
npm start
# Open http://localhost:3000
```

### 2. Sync Canonical Data (after editing `data/` or `web/js/calc.js`)
```bash
npm run sync
```

### 3. React Native (Expo) Mobile App
```bash
cd mobile
npm install
npm start
```

## Estimates

Times, fares, fuel prices, and emissions factors are planning estimates for comparison, not live schedules or prices.

## License

MIT License — see [LICENSE](LICENSE) for details. Copyright (c) 2026 ClayFolks.
