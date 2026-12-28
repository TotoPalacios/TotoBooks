// horizontal schematic subway map (Subte view) with interactive PLANO minimap

import { esc } from "../icons.js";
import { createViewportController } from "./viewport.js";
import { createSpiralBackdrop } from "./spiral-bg.js";

const VB_W = 1920;
const TRUNK_X = 292;
const TRUNK_W = 24;
const ZONE_BOUNDS = {
  1: [370, 730],
  2: [730, 1090],
  3: [1090, 1450],
  4: [1450, 1810]
};
const LANE_TOP = 176;
const SUB_TRACK_GAP = 38;

function subTrackForBook(book) {
  if (book.tier === "imperdible") return 0;
  if (book.tier === "recomendado") return -1;
  return 1;
}

function computeSubteLayout(catalog, laneGap) {
  const laneY = new Map();
  catalog.lines.forEach((line, i) => {
    laneY.set(line.code, LANE_TOP + i * laneGap);
  });

  // group by (line, zone, subtrack) so parallel tracks stay razor-straight
  const groups = new Map();
  for (const book of catalog.books) {
    if (book.isOrigin) continue;
    const row = subTrackForBook(book);
    const key = `${book.line}:${book.zone}:${row}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(book);
  }
  for (const [, list] of groups) {
    list.sort((a, b) => a.title.localeCompare(b.title, "es"));
  }

  const positions = new Map();
  const midY = LANE_TOP + ((catalog.lines.length - 1) * laneGap) / 2;
  const trunkRight = TRUNK_X + TRUNK_W / 2;
  positions.set(catalog.origin.slug, { x: TRUNK_X, y: midY, laneY: midY, row: 0, isOrigin: true });

  const lineMaxX = new Map();
  const featuredByLine = new Set();

  for (const line of catalog.lines) {
    const candidates = catalog.getBooksForLine(line.code, false)
      .sort((a, b) => {
        const tierRank = (bk) => (bk.tier === "imperdible" ? 0 : bk.tier === "recomendado" ? 1 : 2);
        return a.zone - b.zone || tierRank(a) - tierRank(b) || a.title.localeCompare(b.title, "es");
      });
    if (candidates.length) featuredByLine.add(candidates[0].slug);
    lineMaxX.set(line.code, ZONE_BOUNDS[1][0] + 120);
  }

  for (const book of catalog.books) {
    if (book.isOrigin) continue;
    const ly = laneY.get(book.line) ?? midY;
    const row = subTrackForBook(book);
    const list = groups.get(`${book.line}:${book.zone}:${row}`) || [book];
    const idx = list.indexOf(book);
    const n = list.length;
    const [zStart, zEnd] = ZONE_BOUNDS[book.zone] || ZONE_BOUNDS[1];
    const pad = 42;
    const usableW = Math.max(0, zEnd - zStart - pad * 2);

    // place single stations near zone center; spread multiples evenly inside the zone
    let x;
    if (n === 1) {
      x = (zStart + zEnd) / 2;
    } else {
      x = zStart + pad + (idx / (n - 1)) * usableW;
    }
    const y = ly + row * SUB_TRACK_GAP;
    positions.set(book.slug, { x, y, laneY: ly, row, sibIdx: idx });

    const prevMax = lineMaxX.get(book.line) ?? trunkRight;
    if (x > prevMax) lineMaxX.set(book.line, x);
  }

  return { laneY, positions, midY, lineMaxX, featuredByLine };
}

function smoothMetroPath(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (Math.abs(dy) < 1) {
    return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} L ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
  }
  // rounded S-curve keeps parallel horizontal tracks clean
  const cX = Math.max(24, Math.min(84, Math.abs(dx) * 0.42));
  const midX = (a.x + b.x) / 2;
  if (Math.abs(dx) < 36) {
    const cx1 = a.x + (dx >= 0 ? 18 : -18);
    const cx2 = b.x - (dx >= 0 ? 18 : -18);
    return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} C ${cx1.toFixed(1)} ${a.y.toFixed(1)}, ${cx2.toFixed(1)} ${b.y.toFixed(1)}, ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
  }
  const c1x = midX - (dx >= 0 ? cX : -cX);
  const c2x = midX + (dx >= 0 ? cX : -cX);
  return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} L ${c1x.toFixed(1)} ${a.y.toFixed(1)} C ${midX.toFixed(1)} ${a.y.toFixed(1)}, ${midX.toFixed(1)} ${b.y.toFixed(1)}, ${c2x.toFixed(1)} ${b.y.toFixed(1)} L ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
}

function trunkToEntryPath(entryPos) {
  // exit straight horizontally from the right edge of the hollow KM 0 pill trunk
  const x0 = TRUNK_X + TRUNK_W / 2;
  return `M ${x0.toFixed(1)} ${entryPos.y.toFixed(1)} L ${entryPos.x.toFixed(1)} ${entryPos.y.toFixed(1)}`;
}

function nodeRadius(book) {
  if (book.isOrigin) return 10;
  if (book.tier === "imperdible") return 8.2;
  if (book.tier === "recomendado") return 6.4;
  if (book.tier === "por-leer") return 5.8;
  return 5.0;
}

function shortTitle(title) {
  return title.length > 22 ? `${title.slice(0, 20)}...` : title;
}

function wrapLineName(name) {
  if (name.length <= 18) return [name];
  const words = name.split(" ");
  let l1 = "";
  let l2 = "";
  for (const w of words) {
    if (!l1 || (l1 + " " + w).length <= 18) {
      l1 = l1 ? `${l1} ${w}` : w;
    } else {
      l2 = l2 ? `${l2} ${w}` : w;
    }
  }
  return l2 ? [l1, l2] : [l1];
}

export function renderSubteMap({ container, catalog, state, onSelectBook, onSelectLine }) {
  const laneGap = catalog.lines.length <= 5 ? 160 : 148;
  const vbH = Math.max(820, LANE_TOP + (catalog.lines.length - 1) * laneGap + 150);
  const viewBox = [0, 0, VB_W, vbH];
  const { laneY, positions, lineMaxX, featuredByLine } = computeSubteLayout(catalog, laneGap);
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

  // translucent zone bands + crisp vertical dashed dividers
  const bandMeta = [
    { z: 1, title: "ZONA 1 · ENTRADA" },
    { z: 2, title: "ZONA 2 · RECORRIDO" },
    { z: 3, title: "ZONA 3 · PROFUNDIDAD" },
    { z: 4, title: "ZONA 4 · ESPECIALISTA" }
  ];
  const bandsSvg = bandMeta.map((b, i) => {
    const [x0, x1] = ZONE_BOUNDS[b.z];
    const w = x1 - x0;
    const divider = i > 0
      ? `<line class="subte-zone-divider" x1="${x0}" y1="68" x2="${x0}" y2="${vbH - 52}"/>`
      : "";
    return `
      <rect class="subte-band ${i % 2 === 1 ? "subte-band--alt" : ""}" x="${x0}" y="68" width="${w}" height="${vbH - 120}"/>
      ${divider}
      <text class="subte-band-label" x="${x0 + 18}" y="94">${esc(b.title)}</text>
    `;
  }).join("");

  // left-side line names + discs, 3 faint horizontal sub-track rails, and right terminus discs
  const trunkRight = TRUNK_X + TRUNK_W / 2;
  const lanesSvg = catalog.lines.map((line) => {
    const y = laneY.get(line.code);
    const isActive = state.activeLineSlug === line.slug;
    const dimmed = state.activeLineSlug && !isActive;
    const maxX = Math.min(1820, (lineMaxX.get(line.code) ?? ZONE_BOUNDS[1][0] + 120) + 48);
    const nameLines = wrapLineName(line.name.toUpperCase());
    const nameSvg = nameLines.length === 1
      ? `<text class="subte-line-name" x="214" y="${y}" text-anchor="end" dominant-baseline="central">${esc(nameLines[0])}</text>`
      : `<text class="subte-line-name" x="214" y="${y - 8}" text-anchor="end" dominant-baseline="central">${esc(nameLines[0])}</text>
         <text class="subte-line-name" x="214" y="${y + 8}" text-anchor="end" dominant-baseline="central">${esc(nameLines[1])}</text>`;

    return `
      <g class="line-hub ${isActive ? "is-active" : ""} ${dimmed ? "is-dimmed" : ""}" data-line-slug="${esc(line.slug)}" role="button" tabindex="0" aria-label="Filtrar línea ${esc(line.code)}: ${esc(line.name)}">
        <line class="subte-subtrack" x1="${trunkRight}" y1="${y - SUB_TRACK_GAP}" x2="${maxX - 18}" y2="${y - SUB_TRACK_GAP}" stroke="${esc(line.hex)}" stroke-width="1.2"/>
        <line class="subte-subtrack subte-subtrack--main" x1="${trunkRight}" y1="${y}" x2="${maxX - 18}" y2="${y}" stroke="${esc(line.hex)}" stroke-width="2.4"/>
        <line class="subte-subtrack" x1="${trunkRight}" y1="${y + SUB_TRACK_GAP}" x2="${maxX - 18}" y2="${y + SUB_TRACK_GAP}" stroke="${esc(line.hex)}" stroke-width="1.2"/>
        ${nameSvg}
        <circle class="line-hub__disc" cx="246" cy="${y}" r="18" fill="${esc(line.hex)}" stroke="${isActive ? "#f1eee7" : "#191919"}" stroke-width="${isActive ? 3.5 : 2}"/>
        <text class="line-hub__code" x="246" y="${y}">${esc(line.code)}</text>
        <circle class="subte-terminus-disc" cx="${maxX}" cy="${y}" r="13" fill="${esc(line.hex)}" stroke="#191919" stroke-width="2" opacity="${dimmed ? 0.25 : 0.92}"/>
        <text class="subte-terminus-code" x="${maxX}" y="${y}" opacity="${dimmed ? 0.25 : 1}">${esc(line.code)}</text>
      </g>
    `;
  }).join("");

  // double-outlined vertical hollow pill trunk representing KM 0
  const topLaneY = LANE_TOP - SUB_TRACK_GAP - 22;
  const botLaneY = LANE_TOP + (catalog.lines.length - 1) * laneGap + SUB_TRACK_GAP + 22;
  const trunkH = botLaneY - topLaneY;
  const originBook = catalog.origin;
  const originLabel = `KM 0 · ${originBook.title.toUpperCase()}`;
  const trunkSvg = `
    <g class="subte-trunk ${selectedSlug === originBook.slug ? "is-selected" : ""}" data-book-slug="${esc(originBook.slug)}" role="button" tabindex="0" aria-label="Kilómetro 0: ${esc(originBook.title)}">
      <text class="subte-trunk-label" x="${TRUNK_X + TRUNK_W / 2}" y="${topLaneY - 22}" text-anchor="end">${esc(originLabel)}</text>
      <rect x="${TRUNK_X - TRUNK_W / 2}" y="${topLaneY}" width="${TRUNK_W}" height="${trunkH}" rx="${TRUNK_W / 2}" fill="#191919" stroke="#f1eee7" stroke-width="2.6"/>
      <rect x="${TRUNK_X - 4}" y="${topLaneY + 8}" width="8" height="${trunkH - 16}" rx="4" fill="none" stroke="rgba(241,238,231,0.45)" stroke-width="1.3"/>
      <circle cx="${TRUNK_X}" cy="${topLaneY + 12}" r="3.4" fill="#e31b23"/>
    </g>
  `;

  // edges (cross-line jumps stay subtle so horizontal lanes stay crisp)
  const baseEdgesSvg = catalog.books
    .filter((b) => !b.isOrigin && b.from)
    .map((book) => {
      const parent = catalog.booksBySlug.get(book.from);
      if (!parent) return "";
      const a = positions.get(parent.slug);
      const b = positions.get(book.slug);
      const line = catalog.getLineForBook(book);
      const color = line?.hex || "#f1eee7";
      const isCrossLine = !parent.isOrigin && parent.line !== book.line;
      const d = parent.isOrigin ? trunkToEntryPath(b) : smoothMetroPath(a, b);
      const key = `${parent.slug}->${book.slug}`;
      const isPath = pathEdgeKeys.has(key);
      const matches = activeFilterSet.has(book.slug);
      const dimmed = (selectedSlug && !isPath) || (hasFilter && !matches && !isPath);
      const classes = ["edge-base"];
      if (book.status === "por-leer") classes.push("edge-base--wish");
      else if (book.walkGap) classes.push("edge-base--gap");
      if (dimmed) classes.push("is-dimmed");
      const sw = isPath ? 4.2 : isCrossLine ? 1.4 : book.status === "por-leer" ? 1.8 : 2.6;
      const op = isPath ? 1 : isCrossLine ? 0.24 : state.activeLineSlug ? 0.92 : 0.72;
      return `<path class="${classes.join(" ")}" d="${d}" stroke="${esc(color)}" stroke-width="${sw}" opacity="${op}"/>`;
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
      const d = prev.isOrigin ? trunkToEntryPath(b) : smoothMetroPath(a, b);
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

  // stations (origin is drawn as the vertical hollow pill trunk above)
  const nodesSvg = catalog.books
    .filter((b) => !b.isOrigin)
    .map((book) => {
      const pos = positions.get(book.slug);
      const line = catalog.getLineForBook(book);
      const color = line?.hex || "#f1eee7";
      const isRead = state.readBooks.has(book.slug);
      const isSelected = selectedSlug === book.slug;
      const isPath = pathSlugs.has(book.slug);
      const isFeatured = featuredByLine.has(book.slug);
      const matches = activeFilterSet.has(book.slug);
      const dimmed = (selectedSlug && !isPath) || (hasFilter && !matches && !isPath);

      const r = nodeRadius(book);
      const sw = book.tier === "imperdible" ? 3.2 : book.tier === "recomendado" ? 2.2 : 1.7;
      const strokeDash = book.status === "por-leer" && !isRead ? 'stroke-dasharray="3.5 2.5"' : "";
      const fill = isRead ? color : "#191919";

      const classes = ["station-node"];
      if (isSelected) classes.push("is-selected");
      if (isPath) classes.push("is-path");
      if (isFeatured) classes.push("is-featured");
      if (dimmed) classes.push("is-dimmed");

      const labelAbove = (pos.sibIdx ?? 0) % 2 === 0;
      const labelY = labelAbove ? -(r + 10) : r + 17;
      const labelText = shortTitle(book.title);
      // interchange tick marks on imperdible nodes with cross-line links
      const hasCombo = Array.isArray(book.combinations) && book.combinations.length > 0;
      const comboTick = hasCombo && book.tier === "imperdible"
        ? `<path d="M 0 ${-(r + 3.5)} L 0 ${-(r + 0.5)} M 0 ${r + 0.5} L 0 ${r + 3.5}" stroke="#f1eee7" stroke-width="2" opacity="0.85"/>`
        : "";

      return `
        <g class="${classes.join(" ")}" transform="translate(${pos.x.toFixed(1)} ${pos.y.toFixed(1)})" data-book-slug="${esc(book.slug)}" data-tier="${esc(book.tier)}" role="button" tabindex="0" aria-label="${esc(book.title)} - ${esc(book.author)}">
          <circle class="station-node__halo" r="${r + 7}"/>
          <circle class="station-node__hit" r="18"/>
          ${comboTick}
          <circle class="station-node__ring" r="${r}" fill="${esc(fill)}" stroke="${esc(isRead || book.tier === "imperdible" ? "#f1eee7" : color)}" stroke-width="${sw}" ${strokeDash}/>
          ${book.tier === "imperdible" && !isRead ? `<circle r="${Math.max(2, r - 4.2)}" fill="${esc(color)}" opacity="0.28"/>` : ""}
          <text class="station-node__label" x="0" y="${labelY}" text-anchor="middle">${esc(labelText)}</text>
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
      const d = parent.isOrigin ? trunkToEntryPath(b) : smoothMetroPath(a, b);
      return `<path d="${d}" fill="none" stroke="${esc(color)}" stroke-width="10" opacity="${!parent.isOrigin && parent.line !== book.line ? 0.25 : 0.85}"/>`;
    })
    .join("");

  const catalogSize = catalog.books.length <= 24 ? "compact" : "large";
  const filteredLine = state.activeLineSlug ? "true" : "false";
  const lineRangeLabel = catalog.lines.length
    ? `${catalog.lines[0].code}-${catalog.lines[catalog.lines.length - 1].code}`
    : "";

  container.innerHTML = `
    <div class="map-viewport" data-density="${esc(state.densidad)}" data-catalog-size="${catalogSize}" data-filtered-line="${filteredLine}" data-zoom-tier="overview">
      <canvas class="spiral-canvas" aria-hidden="true"></canvas>
      <svg class="map-svg" viewBox="${viewBox.join(" ")}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Mapa esquemático tipo subte de TotoBooks">
        <defs>${defs.join("")}</defs>
        <g class="map-camera">
          ${bandsSvg}
          ${lanesSvg}
          ${baseEdgesSvg}
          ${traceSvg.join("")}
          ${trunkSvg}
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
        <rect x="${TRUNK_X - TRUNK_W / 2}" y="${topLaneY}" width="${TRUNK_W}" height="${trunkH}" rx="${TRUNK_W / 2}" fill="none" stroke="#f1eee7" stroke-width="10" opacity="0.55"/>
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
  let hoveredSlug = null;
  const spiral = createSpiralBackdrop({ canvas: spiralCanvas, catalog, mode: "backdrop" });

  const updateOverlays = (vr) => {
    if (controller) {
      const p0 = controller.worldToScreen(0, 0);
      const p1 = controller.worldToScreen(1, 0);
      const pxPerWorld = p1.left - p0.left;
      vpEl.dataset.zoomTier = pxPerWorld >= 0.68 ? "detail" : "overview";
    }
    if (miniFrame && vr) {
      miniFrame.setAttribute("x", String(Math.max(0, vr.x)));
      miniFrame.setAttribute("y", String(Math.max(0, vr.y)));
      miniFrame.setAttribute("width", String(Math.min(VB_W, Math.max(80, vr.width))));
      miniFrame.setAttribute("height", String(Math.min(vbH, Math.max(60, vr.height))));
    }
    const targetSlug = hoveredSlug || selectedSlug;
    if (!controller || !targetSlug) {
      callout.hidden = true;
      delete callout.dataset.slug;
      callout.classList.remove("is-animating");
      return;
    }
    const book = catalog.booksBySlug.get(targetSlug);
    const pos = positions.get(targetSlug);
    if (!book || !pos) {
      callout.hidden = true;
      delete callout.dataset.slug;
      callout.classList.remove("is-animating");
      return;
    }
    const line = catalog.getLineForBook(book);
    const lineHex = line?.hex || "#f1eee7";
    const pt = controller.worldToScreen(pos.x, pos.y);
    callout.hidden = false;
    callout.style.left = `${pt.left}px`;
    callout.style.top = `${pt.top}px`;
    callout.style.setProperty("--line-color", lineHex);

    if (callout.dataset.slug !== targetSlug) {
      callout.dataset.slug = targetSlug;
      callout.innerHTML = `
        <span class="line-disc line-disc--sm ${book.isOrigin ? "line-disc--km0" : ""}" style="--line-color:${esc(lineHex)}">${book.isOrigin ? "KM0" : esc(line?.code || "")}</span>
        <span class="map-callout__text">
          <span class="map-callout__title">${esc(book.title)}</span>
          <span class="map-callout__meta">${esc(book.author)} · ${esc(catalog.getZoneLabel(book.zone))}${book.status === "por-leer" ? " · Por leer" : ""}</span>
        </span>
      `;
      callout.classList.remove("is-animating");
      void callout.offsetWidth;
      callout.classList.add("is-animating");
    }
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

  const onHoverIn = (e) => {
    const node = e.target.closest("[data-book-slug]");
    const slug = node ? node.dataset.bookSlug : null;
    if (slug && slug !== hoveredSlug) {
      hoveredSlug = slug;
      updateOverlays(controller.getViewRect());
    }
  };
  const onHoverOut = (e) => {
    const node = e.target.closest("[data-book-slug]");
    if (!node) return;
    if (e.relatedTarget && node.contains(e.relatedTarget)) return;
    if (hoveredSlug === node.dataset.bookSlug) {
      hoveredSlug = null;
      updateOverlays(controller.getViewRect());
    }
  };
  vpEl.addEventListener("pointerover", onHoverIn);
  vpEl.addEventListener("pointerout", onHoverOut);
  vpEl.addEventListener("focusin", onHoverIn);
  vpEl.addEventListener("focusout", onHoverOut);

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
