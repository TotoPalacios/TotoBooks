// book suggestion and JSON generator page (#/sumar)

import { normalizeText } from "../data.js";
import { siteFooterHtml, siteHeaderHtml } from "../components/header.js";
import { esc, externalIcon } from "../icons.js";

function toSlug(value) {
  return normalizeText(value)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export function mountSumar({ root, catalog, store }) {
  const draft = {
    title: "",
    author: "",
    year: new Date().getFullYear(),
    line: "A",
    status: "por-leer",
    tier: "por-leer",
    zone: 2,
    from: catalog.origin.slug,
    isbn: "",
    personalNote: "",
    synopsis: ""
  };

  function findDuplicate(title) {
    const t = normalizeText(title);
    if (t.length < 3) return null;
    return catalog.books.find((b) => {
      const bn = normalizeText(b.title);
      return bn === t || bn.includes(t) || t.includes(bn);
    }) || null;
  }

  function buildJsonObj() {
    const tier = draft.status === "por-leer" ? "por-leer" : (draft.tier === "por-leer" ? "recomendado" : draft.tier);
    return {
      slug: toSlug(draft.title) || "mi-libro",
      title: draft.title.trim() || "Título del libro",
      author: draft.author.trim() || "Autor",
      year: Number(draft.year) || new Date().getFullYear(),
      format: "Libro",
      isbn: draft.isbn.trim() || undefined,
      status: draft.status,
      tier,
      zone: Number(draft.zone) || 1,
      line: draft.line,
      combinations: [],
      from: draft.from || catalog.origin.slug,
      personalNote: draft.personalNote.trim() || "Por qué lo recomiendo o quiero leerlo.",
      synopsis: draft.synopsis.trim() || "Resumen breve del libro.",
      takeaways: [],
      tags: []
    };
  }

  function buildIssueUrl(obj) {
    const title = encodeURIComponent(`Sugerencia de libro: ${obj.title}`);
    const body = encodeURIComponent([
      `Título: ${obj.title}`,
      `Autor: ${obj.author}`,
      `Línea: ${obj.line} | Zona: ${obj.zone} | Estado: ${obj.status}`,
      `Motivo: ${obj.personalNote}`,
      "",
      "```json",
      JSON.stringify(obj, null, 2),
      "```"
    ].join("\n"));
    return `https://github.com/${catalog.meta.repo}/issues/new?title=${title}&body=${body}`;
  }

  const lineOptions = catalog.lines.map((l) => `<option value="${esc(l.code)}">${esc(l.code)} - ${esc(l.name)}</option>`).join("");
  const fromOptions = catalog.books
    .slice()
    .sort((a, b) => a.title.localeCompare(b.title, "es"))
    .map((b) => `<option value="${esc(b.slug)}">${esc(b.title)} (${b.isOrigin ? "KM0" : b.line})</option>`)
    .join("");

  root.innerHTML = `
    ${siteHeaderHtml({ catalog, state: store.state, activePage: "sumar" })}
    <main class="page-shell">
      <div class="page-hero">
        <span class="page-eyebrow">Editar el catálogo</span>
        <h1 class="page-title">Sumar un libro</h1>
        <p class="page-lead">Armá la ficha y copiala directo en <code>data/catalog.json</code>, o abrí una sugerencia pre-cargada en GitHub Issues.</p>
      </div>

      <div class="sumar-grid">
        <form class="content-panel content-panel--paper" id="sumar-form">
          <h2 class="content-panel__title">Datos del libro</h2>
          <div id="dup-slot"></div>
          <div class="form-grid">
            <div class="field field--full">
              <label for="f-title">Título</label>
              <input id="f-title" name="title" type="text" placeholder="Ej: Camino de servidumbre">
            </div>
            <div class="field">
              <label for="f-author">Autor</label>
              <input id="f-author" name="author" type="text" placeholder="Nombre y apellido">
            </div>
            <div class="field">
              <label for="f-year">Año</label>
              <input id="f-year" name="year" type="number" value="${draft.year}">
            </div>
            <div class="field">
              <label for="f-line">Línea</label>
              <select id="f-line" name="line">${lineOptions}</select>
            </div>
            <div class="field">
              <label for="f-zone">Zona</label>
              <select id="f-zone" name="zone">
                <option value="1">1 - Entrada</option>
                <option value="2" selected>2 - Recorrido</option>
                <option value="3">3 - Profundidad</option>
                <option value="4">4 - Especialista</option>
              </select>
            </div>
            <div class="field">
              <label for="f-status">Estado</label>
              <select id="f-status" name="status">
                <option value="por-leer" selected>Por leer (en lista)</option>
                <option value="recomendado">Recomendado</option>
              </select>
            </div>
            <div class="field">
              <label for="f-tier">Nivel</label>
              <select id="f-tier" name="tier" disabled>
                <option value="por-leer" selected>Por leer</option>
                <option value="imperdible">Imperdible</option>
                <option value="recomendado">Muy bueno</option>
                <option value="curioso">Para chusmear</option>
              </select>
            </div>
            <div class="field">
              <label for="f-from">Viene de (estación anterior)</label>
              <select id="f-from" name="from">${fromOptions}</select>
            </div>
            <div class="field">
              <label for="f-isbn">ISBN-13 (opcional, para la tapa)</label>
              <input id="f-isbn" name="isbn" type="text" placeholder="978...">
            </div>
            <div class="field field--full">
              <label for="f-note">Nota personal</label>
              <textarea id="f-note" name="personalNote" placeholder="Por qué lo recomendás o por qué tenés ganas de leerlo..."></textarea>
            </div>
            <div class="field field--full">
              <label for="f-syn">Sinopsis corta</label>
              <textarea id="f-syn" name="synopsis" placeholder="De qué trata en una o dos oraciones..."></textarea>
            </div>
          </div>
        </form>

        <div class="dither-frame ide-window">
          <div class="content-panel">
            <div class="ide-window__bar">
              <span>data/catalog.json</span>
              <span class="ide-window__dots" aria-hidden="true"><span></span><span></span><span></span></span>
            </div>
            <h2 class="content-panel__title">Salida lista para GitHub</h2>
            <pre class="json-preview" id="json-out"></pre>
            <div class="page-actions">
              <button class="sign-btn sign-btn--brass" type="button" id="copy-json-btn">Copiar JSON</button>
              <a class="sign-btn sign-btn--ghost" id="issue-link" href="#" target="_blank" rel="noopener noreferrer">
                ${externalIcon(14)}
                <span>Abrir sugerencia en Issues</span>
              </a>
            </div>
            <details style="margin-top:0.5rem;color:var(--fg-muted);font-size:0.86rem;">
              <summary style="cursor:pointer;color:var(--fg-secondary);font-weight:600;">Cómo agregarlo directo en GitHub</summary>
              <p style="margin-top:0.45rem;">Abrí <code>data/catalog.json</code> en el repo, tocá el ícono de editar, pegá el objeto dentro de <code>"books": [...]</code> y guardá el commit en <code>main</code>. El workflow valida los links antes de publicar en GitHub Pages.</p>
            </details>
          </div>
        </div>
      </div>
    </main>
    ${siteFooterHtml({ catalog })}
  `;

  const form = root.querySelector("#sumar-form");
  const out = root.querySelector("#json-out");
  const issueLink = root.querySelector("#issue-link");
  const copyBtn = root.querySelector("#copy-json-btn");
  const tierSel = root.querySelector("#f-tier");
  const dupSlot = root.querySelector("#dup-slot");
  form.querySelector("#f-from").value = catalog.origin.slug;

  function sync() {
    if (draft.status === "por-leer") {
      tierSel.value = "por-leer";
      tierSel.disabled = true;
      draft.tier = "por-leer";
    } else {
      tierSel.disabled = false;
      if (tierSel.value === "por-leer") tierSel.value = "recomendado";
      draft.tier = tierSel.value;
    }

    const dup = findDuplicate(draft.title);
    dupSlot.innerHTML = dup
      ? `<div class="dup-warning">Ojo: ya está <a href="#/libros/${esc(dup.slug)}" style="color:var(--ca-black);text-decoration:underline;font-weight:600;">${esc(dup.title)}</a> en el catálogo.</div>`
      : "";

    const obj = buildJsonObj();
    out.textContent = JSON.stringify(obj, null, 2);
    issueLink.href = buildIssueUrl(obj);
  }

  form.addEventListener("input", (e) => {
    const { name, value } = e.target;
    if (name in draft) {
      draft[name] = value;
      sync();
    }
  });
  form.addEventListener("change", (e) => {
    const { name, value } = e.target;
    if (name in draft) {
      draft[name] = value;
      sync();
    }
  });

  copyBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(out.textContent);
      copyBtn.textContent = "Copiado";
      setTimeout(() => { copyBtn.textContent = "Copiar JSON"; }, 1800);
    } catch {
      copyBtn.textContent = "No se pudo copiar";
    }
  });

  sync();
  return () => {};
}
