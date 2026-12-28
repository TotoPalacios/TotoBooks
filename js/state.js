// hash routing, localStorage persistence, and pub/sub state

import { TIER_ORDER } from "./data.js";

const READ_KEY = "totobooks:read";
const ROUTES_KEY = "totobooks:routes";

const VALID_VIEWS = new Set(["grafo", "subte", "arbol"]);
const VALID_DENSITIES = new Set(["compacta", "media", "aireada"]);

function loadSet(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

function saveSet(key, set) {
  try {
    localStorage.setItem(key, JSON.stringify([...set]));
  } catch {
    // ignore storage errors in private mode
  }
}

export function parseHash(hashStr = window.location.hash) {
  const clean = (hashStr || "#/").replace(/^#/, "");
  const [pathPartRaw, queryPart = ""] = clean.split("?");
  const pathPart = pathPartRaw || "/";
  const params = new URLSearchParams(queryPart);

  const vista = VALID_VIEWS.has(params.get("vista")) ? params.get("vista") : "grafo";
  const densidad = VALID_DENSITIES.has(params.get("densidad")) ? params.get("densidad") : "media";
  const tema = params.get("tema") || null;
  const libro = params.get("libro") || null;
  const q = params.get("q") || "";

  let page = "explorer";
  let param = null;

  if (pathPart === "/" || pathPart === "") {
    page = "explorer";
  } else if (pathPart === "/estaciones") {
    page = "estaciones";
  } else if (pathPart.startsWith("/temas/")) {
    page = "tema";
    param = decodeURIComponent(pathPart.slice("/temas/".length)).replace(/\/+$/, "");
  } else if (pathPart.startsWith("/libros/")) {
    page = "libro";
    param = decodeURIComponent(pathPart.slice("/libros/".length)).replace(/\/+$/, "");
  } else if (pathPart === "/rutas") {
    page = "rutas";
  } else if (pathPart.startsWith("/rutas/")) {
    page = "ruta";
    param = decodeURIComponent(pathPart.slice("/rutas/".length)).replace(/\/+$/, "");
  } else if (pathPart === "/sumar") {
    page = "sumar";
  } else {
    page = "explorer";
  }

  return { page, param, vista, densidad, tema, libro, q };
}

export function buildExplorerHash({ vista = "grafo", densidad = "media", tema = null, libro = null, q = "" }) {
  const params = new URLSearchParams();
  if (vista && vista !== "grafo") params.set("vista", vista);
  if (densidad && densidad !== "media") params.set("densidad", densidad);
  if (tema) params.set("tema", tema);
  if (libro) params.set("libro", libro);
  if (q && q.trim()) params.set("q", q.trim());
  const qs = params.toString();
  return qs ? `#/?${qs}` : "#/";
}

export function createStore(catalog) {
  const initialRoute = parseHash();
  const state = {
    page: initialRoute.page,
    param: initialRoute.param,
    vista: initialRoute.vista,
    densidad: initialRoute.densidad,
    activeLineSlug: initialRoute.tema && catalog.linesBySlug.has(initialRoute.tema) ? initialRoute.tema : null,
    selectedBookSlug: initialRoute.libro && catalog.booksBySlug.has(initialRoute.libro) ? initialRoute.libro : null,
    query: initialRoute.q,
    activeTiers: new Set(TIER_ORDER),
    readBooks: loadSet(READ_KEY),
    followedRoutes: loadSet(ROUTES_KEY),
    sidebarCollapsed: false
  };

  // drop stale slugs if catalog changed
  for (const slug of [...state.readBooks]) {
    if (!catalog.booksBySlug.has(slug)) state.readBooks.delete(slug);
  }
  for (const slug of [...state.followedRoutes]) {
    if (!catalog.routesBySlug.has(slug)) state.followedRoutes.delete(slug);
  }

  const listeners = new Set();

  function emit(reason = "update") {
    for (const fn of listeners) {
      fn(state, reason);
    }
  }

  function syncHash(replace = false) {
    if (state.page !== "explorer") return;
    const next = buildExplorerHash({
      vista: state.vista,
      densidad: state.densidad,
      tema: state.activeLineSlug,
      libro: state.selectedBookSlug,
      q: state.query
    });
    if (window.location.hash !== next) {
      if (replace) {
        window.history.replaceState(null, "", next);
      } else {
        window.location.hash = next;
      }
    }
  }

  function handleHashChange() {
    const parsed = parseHash();
    const prevPage = state.page;
    const prevParam = state.param;
    state.page = parsed.page;
    state.param = parsed.param;
    state.vista = parsed.vista;
    state.densidad = parsed.densidad;
    state.activeLineSlug = parsed.tema && catalog.linesBySlug.has(parsed.tema) ? parsed.tema : null;
    state.selectedBookSlug = parsed.libro && catalog.booksBySlug.has(parsed.libro) ? parsed.libro : null;
    state.query = parsed.q;
    emit(prevPage !== state.page || prevParam !== state.param ? "route" : "explorer");
  }

  window.addEventListener("hashchange", handleHashChange);

  return {
    state,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    navigate(hash) {
      if (window.location.hash === hash) {
        handleHashChange();
      } else {
        window.location.hash = hash;
      }
    },
    setView(vista) {
      if (!VALID_VIEWS.has(vista) || state.vista === vista) return;
      state.vista = vista;
      syncHash(true);
      emit("view");
    },
    setDensity(densidad) {
      if (!VALID_DENSITIES.has(densidad) || state.densidad === densidad) return;
      state.densidad = densidad;
      syncHash(true);
      emit("density");
    },
    setLine(lineSlug) {
      const next = lineSlug && catalog.linesBySlug.has(lineSlug) ? lineSlug : null;
      state.activeLineSlug = next;
      syncHash(true);
      emit("line");
    },
    selectBook(slug, { replace = true } = {}) {
      const next = slug && catalog.booksBySlug.has(slug) ? slug : null;
      state.selectedBookSlug = next;
      syncHash(replace);
      emit("select");
    },
    setQuery(q) {
      state.query = q;
      syncHash(true);
      emit("search");
    },
    toggleTier(tier) {
      if (!TIER_ORDER.includes(tier)) return;
      if (state.activeTiers.has(tier)) {
        state.activeTiers.delete(tier);
      } else {
        state.activeTiers.add(tier);
      }
      emit("filter");
    },
    toggleRead(slug) {
      if (!catalog.booksBySlug.has(slug)) return;
      if (state.readBooks.has(slug)) {
        state.readBooks.delete(slug);
      } else {
        state.readBooks.add(slug);
      }
      saveSet(READ_KEY, state.readBooks);
      emit("read");
    },
    toggleFollowRoute(routeSlug) {
      if (!catalog.routesBySlug.has(routeSlug)) return;
      if (state.followedRoutes.has(routeSlug)) {
        state.followedRoutes.delete(routeSlug);
      } else {
        state.followedRoutes.add(routeSlug);
      }
      saveSet(ROUTES_KEY, state.followedRoutes);
      emit("follow");
    },
    toggleSidebar() {
      state.sidebarCollapsed = !state.sidebarCollapsed;
      emit("sidebar");
    }
  };
}
