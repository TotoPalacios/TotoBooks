// compact inline SVG metro strip for route cards and book dossier banners

import { esc } from "../icons.js";

export function routeStripSvg({ catalog, stops, readBooks = new Set(), color = "#e5a93c", width = 460, height = 64 }) {
  if (!stops || !stops.length) return "";
  const padX = 28;
  const cy = Math.round(height * 0.5);
  const span = Math.max(1, stops.length - 1);
  const stepX = stops.length === 1 ? 0 : (width - padX * 2) / span;

  const segments = [];
  for (let i = 1; i < stops.length; i += 1) {
    const x1 = padX + (i - 1) * stepX;
    const x2 = padX + i * stepX;
    const book = catalog.booksBySlug.get(stops[i].bookSlug);
    const dashed = stops[i].optionalDetour || book?.status === "por-leer";
    segments.push(`<line x1="${x1}" y1="${cy}" x2="${x2}" y2="${cy}" stroke="${esc(color)}" stroke-width="4" ${dashed ? 'stroke-dasharray="5 5"' : ""}/>`);
  }

  const nodes = stops.map((stop, i) => {
    const x = padX + i * stepX;
    const book = catalog.booksBySlug.get(stop.bookSlug);
    const line = book ? catalog.getLineForBook(book) : null;
    const c = line?.hex || color;
    const isRead = readBooks.has(stop.bookSlug);
    const isWish = book?.status === "por-leer";
    const fill = isRead ? c : "#081110";
    const dash = isWish && !isRead ? 'stroke-dasharray="3.5 2.5"' : "";
    const r = stop.optionalDetour ? 7 : 9;
    return `
      <g>
        <circle cx="${x}" cy="${cy}" r="${r}" fill="${esc(fill)}" stroke="${esc(c)}" stroke-width="3" ${dash}/>
        ${stop.optionalDetour ? `<circle cx="${x}" cy="${cy}" r="12.5" fill="none" stroke="${esc(c)}" stroke-width="1" stroke-dasharray="2 3" opacity="0.7"/>` : ""}
      </g>
    `;
  }).join("");

  return `
    <svg class="route-strip-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      ${segments.join("")}
      ${nodes}
    </svg>
  `;
}

export function bookBannerStripSvg({ catalog, book, parent, children, readBooks = new Set() }) {
  const line = catalog.getLineForBook(book);
  const color = line?.hex || "#e5a93c";
  const nodes = [];

  if (parent) {
    nodes.push({ kind: "prev", book: parent, label: "Viene de" });
  }
  nodes.push({ kind: "current", book, label: "Estás acá" });
  if (children.length > 0) {
    nodes.push({ kind: "next", book: children[0], label: children.length > 1 ? `Sigue a (+${children.length - 1})` : "Sigue a" });
  }

  const width = 920;
  const height = 104;
  const padX = 110;
  const cy = 48;
  const stepX = nodes.length === 1 ? 0 : (width - padX * 2) / (nodes.length - 1);

  const linesSvg = [];
  for (let i = 1; i < nodes.length; i += 1) {
    const x1 = padX + (i - 1) * stepX;
    const x2 = padX + i * stepX;
    const dashed = nodes[i].book.status === "por-leer" || Boolean(nodes[i].book.walkGap);
    linesSvg.push(`<line x1="${x1}" y1="${cy}" x2="${x2}" y2="${cy}" stroke="${esc(color)}" stroke-width="5" ${dashed ? 'stroke-dasharray="8 6"' : ""}/>`);
  }

  const nodesSvg = nodes.map((item, i) => {
    const x = nodes.length === 1 ? width / 2 : padX + i * stepX;
    const isCurrent = item.kind === "current";
    const isRead = readBooks.has(item.book.slug);
    const l = catalog.getLineForBook(item.book);
    const c = l?.hex || color;
    const r = isCurrent ? 14 : 9.5;
    const fill = isRead ? c : "#081110";
    const title = item.book.title.length > 26 ? `${item.book.title.slice(0, 24)}...` : item.book.title;
    return `
      <g>
        ${isCurrent ? `<circle cx="${x}" cy="${cy}" r="22" fill="none" stroke="${esc(c)}" stroke-width="1.5" stroke-dasharray="3 4" opacity="0.8"/>` : ""}
        <circle cx="${x}" cy="${cy}" r="${r}" fill="${esc(fill)}" stroke="${esc(c)}" stroke-width="${isCurrent ? 4.5 : 3}"/>
        <text x="${x}" y="18" text-anchor="middle" fill="var(--fg-muted)" font-family="var(--font-mono)" font-size="11" letter-spacing="1.2">${esc(item.label.toUpperCase())}</text>
        <text x="${x}" y="86" text-anchor="middle" fill="${isCurrent ? "var(--fg)" : "var(--fg-secondary)"}" font-family="var(--font-display)" font-size="${isCurrent ? 18 : 15}" font-weight="800" letter-spacing="0.6">${esc(title.toUpperCase())}</text>
      </g>
    `;
  }).join("");

  return `
    <svg class="banner-strip-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <line x1="0" y1="${cy}" x2="${width}" y2="${cy}" stroke="${esc(color)}" stroke-width="2" opacity="0.18"/>
      ${linesSvg.join("")}
      ${nodesSvg}
    </svg>
  `;
}
