// Shared data rules: tag → category/badge, slugs, geometry helpers. Used by the
// build and by the unit tests.
import { readFileSync } from "node:fs";
export const categories = JSON.parse(readFileSync(new URL("../data/categories.json", import.meta.url)));

export function categorize(tags, el = {}) {
  for (const c of categories) {
    for (const [k, v] of c.match) {
      if (tags[k] !== v) continue;
      const req = c.require?.[k];
      if (req && !Object.entries(req).every(([rk, rv]) => tags[rk] === rv)) continue;
      const minHa = c.minAreaHa?.[k];
      if (minHa && !(el.areaHa >= minHa)) continue;
      return c;
    }
    if (c.nameMatch && new RegExp(c.nameMatch).test([tags.name, tags["name:fa"], tags.operator, tags.brand].filter(Boolean).join(" "))) return c;
  }
  return null;
}

export function badges(tags, cat) {
  const out = []; let first = false;
  for (const b of cat.badges) {
    const hit = b.tag ? tags[b.tag] === b.value : new RegExp(b.nameMatch, "i").test(tags.name || "");
    if (hit && !out.includes(b.label)) { out.push(b.label); if (b.first) first = true; }
  }
  return { badges: out, first };
}

export function placeRecord(e, cat) {
  const t = e.tags, b = badges(t, cat);
  return { id: e.type + e.id, cat: cat.en, name: fold(t["name:fa"] || t.name || cat.title), en: t["name:en"] || (t.name && /^[A-Za-z]/.test(t.name) ? t.name : null),
    badges: b.badges, first: b.first ? 1 : 0, street: t["addr:street"] || null, suburb: t["addr:suburb"] || t["addr:neighbourhood"] || t["addr:district"] || null,
    phone: t.phone || t["contact:phone"] || null, hours: t.opening_hours || null, checked: t.check_date || e.ts || null,
    lat: Math.round(e.lat * 1e5) / 1e5, lon: Math.round(e.lon * 1e5) / 1e5, wheelchair: t.wheelchair || null };
}

// OSM wheelchair=* → what we say about it. No tag, or a value we do not know,
// says nothing: silence must never read as "not accessible".
const WHEELCHAIR = new Map([["yes", "مناسب"], ["designated", "مناسب"], ["limited", "دسترسی محدود"], ["no", "نامناسب"]]);
export const wheelchairText = v => WHEELCHAIR.has(v) ? `♿ ویلچر (طبق OSM): ${WHEELCHAIR.get(v)}` : null;
export const wheelchairOk = v => v === "yes" || v === "designated";

// One OSM phone tag can hold several numbers (";", "," or "،"), invisible
// direction marks, Arabic or Persian digits, or something that is no number at
// all. Returns what to show and what to dial for each real number.
export function phoneList(raw, area) {
  const out = new Map();
  const clean = String(raw ?? "").replace(/[‎‏‪-‮⁦-⁩]/g, "").replace(/[۰-۹٠-٩]/g, d => d.charCodeAt(0) & 0xf);
  // Two full numbers are sometimes joined with a hyphen instead of ";".
  for (const part of clean.split(/[;,،]|(?<=\d{8})\s*-\s*(?=\+?\d{8})/)) {
    let text = part.trim();
    if (!/^\+?[\d\s().-]+$/.test(text)) continue;
    // Emergency short codes do not take the country code.
    text = text.replace(/^\+98\s*(1\d\d)$/, "$1");
    // "44463050-70" is a range of lines; appending its tail gives a number nobody has.
    text = text.replace(/(\d{5})(\s*-\s*\d{1,4})+$/, "$1");
    // Seen in OSM: "+98 076…", "98026…", "098214…" and mobiles without their leading 0.
    let tel = text.replace(/[^\d+]/g, "").replace(/^(?:\+980|980?|098)(?=\d{10}$)/, "+98").replace(/^(?=9\d{9}$)/, "0")
      .replace(/^\+(?=(?:21|26|28|31|41|51)\d{8}$)/, "+98");
    // A bare 8-digit number only connects from a landline in the same province; a mobile needs the code.
    if (area) tel = tel.replace(/^(?:\+98)?(?=[2-9]\d{7}$)/, area);
    if (tel.length >= 3 && !out.has(tel)) out.set(tel, { text, tel });
  }
  return [...out.values()];
}

// One landline code per province (en.wikipedia "Telephone numbers in Iran", read 2026-12-01).
// Deriving them from the recorded numbers missed provinces with too few of them.
const AREA_CODES = new Map(Object.entries({
  "مازندران": "011", "گیلان": "013", "گلستان": "017", "تهران": "021", "سمنان": "023", "زنجان": "024", "قم": "025", "البرز": "026",
  "قزوین": "028", "اصفهان": "031", "کرمان": "034", "یزد": "035", "چهارمحال و بختیاری": "038", "آذربایجان شرقی": "041",
  "آذربایجان غربی": "044", "اردبیل": "045", "خراسان رضوی": "051", "سیستان و بلوچستان": "054", "خراسان جنوبی": "056",
  "خراسان شمالی": "058", "خوزستان": "061", "لرستان": "066", "فارس": "071", "کهگیلویه و بویر احمد": "074", "هرمزگان": "076",
  "بوشهر": "077", "همدان": "081", "کرمانشاه": "083", "ایلام": "084", "مرکزی": "086", "کردستان": "087",
}));
export const areaCodeOf = province => AREA_CODES.get(String(province ?? "").replace(/^استان /, "")) ?? null;

// Arabic kaf/yeh → Persian, so «شيراز» and «شیراز» are one name.
export const fold = s => s.normalize("NFC").replace(/[كک]/g, "ک").replace(/[يی]/g, "ی").trim();
// Persian slug: fold, drop ZWNJ and punctuation, spaces → "-".
export const slugify = s => s.normalize("NFC").replace(/[كک]/g, "ک").replace(/[يی]/g, "ی").replace(/‌/g, "").replace(/[()،,.:'"«»]/g, "").trim().replace(/\s+/g, "-");
export const asciiSlug = (s, fallback) => { const a = s.normalize("NFKD").replace(/[^\x20-\x7e]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); return a || `city-${fallback}`; };

export function pointInRings(lat, lon, rings) {
  let inside = false;
  for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [yi, xi] = ring[i], [yj, xj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
export function distanceKm(lat1, lon1, lat2, lon2) {
  const r = Math.PI / 180, dLat = (lat2 - lat1) * r, dLon = (lon2 - lon1) * r;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}
