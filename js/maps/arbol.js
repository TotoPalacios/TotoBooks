// interactive Q&A decision tree view (Arbol)

import { esc, lineDiscHtml, statusBadgeHtml, tierRingIcon } from "../icons.js";

export function renderArbolView({ container, catalog, state, onSelectLine, onSelectBook, onToggleRead, onSwitchToGrafo }) {
  let statusFilter = container.dataset.arbolMode || "todos";

  const activeLine = state.activeLineSlug ? catalog.linesBySlug.get(state.activeLineSlug) : null;
  const selectedBook = state.selectedBookSlug ? catalog.booksBySlug.get(state.selectedBookSlug) : null;

  const passesMode = (book) => {
    if (statusFilter === "recomendado") return book.status === "recomendado";
    if (statusFilter === "por-leer") return book.status === "por-leer";
    return true;
  };

  function draw() {
    container.dataset.arbolMode = statusFilter;

    let bodyHtml = "";
    const modeBar = `
      <div class="arbol-mode-bar" role="group" aria-label="Filtrar estado">
        <button class="arbol-mode-btn ${statusFilter === "todos" ? "is-active" : ""}" data-mode="todos">Todos</button>
        <button class="arbol-mode-btn ${statusFilter === "recomendado" ? "is-active" : ""}" data-mode="recomendado">Recomendados</button>
        <button class="arbol-mode-btn ${statusFilter === "por-leer" ? "is-active" : ""}" data-mode="por-leer">Por leer</button>
      </div>
    `;

    if (!activeLine && !selectedBook) {
      const cards = catalog.lines.map((line) => {
        const lineBooks = catalog.getBooksForLine(line.code, false).filter(passesMode);
        const rec = lineBooks.filter((b) => b.status === "recomendado").length;
        const wish = lineBooks.filter((b) => b.status === "por-leer").length;
        return `
          <button class="arbol-line-card" style="--line-color:${esc(line.hex)}" data-pick-line="${esc(line.slug)}">
            <div class="arbol-line-card__head">
              ${lineDiscHtml(line, "line-disc--lg")}
              <span class="zone-pill">${lineBooks.length} ${lineBooks.length === 1 ? "libro" : "libros"}</span>
            </div>
            <h2 class="arbol-line-card__title">${esc(line.name)}</h2>
            <p class="arbol-line-card__desc">${esc(line.description)}</p>
            <div class="arbol-line-card__stats">${rec} rec. · ${wish} por leer</div>
          </button>
        `;
      }).join("");

      bodyHtml = `
        <div class="arbol-header">
          <h2 class="arbol-title">¿De qué tenés ganas de leer?</h2>
          <p class="arbol-lead">Elegí una línea y el mapa te lleva desde los libros de entrada hasta las lecturas más profundas o pendientes.</p>
          ${modeBar}
        </div>
        <div class="arbol-lines-grid">${cards}</div>
      `;
    } else if (!selectedBook && activeLine) {
      const lineBooks = catalog.getBooksForLine(activeLine.code, false)
        .filter(passesMode)
        .sort((a, b) => a.zone - b.zone || a.title.localeCompare(b.title, "es"));
      const starters = lineBooks.filter((b) => b.zone === 1);
      const rest = lineBooks.filter((b) => b.zone > 1);
      const ordered = [...starters, ...rest];

      const items = ordered.map((book) => {
        const isRead = state.readBooks.has(book.slug);
        return `
          <button class="arbol-child-card ${book.status === "por-leer" ? "arbol-child-card--wish" : ""}" style="--line-color:${esc(activeLine.hex)}" data-pick-book="${esc(book.slug)}">
            <div class="arbol-child-card__top">
              <span class="zone-pill">${esc(catalog.getZoneLabel(book.zone))}</span>
              ${statusBadgeHtml(book, isRead)}
            </div>
            <div class="arbol-child-card__title">${esc(book.title)}</div>
            <div class="arbol-child-card__note">${esc(book.author)} · ${esc(book.personalNote)}</div>
          </button>
        `;
      }).join("") || `<p class="arbol-lead">No hay libros en esta línea con ese filtro. Probá cambiar a "Todos".</p>`;

      bodyHtml = `
        <div class="arbol-breadcrumb">
          <button data-reset-arbol="1">Toda la red</button>
          <span>/</span>
          <span>Línea ${esc(activeLine.code)}: ${esc(activeLine.name)}</span>
        </div>
        <div class="arbol-header">
          <h2 class="arbol-title">Arrancá por acá en ${esc(activeLine.shortName)}</h2>
          <p class="arbol-lead">${esc(activeLine.description)}</p>
          ${modeBar}
        </div>
        <div class="arbol-branch">
          <div class="arbol-anchor" style="--line-color:${esc(activeLine.hex)}">
            ${lineDiscHtml(activeLine, "line-disc--xl")}
            <div class="arbol-anchor__title">${esc(activeLine.name)}</div>
            <p class="arbol-child-card__note">Elegí un libro a la derecha para ver cómo sigue la cadena de lecturas.</p>
            <div class="arbol-anchor__actions">
              <button class="sign-btn sign-btn--ghost" data-reset-arbol="1">Volver a líneas</button>
            </div>
          </div>
          <div class="arbol-children">${items}</div>
        </div>
      `;
    } else if (selectedBook) {
      const bookLine = catalog.getLineForBook(selectedBook);
      const isRead = state.readBooks.has(selectedBook.slug);
      const directNext = (catalog.childrenBySlug.get(selectedBook.slug) || []).filter(passesMode);
      const crossLine = catalog.books.filter((b) =>
        b.slug !== selectedBook.slug &&
        !b.isOrigin &&
        !directNext.some((d) => d.slug === b.slug) &&
        Array.isArray(selectedBook.combinations) &&
        selectedBook.combinations.includes(b.line) &&
        Math.abs(b.zone - selectedBook.zone) <= 1 &&
        passesMode(b)
      ).slice(0, 3);

      const parent = selectedBook.from ? catalog.booksBySlug.get(selectedBook.from) : null;

      const renderNextCard = (book, kindLabel) => {
        const l = catalog.getLineForBook(book);
        const r = state.readBooks.has(book.slug);
        return `
          <button class="arbol-child-card ${book.status === "por-leer" ? "arbol-child-card--wish" : ""}" style="--line-color:${esc(l?.hex || "#f1eee7")}" data-pick-book="${esc(book.slug)}">
            <div class="arbol-child-card__top">
              <span style="display:inline-flex;align-items:center;gap:0.4rem;">
                ${lineDiscHtml(l, "line-disc--sm")}
                <span class="zone-pill">${esc(kindLabel)} · Z${book.zone}</span>
              </span>
              ${statusBadgeHtml(book, r)}
            </div>
            <div class="arbol-child-card__title">${esc(book.title)}</div>
            <div class="arbol-child-card__note">${esc(book.author)} · ${esc(book.personalNote)}</div>
            ${book.walkGap ? `<div class="station-gap-note">Tramo a pie: ${esc(book.walkGap.note)}</div>` : ""}
          </button>
        `;
      };

      const childrenHtml = [
        ...directNext.map((b) => renderNextCard(b, "Sigue en la línea")),
        ...crossLine.map((b) => renderNextCard(b, "Combinación"))
      ].join("") || `
        <div class="arbol-child-card" style="--line-color:${esc(bookLine?.hex || "#f1eee7")}">
          <div class="arbol-child-card__title">Terminal de este tramo</div>
          <p class="arbol-child-card__note">No tiene continuaciones directas con el filtro actual. Podés volver a la línea o mirar el grafo completo.</p>
        </div>
      `;

      bodyHtml = `
        <div class="arbol-breadcrumb">
          <button data-reset-arbol="1">Toda la red</button>
          <span>/</span>
          ${bookLine && !selectedBook.isOrigin ? `<button data-pick-line="${esc(bookLine.slug)}">Línea ${esc(bookLine.code)}</button><span>/</span>` : ""}
          <span>${esc(selectedBook.title)}</span>
        </div>
        <div class="arbol-header">
          <h2 class="arbol-title">¿Y después de ${esc(selectedBook.title)}?</h2>
          ${modeBar}
        </div>
        <div class="arbol-branch">
          <div class="arbol-anchor" style="--line-color:${esc(bookLine?.hex || "#f1eee7")}">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;">
              ${lineDiscHtml(bookLine, "line-disc--lg")}
              ${statusBadgeHtml(selectedBook, isRead)}
            </div>
            <div class="arbol-anchor__title">${esc(selectedBook.title)}</div>
            <div class="mono" style="font-size:0.74rem;color:var(--fg-muted);">${esc(selectedBook.author)} · ${selectedBook.year}</div>
            <p class="arbol-child-card__note">${esc(selectedBook.personalNote)}</p>
            <div class="arbol-anchor__actions">
              <button class="sign-btn ${isRead ? "sign-btn--ghost" : "sign-btn--brass"}" data-punch="${esc(selectedBook.slug)}">
                ${tierRingIcon(selectedBook.tier, isRead, 14)} ${isRead ? "Picado" : "Lo leí"}
              </button>
              <a class="sign-btn sign-btn--ghost" href="#/libros/${esc(selectedBook.slug)}">Ficha -></a>
              <button class="sign-btn sign-btn--subtle" data-open-grafo="${esc(selectedBook.slug)}">Ver en Grafo</button>
              ${parent ? `<button class="sign-btn sign-btn--subtle" data-pick-book="${esc(parent.slug)}">← ${esc(parent.title)}</button>` : ""}
            </div>
          </div>
          <div class="arbol-children">${childrenHtml}</div>
        </div>
      `;
    }

    container.innerHTML = `<div class="arbol-view"><div class="arbol-inner">${bodyHtml}</div></div>`;
  }

  draw();

  container.onclick = (e) => {
    const modeBtn = e.target.closest("[data-mode]");
    if (modeBtn) {
      statusFilter = modeBtn.dataset.mode;
      draw();
      return;
    }
    const reset = e.target.closest("[data-reset-arbol]");
    if (reset) {
      onSelectBook(null);
      onSelectLine(null);
      return;
    }
    const lineBtn = e.target.closest("[data-pick-line]");
    if (lineBtn) {
      onSelectBook(null);
      onSelectLine(lineBtn.dataset.pickLine);
      return;
    }
    const bookBtn = e.target.closest("[data-pick-book]");
    if (bookBtn) {
      onSelectBook(bookBtn.dataset.pickBook);
      return;
    }
    const punchBtn = e.target.closest("[data-punch]");
    if (punchBtn) {
      onToggleRead(punchBtn.dataset.punch);
      return;
    }
    const grafoBtn = e.target.closest("[data-open-grafo]");
    if (grafoBtn) {
      onSwitchToGrafo(grafoBtn.dataset.openGrafo);
    }
  };

  return {
    fit: () => {},
    zoomBy: () => {},
    centerSelected: () => {},
    destroy: () => {
      container.onclick = null;
    }
  };
}
