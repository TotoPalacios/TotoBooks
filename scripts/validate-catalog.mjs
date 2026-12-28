import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const catalogPath = path.resolve(here, "../data/catalog.json");

const raw = fs.readFileSync(catalogPath, "utf8");
const errors = [];

// guard against em/en dashes sneaking into edits made on the web
if (/[\u2013\u2014]/.test(raw)) {
  errors.push("catalog.json contains em dash (U+2014) or en dash (U+2013). use ASCII '-' instead.");
}

let catalog;
try {
  catalog = JSON.parse(raw);
} catch (err) {
  console.error("failed to parse data/catalog.json:", err.message);
  process.exit(1);
}

const { meta, zones, lines, books, routes } = catalog;
if (!meta || !meta.originSlug) errors.push("meta.originSlug is required.");
if (!Array.isArray(zones) || zones.length !== 4) errors.push("zones must be an array of 4 entries.");
if (!Array.isArray(lines) || lines.length === 0) errors.push("lines must be a non-empty array.");
if (!Array.isArray(books) || books.length === 0) errors.push("books must be a non-empty array.");
if (!Array.isArray(routes) || routes.length === 0) errors.push("routes must be a non-empty array.");

const lineCodes = new Set();
const lineSlugs = new Set();
for (const line of lines || []) {
  for (const field of ["code", "slug", "name", "shortName", "colorVar", "hex", "description"]) {
    if (!line[field]) errors.push(`line ${line.code || "?"} missing field "${field}".`);
  }
  if (lineCodes.has(line.code)) errors.push(`duplicate line code: ${line.code}`);
  if (lineSlugs.has(line.slug)) errors.push(`duplicate line slug: ${line.slug}`);
  lineCodes.add(line.code);
  lineSlugs.add(line.slug);
}

const validStatuses = new Set(["recomendado", "por-leer"]);
const validTiers = new Set(["imperdible", "recomendado", "curioso", "por-leer"]);
const validFormats = new Set(["Libro", "Ensayo", "Paper", "Cuento", "Historieta"]);
const bookSlugs = new Set();
const booksBySlug = new Map();

for (const book of books || []) {
  for (const field of ["slug", "title", "author", "year", "format", "status", "tier", "line", "personalNote", "synopsis"]) {
    if (book[field] === undefined || book[field] === null || book[field] === "") {
      errors.push(`book ${book.slug || "?"} missing field "${field}".`);
    }
  }
  if (bookSlugs.has(book.slug)) errors.push(`duplicate book slug: ${book.slug}`);
  bookSlugs.add(book.slug);
  booksBySlug.set(book.slug, book);

  if (!validStatuses.has(book.status)) {
    errors.push(`book ${book.slug} has invalid status "${book.status}".`);
  }
  if (!validTiers.has(book.tier)) {
    errors.push(`book ${book.slug} has invalid tier "${book.tier}".`);
  }
  if (!validFormats.has(book.format)) {
    errors.push(`book ${book.slug} has invalid format "${book.format}".`);
  }
  if (book.status === "por-leer" && book.tier !== "por-leer") {
    errors.push(`book ${book.slug} has status "por-leer" so tier must be "por-leer" (got "${book.tier}").`);
  }
  if (book.status === "recomendado" && book.tier === "por-leer") {
    errors.push(`book ${book.slug} has status "recomendado" but tier "por-leer".`);
  }
  if (book.isOrigin) {
    if (book.line !== "KM0" || book.zone !== 0) {
      errors.push(`origin book ${book.slug} must have line="KM0" and zone=0.`);
    }
  } else {
    if (!lineCodes.has(book.line)) {
      errors.push(`book ${book.slug} references unknown line "${book.line}".`);
    }
    if (![1, 2, 3, 4].includes(book.zone)) {
      errors.push(`book ${book.slug} must have zone in 1..4 (got ${book.zone}).`);
    }
  }
  if (Array.isArray(book.combinations)) {
    for (const c of book.combinations) {
      if (!lineCodes.has(c)) {
        errors.push(`book ${book.slug} has unknown combination line "${c}".`);
      }
    }
  }
}

if (meta?.originSlug && !booksBySlug.has(meta.originSlug)) {
  errors.push(`meta.originSlug "${meta.originSlug}" does not exist in books.`);
}

// verify every book chains back to originSlug with no cycles
for (const book of books || []) {
  if (book.slug === meta?.originSlug) {
    if (book.from !== null) errors.push(`origin book ${book.slug} must have from: null.`);
    continue;
  }
  if (!book.from || !booksBySlug.has(book.from)) {
    errors.push(`book ${book.slug} has missing or invalid from "${book.from}".`);
    continue;
  }
  const seen = new Set([book.slug]);
  let curr = book.from;
  let steps = 0;
  while (curr && curr !== meta.originSlug) {
    if (seen.has(curr)) {
      errors.push(`cycle detected in "from" chain starting at ${book.slug} (revisited ${curr}).`);
      break;
    }
    const parent = booksBySlug.get(curr);
    if (!parent) {
      errors.push(`broken "from" chain for ${book.slug} at "${curr}".`);
      break;
    }
    seen.add(curr);
    curr = parent.from;
    steps += 1;
    if (steps > books.length) {
      errors.push(`chain overflow while walking from ${book.slug}.`);
      break;
    }
  }
}

const routeSlugs = new Set();
for (const route of routes || []) {
  for (const field of ["slug", "title", "kind", "primaryLine", "summary", "outcome", "stops"]) {
    if (!route[field]) errors.push(`route ${route.slug || "?"} missing field "${field}".`);
  }
  if (routeSlugs.has(route.slug)) errors.push(`duplicate route slug: ${route.slug}`);
  routeSlugs.add(route.slug);
  if (!lineCodes.has(route.primaryLine)) {
    errors.push(`route ${route.slug} references unknown primaryLine "${route.primaryLine}".`);
  }
  if (!Array.isArray(route.stops) || route.stops.length === 0) {
    errors.push(`route ${route.slug} must contain at least one stop.`);
    continue;
  }
  for (const stop of route.stops) {
    if (!booksBySlug.has(stop.bookSlug)) {
      errors.push(`route ${route.slug} references unknown bookSlug "${stop.bookSlug}".`);
    }
    if (!stop.whyHere) {
      errors.push(`route ${route.slug} stop ${stop.bookSlug} missing whyHere.`);
    }
  }
}

if (errors.length > 0) {
  console.error(`catalog validation failed with ${errors.length} error(s):`);
  for (const msg of errors) {
    console.error(" -", msg);
  }
  process.exit(1);
}

const recCount = books.filter((b) => b.status === "recomendado").length;
const wishCount = books.filter((b) => b.status === "por-leer").length;
console.log(`ok: ${books.length} books (${recCount} recomendados, ${wishCount} por leer), ${lines.length} lines, ${routes.length} routes.`);
