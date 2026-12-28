// app entry point: loads catalog, initializes state store, and routes pages

import { loadCatalog } from "./data.js";
import { createStore } from "./state.js";
import { mountExplorer } from "./pages/explorer.js";
import { mountEstaciones } from "./pages/estaciones.js";
import { mountTema } from "./pages/tema.js";
import { mountLibro } from "./pages/libro.js";
import { mountRutasIndex, mountRutaDetail } from "./pages/rutas.js";
import { mountSumar } from "./pages/sumar.js";

async function boot() {
  const root = document.getElementById("app");
  try {
    const catalog = await loadCatalog();
    const store = createStore(catalog);

    let unmount = null;
    let mountedKey = "";

    function renderRoute(force = false) {
      const { page, param } = store.state;
      const key = `${page}:${param || ""}`;
      if (!force && key === mountedKey) return;
      mountedKey = key;

      if (unmount) {
        unmount();
        unmount = null;
      }

      window.scrollTo(0, 0);

      if (page === "explorer") {
        document.title = "TotoBooks - Mapa de lecturas";
        unmount = mountExplorer({ root, catalog, store });
      } else if (page === "estaciones") {
        document.title = "Estaciones - TotoBooks";
        unmount = mountEstaciones({ root, catalog, store });
      } else if (page === "tema") {
        const line = catalog.linesBySlug.get(param);
        document.title = `${line ? line.name : "Línea"} - TotoBooks`;
        unmount = mountTema({ root, catalog, store, slug: param });
      } else if (page === "libro") {
        const book = catalog.booksBySlug.get(param);
        document.title = `${book ? book.title : "Libro"} - TotoBooks`;
        unmount = mountLibro({ root, catalog, store, slug: param });
      } else if (page === "rutas") {
        document.title = "Rutas - TotoBooks";
        unmount = mountRutasIndex({ root, catalog, store });
      } else if (page === "ruta") {
        const route = catalog.routesBySlug.get(param);
        document.title = `${route ? route.title : "Ruta"} - TotoBooks`;
        unmount = mountRutaDetail({ root, catalog, store, slug: param });
      } else if (page === "sumar") {
        document.title = "Sumar libro - TotoBooks";
        unmount = mountSumar({ root, catalog, store });
      } else {
        document.title = "TotoBooks - Mapa de lecturas";
        unmount = mountExplorer({ root, catalog, store });
      }
    }

    store.subscribe((_state, reason) => {
      if (reason === "route") {
        renderRoute();
      }
    });

    renderRoute(true);
  } catch (err) {
    console.error(err);
    root.innerHTML = `
      <div class="app-error">
        <h1 class="display" style="font-size:2rem;margin-bottom:0.75rem;">No se pudo abrir TotoBooks</h1>
        <p style="color:var(--fg-muted);">${String(err.message || err)}</p>
        <p style="margin-top:0.75rem;color:var(--fg-secondary);font-size:0.9rem;">Si lo abrís local, levantá un servidor estático con <code>python3 -m http.server 8000</code>.</p>
      </div>
    `;
  }
}

boot();
