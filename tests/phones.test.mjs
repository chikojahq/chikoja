// OSM puts several numbers, invisible direction marks and Arabic digits into one
// phone tag; rendered as-is that was one unusable, overflowing call button (#27).
import { test } from "node:test";
import assert from "node:assert/strict";
import { place } from "../src/html.mjs";
import * as data from "../src/data.mjs";
import { readFileSync } from "node:fs";
const { phoneList, areaCode } = data;

const render = (phone, area) => place({ id: "n1", name: "x", en: null, badges: [], street: null, suburb: null, phone, hours: null, checked: null, lat: 1, lon: 2, wheelchair: null }, { area });
const dials = phone => [...render(phone).matchAll(/href="tel:([^"]*)"/g)].map(m => m[1]);

test("one call button per number, each dialable", () => {
  const cases = [
    ["+98 86 3325 5556;+98 86 3325 5557", ["+988633255556", "+988633255557"]],
    ["01344545566,01344557777", ["01344545566", "01344557777"]],
    ["+988138266119 ، +988138256120", ["+988138266119", "+988138256120"]],
    ["‫‪56369871‬‬;56346261", ["56369871", "56346261"]],
    ["021٤٦٨٤٠٠٠٥", ["02146840005"]],
    ["+98 125;+98 86 33425108", ["125", "+988633425108"]],
    ["021-5517 (3333)", ["02155173333"]],
    ["56346261;56346261", ["56346261"]],
  ];
  for (const [raw, want] of cases) assert.deepEqual(dials(raw), want, raw);
});

test("a value that is not a phone number gives no button and no phone filter", () => {
  for (const raw of ["http://pastornohospital.com/", "", null]) {
    assert.deepEqual(dials(raw), [], String(raw));
    assert.doesNotMatch(render(raw), /data-phone/, String(raw));
  }
});

test("a range dials its first number, and two hyphen-joined numbers get a button each", () => {
  const tels = raw => phoneList(raw).map(n => n.tel);
  assert.deepEqual(tels("۳۳۱۲۰۰۷۶-۹"), ["33120076"]);
  assert.deepEqual(tels("44463050-70"), ["44463050"]);
  assert.deepEqual(tels("+982136131000-2000-3000"), ["+982136131000"]);
  assert.deepEqual(tels("42654574-42653753"), ["42654574", "42653753"]);
  // Hyphens that only separate the area code or digit groups must survive.
  assert.deepEqual(tels("021-33120076"), ["02133120076"]);
  assert.deepEqual(tels("021-6634-5678"), ["02166345678"]);
});

test("a wrong country prefix or a missing mobile zero is corrected in what gets dialled", () => {
  const tels = raw => phoneList(raw).map(n => n.tel);
  assert.deepEqual(tels("+98 076 3333 3392"), ["+987633333392"]);
  assert.deepEqual(tels("9802633418841"), ["+982633418841"]);
  assert.deepEqual(tels("0982136470892"), ["+982136470892"]);
  assert.deepEqual(tels("9033002859"), ["09033002859"]);
  // "+21 …" is a Tehran number without the 98; as written it dials abroad.
  assert.deepEqual(tels("+2155728689"), ["+982155728689"]);
  assert.deepEqual(tels("+5144238608"), ["+985144238608"]);
  for (const ok of ["00982144065532", "02177975900", "+989121234567", "+982144065532"]) assert.deepEqual(tels(ok), [ok]);
});

test("an 8-digit local number is dialled with its province's area code", () => {
  const tels = (raw, area) => phoneList(raw, area).map(n => n.tel);
  assert.deepEqual(tels("88511234", "021"), ["02188511234"]);
  assert.deepEqual(phoneList("88511234", "021")[0].text, "88511234");
  assert.deepEqual(tels("88511234"), ["88511234"]);
  for (const other of ["115", "42046", "02188511234", "+982188511234", "09121234567"]) assert.deepEqual(tels(other, "021"), [other]);
  assert.match(render("88511234", "021"), /href="tel:02188511234"/);
});

test("an area code is only taken when the province's numbers clearly agree", () => {
  const n = (code, count) => Array.from({ length: count }, (_, i) => `+98 ${code} ${30000000 + i}`);
  assert.equal(areaCode(n("51", 20)), "051");
  assert.equal(areaCode([...n("51", 19), ...n("21", 1)]), "051");
  assert.equal(areaCode([...n("51", 12), ...n("21", 8)]), null);
  assert.equal(areaCode(n("51", 9)), null);
  assert.equal(areaCode(["09121234567", "115", null]), null);
});

test("built pages dial local numbers with the area code", () => {
  const { cities } = JSON.parse(readFileSync("data/build/cities.json"));
  const tehran = cities.find(c => c.en === "tehran");
  assert.equal(tehran.area, "021");
  const pack = readFileSync("dist/packs/tehran.html", "utf8");
  assert.ok(pack.includes('href="tel:021'));
  assert.doesNotMatch(pack, /href="tel:[2-9]\d{7}"/);
});
