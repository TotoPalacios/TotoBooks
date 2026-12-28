// curated reading itineraries index (#/rutas) and detail (#/rutas/:slug)

import { siteFooterHtml, siteHeaderHtml } from "../components/header.js";
import { routeStripSvg } from "../components/route-strip.js";
import { esc, lineDiscHtml, statusBadgeHtml, ticketIcon } from "../icons.js";

export function mountRutasIndex({ root, catalog, store }) {
  function render() {
    const kindTitles = {
      Objetivo: "Por objetivo",
      Corriente: "Por corriente",
      Recorrido: "Por recorrido"
    };
    const groups = ["Objetivo", "Corriente", "Recorrido"].map((kind) => {
      const list = catalog.routes.filter((r) => r.kind === kind);
      if (!list.length) return "";
      const cards = list.map((route) => {
        const line = catalog.linesByCode.get(route.primaryLine);
        const following = store.state.followedRoutes.has(route.slug);
        const core = route.stops.filter((s) => !s.optionalDetour);
        const done = core.filter((s) => store.state.readBooks.has(s.bookSlug)).length;
        return `
          <a class="route-card" style="--line-color:${esc(line?.hex || "#e31b23")}" href="#/rutas/${esc(route.slug)}">
            <div class="route-card__head">
              ${lineDiscHtml(line, "line-disc--sm")}
              <span class="zone-pill">${following ? `Siguiendo · ${done}/${core.length}` : `${core.length} paradas`}</span>
            </div>
            <h3 class="route-card__title">${esc(route.title)}</h3>
            <p class="route-card__summary">${esc(route.summary)}</p>
            ${routeStripSvg({ catalog, stops: route.stops, readBooks: store.state.readBooks, color: line?.hex })}
          </a>
        `;
      }).join("");
      return `
        <section class="routes-group">
          <h2 class="routes-group__title">${kindTitles[kind] || esc(kind)}</h2>
          <div class="routes-grid">${cards}</div>
        </section>
      `;
    }).join("");

    root.innerHTML = `
      ${siteHeaderHtml({ catalog, state: store.state, activePage: "rutas" })}
      <main class="page-shell">
        <div class="page-hero">
          <span class="page-eyebrow">Itinerarios armados</span>
          <h1 class="page-title">Rutas de lectura</h1>
          <p class="page-lead">Combinaciones pensadas para llegar de un punto a otro sin perderse entre los ${catalog.books.length} libros de la red. Seguí la que te sirva y tu avance aparece en el panel del mapa.</p>
        </div>
        ${groups}
      </main>
      ${siteFooterHtml({ catalog })}
    `;
  }

  render();
  const unsub = store.subscribe(() => render());
  return () => unsub();
}

export function mountRutaDetail({ root, catalog, store, slug }) {
  const route = catalog.routesBySlug.get(slug);
  if (!route) {
    root.innerHTML = `
      ${siteHeaderHtml({ catalog, state: store.state, activePage: "rutas" })}
      <main class="page-shell">
        <div class="page-hero">
          <h1 class="page-title">Ruta no encontrada</h1>
          <div class="page-actions"><a class="sign-btn sign-btn--brass" href="#/rutas">Ver todas las rutas</a></div>
        </div>
      </main>
      ${siteFooterHtml({ catalog })}
    `;
    return () => {};
  }

  function render() {
    const line = catalog.linesByCode.get(route.primaryLine);
    const following = store.state.followedRoutes.has(route.slug);
    const core = route.stops.filter((s) => !s.optionalDetour);
    const detours = route.stops.filter((s) => s.optionalDetour);
    const doneCore = core.filter((s) => store.state.readBooks.has(s.bookSlug)).length;
    const doneDetours = detours.filter((s) => store.state.readBooks.has(s.bookSlug)).length;
    const nextStop = core.find((s) => !store.state.readBooks.has(s.bookSlug))
      || route.stops.find((s) => !store.state.readBooks.has(s.bookSlug));

    const stopsHtml = route.stops.map((stop, idx) => {
      const book = catalog.booksBySlug.get(stop.bookSlug);
      if (!book) return "";
      const bLine = catalog.getLineForBook(book);
      const isRead = store.state.readBooks.has(book.slug);
      return `
        <article class="route-stop ${stop.optionalDetour ? "route-stop--detour" : ""}" style="--line-color:${esc(bLine?.hex || "#e31b23")}" id="stop-${esc(book.slug)}">
          <div class="route-stop__num">${idx + 1}</div>
          <div style="display:flex;flex-direction:column;gap:0.35rem;">
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.4rem;">
              ${lineDiscHtml(bLine, "line-disc--sm")}
              <span class="zone-pill">${stop.optionalDetour ? "Desvío optativo" : "Parada clave"}</span>
              ${statusBadgeHtml(book, isRead)}
            </div>
            <h3 class="route-stop__title"><a href="#/libros/${esc(book.slug)}">${esc(book.title)}</a></h3>
            <div class="mono" style="font-size:0.74rem;color:var(--fg-muted);">${esc(book.author)} · Z${book.zone}</div>
            <p style="color:var(--fg-secondary);font-size:0.9rem;">${esc(stop.whyHere)}</p>
          </div>
          <div class="route-stop__actions">
            <button class="sign-btn ${isRead ? "sign-btn--ghost" : "sign-btn--brass"}" data-route-punch="${esc(book.slug)}">
              ${ticketIcon(16)}
              <span>${isRead ? "Picado" : "Lo leí"}</span>
            </button>
            <a class="sign-btn sign-btn--subtle" href="#/?vista=grafo&libro=${esc(book.slug)}">Mapa -></a>
          </div>
        </article>
      `;
    }).join("");

    root.innerHTML = `
      ${siteHeaderHtml({ catalog, state: store.state, activePage: "rutas" })}
      <main class="page-shell">
        <div class="page-hero page-hero--line" style="--line-color:${esc(line?.hex || "#e31b23")}">
          <div class="line-header-flex">
            ${lineDiscHtml(line, "line-disc--xl")}
            <div>
              <span class="page-eyebrow" style="color:${esc(line?.hex || "#e31b23")};">${esc(route.kind)} · ${doneCore} de ${core.length} leídos${detours.length ? ` · Desvío ${doneDetours}/${detours.length}` : ""}</span>
              <h1 class="page-title">${esc(route.title)}</h1>
            </div>
          </div>
          <p class="page-lead">${esc(route.summary)} ${esc(route.outcome)}</p>
          ${routeStripSvg({ catalog, stops: route.stops, readBooks: store.state.readBooks, color: line?.hex, width: 760, height: 68 })}
          <div class="page-actions">
            <button class="sign-btn ${following ? "sign-btn--ghost" : "sign-btn--brass"}" data-follow-route="${esc(route.slug)}">
              ${following ? "Siguiendo (dejar de seguir)" : "Seguir esta ruta"}
            </button>
            ${nextStop ? `<button class="sign-btn sign-btn--ghost" data-scroll-stop="${esc(nextStop.bookSlug)}">Ir a la próxima parada</button>` : ""}
            <a class="sign-btn sign-btn--subtle" href="#/rutas">Todas las rutas</a>
          </div>
        </div>
        <div class="route-stops">${stopsHtml}</div>
      </main>
      ${siteFooterHtml({ catalog })}
    `;
  }

  render();

  const onClick = (e) => {
    const follow = e.target.closest("[data-follow-route]");
    if (follow) {
      store.toggleFollowRoute(follow.dataset.followRoute);
      return;
    }
    const punch = e.target.closest("[data-route-punch]");
    if (punch) {
      store.toggleRead(punch.dataset.routePunch);
      return;
    }
    const jump = e.target.closest("[data-scroll-stop]");
    if (jump) {
      const target = root.querySelector(`#stop-${jump.dataset.scrollStop}`);
      if (target) target.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };
  root.addEventListener("click", onClick);
  const unsub = store.subscribe(() => render());

  return () => {
    unsub();
    root.removeEventListener("click", onClick);
  };
}
