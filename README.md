# Door-to-Door Commute Analyzer

**Door-to-Door Race**, rebuilt as a serious multi-modal door-to-door commute and route cost analyzer. Compare **Drive, Transit / Rail, Bike / E-Bike, Rideshare, and Walk + Transit** for the same commute, counting every minute between the front door and the destination door: walking access and egress, waiting for service, transfers, pickup waits, and parking search. Each mode is scored by median (P50) and 90th-percentile (P90) one-way time, daily and annual cash cost, and generalized cost (cash plus the value of commute time).

**Live app:** [https://clayfolks.github.io/door-to-door-race/](https://clayfolks.github.io/door-to-door-race/)

## Free vs. Pro

The app is free for its core features. A one-time license key unlocks the rest.

**Free for everyone:**

- Drive, Transit / Rail and Bike / E-Bike comparison with editable commute profile inputs
- Door-to-door stacked timeline by segment
- Cost vs. time scatter chart
- Annual time and dollar cost breakdown by category

**Pro unlocks:**

- Rideshare and Walk + Transit modes
- P50 / P90 reliability analysis and reliability buffers
- Generalized cost by distance sweep
- Saved commute profiles and profile JSON files
- CSV, JSON and Markdown export

- [$4.99 App Pro License](https://payhip.com/b/FOQac)
- [$29.99 ClayFolks All-Access Pass](https://payhip.com/b/DQT94)

To activate, click **Unlock Pro** and paste the license key from your Payhip download. The key is checked on your device, and previously issued keys remain valid.

## Features

- **Commute profile:** one-way distance, commute days per week, working weeks per year, value of time, and per-mode parameters (speeds, congestion factor, walking access/egress, headways, transfers, parking search and fees, tolls, fares and passes).
- **Cost models:** driving by fuel plus maintenance, EV electricity plus maintenance, or the IRS standard mileage rate; transit by single fares or monthly passes; bike operating cost; rideshare base, per-mile, per-minute, booking fee, surge, tip and shared riders.
- **Reliability:** each segment class has a coefficient of variation; segment variances combine in quadrature and P90 = P50 + 1.282σ.
- **Charts:** stacked segment timeline with P90 markers, cost-vs-time scatter, annual cash cost by category, generalized annual cost, and distance sweep.
- **Keyboard shortcuts:** 1–4 switch views, T toggles theme, S saves a profile.

## Programming Languages & Tech Stack

- **Languages:** HTML5, CSS3, JavaScript (ES modules), JSON
- **Web:** Zero-build progressive web app with a service worker for offline use and a web manifest
- **Charts:** Hand-built SVG charts (no chart library)
- **Storage:** Browser `localStorage` for profiles and theme
- **API:** Node.js + Express RESTful API serving the legacy city/route datasets and the web app
- **Mobile:** React Native (Expo) companion app
- **Testing:** Node.js built-in test runner (`node --test`)
- **Hosting:** GitHub Pages (GitHub Actions workflow)

## Project Structure

- `web/` — the web app (`index.html`, `css/styles.css`, `js/app.js`, `js/commute-core.js`, `js/pro-gate.js`)
- `data/` — JSON datasets for the REST API and mobile app
- `api/` — Express RESTful API
- `mobile/` — React Native (Expo) app
- `tests/` — calculation, commute core, data, API, Pro gate and PWA tests

## Running Locally

```bash
npm install
npm test
npm start
# Open http://localhost:3000
```

## License

MIT License — see [LICENSE](LICENSE). Copyright (c) 2026 ClayFolks.
