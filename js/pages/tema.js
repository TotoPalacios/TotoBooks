// single line detail page (#/temas/:slug)

import { siteFooterHtml, siteHeaderHtml } from "../components/header.js";
import { esc, lineDiscHtml, statusBadgeHtml } from "../icons.js";

export function mountTema({ root, catalog, store, slug }) {
  const line = catalog.linesBySlug.get(slug);
  if (!line) {
    root.innerHTML = `
      ${siteHeaderHtml({ catalog, state: store.state, activePage: "estaciones" })}
      <main class="page-shell">
        <div class="page-hero">
          <h1 class="page-title">Línea no encontrada</h1>
          <p class="page-lead">No existe ninguna línea con el identificador "${esc(slug)}".</p>
          <div class="page-actions"><a class="sign-btn sign-btn--brass" href="#/estaciones">Ver estaciones</a></div>
        </div>
      </main>
      ${siteFooterHtml({ catalog })}
    `;
    return () => {};
  }

  function render() {
    const allLineBooks = catalog.getBooksForLine(line.code, true);
    const primaryBooks = catalog.getBooksForLine(line.code, false);
    const rec = primaryBooks.filter((b) => b.status === "recomendado").length;
    const wish = primaryBooks.filter((b) => b.status === "por-leer").length;

    const zonesHtml = catalog.zones.map((z) => {
      const books = allLineBooks
        .filter((b) => b.zone === z.zone)
        .sort((a, b) => (a.line === line.code ? -1 : 1) - (b.line === line.code ? -1 : 1) || a.title.localeCompare(b.title, "es"));

      if (!books.length) return "";

      const cards = books.map((book) => {
        const isTransfer = book.line !== line.code;
        const ownerLine = catalog.getLineForBook(book);
        const isRead = store.state.readBooks.has(book.slug);
        const combos = (book.combinations || []).filter((c) => c !== line.code);
        return `
          <a class="station-card ${book.status === "por-leer" ? "station-card--wish" : ""}" style="--line-color:${esc(ownerLine?.hex || line.hex)}" href="#/libros/${esc(book.slug)}">
            <div class="station-card__meta">
              ${book.zone === 1 && !isTransfer ? `<span class="zone-pill">Cabecera</span>` : ""}
              ${isTransfer ? `<span class="zone-pill">Combina desde ${esc(ownerLine?.code || "")}</span>` : ""}
              ${statusBadgeHtml(book, isRead)}
            </div>
            <h3 class="station-card__title">${esc(book.title)}</h3>
            <div class="mono" style="font-size:0.72rem;color:var(--fg-muted);">${esc(book.author)} · ${book.year < 0 ? `${Math.abs(book.year)} a. C.` : book.year}</div>
            <p class="station-card__note">${esc(book.personalNote)}</p>
            ${combos.length ? `<div class="mono" style="font-size:0.66rem;color:var(--fg-muted);">Combina con: ${combos.map((c) => `Línea ${esc(c)}`).join(", ")}</div>` : ""}
          </a>
        `;
      }).join("");

      return `
        <section>
          <div class="zone-block__head">
            <h2 class="zone-block__title">Zona ${z.zone} · ${esc(z.label)}</h2>
            <span class="mono" style="font-size:0.74rem;color:var(--fg-muted);">${esc(z.description)}</span>
          </div>
          <div class="zone-cards">${cards}</div>
        </section>
      `;
    }).join("");

    root.innerHTML = `
      ${siteHeaderHtml({ catalog, state: store.state, activePage: "estaciones" })}
      <main class="page-shell">
        <div class="page-hero page-hero--line" style="--line-color:${esc(line.hex)}">
          <div class="line-header-flex">
            ${lineDiscHtml(line, "line-disc--xl")}
            <div>
              <span class="page-eyebrow" style="color:${esc(line.hex)};">Línea ${esc(line.code)} · ${rec} recomendados · ${wish} por leer</span>
              <h1 class="page-title">${esc(line.name)}</h1>
            </div>
          </div>
          <p class="page-lead">${esc(line.description)}</p>
          <div class="page-actions">
            <a class="sign-btn sign-btn--brass" href="#/?vista=grafo&tema=${esc(line.slug)}">Ver la línea en el mapa -></a>
            <a class="sign-btn sign-btn--ghost" href="#/?vista=arbol&tema=${esc(line.slug)}">Recorrer en Árbol</a>
            <a class="sign-btn sign-btn--subtle" href="#/estaciones">Todas las líneas</a>
          </div>
        </div>
        <div class="zone-sections">${zonesHtml}</div>
      </main>
      ${siteFooterHtml({ catalog })}
    `;
  }

  render();
  const unsub = store.subscribe(() => render());
  return () => unsub();
}
