// Geokoduje (Nominatim / OpenStreetMap) filie, których brakuje w site/locations.json.
// Darmowe, ale limit to 1 zapytanie/s – dlatego wyniki trzymamy w repo.
import { readFile, writeFile } from "node:fs/promises";
import { fetchSource, parse } from "./lib.mjs";

const file = new URL("../site/locations.json", import.meta.url);
const KRAKOW = { minLat: 49.95, maxLat: 50.13, minLng: 19.78, maxLng: 20.22 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const locations = JSON.parse(await readFile(file, "utf8").catch(() => "{}"));
const { branches } = parse(await fetchSource());
const todo = branches.filter((b) => !locations[b.id]);
if (!todo.length) {
  console.log("Wszystkie filie mają współrzędne.");
  process.exit(0);
}

// "ul. ks. K. Siemaszki 31" -> "Siemaszki 31", "Al. 29 Listopada 59" -> "aleja 29 Listopada 59"
function variants(address) {
  const a = address.replace(/\s+/g, " ").trim();
  const noPrefix = a
    .replace(/^ul\.\s*/i, "")
    .replace(/^al\.\s*/i, "aleja ")
    .replace(/^pl\.\s*/i, "plac ")
    .replace(/^os\.\s*/i, "osiedle ");
  const noTitles = noPrefix.replace(/\b(ks|gen|por|św|prof|dr)\.\s*/gi, "");
  const noInitials = noTitles.replace(/\b(?:[A-ZŁŚŻŹĆŃÓ]\.){1,2}\s*/gu, "");
  const streetOnly = noInitials.replace(/\s+\d+[\w/]*$/u, "");
  return [...new Set([noTitles, noInitials, streetOnly])];
}

async function geocode(street) {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.search = new URLSearchParams({ street, city: "Kraków", country: "Polska", format: "jsonv2", limit: "1" });
  const res = await fetch(url, { headers: { "User-Agent": "legimi-mapa/1.0" } });
  await sleep(1100);
  if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`);
  const [hit] = await res.json();
  if (!hit) return null;
  const lat = Number(hit.lat), lng = Number(hit.lon);
  const inKrakow = lat > KRAKOW.minLat && lat < KRAKOW.maxLat && lng > KRAKOW.minLng && lng < KRAKOW.maxLng;
  return inKrakow ? { lat, lng } : null;
}

let changed = false;
for (const b of todo) {
  // ten sam adres co inna, już zgeokodowana filia
  const twin = branches.find((o) => o.address === b.address && locations[o.id]);
  if (twin) {
    locations[b.id] = { ...locations[twin.id] };
    changed = true;
    continue;
  }
  const vs = variants(b.address);
  for (const [i, q] of vs.entries()) {
    const hit = await geocode(q);
    if (hit) {
      const approx = i === vs.length - 1 && q !== vs[0];
      locations[b.id] = { ...hit, address: b.address, query: q, ...(approx ? { approx: true } : {}) };
      changed = true;
      console.log(`${approx ? "~" : "✓"} ${b.name}: ${q} -> ${hit.lat}, ${hit.lng}`);
      break;
    }
  }
  if (!locations[b.id]) console.warn(`✗ ${b.name}: nie znaleziono "${b.address}"`);
}

if (changed) {
  const sorted = Object.fromEntries(Object.entries(locations).sort(([a], [b]) => a.localeCompare(b, "pl", { numeric: true })));
  await writeFile(file, JSON.stringify(sorted, null, 1) + "\n");
}
