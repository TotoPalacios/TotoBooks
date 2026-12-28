// horizontal schematic subway map (Subte view) with interactive PLANO minimap

import { esc } from "../icons.js";
import { createViewportController } from "./viewport.js";
import { createSpiralBackdrop } from "./spiral-bg.js";

const VB_W = 1660;
const TRUNK_X = 115;
const ZONE_X = {
  1: 370,
  2: 710,
  3: 1060,
  4: 1410
};
const LANE_TOP = 166;

function computeSubteLayout(catalog, laneGap) {
  const laneY = new Map();
  catalog.lines.forEach((line, i) => {
    laneY.set(line.code, LANE_TOP + i * laneGap);
  });

  const groups = new Map();
  for (const book of catalog.books) {
    if (book.isOrigin) continue;
    const key = `${book.line}:${book.zone}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(book);
  }
  for (const [, list] of groups) {
    list.sort((a, b) => a.title.localeCompare(b.title, "es"));
  }

  const positions = new Map();
  const midY = LANE_TOP + ((catalog.lines.length - 1) * laneGap) / 2;
  positions.set(catalog.origin.slug, { x: TRUNK_X, y: midY, laneY: midY, sibIdx: 0 });

  for (const book of catalog.books) {
    if (book.isOrigin) continue;
    const ly = laneY.get(book.line) ?? midY;
    const list = groups.get(`${book.line}:${book.zone}`) || [book];
    const idx = list.indexOf(book);
    const n = list.length;
    const xBase = ZONE_X[book.zone] ?? 600;

    // pack dense (line, zone) groups inside the 280px zone band without spilling
    const rows = n > 14 ? 3 : n > 5 ? 2 : 1;
    const row = idx % rows;
    const cols = Math.ceil((n - row) / rows);
    const col = Math.floor(idx / rows);
    const xStep = cols <= 1 ? 0 : Math.min(82, 276 / (cols - 1));
    const xSpread = (col - (cols - 1) / 2) * xStep;
    const yStep = rows <= 1 ? 0 : Math.min(24, (laneGap - 28) / (rows - 1));
    const yOffset = rows === 1 && n > 1
      ? (idx % 2 === 0 ? -16 : 16)
      : (row - (rows - 1) / 2) * yStep;
    positions.set(book.slug, { x: xBase + xSpread, y: ly + yOffset, laneY: ly, sibIdx: idx });
  }

  return { laneY, positions, midY };
}

function chamferPath(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (Math.abs(dy) < 1) {
    return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} L ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
  }
  const bend = Math.min(Math.abs(dy), Math.abs(dx) * 0.45);
  const signX = dx >= 0 ? 1 : -1;
  const midX = a.x + signX * Math.max(20, Math.abs(dx) * 0.25);
  const diagX = midX + signX * bend;
  return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} L ${midX.toFixed(1)} ${a.y.toFixed(1)} L ${diagX.toFixed(1)} ${b.y.toFixed(1)} L ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
}

function trunkToEntryPath(originPos, entryPos) {
  // leave KM 0 along the vertical trunk, then chamfer horizontally into the line lane
  const elbowY = entryPos.y;
  return `M ${originPos.x.toFixed(1)} ${originPos.y.toFixed(1)} L ${originPos.x.toFixed(1)} ${elbowY.toFixed(1)} L ${entryPos.x.toFixed(1)} ${entryPos.y.toFixed(1)}`;
}

function nodeRadius(book) {
  if (book.isOrigin) return 15;
  if (book.tier === "imperdible") return 9.5;
  if (book.tier === "recomendado") return 7.8;
  if (book.tier === "por-leer") return 7.4;
  return 6.6;
}

function shortTitle(title) {
  return title.length > 18 ? `${title.slice(0, 16)}...` : title;
}

export function renderSubteMap({ container, catalog, state, onSelectBook, onSelectLine }) {
  const laneGap = catalog.lines.length <= 5 ? 128 : 104;
  const vbH = Math.max(760, LANE_TOP + (catalog.lines.length - 1) * laneGap + 150);
  const viewBox = [0, 0, VB_W, vbH];
  const { laneY, positions } = computeSubteLayout(catalog, laneGap);
  const selectedSlug = state.selectedBookSlug;
  const pathBooks = selectedSlug ? catalog.getPathFromOrigin(selectedSlug) : [];
  const pathSlugs = new Set(pathBooks.map((b) => b.slug));
  const pathEdgeKeys = new Set();
  for (let i = 1; i < pathBooks.length; i += 1) {
    pathEdgeKeys.add(`${pathBooks[i - 1].slug}->${pathBooks[i].slug}`);
  }

  const hasFilter = Boolean(state.activeLineSlug || state.query.trim() || state.activeTiers.size < 4);
  const activeFilterSet = new Set();
  for (const book of catalog.books) {
    if (catalog.matchesFilters(book, state)) activeFilterSet.add(book.slug);
  }

  // zone vertical bands seated well above Line A
  const bandRanges = [
    { z: 1, x: 205, w: 335, title: "ZONA 1 · ENTRADA" },
    { z: 2, x: 540, w: 345, title: "ZONA 2 · RECORRIDO" },
    { z: 3, x: 885, w: 350, title: "ZONA 3 · PROFUNDIDAD" },
    { z: 4, x: 1235, w: 365, title: "ZONA 4 · ESPECIALISTA" }
  ];
  const bandsSvg = bandRanges.map((b, i) => `
    <rect class="subte-band ${i % 2 === 1 ? "subte-band--alt" : ""}" x="${b.x}" y="44" width="${b.w}" height="${vbH - 94}"/>
    <text class="subte-band-label" x="${b.x + 18}" y="78">${esc(b.title)}</text>
  `).join("");

  // faint horizontal lane guides and left-edge line discs
  const lanesSvg = catalog.lines.map((line) => {
    const y = laneY.get(line.code);
    const isActive = state.activeLineSlug === line.slug;
    const dimmed = state.activeLineSlug && !isActive;
    return `
      <g class="line-hub ${isActive ? "is-active" : ""} ${dimmed ? "is-dimmed" : ""}" data-line-slug="${esc(line.slug)}" role="button" tabindex="0" aria-label="Filtrar línea ${esc(line.code)}: ${esc(line.name)}">
        <line class="subte-lane-line" x1="${TRUNK_X}" y1="${y}" x2="1580" y2="${y}" stroke="${esc(line.hex)}" stroke-width="2" stroke-dasharray="4 8"/>
        <circle class="line-hub__disc" cx="56" cy="${y}" r="20" fill="${esc(line.hex)}" stroke="${isActive ? "#f1eee7" : "#191919"}" stroke-width="${isActive ? 3.5 : 2}"/>
        <text class="line-hub__code" x="56" y="${y}">${esc(line.code)}</text>
      </g>
    `;
  }).join("");

  // central vertical KM 0 trunk spine
  const topLaneY = LANE_TOP;
  const botLaneY = LANE_TOP + (catalog.lines.length - 1) * laneGap;
  const trunkSvg = `
    <line x1="${TRUNK_X}" y1="${topLaneY}" x2="${TRUNK_X}" y2="${botLaneY}" stroke="#f1eee7" stroke-width="5" opacity="0.22"/>
  `;

  // edges
  const baseEdgesSvg = catalog.books
    .filter((b) => !b.isOrigin && b.from)
    .map((book) => {
      const parent = catalog.booksBySlug.get(book.from);
      if (!parent) return "";
      const a = positions.get(parent.slug);
      const b = positions.get(book.slug);
      const line = catalog.getLineForBook(book);
      const color = line?.hex || "#f1eee7";
      const d = parent.isOrigin ? trunkToEntryPath(a, b) : chamferPath(a, b);
      const key = `${parent.slug}->${book.slug}`;
      const isPath = pathEdgeKeys.has(key);
      const matches = activeFilterSet.has(book.slug);
      const dimmed = (selectedSlug && !isPath) || (hasFilter && !matches && !isPath);
      const classes = ["edge-base"];
      if (book.status === "por-leer") classes.push("edge-base--wish");
      else if (book.walkGap) classes.push("edge-base--gap");
      if (dimmed) classes.push("is-dimmed");
      const sw = isPath ? 4.2 : book.status === "por-leer" ? 2.2 : 3;
      return `<path class="${classes.join(" ")}" d="${d}" stroke="${esc(color)}" stroke-width="${sw}" opacity="${isPath ? 1 : 0.78}"/>`;
    })
    .join("");

  // animated trace overlay
  const defs = [];
  const traceSvg = [];
  if (pathBooks.length > 1) {
    const n = pathBooks.length - 1;
    for (let i = 1; i < pathBooks.length; i += 1) {
      const prev = pathBooks[i - 1];
      const curr = pathBooks[i];
      const a = positions.get(prev.slug);
      const b = positions.get(curr.slug);
      const line = catalog.getLineForBook(curr);
      const color = line?.hex || "#e31b23";
      const d = prev.isOrigin ? trunkToEntryPath(a, b) : chamferPath(a, b);
      if (curr.walkGap) {
        const maskId = `subte-walk-${i}`;
        defs.push(`
          <mask id="${maskId}">
            <path class="walk-mask-path" pathLength="1" d="${d}" style="--i:${i - 1};--n:${n};"/>
          </mask>
        `);
        traceSvg.push(`<path d="${d}" fill="none" stroke="${esc(color)}" stroke-width="5.2" stroke-dasharray="7 6" mask="url(#${maskId})"/>`);
      } else {
        traceSvg.push(`<path class="edge-trace" pathLength="1" d="${d}" stroke="${esc(color)}" stroke-width="5.2" style="--trace-color:${esc(color)};--i:${i - 1};--n:${n};"/>`);
      }
    }
  }

  // stations + compact transfer pills
  const nodesSvg = catalog.books.map((book) => {
    const pos = positions.get(book.slug);
    const line = catalog.getLineForBook(book);
    const color = line?.hex || "#f1eee7";
    const isRead = state.readBooks.has(book.slug);
    const isSelected = selectedSlug === book.slug;
    const isPath = pathSlugs.has(book.slug);
    const matches = activeFilterSet.has(book.slug);
    const dimmed = (selectedSlug && !isPath) || (hasFilter && !matches && !isPath);

    const r = nodeRadius(book);
    const sw = book.isOrigin ? 4 : book.tier === "imperdible" ? 3.8 : 2.5;
    const strokeDash = book.status === "por-leer" && !isRead ? 'stroke-dasharray="4 3"' : "";
    const fill = isRead ? color : "#191919";

    const classes = ["station-node"];
    if (book.isOrigin) classes.push("is-origin");
    if (isSelected) classes.push("is-selected");
    if (isPath) classes.push("is-path");
    if (dimmed) classes.push("is-dimmed");

    // compact transfer chips next to interchange nodes
    const combos = (!book.isOrigin && Array.isArray(book.combinations) ? book.combinations : []).slice(0, 2);
    const comboSvg = combos.map((code, ci) => {
      const cLine = catalog.linesByCode.get(code);
      if (!cLine) return "";
      const bx = -10 + ci * 18;
      const by = r + 7;
      return `
        <g class="transfer-badge" transform="translate(${bx} ${by})">
          <rect width="15" height="12" fill="${esc(cLine.hex)}"/>
          <text x="7.5" y="6.2">${esc(code)}</text>
        </g>
      `;
    }).join("");

    const labelY = book.isOrigin ? -24 : -(r + 10);
    const labelText = book.isOrigin ? `KM 0 · ${shortTitle(book.title).toUpperCase()}` : shortTitle(book.title);

    return `
      <g class="${classes.join(" ")}" transform="translate(${pos.x.toFixed(1)} ${pos.y.toFixed(1)})" data-book-slug="${esc(book.slug)}" data-tier="${esc(book.tier)}" role="button" tabindex="0" aria-label="${esc(book.title)} - ${esc(book.author)}">
        <circle class="station-node__halo" r="${r + 7}"/>
        <circle class="station-node__hit" r="20"/>
        <circle class="station-node__ring" r="${r}" fill="${esc(fill)}" stroke="${esc(color)}" stroke-width="${sw}" ${strokeDash}/>
        ${book.isOrigin ? `<circle r="4.5" fill="#e31b23"/>` : ""}
        <text class="station-node__label" x="0" y="${labelY}" text-anchor="middle">${esc(labelText)}</text>
        ${comboSvg}
      </g>
    `;
  }).join("");

  // minimap geometry
  const miniPaths = catalog.books
    .filter((b) => !b.isOrigin && b.from)
    .map((book) => {
      const parent = catalog.booksBySlug.get(book.from);
      if (!parent) return "";
      const a = positions.get(parent.slug);
      const b = positions.get(book.slug);
      const color = catalog.getLineForBook(book)?.hex || "#f1eee7";
      const d = parent.isOrigin ? trunkToEntryPath(a, b) : chamferPath(a, b);
      return `<path d="${d}" fill="none" stroke="${esc(color)}" stroke-width="10" opacity="0.82"/>`;
    })
    .join("");

  const catalogSize = catalog.books.length <= 24 ? "compact" : "large";
  const lineRangeLabel = catalog.lines.length
    ? `${catalog.lines[0].code}-${catalog.lines[catalog.lines.length - 1].code}`
    : "";

  container.innerHTML = `
    <div class="map-viewport" data-density="${esc(state.densidad)}" data-catalog-size="${catalogSize}">
      <canvas class="spiral-canvas" aria-hidden="true"></canvas>
      <svg class="map-svg" viewBox="${viewBox.join(" ")}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Mapa esquemático tipo subte de TotoBooks">
        <defs>${defs.join("")}</defs>
        <g class="map-camera">
          ${bandsSvg}
          ${trunkSvg}
          ${lanesSvg}
          ${baseEdgesSvg}
          ${traceSvg.join("")}
          ${nodesSvg}
        </g>
      </svg>
      <div class="map-callout" hidden></div>
    </div>
    <div class="plano-minimap" aria-label="Minimapa del subte">
      <div class="plano-minimap__head">
        <span>Plano</span>
        <span>${esc(lineRangeLabel)}</span>
      </div>
      <svg class="plano-minimap__svg" viewBox="${viewBox.join(" ")}" preserveAspectRatio="xMidYMid meet">
        <rect x="0" y="0" width="${VB_W}" height="${vbH}" fill="#191919"/>
        <line x1="${TRUNK_X}" y1="${topLaneY}" x2="${TRUNK_X}" y2="${botLaneY}" stroke="#f1eee7" stroke-width="14" opacity="0.28"/>
        ${miniPaths}
        <rect class="plano-minimap__frame" x="0" y="0" width="${VB_W}" height="${vbH}"/>
      </svg>
    </div>
  `;

  const vpEl = container.querySelector(".map-viewport");
  const spiralCanvas = container.querySelector(".spiral-canvas");
  const camera = container.querySelector(".map-camera");
  const callout = container.querySelector(".map-callout");
  const miniSvg = container.querySelector(".plano-minimap__svg");
  const miniFrame = container.querySelector(".plano-minimap__frame");
  let controller = null;
  const spiral = createSpiralBackdrop({ canvas: spiralCanvas, catalog, mode: "backdrop" });

  const updateOverlays = (vr) => {
    if (miniFrame && vr) {
      miniFrame.setAttribute("x", String(Math.max(0, vr.x)));
      miniFrame.setAttribute("y", String(Math.max(0, vr.y)));
      miniFrame.setAttribute("width", String(Math.min(VB_W, Math.max(80, vr.width))));
      miniFrame.setAttribute("height", String(Math.min(vbH, Math.max(60, vr.height))));
    }
    if (!controller || !selectedSlug) {
      callout.hidden = true;
      return;
    }
    const book = catalog.booksBySlug.get(selectedSlug);
    const pos = positions.get(selectedSlug);
    if (!book || !pos) {
      callout.hidden = true;
      return;
    }
    const line = catalog.getLineForBook(book);
    const pt = controller.worldToScreen(pos.x, pos.y);
    callout.hidden = false;
    callout.style.left = `${pt.left}px`;
    callout.style.top = `${pt.top}px`;
    callout.innerHTML = `
      <span class="line-disc line-disc--sm ${book.isOrigin ? "line-disc--km0" : ""}" style="--line-color:${esc(line?.hex || "#f1eee7")}">${book.isOrigin ? "KM0" : esc(line?.code || "")}</span>
      <span class="map-callout__text">
        <span class="map-callout__title">${esc(book.title)}</span>
        <span class="map-callout__meta">${esc(catalog.getZoneLabel(book.zone))}${book.status === "por-leer" ? " · Por leer" : ""}</span>
      </span>
    `;
  };

  controller = createViewportController({
    container: vpEl,
    group: camera,
    viewBox,
    onChange: updateOverlays
  });

  if (selectedSlug) {
    requestAnimationFrame(() => updateOverlays(controller.getViewRect()));
  }

  // click or drag inside PLANO minimap to pan the main canvas
  let miniDragging = false;
  const panFromMiniEvent = (e) => {
    const r = miniSvg.getBoundingClientRect();
    const wx = ((e.clientX - r.left) / r.width) * VB_W;
    const wy = ((e.clientY - r.top) / r.height) * vbH;
    controller.centerOn(wx, wy);
  };
  const onMiniDown = (e) => {
    miniDragging = true;
    panFromMiniEvent(e);
  };
  const onMiniMove = (e) => {
    if (miniDragging) panFromMiniEvent(e);
  };
  const onMiniUp = () => {
    miniDragging = false;
  };
  miniSvg.addEventListener("pointerdown", onMiniDown);
  window.addEventListener("pointermove", onMiniMove);
  window.addEventListener("pointerup", onMiniUp);

  vpEl.addEventListener("click", (e) => {
    if (controller.wasDragged()) {
      controller.resetDragged();
      return;
    }
    const hub = e.target.closest("[data-line-slug]");
    if (hub) {
      const slug = hub.dataset.lineSlug;
      onSelectLine(state.activeLineSlug === slug ? null : slug);
      return;
    }
    const node = e.target.closest("[data-book-slug]");
    if (node) onSelectBook(node.dataset.bookSlug);
  });

  vpEl.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const node = e.target.closest("[data-book-slug]");
    if (node) {
      e.preventDefault();
      onSelectBook(node.dataset.bookSlug);
    }
  });

  return {
    fit: () => controller.fit(0.94),
    zoomBy: (f) => controller.zoomBy(f),
    centerSelected: () => {
      if (!selectedSlug) return controller.fit(0.94);
      const pos = positions.get(selectedSlug);
      if (pos) controller.centerOn(pos.x, pos.y, 1.45);
    },
    destroy: () => {
      spiral.destroy();
      miniSvg.removeEventListener("pointerdown", onMiniDown);
      window.removeEventListener("pointermove", onMiniMove);
      window.removeEventListener("pointerup", onMiniUp);
      controller.destroy();
    }
  };
}
