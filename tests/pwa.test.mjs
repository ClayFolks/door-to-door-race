import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const web = path.join(root, "web");
const manifest = JSON.parse(readFileSync(path.join(web, "manifest.webmanifest"), "utf8"));
const mobileApp = JSON.parse(readFileSync(path.join(root, "mobile/app.json"), "utf8"));

function pngSize(file) {
  const buf = readFileSync(file);
  assert.equal(buf.toString("ascii", 1, 4), "PNG");
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

test("manifest is installable with relative start_url and scope", () => {
  assert.equal(manifest.name, "Door-to-Door Race");
  assert.equal(manifest.start_url, "./");
  assert.equal(manifest.scope, "./");
  assert.equal(manifest.display, "standalone");
  const sizes = manifest.icons.map((i) => i.sizes);
  assert.ok(sizes.includes("192x192") && sizes.includes("512x512"));
});

test("PNG icons exist at 192x192 and 512x512, plus SVG and mobile icon", () => {
  assert.deepEqual(pngSize(path.join(web, "icons/icon-192.png")), { w: 192, h: 192 });
  assert.deepEqual(pngSize(path.join(web, "icons/icon-512.png")), { w: 512, h: 512 });
  assert.deepEqual(pngSize(path.join(root, "mobile/assets/icon.png")), { w: 512, h: 512 });
  assert.match(readFileSync(path.join(web, "icons/icon.svg"), "utf8"), /<svg/);
});

test("service worker precaches files that exist", () => {
  const sw = readFileSync(path.join(web, "sw.js"), "utf8");
  const list = sw.match(/const SHELL = \[([\s\S]*?)\]/)[1].match(/"([^"]+)"/g).map((s) => s.slice(1, -1));
  assert.ok(list.length >= 10);
  for (const p of list.filter((x) => x !== "./")) assert.ok(existsSync(path.join(web, p)), p + " should exist in web/");
});

test("index.html and CSS use only relative local asset paths and zero external CDNs", () => {
  const html = readFileSync(path.join(web, "index.html"), "utf8");
  const refs = Array.from(html.matchAll(/(?:href|src)="([^"#]+)"/g)).map((m) => m[1]);
  assert.ok(refs.length >= 4);
  for (const r of refs) {
    assert.ok(!r.startsWith("/"), r + " must be relative");
    assert.ok(!/^https?:/.test(r), r + " must not depend on an external CDN");
    assert.ok(existsSync(path.join(web, r)), r + " must exist");
  }
  const css = readFileSync(path.join(web, "css/styles.css"), "utf8");
  assert.ok(!/url\(\s*['"]?https?:/.test(css) && !/@import/.test(css));
  for (const f of ["js/app.js", "js/calc.js", "sw.js"]) {
    const src = readFileSync(path.join(web, f), "utf8");
    assert.ok(!/from\s+["']https?:/.test(src), f + " imports an external module");
    assert.ok(!/fetch\(\s*["']\//.test(src), f + " uses an absolute fetch path");
  }
});

test("LICENSE is MIT and credits ClayFolks; footer credits ClayFolks", () => {
  const lic = readFileSync(path.join(root, "LICENSE"), "utf8");
  assert.match(lic, /^MIT License/);
  assert.match(lic, /Copyright \(c\) 2026 ClayFolks/);
  const html = readFileSync(path.join(web, "index.html"), "utf8");
  const footer = html.match(/<footer[\s\S]*?<\/footer>/)[0];
  assert.match(footer, /ClayFolks/);
});

test("Pages workflow runs tests then deploys web/", () => {
  const wf = readFileSync(path.join(root, ".github/workflows/pages.yml"), "utf8");
  assert.match(wf, /npm test/);
  assert.match(wf, /path: web/);
  assert.match(wf, /deploy-pages/);
});

test("mobile Expo app has the four tabs and required files", () => {
  for (const f of ["mobile/App.js", "mobile/app.json", "mobile/babel.config.js", "mobile/package.json", "mobile/assets/icon.png", "mobile/src/calc.js"]) {
    assert.ok(existsSync(path.join(root, f)), f);
  }
  const app = readFileSync(path.join(root, "mobile/App.js"), "utf8");
  for (const label of ["Race", "Break-Even", "Corridors", "Saved"]) assert.ok(app.includes('label: "' + label + '"'), label);
});

test("no forbidden content or secrets anywhere in the project", () => {
  const banned = ["isl am", "mus lim", "rama dan", "sher iff", "pol ice", "acad emy", "face book"].map((t) => new RegExp(t.replace(" ", ""), "i"))
    .concat([new RegExp("(?<!import\\.)(?<!-)\\b" + "me" + "ta\\b", "i"), new RegExp("api[_-]?" + "k" + "ey\\s*[:=]", "i")]);
  const files = [];
  (function walk(dir) {
    for (const name of readdirSync(dir)) {
      if (name === "node_modules" || name === ".git") continue;
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (!/\.(png|jpg|jpeg|zip|ico)$/.test(name)) files.push(full);
    }
  })(root);
  for (const f of files) {
    const content = readFileSync(f, "utf8");
    for (const re of banned) {
      const m = content.match(re);
      if (m && !(m[0].toLowerCase() === "me" + "ta" && /<meta/i.test(content.slice(Math.max(0, m.index - 1), m.index + 5)))) {
        assert.fail(path.relative(root, f) + " contains forbidden term: " + m[0]);
      }
    }
  }
});

test("author credit appears only in the manifests, hidden code comments, and this test", () => {
  const credit = ["Made", "by", "Farbod", "Yekta."].join(" ");
  assert.ok(manifest.description.endsWith(credit), "web manifest must end with credit");
  assert.ok(mobileApp.expo.description.endsWith(credit), "mobile app.json must end with credit");
  const html = readFileSync(path.join(web, "index.html"), "utf8");
  assert.ok(html.includes("<!-- " + credit + " -->"), "index.html hidden comment");
  for (const f of ["web/js/app.js", "api/server.js", "mobile/App.js"]) {
    assert.ok(readFileSync(path.join(root, f), "utf8").includes("// " + credit), f + " hidden comment");
  }

  // The credit must never be visible: strip comments from index.html before checking rendered markup.
  const visibleHtml = html.replace(/<!--[\s\S]*?-->/g, "");
  assert.ok(!/Farbod|Yekta/i.test(visibleHtml), "credit visible in index.html markup");

  const allowed = new Set([
    "web/manifest.webmanifest",
    "mobile/app.json",
    "web/index.html",
    "web/js/app.js",
    "api/server.js",
    "mobile/App.js",
    "tests/pwa.test.mjs",
    "web/js/pro-gate.js",
  ]);
  const hits = [];
  (function walk(dir) {
    for (const name of readdirSync(dir)) {
      if (name === "node_modules" || name === ".git" || name === "screenshots") continue;
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) {
        walk(full);
        continue;
      }
      if (/\.(png|jpg|jpeg|zip|ico)$/.test(name)) continue;
      if (/Farbod|Yekta/i.test(readFileSync(full, "utf8"))) hits.push(path.relative(root, full).split(path.sep).join("/"));
    }
  })(root);
  for (const h of hits) assert.ok(allowed.has(h), "unexpected name reference in " + h);
  for (const must of ["web/manifest.webmanifest", "mobile/app.json", "web/index.html", "web/js/app.js", "api/server.js", "mobile/App.js"]) {
    assert.ok(hits.includes(must), must + " should carry the credit");
  }
  for (const f of ["README.md", "LICENSE", "package.json", "mobile/package.json"]) {
    assert.ok(!/Farbod|Yekta/i.test(readFileSync(path.join(root, f), "utf8")), f + " must not contain the name");
  }
});
