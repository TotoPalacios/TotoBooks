// catalog loading, graph indexing, search, and filter predicates

export const TIER_ORDER = ["imperdible", "recomendado", "curioso", "por-leer"];

export const TIER_META = {
  imperdible: { label: "Imperdible", short: "Imperdible", desc: "Los que recomiendo primero." },
  recomendado: { label: "Muy bueno", short: "Muy bueno", desc: "Lecturas sólidas que suman." },
  curioso: { label: "Para chusmear", short: "Curioso", desc: "Ideas sueltas o livianas." },
  "por-leer": { label: "Por leer (en lista)", short: "Por leer", desc: "Pendientes que quiero encarar." }
};

export function normalizeText(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export async function loadCatalog() {
  const res = await fetch("./data/catalog.json");
  if (!res.ok) {
    throw new Error(`No se pudo cargar data/catalog.json (${res.status}).`);
  }
  const raw = await res.json();
  return indexCatalog(raw);
}

export function indexCatalog(raw) {
  const linesByCode = new Map();
  const linesBySlug = new Map();
  for (const line of raw.lines) {
    linesByCode.set(line.code, line);
    linesBySlug.set(line.slug, line);
  }

  const booksBySlug = new Map();
  const childrenBySlug = new Map();
  const searchIndex = new Map();

  for (const book of raw.books) {
    booksBySlug.set(book.slug, book);
    childrenBySlug.set(book.slug, []);
    const haystack = normalizeText([
      book.title,
      book.subtitleEs || "",
      book.author,
      (book.tags || []).join(" "),
      book.personalNote || "",
      book.synopsis || ""
    ].join(" "));
    searchIndex.set(book.slug, haystack);
  }

  for (const book of raw.books) {
    if (book.from && childrenBySlug.has(book.from)) {
      childrenBySlug.get(book.from).push(book);
    }
  }

  // sort children deterministically by zone then title
  for (const [, list] of childrenBySlug) {
    list.sort((a, b) => a.zone - b.zone || a.title.localeCompare(b.title, "es"));
  }

  const routesBySlug = new Map();
  const routesByBookSlug = new Map();
  for (const route of raw.routes) {
    routesBySlug.set(route.slug, route);
    for (const stop of route.stops) {
      if (!routesByBookSlug.has(stop.bookSlug)) {
        routesByBookSlug.set(stop.bookSlug, []);
      }
      routesByBookSlug.get(stop.bookSlug).push(route);
    }
  }

  const origin = booksBySlug.get(raw.meta.originSlug);
  const recCount = raw.books.filter((b) => b.status === "recomendado").length;
  const wishCount = raw.books.filter((b) => b.status === "por-leer").length;

  function getLineForBook(book) {
    if (!book || book.isOrigin || book.line === "KM0") {
      return { code: "KM0", slug: "km0", name: "Kilómetro 0", shortName: "KM 0", hex: "#f4efe4", colorVar: "--ink-km0" };
    }
    return linesByCode.get(book.line) || null;
  }

  function getPathFromOrigin(slug) {
    const chain = [];
    const seen = new Set();
    let curr = booksBySlug.get(slug);
    while (curr && !seen.has(curr.slug)) {
      seen.add(curr.slug);
      chain.push(curr);
      if (!curr.from) break;
      curr = booksBySlug.get(curr.from);
    }
    return chain.reverse();
  }

  function getBooksForLine(lineCode, includeTransfers = true) {
    return raw.books.filter((b) => {
      if (b.isOrigin) return false;
      if (b.line === lineCode) return true;
      return includeTransfers && Array.isArray(b.combinations) && b.combinations.includes(lineCode);
    });
  }

  function matchesLine(book, activeLineSlug) {
    if (!activeLineSlug) return true;
    const line = linesBySlug.get(activeLineSlug);
    if (!line) return true;
    if (book.isOrigin) return true;
    if (book.line === line.code) return true;
    return Array.isArray(book.combinations) && book.combinations.includes(line.code);
  }

  function matchesFilters(book, { activeLineSlug, activeTiers, query }) {
    if (!matchesLine(book, activeLineSlug)) return false;
    if (!book.isOrigin && !activeTiers.has(book.tier)) return false;
    if (query) {
      const q = normalizeText(query);
      if (q) {
        const hay = searchIndex.get(book.slug) || "";
        const tokens = q.split(/\s+/);
        for (const t of tokens) {
          if (!hay.includes(t)) return false;
        }
      }
    }
    return true;
  }

  function searchBooks(query, limit = 10) {
    const q = normalizeText(query);
    if (!q) return [];
    const tokens = q.split(/\s+/);
    const scored = [];
    for (const book of raw.books) {
      const titleNorm = normalizeText(book.title);
      const subNorm = normalizeText(book.subtitleEs || "");
      const authorNorm = normalizeText(book.author);
      const hay = searchIndex.get(book.slug) || "";
      if (!tokens.every((t) => hay.includes(t))) continue;

      let score = 0;
      if (titleNorm === q) score += 100;
      else if (titleNorm.startsWith(q)) score += 60;
      else if (titleNorm.includes(q)) score += 40;
      if (subNorm.includes(q)) score += 25;
      if (authorNorm.includes(q)) score += 20;
      if (book.tier === "imperdible") score += 4;
      scored.push({ book, score });
    }
    scored.sort((a, b) => b.score - a.score || a.book.title.localeCompare(b.book.title, "es"));
    return scored.slice(0, limit).map((x) => x.book);
  }

  function countTiers(activeLineSlug) {
    const counts = { imperdible: 0, recomendado: 0, curioso: 0, "por-leer": 0 };
    for (const book of raw.books) {
      if (book.isOrigin) continue;
      if (!matchesLine(book, activeLineSlug)) continue;
      counts[book.tier] = (counts[book.tier] || 0) + 1;
    }
    return counts;
  }

  function getZoneLabel(zone) {
    if (zone === 0) return "Kilómetro 0";
    const found = raw.zones.find((z) => z.zone === zone);
    return found ? `Zona ${zone} · ${found.label}` : `Zona ${zone}`;
  }

  return {
    meta: raw.meta,
    zones: raw.zones,
    lines: raw.lines,
    books: raw.books,
    routes: raw.routes,
    origin,
    recCount,
    wishCount,
    linesByCode,
    linesBySlug,
    booksBySlug,
    childrenBySlug,
    routesBySlug,
    routesByBookSlug,
    getLineForBook,
    getPathFromOrigin,
    getBooksForLine,
    matchesLine,
    matchesFilters,
    searchBooks,
    countTiers,
    getZoneLabel
  };
}
