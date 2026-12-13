"use strict";

const REFRESH_MS = 10 * 60 * 1000; // dane odświeża GitHub Action (co godzinę, 8–18)
const STALE_MS = 3 * 60 * 60 * 1000; // ostrzeżenie, gdy dane są starsze niż 3 h…
const ACTIVE_HOURS = [9, 19]; // …ale tylko w godzinach, w których dane powinny się aktualizować
const STORAGE_KEY = "legimi-only-available";

const map = L.map("map", { zoomControl: true }).setView([50.0614, 19.9366], 12);
L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · dane: <a href="https://biblioteka.krakow.pl/legimi_stat/index.html">Biblioteka Kraków</a>',
}).addTo(map);

const layer = L.layerGroup().addTo(map);
const onlyAvailable = document.getElementById("onlyAvailable");
const meta = document.getElementById("meta");
const list = document.getElementById("list");
const panel = document.getElementById("panel");
const panelToggle = document.getElementById("panelToggle");
const panelTitle = document.getElementById("panelTitle");

let data = null;
let markers = new Map(); // id -> marker
let firstRender = true;

const level = (n) => (n <= 0 ? "red" : n < 10 ? "yellow" : "green");
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function codesLabel(n) {
  if (n === 1) return "kod";
  const d = n % 10, t = n % 100;
  return d >= 2 && d <= 4 && (t < 12 || t > 14) ? "kody" : "kodów";
}

// Filie pod tym samym adresem (np. F45, F56) rozsuwamy, żeby oba boxy były widoczne.
function withOffsets(branches) {
  const groups = new Map();
  for (const b of branches) {
    if (b.lat == null) continue;
    const key = `${b.lat.toFixed(5)},${b.lng.toFixed(5)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(b);
  }
  const out = [];
  for (const group of groups.values()) {
    group.forEach((b, i) => {
      const shift = (i - (group.length - 1) / 2) * 0.0006;
      out.push({ ...b, mLat: b.lat, mLng: b.lng + shift });
    });
  }
  return out;
}

function popupHtml(b) {
  const lvl = level(b.codes);
  return `<div class="popup">
    <h3>${esc(b.name)}</h3>
    <p class="codes codes--${lvl}">${b.codes} ${codesLabel(b.codes)}</p>
    <p>${esc(b.address)}</p>
    ${b.note ? `<p class="note">${esc(b.note)}</p>` : ""}
    <p>
      ${b.url ? `<a href="${esc(b.url)}" target="_blank" rel="noopener">Strona filii</a> · ` : ""}
      <a href="https://www.openstreetmap.org/directions?to=${b.lat},${b.lng}" target="_blank" rel="noopener">Trasa</a>
    </p>
  </div>`;
}

function render() {
  if (!data) return;
  const only = onlyAvailable.checked;
  const visible = data.branches.filter((b) => !only || b.codes > 0);

  layer.clearLayers();
  markers = new Map();
  for (const b of withOffsets(visible)) {
    const lvl = level(b.codes);
    const icon = L.divIcon({
      className: "marker",
      html: `<div class="marker__box marker__box--${lvl}" title="${esc(b.name)}">${b.codes}</div>`,
      iconSize: [0, 0],
      popupAnchor: [0, -34],
    });
    const m = L.marker([b.mLat, b.mLng], {
      icon,
      title: `${b.name}: ${b.codes}`,
      // dostępne zawsze na wierzchu
      zIndexOffset: b.codes > 0 ? 1000 + b.codes : 0,
    }).bindPopup(popupHtml(b));
    m.addTo(layer);
    markers.set(b.id, m);
  }

  renderList();

  if (firstRender && only && visible.some((b) => b.lat != null)) {
    const pts = visible.filter((b) => b.lat != null).map((b) => [b.lat, b.lng]);
    if (pts.length > 1) map.fitBounds(pts, { padding: [60, 60], maxZoom: 14 });
    else map.setView(pts[0], 14);
  }
  firstRender = false;
}

function renderList() {
  const available = data.branches.filter((b) => b.codes > 0).sort((a, b) => b.codes - a.codes);
  const total = available.reduce((s, b) => s + b.codes, 0);
  panelTitle.textContent = available.length
    ? `Dostępne teraz: ${total} w ${available.length} ${available.length === 1 ? "filii" : "filiach"}`
    : "Brak dostępnych kodów";
  const noCoords = data.branches.filter((b) => b.lat == null);

  list.innerHTML =
    (available.length
      ? available
          .map(
            (b) => `<li><button data-id="${esc(b.id)}">
              <span class="box box--${level(b.codes)}">${b.codes}</span>
              <span>${esc(b.name)}<small>${esc(b.address)}${b.lat == null ? " (brak na mapie)" : ""}</small></span>
            </button></li>`
          )
          .join("")
      : `<li class="panel__empty">Wszystkie kody rozdane – zajrzyj później.</li>`) +
    (noCoords.length
      ? `<li class="panel__empty">Bez lokalizacji: ${noCoords.map((b) => esc(b.name)).join(", ")}</li>`
      : "");
}

list.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-id]");
  if (!btn) return;
  const m = markers.get(btn.dataset.id);
  if (!m) return;
  map.setView(m.getLatLng(), Math.max(map.getZoom(), 15));
  m.openPopup();
  if (window.matchMedia("(max-width: 640px)").matches) setCollapsed(true);
});

function setCollapsed(collapsed) {
  panel.classList.toggle("is-collapsed", collapsed);
  panelToggle.setAttribute("aria-expanded", String(!collapsed));
}
panelToggle.addEventListener("click", () => setCollapsed(!panel.classList.contains("is-collapsed")));
if (window.matchMedia("(max-width: 640px)").matches) setCollapsed(true);

function renderMeta() {
  // "2026-12-13 15:57:05" to czas lokalny (Polska)
  const updated = data.updatedAt ? new Date(data.updatedAt.replace(" ", "T")) : null;
  const hourPL = Number(new Intl.DateTimeFormat("pl-PL", { hour: "numeric", hourCycle: "h23", timeZone: "Europe/Warsaw" }).format(new Date()));
  const activeNow = hourPL >= ACTIVE_HOURS[0] && hourPL <= ACTIVE_HOURS[1];
  const stale = updated && activeNow && Date.now() - updated.getTime() > STALE_MS;
  meta.textContent = updated
    ? `Ostatnia aktualizacja: ${updated.toLocaleString("pl-PL", { dateStyle: "short", timeStyle: "short" })}${stale ? " – dane mogą być nieaktualne" : ""} · odświeżane co godzinę, 8–18`
    : "Brak informacji o aktualizacji";
  meta.classList.toggle("is-stale", Boolean(stale));
}

async function load() {
  try {
    const res = await fetch(`data.json?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    data = await res.json();
    renderMeta();
    render();
  } catch (err) {
    console.error(err);
    if (!data) meta.textContent = "Nie udało się wczytać danych. Spróbuj odświeżyć stronę.";
  }
}

onlyAvailable.checked = localStorage.getItem(STORAGE_KEY) === "1";
onlyAvailable.addEventListener("change", () => {
  localStorage.setItem(STORAGE_KEY, onlyAvailable.checked ? "1" : "0");
  render();
});

load();
setInterval(load, REFRESH_MS);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") load();
});
