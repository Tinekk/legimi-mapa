// Wspólne funkcje: pobieranie i parsowanie tabeli kodów Legimi.
export const SOURCE_URL = "https://biblioteka.krakow.pl/legimi_stat/index.html";
export const BASE_URL = "https://biblioteka.krakow.pl";

const decode = (s) =>
  s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");

const text = (html) => decode(html.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();

export async function fetchSource() {
  const res = await fetch(`${SOURCE_URL}?t=${Date.now()}`, {
    headers: { "User-Agent": "legimi-mapa (github actions)" },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} przy pobieraniu ${SOURCE_URL}`);
  return res.text();
}

export function parse(html) {
  const rows = [...html.matchAll(/<tr class="table-row">([\s\S]*?)<\/tr>/g)];
  const branches = rows.map(([, row]) => {
    const tds = [...row.matchAll(/<td([^>]*)>([\s\S]*?)<\/td>/g)];
    const nameCell = tds[1]?.[2] ?? "";
    const legimiCell = tds.find(([, attrs]) => attrs.includes("number-of-codes-value-legimi"));
    // adres: ostatnia widoczna komórka
    const addrCell = tds.filter(([, attrs]) => !attrs.includes("display:none")).at(-1)?.[2] ?? "";
    const href = nameCell.match(/href="([^"]+)"/)?.[1] ?? null;
    const rawAddress = text(addrCell);
    const noteMatch = rawAddress.match(/\((.*)\)\s*$/);
    const note = noteMatch ? noteMatch[1].trim() : null;
    const address = noteMatch ? rawAddress.replace(noteMatch[0], "").trim() : rawAddress;
    return {
      id: text(nameCell),
      name: text(nameCell),
      url: href ? new URL(href, BASE_URL).href : null,
      codes: Number.parseInt(text(legimiCell?.[2] ?? ""), 10),
      address,
      note,
    };
  });
  const updatedAt = html.match(/Ostatnia aktualizacja:\s*([0-9-]+ [0-9:]+)/)?.[1] ?? null;
  return { updatedAt, branches };
}
