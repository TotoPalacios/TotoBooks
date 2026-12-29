// full-bleed Explorer page connecting sidebar, Grafo/Subte/Arbol maps, HUD, and StationPanel

import { renderSidebarContent } from "../components/sidebar.js";
import { renderStationPanel } from "../components/panel.js";
import { renderGrafoMap } from "../maps/grafo.js";
import { renderSubteMap } from "../maps/subte.js";
import { renderArbolView } from "../maps/arbol.js";
import {
  centerIcon,
  chevronIcon,
  densityDotsIcon,
  fitIcon,
  tierRingIcon,
  viewArbolIcon,
  viewGrafoIcon,
  viewSubteIcon,
  zoomInIcon,
  zoomOutIcon
} from "../icons.js";

const VIEW_TIPS = {
  grafo: "Tocá una línea o estación para ver su recorrido desde KM 0.",
  subte: "Arrastrá o usá el minimapa PLANO para recorrer los cuatro niveles.",
  arbol: "Seguí las preguntas para elegir qué leer y ver qué sigue después."
};

export function mountExplorer({ root, catalog, store }) {
  let activeMap = null;
  let legendOpen = false;

  root.innerHTML = `
    <div class="explorer" data-view="${store.state.vista}" data-parked="false" data-sidebar-collapsed="false">
      <aside class="sidebar" aria-label="Cartelera de estaciones"></aside>

      <main class="viewport" aria-label="Mapa de lecturas">
        <button class="sidebar-reopen" data-reopen-sidebar="1" aria-label="Mostrar panel">
          ${chevronIcon(13)}
          <span>Panel</span>
        </button>

        <div class="map-stage"></div>

        <div class="hud-top-right">
          <div class="hud-block">
            <div class="hud-label">Vista</div>
            <div class="segmented" role="group" aria-label="Modo de vista">
              <button class="seg-btn" data-set-view="grafo" title="Vista Grafo radial">${viewGrafoIcon()}<span>Grafo</span></button>
              <button class="seg-btn" data-set-view="subte" title="Vista Subte esquemática">${viewSubteIcon()}<span>Subte</span></button>
              <button class="seg-btn" data-set-view="arbol" title="Vista Árbol guiada">${viewArbolIcon()}<span>Árbol</span></button>
            </div>
          </div>
          <div class="hud-block hud-density">
            <div class="hud-label">Densidad</div>
            <div class="segmented" role="group" aria-label="Densidad de etiquetas">
              <button class="seg-btn" data-set-density="compacta" title="Compacta">${densityDotsIcon(1)}<span>Compacta</span></button>
              <button class="seg-btn" data-set-density="media" title="Media">${densityDotsIcon(2)}<span>Media</span></button>
              <button class="seg-btn" data-set-density="aireada" title="Aireada">${densityDotsIcon(3)}<span>Aireada</span></button>
            </div>
          </div>
          <div class="hud-tip"></div>
        </div>

        <div class="hud-bottom-left">
          <div class="legend-popover" id="legend-popover" hidden>
            <div class="hud-label">Zonas y referencias</div>
            <div class="legend-grid">
              <div class="legend-item">${tierRingIcon("imperdible", false, 15)}<span>Imperdible</span></div>
              <div class="legend-item">${tierRingIcon("recomendado", false, 15)}<span>Muy bueno</span></div>
              <div class="legend-item">${tierRingIcon("curioso", false, 15)}<span>Para chusmear</span></div>
              <div class="legend-item">${tierRingIcon("por-leer", false, 15)}<span>Por leer (en lista)</span></div>
              <div class="legend-item">${tierRingIcon("imperdible", true, 15)}<span>Picado (ya leído)</span></div>
              <div class="legend-item"><span class="legend-swatch legend-swatch--dashed"></span><span>Tramo pendiente</span></div>
            </div>
            <p class="tier-hint" style="margin-top:0.65rem;">Zona 1: entrada · Zona 2: recorrido · Zona 3: profundidad · Zona 4: especialista.</p>
          </div>
          <button class="legend-toggle" data-toggle-legend="1" aria-expanded="false" aria-controls="legend-popover">
            Zonas y referencias
          </button>
          <div class="hud-nav-row">
            <a class="sign-btn" href="#/estaciones">Estaciones -></a>
            <a class="sign-btn" href="#/rutas">Rutas -></a>
            <a class="sign-btn" href="#/sumar">Sumar libro -></a>
          </div>
        </div>

        <div class="hud-zoom" role="group" aria-label="Controles de zoom">
          <button class="zoom-btn" data-zoom="in" title="Acercar" aria-label="Acercar">${zoomInIcon()}</button>
          <button class="zoom-btn" data-zoom="out" title="Alejar" aria-label="Alejar">${zoomOutIcon()}</button>
          <button class="zoom-btn" data-zoom="fit" title="Encuadrar red" aria-label="Encuadrar red">${fitIcon()}</button>
          <button class="zoom-btn zoom-btn--center" data-zoom="center" title="Centrar libro" aria-label="Centrar libro" aria-hidden="true" tabindex="-1">${centerIcon()}</button>
        </div>
      </main>

      <aside class="station-panel" aria-label="Detalle del libro" aria-hidden="true"></aside>
    </div>
  `;

  const shell = root.querySelector(".explorer");
  const sidebarEl = root.querySelector(".sidebar");
  const stageEl = root.querySelector(".map-stage");
  const panelEl = root.querySelector(".station-panel");
  const tipEl = root.querySelector(".hud-tip");
  const legendPopover = root.querySelector("#legend-popover");
  const legendBtn = root.querySelector("[data-toggle-legend]");
  const hudZoomEl = root.querySelector(".hud-zoom");
  const centerBtn = root.querySelector(".zoom-btn--center");

  // collapse sidebar by default on narrow viewports so the map shows first
  if (window.innerWidth <= 899) {
    store.state.sidebarCollapsed = true;
  }

  function syncHud() {
    const s = store.state;
    shell.dataset.view = s.vista;
    shell.dataset.sidebarCollapsed = String(s.sidebarCollapsed);
    // park HUD controls left when the right drawer is open (in map views)
    const shouldPark = Boolean(s.selectedBookSlug && s.vista !== "arbol");
    shell.dataset.parked = String(shouldPark);

    // reveal the 4th "center selected book" button only when a book is selected
    const hasSelection = Boolean(s.selectedBookSlug);
    hudZoomEl.classList.toggle("has-selection", hasSelection);
    centerBtn.setAttribute("aria-hidden", String(!hasSelection));
    centerBtn.tabIndex = hasSelection ? 0 : -1;

    root.querySelectorAll("[data-set-view]").forEach((btn) => {
      const active = btn.dataset.setView === s.vista;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    root.querySelectorAll("[data-set-density]").forEach((btn) => {
      const active = btn.dataset.setDensity === s.densidad;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    tipEl.textContent = s.vista === "grafo" && s.activeLineSlug
      ? "Estás viendo una sola línea. Tocá su disco o «Ver todo el mapa» para volver."
      : VIEW_TIPS[s.vista] || VIEW_TIPS.grafo;

    const vp = stageEl.querySelector(".map-viewport");
    if (vp) vp.dataset.density = s.densidad;
  }

  let prevVista = null;
  let prevLineSlug = null;

  function mountMap() {
    if (activeMap) {
      activeMap.destroy();
      activeMap = null;
    }
    const transition = {
      sameView: prevVista === store.state.vista,
      fromLineSlug: prevLineSlug
    };
    const common = {
      container: stageEl,
      catalog,
      state: store.state,
      transition,
      onSelectBook: (slug) => store.selectBook(slug, { replace: false }),
      onSelectLine: (slug) => store.setLine(slug)
    };
    if (store.state.vista === "subte") {
      activeMap = renderSubteMap(common);
    } else if (store.state.vista === "arbol") {
      activeMap = renderArbolView({
        ...common,
        onToggleRead: (slug) => store.toggleRead(slug),
        onSwitchToGrafo: (slug) => {
          store.state.selectedBookSlug = slug;
          store.setView("grafo");
        }
      });
    } else {
      activeMap = renderGrafoMap(common);
    }
    prevVista = store.state.vista;
    prevLineSlug = store.state.activeLineSlug;
  }

  function renderPanelIfNeeded() {
    if (store.state.vista === "arbol") {
      panelEl.classList.remove("is-open");
      panelEl.setAttribute("aria-hidden", "true");
      return;
    }
    renderStationPanel({ el: panelEl, catalog, state: store.state, store });
  }

  renderSidebarContent({ el: sidebarEl, catalog, state: store.state, store });
  mountMap();
  renderPanelIfNeeded();
  syncHud();

  const onKeyDown = (e) => {
    if (e.key === "Escape") {
      if (legendOpen) {
        legendOpen = false;
        legendPopover.hidden = true;
        legendBtn.setAttribute("aria-expanded", "false");
        return;
      }
      if (store.state.selectedBookSlug) {
        store.selectBook(null, { replace: true });
      }
    }
  };
  window.addEventListener("keydown", onKeyDown);

  const onShellClick = (e) => {
    if (e.target.closest("[data-reopen-sidebar]")) {
      store.toggleSidebar();
      return;
    }
    const viewBtn = e.target.closest("[data-set-view]");
    if (viewBtn) {
      store.setView(viewBtn.dataset.setView);
      return;
    }
    const densBtn = e.target.closest("[data-set-density]");
    if (densBtn) {
      store.setDensity(densBtn.dataset.setDensity);
      return;
    }
    if (e.target.closest("[data-toggle-legend]")) {
      legendOpen = !legendOpen;
      legendPopover.hidden = !legendOpen;
      legendBtn.setAttribute("aria-expanded", String(legendOpen));
      return;
    }
    const zoomBtn = e.target.closest("[data-zoom]");
    if (zoomBtn && activeMap) {
      const action = zoomBtn.dataset.zoom;
      if (action === "in") activeMap.zoomBy(1.24);
      else if (action === "out") activeMap.zoomBy(1 / 1.24);
      else if (action === "fit") activeMap.fit();
      else if (action === "center") activeMap.centerSelected();
    }
  };
  shell.addEventListener("click", onShellClick);

  const unsub = store.subscribe((_state, reason) => {
    if (reason === "route") return;
    if (reason === "density" || reason === "sidebar") {
      syncHud();
      return;
    }
    if (reason === "search") {
      mountMap();
      syncHud();
      return;
    }
    renderSidebarContent({ el: sidebarEl, catalog, state: store.state, store });
    mountMap();
    renderPanelIfNeeded();
    syncHud();
  });

  return () => {
    unsub();
    window.removeEventListener("keydown", onKeyDown);
    shell.removeEventListener("click", onShellClick);
    if (activeMap) activeMap.destroy();
  };
}
