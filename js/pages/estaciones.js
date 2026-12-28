// full station directory grouped by lines A-H (#/estaciones)

import { normalizeText } from "../data.js";
import { siteFooterHtml, siteHeaderHtml } from "../components/header.js";
import { esc, lineDiscHtml, tierRingIcon } from "../icons.js";

export function mountEstaciones({ root, catalog, store }) {
  let statusMode = "todos";
  let query = "";

  function render() {
    const qNorm = normalizeText(query);
    const groupsHtml = catalog.lines.map((line) => {
      const books = catalog.getBooksForLine(line.code, false)
        .filter((b) => {
          if (statusMode === "recomendado" && b.status !== "recomendado") return false;
          if (statusMode === "por-leer" && b.status !== "por-leer") return false;
          if (qNorm) {
            const hay = normalizeText(`${b.title} ${b.subtitleEs || ""} ${b.author} ${(b.tags || []).join(" ")}`);
            if (!hay.includes(qNorm)) return false;
          }
          return true;
        })
        .sort((a, b) => a.zone - b.zone || a.title.localeCompare(b.title, "es"));

      if (!books.length) return "";

      const rows = books.map((book) => {
        const isRead = store.state.readBooks.has(book.slug);
        return `
          <a class="dir-row" href="#/libros/${esc(book.slug)}">
            <span class="zone-pill">Z${book.zone}</span>
            <span class="dir-row__ring">${tierRingIcon(book.tier, isRead, 15)}</span>
            <div>
              <div class="dir-row__title">${esc(book.title)}</div>
              <div class="dir-row__sub">${esc(book.author)}${book.status === "por-leer" ? " · Por leer" : ""}${isRead ? " · Picado" : ""}</div>
            </div>
          </a>
        `;
      }).join("");

      return `
        <section class="dir-group" style="--line-color:${esc(line.hex)}">
          <div class="dir-group__head">
            <a href="#/temas/${esc(line.slug)}">
              ${lineDiscHtml(line, "line-disc--sm")}
              <h2 class="dir-group__title">${esc(line.name)}</h2>
            </a>
            <span class="zone-pill">${books.length}</span>
          </div>
          <div class="dir-list">${rows}</div>
        </section>
      `;
    }).join("");

    root.innerHTML = `
      ${siteHeaderHtml({ catalog, state: store.state, activePage: "estaciones" })}
      <main class="page-shell">
        <div class="page-hero">
          <span class="page-eyebrow">Índice completo</span>
          <h1 class="page-title">Directorio de estaciones</h1>
          <p class="page-lead">Los ${catalog.books.length} libros de TotoBooks ordenados por línea y zona. Incluye tanto lecturas recomendadas como pendientes por leer.</p>
          <div class="page-actions">
            <a class="sign-btn sign-btn--ghost" href="#/libros/${esc(catalog.origin.slug)}">KM 0: ${esc(catalog.origin.title)} -></a>
            <a class="sign-btn sign-btn--subtle" href="#/">Volver al mapa</a>
          </div>
        </div>

        <div class="filter-bar">
          <div class="filter-tabs" role="group" aria-label="Filtrar por estado">
            <button class="filter-tab ${statusMode === "todos" ? "is-active" : ""}" data-est-mode="todos">Todos (${catalog.books.length - 1})</button>
            <button class="filter-tab ${statusMode === "recomendado" ? "is-active" : ""}" data-est-mode="recomendado">Recomendados (${catalog.recCount - 1})</button>
            <button class="filter-tab filter-tab--wish ${statusMode === "por-leer" ? "is-active" : ""}" data-est-mode="por-leer">Por leer (${catalog.wishCount})</button>
          </div>
          <input class="filter-search" id="dir-search" type="search" placeholder="Filtrar por título, autor o etiqueta..." value="${esc(query)}">
        </div>

        <div class="legend-strip">
          <span class="legend-strip__item">${tierRingIcon("imperdible", false, 14)} Imperdible</span>
          <span class="legend-strip__item">${tierRingIcon("recomendado", false, 14)} Muy bueno</span>
          <span class="legend-strip__item">${tierRingIcon("curioso", false, 14)} Para chusmear</span>
          <span class="legend-strip__item" style="color:var(--accent-wish);">${tierRingIcon("por-leer", false, 14)} Por leer</span>
          <span class="legend-strip__item">${tierRingIcon("imperdible", true, 14)} Picado</span>
        </div>

        <div class="directory-grid">${groupsHtml || `<p class="page-lead">No apareció ningún libro con ese filtro.</p>`}</div>
      </main>
      ${siteFooterHtml({ catalog })}
    `;

    const input = root.querySelector("#dir-search");
    if (input) {
      input.addEventListener("input", () => {
        query = input.value;
        const pos = input.selectionStart;
        render();
        const next = root.querySelector("#dir-search");
        if (next) {
          next.focus();
          next.setSelectionRange(pos, pos);
        }
      });
    }
  }

  render();

  const onClick = (e) => {
    const tab = e.target.closest("[data-est-mode]");
    if (tab) {
      statusMode = tab.dataset.estMode;
      render();
    }
  };
  root.addEventListener("click", onClick);
  const unsub = store.subscribe(() => render());

  return () => {
    unsub();
    root.removeEventListener("click", onClick);
  };
}
