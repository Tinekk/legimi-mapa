# Kody Legimi – mapa filii Biblioteki Kraków

Mapa pokazuje, ile kodów Legimi zostało w każdej filii Biblioteki Kraków
(źródło: <https://biblioteka.krakow.pl/legimi_stat/index.html>).

**Strona:** https://tinekk.github.io/legimi-mapa/

- 🟥 0 kodów · 🟨 1–9 · 🟩 10+
- przełącznik „Pokaż tylko dostępne” ukrywa filie bez kodów

## Jak to działa
Biblioteka nie udostępnia API, więc GitHub Action (`.github/workflows/update.yml`)
co godzinę w godzinach 8–18 (czasu polskiego) pobiera tabelę HTML (`scripts/scrape.mjs`), zapisuje `site/data.json`
i publikuje katalog `site/` na GitHub Pages. Mapa: Leaflet + OpenStreetMap.
Wszystko jest darmowe, bez kluczy API.

Współrzędne filii są w `site/locations.json`. Wyznaczono je jednorazowo przez Nominatim
(`scripts/geocode.mjs`, który uruchamia się też automatycznie dla nowych filii).
Błędny punkt można poprawić ręcznie w tym pliku.

## Lokalnie
```sh
node scripts/scrape.mjs
python3 -m http.server -d site 8000
```
