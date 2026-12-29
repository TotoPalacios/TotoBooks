// slide-over station detail drawer (StationPanel)

import {
  bookCoverHtml,
  closeIcon,
  esc,
  externalIcon,
  hydrateCovers,
  lineDiscHtml,
  openLibrarySearchUrl,
  statusBadgeHtml,
  ticketIcon,
  tierLabel
} from "../icons.js";

export function renderStationPanel({ el, catalog, state, store }) {
  const book = state.selectedBookSlug ? catalog.booksBySlug.get(state.selectedBookSlug) : null;
  if (!book) {
    el.classList.remove("is-open");
    el.setAttribute("aria-hidden", "true");
    return;
  }

  const line = catalog.getLineForBook(book);
  const color = line?.hex || "#e31b23";
  const isRead = state.readBooks.has(book.slug);
  const parent = book.from ? catalog.booksBySlug.get(book.from) : null;
  const children = catalog.childrenBySlug.get(book.slug) || [];
  const combos = (book.combinations || []).map((code) => catalog.linesByCode.get(code)).filter(Boolean);

  el.style.setProperty("--line-color", color);
  el.classList.add("is-open");
  el.setAttribute("aria-hidden", "false");

  const yearLabel = book.year < 0 ? `${Math.abs(book.year)} a. C.` : String(book.year);
  const noteLabel = book.status === "por-leer" ? "Por qué lo quiero leer" : "Por qué lo recomiendo";

  const takeawaysHtml = Array.isArray(book.takeaways) && book.takeaways.length
    ? `
      <div>
        <div class="station-section__title">Ideas que quedan</div>
        <ul class="station-takeaways">
          ${book.takeaways.map((t) => `<li>${esc(t)}</li>`).join("")}
        </ul>
      </div>
    `
    : "";

  const parentHtml = parent
    ? `
      <button class="station-link-btn" data-panel-book="${esc(parent.slug)}">
        <span class="station-link-btn__meta">
          ${lineDiscHtml(catalog.getLineForBook(parent), "line-disc--sm")}
          <span>${esc(parent.title)}</span>
        </span>
        <span class="station-link-btn__tag">Viene de</span>
      </button>
    `
    : "";

  const childrenHtml = children.map((child) => `
    <button class="station-link-btn" data-panel-book="${esc(child.slug)}">
      <span class="station-link-btn__meta">
        ${lineDiscHtml(catalog.getLineForBook(child), "line-disc--sm")}
        <span>${esc(child.title)}</span>
      </span>
      <span class="station-link-btn__tag">${child.status === "por-leer" ? "Por leer" : "Sigue a"}</span>
    </button>
  `).join("");

  const combosHtml = combos.length
    ? `
      <div>
        <div class="station-section__title">Combina con</div>
        <div class="station-combos">
          ${combos.map((c) => `
            <button class="combo-pill" data-panel-line="${esc(c.slug)}">
              ${lineDiscHtml(c, "line-disc--sm")}
              <span>${esc(c.shortName)}</span>
            </button>
          `).join("")}
        </div>
      </div>
    `
    : "";

  el.innerHTML = `
    <div class="station-panel__head">
      <div class="station-panel__line-meta">
        ${lineDiscHtml(line, "line-disc--lg")}
        <div style="min-width:0;">
          <div class="station-panel__zone">${esc(catalog.getZoneLabel(book.zone))}</div>
          <div class="station-panel__line-name">${esc(line?.name || "Origen de la red")}</div>
        </div>
      </div>
      <button class="station-panel__close" data-panel-close="1" aria-label="Cerrar ficha">
        ${closeIcon(18)}
      </button>
    </div>

    <div class="station-panel__scroll">
      <div class="station-hero">
        ${bookCoverHtml(book, line)}
        <div>
          <h2 class="station-hero__title">${esc(book.title)}</h2>
          ${book.subtitleEs ? `<div class="station-hero__subtitle">${esc(book.subtitleEs)}</div>` : ""}
          <div class="station-hero__byline">${esc(book.author)} · ${esc(yearLabel)} · ${esc(book.format)}${book.pages ? ` · ${book.pages} págs.` : ""}</div>
          <div class="station-hero__badges">
            ${statusBadgeHtml(book, false)}
            ${isRead ? statusBadgeHtml(book, true) : ""}
          </div>
        </div>
      </div>

      <div class="station-rule"></div>

      <div class="station-note">
        <span class="station-note__label">${esc(noteLabel)}</span>
        ${esc(book.personalNote)}
      </div>

      <p class="station-synopsis">${esc(book.synopsis)}</p>

      ${book.walkGap ? `<div class="station-gap-note"><strong>Tramo a pie:</strong> ${esc(book.walkGap.note)}</div>` : ""}

      <button class="sign-btn sign-btn--punch ${isRead ? "is-punched" : ""}" data-panel-punch="${esc(book.slug)}" aria-pressed="${isRead}">
        ${ticketIcon(24)}
        <span class="punch-text">
          <span class="punch-title">${isRead ? "Picado" : "Lo leí"}</span>
          <span class="punch-sub">${isRead ? "Ya pasaste por acá. Tocá para desmarcar." : "Sin picar. Tocá cuando lo termines."}</span>
        </span>
      </button>

      ${takeawaysHtml}

      <div>
        <div class="station-section__title">Recorrido</div>
        <div class="station-links">
          ${parentHtml || `<span class="mono" style="font-size:0.72rem;color:var(--ca-dark-grey);">Estación central de partida (KM 0).</span>`}
          ${childrenHtml}
        </div>
      </div>

      ${combosHtml}
    </div>

    <div class="station-panel__foot">
      <a class="sign-btn sign-btn--brass" href="#/libros/${esc(book.slug)}">Ver ficha completa -></a>
      <a class="sign-btn sign-btn--ghost" href="${esc(openLibrarySearchUrl(book))}" target="_blank" rel="noopener noreferrer" title="Buscar en Open Library">
        ${externalIcon(14)}
        <span>Buscar</span>
      </a>
    </div>
  `;

  hydrateCovers(el);

  el.onclick = (e) => {
    if (e.target.closest("[data-panel-close]")) {
      store.selectBook(null, { replace: true });
      return;
    }
    const punch = e.target.closest("[data-panel-punch]");
    if (punch) {
      store.toggleRead(punch.dataset.panelPunch);
      return;
    }
    const navBook = e.target.closest("[data-panel-book]");
    if (navBook) {
      store.selectBook(navBook.dataset.panelBook, { replace: false });
      return;
    }
    const navLine = e.target.closest("[data-panel-line]");
    if (navLine) {
      store.setLine(navLine.dataset.panelLine);
      store.selectBook(null, { replace: true });
    }
  };
}

// re-export label helper if callers need it
export { tierLabel };
