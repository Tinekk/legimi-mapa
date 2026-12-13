// Pobiera tabelę kodów Legimi i zapisuje site/data.json (z dołączonymi współrzędnymi).
import { readFile, writeFile } from "node:fs/promises";
import { fetchSource, parse, SOURCE_URL } from "./lib.mjs";

const root = new URL("../site/", import.meta.url);
const MIN_ROWS = 30;

const { updatedAt, branches } = parse(await fetchSource());
if (branches.length < MIN_ROWS) {
  throw new Error(`Znaleziono tylko ${branches.length} wierszy (min. ${MIN_ROWS}) – czy zmienił się format strony?`);
}
const bad = branches.filter((b) => !Number.isFinite(b.codes));
if (bad.length) throw new Error(`Nie udało się odczytać liczby kodów: ${bad.map((b) => b.name).join(", ")}`);

let locations = {};
try {
  locations = JSON.parse(await readFile(new URL("locations.json", root), "utf8"));
} catch {
  console.warn("Brak site/locations.json – uruchom scripts/geocode.mjs");
}

const out = {
  source: SOURCE_URL,
  updatedAt,
  branches: branches.map((b) => {
    const loc = locations[b.id];
    return { ...b, lat: loc?.lat ?? null, lng: loc?.lng ?? null };
  }),
};

// Zapisujemy tylko, gdy coś się zmieniło (żeby nie robić pustych commitów).
const file = new URL("data.json", root);
const prev = await readFile(file, "utf8").catch(() => null);
const next = JSON.stringify(out, null, 1) + "\n";
if (prev !== next) {
  await writeFile(file, next);
  console.log(`Zapisano data.json: ${branches.length} filii, aktualizacja ${updatedAt}`);
} else {
  console.log("Bez zmian.");
}
const missing = out.branches.filter((b) => b.lat == null).map((b) => b.name);
if (missing.length) console.warn(`Bez współrzędnych: ${missing.join(", ")}`);
