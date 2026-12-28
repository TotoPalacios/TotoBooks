// left sidebar (StationBoard) with search combobox, route progress, tier toggles, and line selector

import { TIER_META, TIER_ORDER } from "../data.js";
import { chevronIcon, closeIcon, esc, lineDiscHtml, logoMarkSvg, searchIcon, tierRingIcon } from "../icons.js";

export function renderSidebarContent({ el, catalog, state, store }) {
  const counts = catalog.countTiers(state.activeLineSlug);
  const readCount = state.readBooks.size;
  const totalBooks = catalog.books.length;
  const pct = totalBooks ? Math.round((readCount / totalBooks) * 100) : 0;

  // followed routes box or discovery CTA
  let routeCardHtml = "";
  if (state.followedRoutes.size === 0) {
    routeCardHtml = `
      <a class="sidebar-card sidebar-card--cta" href="#/rutas">
        <span class="sidebar-card__eyebrow">
          <span>¿No sabés por dónde arrancar?</span>
          <span>-></span>
        </span>
        <span class="sidebar-card__headline">Probá una ruta guiada</span>
        <span class="sidebar-card__sub">${catalog.routes.length} recorridos armados por objetivo y tema.</span>
      </a>
    `;
  } else {
    const followed = [...state.followedRoutes]
      .map((slug) => catalog.routesBySlug.get(slug))
      .filter(Boolean);

    const items = followed.map((route) => {
      const line = catalog.linesByCode.get(route.primaryLine);
      const coreStops = route.stops.filter((s) => !s.optionalDetour);
      const done = coreStops.filter((s) => state.readBooks.has(s.bookSlug)).length;
      const nextStop = coreStops.find((s) => !state.readBooks.has(s.bookSlug))
        || route.stops.find((s) => !state.readBooks.has(s.bookSlug));
      const nextBook = nextStop ? catalog.booksBySlug.get(nextStop.bookSlug) : null;
      return `
        <div class="followed-item">
          <div class="followed-item__row">
            ${lineDiscHtml(line, "line-disc--sm")}
            <a class="followed-item__title" href="#/rutas/${esc(route.slug)}">${esc(route.title)}</a>
            <span class="followed-item__count">${done}/${coreStops.length}</span>
          </div>
          ${nextBook
            ? `<button class="followed-item__next" data-jump-book="${esc(nextBook.slug)}">Próxima: ${esc(nextBook.title)}&nbsp;&rarr;</button>`
            : `<span class="followed-item__next" style="color:var(--ca-accent);">Ruta completa. Bien ahí.</span>`}
        </div>
      `;
    }).join("");

    routeCardHtml = `
      <div class="sidebar-card">
        <div class="sidebar-card__eyebrow">
          <span>Tus rutas</span>
          <a href="#/rutas">Ver todas</a>
        </div>
        <div class="followed-list">${items}</div>
      </div>
    `;
  }

  const tierButtonsHtml = TIER_ORDER.map((tier) => {
    const active = state.activeTiers.has(tier);
    const meta = TIER_META[tier];
    return `
      <button class="tier-btn tier-btn--${esc(tier)} ${active ? "is-active" : ""}" data-toggle-tier="${esc(tier)}" aria-pressed="${active}">
        ${tierRingIcon(tier, false, 15)}
        <span>${esc(meta.label)}</span>
        <span class="tier-btn__count">${counts[tier] || 0}</span>
      </button>
    `;
  }).join("");

  const allCount = catalog.books.filter((b) => !b.isOrigin).length;
  const lineButtonsHtml = [
    `
      <button class="line-btn ${!state.activeLineSlug ? "is-active" : ""}" data-select-line="">
        <span class="line-all-dot">*</span>
        <span class="line-btn__name">Toda la red</span>
        <span class="line-btn__count">${allCount}</span>
      </button>
    `,
    ...catalog.lines.map((line) => {
      const count = catalog.getBooksForLine(line.code, false).length;
      const active = state.activeLineSlug === line.slug;
      return `
        <button class="line-btn ${active ? "is-active" : ""}" data-select-line="${esc(line.slug)}">
          ${lineDiscHtml(line, "line-disc--sm")}
          <span class="line-btn__name">${esc(line.name)}</span>
          <span class="line-btn__count">${count}</span>
        </button>
      `;
    })
  ].join("");

  // preserve focus/cursor inside search input if user is actively typing
  const hadSearchFocus = document.activeElement?.id === "station-search";
  const selStart = hadSearchFocus ? document.activeElement.selectionStart : null;

  el.innerHTML = `
    <div class="sidebar__head">
      <div class="sidebar__brand-row">
        <a class="sidebar__brand" href="#/">
          ${logoMarkSvg()}
          <span>Toto<span class="sidebar__brand-accent">Books</span></span>
        </a>
      </div>
      <p class="sidebar__tagline">${esc(catalog.meta.tagline)}</p>
      <button class="sidebar__collapse" data-collapse-sidebar="1" aria-label="Ocultar panel">
        ${chevronIcon(13)}
        <span>Ocultar panel</span>
      </button>
    </div>

    <div class="sidebar__body">
      <h1 class="sidebar__title">¿Qué leemos hoy?</h1>

      <div class="search-box">
        <div class="search-box__field">
          <span class="search-box__icon">${searchIcon(15)}</span>
          <input
            id="station-search"
            class="search-box__input"
            type="text"
            role="combobox"
            aria-expanded="false"
            aria-autocomplete="list"
            aria-controls="search-listbox"
            placeholder="¿A qué libro vas?"
            value="${esc(state.query)}"
            autocomplete="off"
          >
          <button class="search-box__clear" data-clear-search="1" aria-label="Limpiar búsqueda" ${state.query ? "" : "hidden"}>${closeIcon(14)}</button>
        </div>
        <div id="search-listbox" class="search-results" role="listbox" hidden></div>
      </div>

      ${routeCardHtml}

      <div class="sidebar-card">
        <div class="progress-card__title">
          <span>Leíste</span>
          <span class="progress-card__num">${readCount} de ${totalBooks}</span>
        </div>
        <div class="progress-bar" aria-hidden="true">
          <div class="progress-bar__fill" style="width:${pct}%"></div>
        </div>
        <p class="progress-card__note">Se guarda en este navegador, nada más.</p>
        <div class="progress-card__split">
          <span>${catalog.recCount} recomendados</span>
          <span class="dot-wish">${catalog.wishCount} por leer</span>
        </div>
      </div>

      <div>
        <div class="sidebar-section__label">¿Qué estás buscando?</div>
        <div class="tier-stack">${tierButtonsHtml}</div>
        <p class="tier-hint">Prendé o apagá cada nivel. Se cruza con la línea y la búsqueda.</p>
      </div>

      <div>
        <div class="sidebar-section__label">Líneas de la red</div>
        <div class="line-list">${lineButtonsHtml}</div>
      </div>
    </div>

    <div class="sidebar__foot">
      <span>Hecho por ${esc(catalog.meta.owner)}</span>
      <a href="https://github.com/${esc(catalog.meta.repo)}" target="_blank" rel="noopener noreferrer">GitHub -></a>
    </div>
  `;

  const input = el.querySelector("#station-search");
  const clearEl = el.querySelector("[data-clear-search]");
  const listbox = el.querySelector("#search-listbox");
  let activeIndex = -1;
  let matches = [];

  function renderListbox() {
    const q = input.value.trim();
    if (clearEl) clearEl.hidden = !input.value;
    if (!q) {
      listbox.hidden = true;
      input.setAttribute("aria-expanded", "false");
      return;
    }
    matches = catalog.searchBooks(q, 8);
    activeIndex = matches.length ? 0 : -1;
    input.setAttribute("aria-expanded", "true");
    listbox.hidden = false;
    if (!matches.length) {
      listbox.innerHTML = `<div class="search-results__empty">Sin resultados para "${esc(q)}".</div>`;
      return;
    }
    listbox.innerHTML = matches.map((book, idx) => {
      const line = catalog.getLineForBook(book);
      const tag = book.status === "por-leer" ? " · Por leer" : "";
      return `
        <button class="search-results__item ${idx === activeIndex ? "is-active" : ""}" role="option" aria-selected="${idx === activeIndex}" data-pick-search="${esc(book.slug)}">
          ${lineDiscHtml(line, "line-disc--sm")}
          <span class="search-results__meta">
            <span class="search-results__title">${esc(book.title)}</span>
            <span class="search-results__sub">${esc(book.author)} · Z${book.zone}${esc(tag)}</span>
          </span>
        </button>
      `;
    }).join("");
  }

  function highlightOption() {
    const btns = listbox.querySelectorAll(".search-results__item");
    btns.forEach((b, i) => {
      b.classList.toggle("is-active", i === activeIndex);
      b.setAttribute("aria-selected", String(i === activeIndex));
    });
  }

  input.addEventListener("input", () => {
    store.setQuery(input.value);
    renderListbox();
  });

  input.addEventListener("focus", () => {
    if (input.value.trim()) renderListbox();
  });

  input.addEventListener("keydown", (e) => {
    if (listbox.hidden || !matches.length) {
      if (e.key === "Escape") {
        input.blur();
      }
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      activeIndex = (activeIndex + 1) % matches.length;
      highlightOption();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      activeIndex = (activeIndex - 1 + matches.length) % matches.length;
      highlightOption();
    } else if (e.key === "Enter" && activeIndex >= 0) {
      e.preventDefault();
      const picked = matches[activeIndex];
      listbox.hidden = true;
      input.setAttribute("aria-expanded", "false");
      store.selectBook(picked.slug, { replace: false });
    } else if (e.key === "Escape") {
      listbox.hidden = true;
      input.setAttribute("aria-expanded", "false");
    }
  });

  if (hadSearchFocus && input) {
    input.focus();
    if (selStart !== null) {
      input.setSelectionRange(selStart, selStart);
    }
  }

  el.onclick = (e) => {
    if (e.target.closest("[data-collapse-sidebar]")) {
      store.toggleSidebar();
      return;
    }
    const clearBtn = e.target.closest("[data-clear-search]");
    if (clearBtn) {
      input.value = "";
      store.setQuery("");
      renderListbox();
      input.focus();
      return;
    }
    const pickSearch = e.target.closest("[data-pick-search]");
    if (pickSearch) {
      listbox.hidden = true;
      input.setAttribute("aria-expanded", "false");
      store.selectBook(pickSearch.dataset.pickSearch, { replace: false });
      return;
    }
    const tierBtn = e.target.closest("[data-toggle-tier]");
    if (tierBtn) {
      store.toggleTier(tierBtn.dataset.toggleTier);
      return;
    }
    const lineBtn = e.target.closest("[data-select-line]");
    if (lineBtn) {
      store.setLine(lineBtn.dataset.selectLine || null);
      return;
    }
    const jumpBtn = e.target.closest("[data-jump-book]");
    if (jumpBtn) {
      store.selectBook(jumpBtn.dataset.jumpBook, { replace: false });
    }
  };

  // close search dropdown when clicking outside the search box
  if (!el._docClickBound) {
    el._docClickBound = true;
    document.addEventListener("click", (e) => {
      const box = el.querySelector(".search-box");
      const lb = el.querySelector("#search-listbox");
      if (box && lb && !box.contains(e.target)) {
        lb.hidden = true;
      }
    });
  }
}
