// book dossier page (#/libros/:slug) with horizontal metro banner and timeline

import { siteFooterHtml, siteHeaderHtml } from "../components/header.js";
import { bookBannerStripSvg } from "../components/route-strip.js";
import {
  bookCoverHtml,
  esc,
  externalIcon,
  hydrateCovers,
  lineDiscHtml,
  openLibrarySearchUrl,
  statusBadgeHtml,
  ticketIcon,
  tierLabel
} from "../icons.js";

export function mountLibro({ root, catalog, store, slug }) {
  const book = catalog.booksBySlug.get(slug);
  if (!book) {
    root.innerHTML = `
      ${siteHeaderHtml({ catalog, state: store.state, activePage: "estaciones" })}
      <main class="page-shell">
        <div class="page-hero">
          <h1 class="page-title">Libro no encontrado</h1>
          <p class="page-lead">No encontré ninguna estación con slug "${esc(slug)}".</p>
          <div class="page-actions"><a class="sign-btn sign-btn--brass" href="#/estaciones">Volver al directorio</a></div>
        </div>
      </main>
      ${siteFooterHtml({ catalog })}
    `;
    return () => {};
  }

  function render() {
    const line = catalog.getLineForBook(book);
    const color = line?.hex || "#e5a93c";
    const isRead = store.state.readBooks.has(book.slug);
    const parent = book.from ? catalog.booksBySlug.get(book.from) : null;
    const children = catalog.childrenBySlug.get(book.slug) || [];
    const routes = catalog.routesByBookSlug.get(book.slug) || [];
    const combos = (book.combinations || []).map((c) => catalog.linesByCode.get(c)).filter(Boolean);
    const yearLabel = book.year < 0 ? `${Math.abs(book.year)} a. C.` : String(book.year);
    const noteTitle = book.status === "por-leer" ? "Por qué lo quiero leer" : "Por qué lo recomiendo";

    const pathToHere = catalog.getPathFromOrigin(book.slug);
    const timelineHtml = [
      ...pathToHere.map((b) => {
        const current = b.slug === book.slug;
        return `
          <div class="timeline__item ${current ? "timeline__item--current" : ""}">
            <div style="display:flex;align-items:center;gap:0.45rem;">
              ${lineDiscHtml(catalog.getLineForBook(b), "line-disc--sm")}
              <a href="#/libros/${esc(b.slug)}" style="font-weight:${current ? 700 : 500};color:${current ? "var(--accent-brass)" : "var(--fg)"};">${esc(b.title)}</a>
              <span class="zone-pill">${current ? "Acá" : `Z${b.zone}`}</span>
            </div>
            ${b.walkGap ? `<div class="station-gap-note">Tramo a pie: ${esc(b.walkGap.note)}</div>` : ""}
          </div>
        `;
      }),
      ...children.map((child) => `
        <div class="timeline__item">
          <div style="display:flex;align-items:center;gap:0.45rem;">
            ${lineDiscHtml(catalog.getLineForBook(child), "line-disc--sm")}
            <a href="#/libros/${esc(child.slug)}">${esc(child.title)}</a>
            <span class="zone-pill">${child.status === "por-leer" ? "Por leer" : "Sigue"}</span>
          </div>
          ${child.walkGap ? `<div class="station-gap-note">Tramo a pie: ${esc(child.walkGap.note)}</div>` : ""}
        </div>
      `)
    ].join("");

    root.innerHTML = `
      ${siteHeaderHtml({ catalog, state: store.state, activePage: "estaciones" })}
      <div class="book-banner" style="--line-color:${esc(color)}">
        <div class="book-banner__inner">
          ${bookBannerStripSvg({ catalog, book, parent, children, readBooks: store.state.readBooks })}
        </div>
      </div>

      <main class="page-shell">
        <div class="book-dossier-top">
          ${bookCoverHtml(book, line)}
          <div>
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.5rem;margin-bottom:0.5rem;">
              ${lineDiscHtml(line, "line-disc--sm")}
              <span class="mono" style="font-size:0.74rem;letter-spacing:0.08em;text-transform:uppercase;color:${esc(color)};">${esc(line?.name || "Kilómetro 0")}</span>
              ${statusBadgeHtml(book, false)}
              ${isRead ? statusBadgeHtml(book, true) : ""}
            </div>
            <h1 class="page-title">${esc(book.title)}</h1>
            ${book.subtitleEs ? `<p class="page-lead" style="font-style:italic;margin-top:0.25rem;">${esc(book.subtitleEs)}</p>` : ""}

            <div class="book-meta-grid">
              <div class="meta-cell"><span class="meta-cell__label">Autoría</span><span class="meta-cell__val">${esc(book.author)}</span></div>
              <div class="meta-cell"><span class="meta-cell__label">Año</span><span class="meta-cell__val mono">${esc(yearLabel)}</span></div>
              <div class="meta-cell"><span class="meta-cell__label">Formato</span><span class="meta-cell__val">${esc(book.format)}</span></div>
              <div class="meta-cell"><span class="meta-cell__label">Páginas</span><span class="meta-cell__val mono">${book.pages || "-"}</span></div>
              <div class="meta-cell"><span class="meta-cell__label">Nivel</span><span class="meta-cell__val">${esc(tierLabel(book.tier))}</span></div>
              <div class="meta-cell"><span class="meta-cell__label">Ubicación</span><span class="meta-cell__val">${esc(catalog.getZoneLabel(book.zone))}</span></div>
            </div>

            <div class="page-actions">
              <button class="sign-btn ${isRead ? "sign-btn--ghost" : "sign-btn--brass"}" data-dossier-punch="${esc(book.slug)}">
                ${ticketIcon(18)}
                <span>${isRead ? "Picado (desmarcar)" : "Lo leí"}</span>
              </button>
              <a class="sign-btn sign-btn--ghost" href="#/?vista=grafo&libro=${esc(book.slug)}">Ver en el mapa -></a>
              <a class="sign-btn sign-btn--subtle" href="${esc(openLibrarySearchUrl(book))}" target="_blank" rel="noopener noreferrer">${externalIcon(14)}<span>Open Library</span></a>
            </div>
          </div>
        </div>

        <div class="book-dossier-body">
          <div class="content-panel">
            <div>
              <h2 class="content-panel__title">${esc(noteTitle)}</h2>
              <p style="margin-top:0.75rem;color:var(--fg);font-size:1.02rem;line-height:1.6;">${esc(book.personalNote)}</p>
            </div>
            <div>
              <h2 class="content-panel__title">De qué trata</h2>
              <p style="margin-top:0.75rem;color:var(--fg-secondary);">${esc(book.synopsis)}</p>
            </div>
            ${Array.isArray(book.takeaways) && book.takeaways.length ? `
              <div>
                <h2 class="content-panel__title">Ideas clave</h2>
                <ul class="station-takeaways" style="margin-top:0.75rem;font-size:0.94rem;">
                  ${book.takeaways.map((t) => `<li>${esc(t)}</li>`).join("")}
                </ul>
              </div>
            ` : ""}
            ${routes.length ? `
              <div>
                <h2 class="content-panel__title">Aparece en estas rutas</h2>
                <div class="station-combos" style="margin-top:0.75rem;">
                  ${routes.map((r) => `<a class="combo-pill" href="#/rutas/${esc(r.slug)}">${lineDiscHtml(catalog.linesByCode.get(r.primaryLine), "line-disc--sm")}<span>${esc(r.title)}</span></a>`).join("")}
                </div>
              </div>
            ` : ""}
          </div>

          <div class="content-panel">
            <h2 class="content-panel__title">Recorrido desde KM 0</h2>
            <div class="timeline">${timelineHtml}</div>
            ${combos.length ? `
              <div style="margin-top:0.5rem;">
                <div class="station-section__title">Combinaciones de línea</div>
                <div class="station-combos">
                  ${combos.map((c) => `<a class="combo-pill" href="#/temas/${esc(c.slug)}">${lineDiscHtml(c, "line-disc--sm")}<span>${esc(c.name)}</span></a>`).join("")}
                </div>
              </div>
            ` : ""}
          </div>
        </div>
      </main>
      ${siteFooterHtml({ catalog })}
    `;

    hydrateCovers(root);
  }

  render();

  const onClick = (e) => {
    const punch = e.target.closest("[data-dossier-punch]");
    if (punch) store.toggleRead(punch.dataset.dossierPunch);
  };
  root.addEventListener("click", onClick);
  const unsub = store.subscribe(() => render());

  return () => {
    unsub();
    root.removeEventListener("click", onClick);
  };
}
