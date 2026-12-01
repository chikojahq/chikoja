// Wheelchair access as recorded on OSM: shown on the place, filterable, and in the offline pack.
// A place without the tag must say nothing: "unknown" read as "not accessible" would mislead.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { place } from "../src/html.mjs";
import { categories } from "../src/data.mjs";
import { startDev } from "./helpers.mjs";

const rec = wheelchair => ({ id: "n1", name: "x", en: null, badges: [], street: null, suburb: null, phone: null, hours: null, checked: null, lat: 1, lon: 2, wheelchair });

test("each OSM value gets its own wording; unknown values show nothing", () => {
  const cases = { yes: "مناسب", designated: "مناسب", limited: "دسترسی محدود", no: "نامناسب" };
  for (const [value, word] of Object.entries(cases)) assert.match(place(rec(value)), new RegExp(`ویلچر \\(طبق OSM\\): ${word}<`), value);
  for (const value of [null, undefined, "unknown", "constructor"]) assert.doesNotMatch(place(rec(value)), /ویلچر|data-wc/, String(value));
  assert.match(place(rec("yes")), / data-wc[ >]/);
  assert.doesNotMatch(place(rec("limited")), /data-wc[ >=]/, "the filter means fully accessible");
});

// A real category page that has the filter box (more than 8 places) and some, not all, accessible.
async function sample() {
  const { cities } = JSON.parse(await readFile("data/build/cities.json", "utf8"));
  for (const c of cities) {
    const { places } = JSON.parse(await readFile(`data/build/city/${c.en}.json`, "utf8"));
    for (const cat of categories) {
      const items = places.filter(p => p.cat === cat.en);
      const yes = items.filter(p => ["yes", "designated"].includes(p.wheelchair)).length;
      if (items.length > 8 && yes > 0 && yes < items.length) return { c, cat, all: items.length, yes };
    }
  }
  assert.fail("no page in the data has accessible places");
}

let dev, browser, s;
before(async () => { s = await sample(); dev = await startDev(); browser = await chromium.launch(); });
after(async () => { await browser?.close(); dev?.stop(); });

test("the category page filters to wheelchair-accessible places", async () => {
  const page = await browser.newPage();
  await page.goto(dev.base + encodeURI(`/${s.c.slug}/${s.cat.slug}/`));
  const visible = () => page.locator(".place:not(.hidden)").count();
  assert.equal(await visible(), s.all);
  const chip = page.locator(".chip[data-wheelchair]");
  assert.equal(await chip.count(), 1);
  await chip.click({ timeout: 5000 });
  assert.equal(await visible(), s.yes);
  await chip.click();
  assert.equal(await visible(), s.all);
  await page.close();
});

test("short lists with an accessible place get the filter too, and it says what it hides", async () => {
  const { cities } = JSON.parse(await readFile("data/build/cities.json", "utf8"));
  let found;
  for (const c of cities) {
    const { places } = JSON.parse(await readFile(`data/build/city/${c.en}.json`, "utf8"));
    for (const cat of categories) {
      const items = places.filter(p => p.cat === cat.en), yes = items.filter(p => ["yes", "designated"].includes(p.wheelchair)).length;
      if (!found && yes > 0 && yes < items.length && items.length <= 8) found = { c, cat, all: items.length, yes };
    }
  }
  assert.ok(found, "no short list with accessible places in the data");
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(dev.base + encodeURI(`/${found.c.slug}/${found.cat.slug}/`));
  const note = page.locator("[data-wc-note]");
  assert.equal(await page.locator(".chip[data-wheelchair]").count(), 1);
  assert.equal(await note.isVisible(), false);
  await page.click(".chip[data-wheelchair]", { timeout: 5000 });
  assert.equal(await page.locator(".place:not(.hidden)").count(), found.yes);
  assert.equal(await note.isVisible(), true);
  assert.match(await note.textContent(), /بدون اطلاعات/);
  assert.deepEqual(errors, []);
  await page.close();
});

test("the offline pack carries the wheelchair line", async () => {
  assert.match(await readFile(`dist/packs/${s.c.en}.html`, "utf8"), /ویلچر \(طبق OSM\): مناسب</);
});
