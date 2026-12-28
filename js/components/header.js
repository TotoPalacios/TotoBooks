// shared header and footer chrome for secondary pages

import { esc, logoMarkSvg } from "../icons.js";

export function siteHeaderHtml({ catalog, state, activePage }) {
  const navItems = [
    { id: "explorer", label: "Mapa", href: "#/" },
    { id: "estaciones", label: "Estaciones", href: "#/estaciones" },
    { id: "rutas", label: "Rutas", href: "#/rutas" },
    { id: "sumar", label: "Sumar libro", href: "#/sumar" }
  ];

  const links = navItems.map((item) => `
    <a class="site-nav__link ${activePage === item.id ? "is-active" : ""}" href="${item.href}">${esc(item.label)}${item.id === "sumar" ? '<span class="status-dot" aria-hidden="true"></span>' : ""}</a>
  `).join("");

  return `
    <header class="site-header">
      <div class="site-header__shell dither-frame">
        <div class="site-header__inner dither-frame__inner">
          <a class="brand-link" href="#/">
            ${logoMarkSvg()}
            <span>Toto<span class="brand-link__accent">Books</span></span>
          </a>
          <nav class="site-nav" aria-label="Navegación principal">${links}</nav>
          <div class="site-header__progress" title="Progreso guardado en este navegador">
            ${state.readBooks.size} / ${catalog.books.length} leídos
          </div>
        </div>
      </div>
    </header>
  `;
}

export function siteFooterHtml({ catalog }) {
  return `
    <footer class="site-footer">
      <div class="site-footer__inner">
        <span><strong>TotoBooks</strong> · ${esc(catalog.meta.tagline)}</span>
        <div class="site-footer__links">
          <a href="#/estaciones">Estaciones</a>
          <a href="#/rutas">Rutas</a>
          <a href="#/sumar">Sumar libro</a>
          <a href="https://github.com/${esc(catalog.meta.repo)}" target="_blank" rel="noopener noreferrer">GitHub</a>
        </div>
      </div>
    </footer>
  `;
}
