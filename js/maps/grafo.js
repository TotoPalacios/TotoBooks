// radial polar metro map (Grafo view)

import { esc } from "../icons.js";
import { createViewportController } from "./viewport.js";
import { createSpiralBackdrop } from "./spiral-bg.js";

const ZONE_RADII = {
  0: 0,
  1: 235,
  2: 405,
  3: 560,
  4: 685
};
const HUB_RADIUS = 768;
const VIEWBOX = [-900, -900, 1800, 1800];

function polarToXY(r, angleDeg) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: r * Math.cos(rad),
    y: r * Math.sin(rad)
  };
}

function computeGrafoLayout(catalog) {
  const lineAngles = new Map();
  const step = 360 / catalog.lines.length;
  // half-step offset keeps spokes clear of the 0/180 deg zone numerals
  const angleStart = catalog.lines.length === 12 ? step / 2 : 22.5;
  catalog.lines.forEach((line, i) => {
    lineAngles.set(line.code, i * step + angleStart);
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
  positions.set(catalog.origin.slug, { x: 0, y: 0, r: 0, angle: 0 });
  const maxWedge = Math.min(24, step * 0.78);

  const anchorByLine = new Map();
  const featuredByLine = new Set();
  for (const line of catalog.lines) {
    const candidates = catalog.getBooksForLine(line.code, false)
      .sort((a, b) => {
        const tierRank = (bk) => (bk.tier === "imperdible" ? 0 : bk.tier === "recomendado" ? 1 : 2);
        return a.zone - b.zone || tierRank(a) - tierRank(b) || a.title.localeCompare(b.title, "es");
      });
    if (candidates.length) {
      anchorByLine.set(line.code, candidates[0]);
      featuredByLine.add(candidates[0].slug);
    }
  }

  for (const book of catalog.books) {
    if (book.isOrigin) continue;
    const baseAngle = lineAngles.get(book.line) ?? 0;
    const list = groups.get(`${book.line}:${book.zone}`) || [book];
    const idx = list.indexOf(book);
    const n = list.length;

    // split dense clusters into concentric sub-rows inside the zone band
    const rows = n > 14 ? 3 : n > 6 ? 2 : 1;
    const row = idx % rows;
    const rowCount = Math.ceil((n - row) / rows);
    const col = Math.floor(idx / rows);
    const spread = rowCount <= 1 ? 0 : Math.min(maxWedge / (rowCount - 1), 16);
    const offset = (col - (rowCount - 1) / 2) * spread;
    const angle = (baseAngle + offset + 360) % 360;

    const baseR = ZONE_RADII[book.zone] ?? 300;
    const rowGap = book.zone === 1 ? 30 : 34;
    const r = baseR + (row - (rows - 1) / 2) * rowGap;
    const { x, y } = polarToXY(r, angle);
    positions.set(book.slug, { x, y, r, angle });
  }

  return { lineAngles, positions, anchorByLine, featuredByLine };
}

// concentric circular arc at parent radius, then straight radial spoke to child
function arcSpokePath(a, b) {
  if (!a || !b) return "";
  if (a.r === 0) {
    return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} L ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
  }
  const delta = ((b.angle - a.angle + 540) % 360) - 180;
  if (Math.abs(delta) < 0.8) {
    return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} L ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
  }
  const sameRing = Math.abs(b.r - a.r) < 1;
  const arcR = sameRing ? a.r : Math.max(a.r, Math.min(b.r, a.r + 36));
  const arcStart = sameRing ? a : polarToXY(arcR, a.angle);
  const arcEnd = polarToXY(arcR, b.angle);
  const sweepFlag = delta >= 0 ? 1 : 0;
  const largeArc = Math.abs(delta) > 180 ? 1 : 0;

  let d = `M ${a.x.toFixed(1)} ${a.y.toFixed(1)}`;
  if (!sameRing && Math.abs(arcR - a.r) > 0.5) {
    d += ` L ${arcStart.x.toFixed(1)} ${arcStart.y.toFixed(1)}`;
  }
  d += ` A ${arcR.toFixed(1)} ${arcR.toFixed(1)} 0 ${largeArc} ${sweepFlag} ${arcEnd.x.toFixed(1)} ${arcEnd.y.toFixed(1)}`;
  if (Math.hypot(b.x - arcEnd.x, b.y - arcEnd.y) > 0.5) {
    d += ` L ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
  }
  return d;
}

function transferArcPath(a, b) {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const qx = mx * 0.78;
  const qy = my * 0.78;
  return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} Q ${qx.toFixed(1)} ${qy.toFixed(1)}, ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
}

function nodeRadius(book) {
  if (book.isOrigin) return 14;
  if (book.tier === "imperdible") return 7.4;
  if (book.tier === "recomendado") return 5.4;
  if (book.tier === "por-leer") return 5.2;
  return 4.3;
}

function nodeStrokeWidth(book) {
  if (book.isOrigin) return 3.6;
  if (book.tier === "imperdible") return 2.8;
  if (book.tier === "recomendado") return 1.8;
  if (book.tier === "por-leer") return 1.6;
  return 1.2;
}

function shortTitle(title) {
  return title.length > 18 ? `${title.slice(0, 16)}...` : title;
}

export function renderGrafoMap({ container, catalog, state, onSelectBook, onSelectLine }) {
  const { lineAngles, positions, anchorByLine, featuredByLine } = computeGrafoLayout(catalog);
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
    if (catalog.matchesFilters(book, state)) {
      activeFilterSet.add(book.slug);
    }
  }

  const zoneRingsSvg = [1, 2, 3, 4].map((z) => {
    const r = ZONE_RADII[z];
    return `
      <circle class="zone-ring" cx="0" cy="0" r="${r}"/>
      <text class="zone-num" x="0" y="${-(r - 16)}" text-anchor="middle">${z}</text>
      <text class="zone-num" x="0" y="${r + 14}" text-anchor="middle">${z}</text>
    `;
  }).join("") + `<circle class="grafo-perimeter" cx="0" cy="0" r="842"/>`;

  // faint radial guide spokes terminating at each outer line disc
  const lineSpokesSvg = catalog.lines.map((line) => {
    const angle = lineAngles.get(line.code);
    const p1 = polarToXY(ZONE_RADII[1] - 40, angle);
    const p2 = polarToXY(HUB_RADIUS - 28, angle);
    const dimmed = state.activeLineSlug && state.activeLineSlug !== line.slug;
    return `<line x1="${p1.x.toFixed(1)}" y1="${p1.y.toFixed(1)}" x2="${p2.x.toFixed(1)}" y2="${p2.y.toFixed(1)}" stroke="${esc(line.hex)}" stroke-width="1" opacity="${dimmed ? 0.05 : 0.1}"/>`;
  }).join("");

  // only 1 direct radial trunk per line connects to KM 0; other direct children stay on their own zone ring
  const baseEdgesSvg = catalog.books
    .filter((b) => !b.isOrigin && b.from)
    .map((book) => {
      const parent = catalog.booksBySlug.get(book.from);
      if (!parent) return "";
      const line = catalog.getLineForBook(book);
      const lineAnchor = anchorByLine.get(book.line);
      const isDirectToCenter = parent.isOrigin;
      const isLineTrunk = isDirectToCenter && lineAnchor && lineAnchor.slug === book.slug;

      // route non-trunk Zone 1 books along their line's Zone ring instead of adding extra spokes to KM 0
      const effectiveParent = isDirectToCenter && !isLineTrunk && lineAnchor ? lineAnchor : parent;
      const a = positions.get(effectiveParent.slug);
      const b = positions.get(book.slug);
      if (!a || !b) return "";

      const color = line?.hex || "#f1eee7";
      const key = `${parent.slug}->${book.slug}`;
      const isPath = pathEdgeKeys.has(key);
      const matches = activeFilterSet.has(book.slug);
      const dimmed = (selectedSlug && !isPath) || (hasFilter && !matches && !isPath);
      const classes = ["edge-base"];
      if (book.status === "por-leer") classes.push("edge-base--wish");
      else if (book.walkGap) classes.push("edge-base--gap");
      if (dimmed) classes.push("is-dimmed");

      const isCrossLine = !parent.isOrigin && parent.line !== book.line;
      const sw = isPath ? 3.5 : isLineTrunk ? 2.8 : isCrossLine ? 1.15 : book.status === "por-leer" ? 1.25 : 1.75;
      const op = isPath ? 0.96 : isLineTrunk ? 0.88 : isCrossLine ? 0.22 : state.activeLineSlug ? 0.82 : 0.62;
      return `<path class="${classes.join(" ")}" d="${arcSpokePath(a, b)}" stroke="${esc(color)}" stroke-width="${sw}" opacity="${op}"/>`;
    })
    .join("");

  // subtle cross-line combination arcs when a line or book matches
  const transferEdges = [];
  if (selectedSlug) {
    const sel = catalog.booksBySlug.get(selectedSlug);
    if (sel && Array.isArray(sel.combinations)) {
      const pA = positions.get(sel.slug);
      for (const comboCode of sel.combinations) {
        const peer = catalog.books.find((b) => b.line === comboCode && Math.abs(b.zone - sel.zone) <= 1 && b.slug !== sel.slug);
        if (peer && positions.has(peer.slug)) {
          const pB = positions.get(peer.slug);
          transferEdges.push(`<path class="edge-transfer" style="opacity:0.55" d="${transferArcPath(pA, pB)}" stroke="${esc(catalog.linesByCode.get(comboCode)?.hex || "#f1eee7")}"/>`);
        }
      }
    }
  }

  // animated illuminated route trace from KM 0 to selected station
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
      const d = arcSpokePath(a, b);
      if (curr.walkGap) {
        const maskId = `grafo-walk-${i}`;
        defs.push(`
          <mask id="${maskId}">
            <path class="walk-mask-path" pathLength="1" d="${d}" style="--i:${i - 1};--n:${n};"/>
          </mask>
        `);
        traceSvg.push(`<path d="${d}" fill="none" stroke="${esc(color)}" stroke-width="4.5" stroke-dasharray="6 6" mask="url(#${maskId})"/>`);
      } else {
        traceSvg.push(`<path class="edge-trace" pathLength="1" d="${d}" stroke="${esc(color)}" stroke-width="4.5" style="--trace-color:${esc(color)};--i:${i - 1};--n:${n};"/>`);
      }
    }
  }

  // outer clickable line discs
  const hubsSvg = catalog.lines.map((line) => {
    const angle = lineAngles.get(line.code);
    const p = polarToXY(HUB_RADIUS, angle);
    const isActive = state.activeLineSlug === line.slug;
    const dimmed = state.activeLineSlug && !isActive;
    const labelY = p.y > 0 ? p.y + 39 : p.y - 34;
    return `
      <g class="line-hub ${isActive ? "is-active" : ""} ${dimmed ? "is-dimmed" : ""}" data-line-slug="${esc(line.slug)}" role="button" tabindex="0" aria-label="Filtrar línea ${esc(line.code)}: ${esc(line.name)}">
        <circle class="line-hub__disc" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="22" fill="${esc(line.hex)}" stroke="${isActive ? "#ffffff" : "#191919"}" stroke-width="${isActive ? 3.5 : 2}"/>
        <text class="line-hub__code" x="${p.x.toFixed(1)}" y="${p.y.toFixed(1)}">${esc(line.code)}</text>
        <text class="line-hub__name" x="${p.x.toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="middle">${esc(line.shortName)}</text>
      </g>
    `;
  }).join("");

  // stations
  const nodesSvg = catalog.books.map((book) => {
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
    const sw = nodeStrokeWidth(book);
    const strokeDash = book.status === "por-leer" && !isRead ? 'stroke-dasharray="4 3"' : "";
    const fill = isRead ? color : book.isOrigin ? "#232323" : "#191919";
    const ringStroke = isRead || book.isOrigin || book.tier === "imperdible" ? "#f1eee7" : color;

    const classes = ["station-node"];
    if (book.isOrigin) classes.push("is-origin");
    if (isSelected) classes.push("is-selected");
    if (isPath) classes.push("is-path");
    if (isFeatured) classes.push("is-featured");
    if (dimmed) classes.push("is-dimmed");

    // orient labels slightly away from the spoke and flip on left hemisphere so text stays upright
    let labelEl = "";
    if (book.isOrigin) {
      const upper = book.title.toUpperCase();
      let line1 = upper;
      let line2 = "";
      if (upper.length > 18) {
        const mid = upper.lastIndexOf(" ", Math.ceil(upper.length / 2) + 3);
        if (mid > 0) {
          line1 = upper.slice(0, mid);
          line2 = upper.slice(mid + 1);
        }
      }
      labelEl = `
        <text class="station-node__label" x="0" y="34" text-anchor="middle">KM 0</text>
        <text class="station-node__label" x="0" y="49" text-anchor="middle">${esc(line1)}</text>
        ${line2 ? `<text class="station-node__label" x="0" y="64" text-anchor="middle">${esc(line2)}</text>` : ""}
      `;
    } else {
      const normAngle = (pos.angle + 360) % 360;
      const isLeft = normAngle > 180;
      const textAngle = isLeft ? normAngle - 270 : normAngle - 90;
      const inward = book.zone === 4;
      const placeLeft = inward ? !isLeft : isLeft;
      const anchor = placeLeft ? "end" : "start";
      const dx = placeLeft ? -(r + 8) : (r + 8);
      const dy = inward ? -8 : book.zone === 1 ? 13 : book.zone === 2 ? -9 : 4;
      labelEl = `
        <g transform="rotate(${textAngle.toFixed(1)})">
          <text class="station-node__label" x="${dx}" y="${dy}" text-anchor="${anchor}">${esc(shortTitle(book.title))}</text>
          ${book.status === "por-leer" ? `<text class="station-node__sublabel" x="${dx}" y="${dy + 10}" text-anchor="${anchor}">POR LEER</text>` : ""}
        </g>
      `;
    }

    return `
      <g class="${classes.join(" ")}" transform="translate(${pos.x.toFixed(1)} ${pos.y.toFixed(1)})" data-book-slug="${esc(book.slug)}" data-tier="${esc(book.tier)}" role="button" tabindex="0" aria-label="${esc(book.title)} - ${esc(book.author)}">
        <circle class="station-node__halo" r="${r + 7}"/>
        <circle class="station-node__hit" r="${Math.max(18, r + 10)}"/>
        <circle class="station-node__ring" r="${r}" fill="${esc(fill)}" stroke="${esc(ringStroke)}" stroke-width="${sw}" ${strokeDash}/>
        ${book.tier === "imperdible" && !book.isOrigin && !isRead ? `<circle r="${Math.max(1.8, r - 4)}" fill="${esc(color)}" opacity="0.32"/>` : ""}
        ${book.isOrigin ? `<circle r="4.5" fill="#e31b23"/>` : ""}
        ${labelEl}
      </g>
    `;
  }).join("");

  const catalogSize = catalog.books.length <= 24 ? "compact" : "large";
  const filteredLine = state.activeLineSlug ? "true" : "false";
  container.innerHTML = `
    <div class="map-viewport" data-density="${esc(state.densidad)}" data-catalog-size="${catalogSize}" data-filtered-line="${filteredLine}" data-zoom-tier="overview">
      <canvas class="spiral-canvas" aria-hidden="true"></canvas>
      <svg class="map-svg" viewBox="${VIEWBOX.join(" ")}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Mapa radial de lecturas TotoBooks">
        <defs>${defs.join("")}</defs>
        <g class="map-camera">
          ${zoneRingsSvg}
          ${lineSpokesSvg}
          ${baseEdgesSvg}
          ${transferEdges.join("")}
          ${traceSvg.join("")}
          ${hubsSvg}
          ${nodesSvg}
        </g>
      </svg>
      <div class="map-callout" hidden></div>
    </div>
  `;

  const vpEl = container.querySelector(".map-viewport");
  const spiralCanvas = container.querySelector(".spiral-canvas");
  const camera = container.querySelector(".map-camera");
  const callout = container.querySelector(".map-callout");
  let controller = null;
  let spiral = null;
  let hoveredSlug = null;

  const updateCallout = () => {
    if (spiral) spiral.renderOnce();
    if (controller) {
      const p0 = controller.worldToScreen(0, 0);
      const p1 = controller.worldToScreen(1, 0);
      const pxPerWorld = p1.left - p0.left;
      vpEl.dataset.zoomTier = pxPerWorld >= 0.72 ? "detail" : "overview";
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
    viewBox: VIEWBOX,
    onChange: updateCallout
  });
  controller.fit(0.82);

  spiral = createSpiralBackdrop({
    canvas: spiralCanvas,
    catalog,
    mode: "halo",
    getTransform: () => {
      const p0 = controller.worldToScreen(0, 0);
      const p1 = controller.worldToScreen(1, 0);
      return { cx: p0.left, cy: p0.top, pxPerWorld: Math.max(0.05, p1.left - p0.left) };
    }
  });

  if (selectedSlug) {
    requestAnimationFrame(updateCallout);
  }

  const onHoverIn = (e) => {
    const node = e.target.closest("[data-book-slug]");
    const slug = node ? node.dataset.bookSlug : null;
    if (slug && slug !== hoveredSlug) {
      hoveredSlug = slug;
      updateCallout();
    }
  };
  const onHoverOut = (e) => {
    const node = e.target.closest("[data-book-slug]");
    if (!node) return;
    if (e.relatedTarget && node.contains(e.relatedTarget)) return;
    if (hoveredSlug === node.dataset.bookSlug) {
      hoveredSlug = null;
      updateCallout();
    }
  };
  vpEl.addEventListener("pointerover", onHoverIn);
  vpEl.addEventListener("pointerout", onHoverOut);
  vpEl.addEventListener("focusin", onHoverIn);
  vpEl.addEventListener("focusout", onHoverOut);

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
    if (node) {
      onSelectBook(node.dataset.bookSlug);
    }
  });

  vpEl.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const node = e.target.closest("[data-book-slug]");
    if (node) {
      e.preventDefault();
      onSelectBook(node.dataset.bookSlug);
      return;
    }
    const hub = e.target.closest("[data-line-slug]");
    if (hub) {
      e.preventDefault();
      const slug = hub.dataset.lineSlug;
      onSelectLine(state.activeLineSlug === slug ? null : slug);
    }
  });

  return {
    fit: () => controller.fit(0.82),
    zoomBy: (f) => controller.zoomBy(f),
    centerSelected: () => {
      if (!selectedSlug) return controller.fit(0.82);
      const pos = positions.get(selectedSlug);
      if (pos) controller.centerOn(pos.x, pos.y, 1.55);
    },
    destroy: () => {
      if (spiral) spiral.destroy();
      controller.destroy();
    }
  };
}
