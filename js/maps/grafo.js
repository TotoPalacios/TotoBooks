// radial polar metro map (Grafo view)

import { esc } from "../icons.js";
import { createViewportController } from "./viewport.js";
import { createSpiralBackdrop } from "./spiral-bg.js";

const ZONE_RADII = {
  0: 0,
  1: 205,
  2: 355,
  3: 495,
  4: 625
};
const HUB_RADIUS = 682;
const PERIMETER_RADIUS = 746;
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

// dedicated 344-degree radial layout when a single line is focused in Grafo
function computeSingleLineLayout(catalog, activeLine) {
  const lineBooks = catalog.getBooksForLine(activeLine.code, false);
  const inLine = new Set(lineBooks.map((b) => b.slug));
  const children = new Map();
  const effectiveParentMap = new Map();
  children.set(catalog.origin.slug, []);
  for (const b of lineBooks) children.set(b.slug, []);

  // collect raw parent links inside this line
  const rawRoots = [];
  for (const b of lineBooks) {
    if (b.from && inLine.has(b.from)) {
      children.get(b.from).push(b);
      effectiveParentMap.set(b.slug, b.from);
    } else {
      rawRoots.push(b);
    }
  }

  // keep at most 4 clean radial trunks leaving KM 0; attach extra Zone-1 leaves to those trunks along the Zone-1 ring
  rawRoots.sort((a, b) => {
    const hasKidsA = (children.get(a.slug)?.length || 0) > 0 ? 0 : 1;
    const hasKidsB = (children.get(b.slug)?.length || 0) > 0 ? 0 : 1;
    const tierRank = (bk) => (bk.tier === "imperdible" ? 0 : bk.tier === "recomendado" ? 1 : 2);
    return hasKidsA - hasKidsB || tierRank(a) - tierRank(b) || a.zone - b.zone || a.title.localeCompare(b.title, "es");
  });

  const maxTrunks = Math.min(rawRoots.length, rawRoots.length <= 5 ? rawRoots.length : 4);
  const trunks = rawRoots.slice(0, maxTrunks);
  const extraRoots = rawRoots.slice(maxTrunks);

  for (const t of trunks) {
    children.get(catalog.origin.slug).push(t);
    effectiveParentMap.set(t.slug, catalog.origin.slug);
  }
  extraRoots.forEach((b, idx) => {
    const host = trunks[idx % trunks.length];
    children.get(host.slug).push(b);
    effectiveParentMap.set(b.slug, host.slug);
  });

  for (const [, list] of children) {
    list.sort((a, b) => a.zone - b.zone || a.title.localeCompare(b.title, "es"));
  }

  const weights = new Map();
  const calcWeight = (slug) => {
    const kids = children.get(slug) || [];
    if (!kids.length) {
      weights.set(slug, 1);
      return 1;
    }
    let sum = 0;
    for (const k of kids) sum += calcWeight(k.slug);
    const w = Math.max(1, sum);
    weights.set(slug, w);
    return w;
  };
  calcWeight(catalog.origin.slug);

  const positions = new Map();
  positions.set(catalog.origin.slug, { x: 0, y: 0, r: 0, angle: 0 });

  // leave a clean 16-degree notch around 12 o'clock for zone numerals 1..4
  const assignAngles = (parentSlug, startDeg, endDeg) => {
    const kids = children.get(parentSlug) || [];
    if (!kids.length) return;
    const totalW = kids.reduce((acc, k) => acc + (weights.get(k.slug) || 1), 0);
    let cursor = startDeg;

    kids.forEach((book, idx) => {
      const span = ((endDeg - startDeg) * (weights.get(book.slug) || 1)) / totalW;
      const midAngle = cursor + span / 2;
      const baseR = ZONE_RADII[book.zone] ?? 300;
      const rOffset = span < 8 ? ((idx % 3) - 1) * 24 : span < 14 ? (idx % 2 === 0 ? -14 : 14) : 0;
      const r = baseR + rOffset;
      const { x, y } = polarToXY(r, midAngle);
      positions.set(book.slug, { x, y, r, angle: midAngle });
      assignAngles(book.slug, cursor, cursor + span);
      cursor += span;
    });
  };

  assignAngles(catalog.origin.slug, 18, 342);

  // pick well-spaced featured stations so key titles are always legible at overview without overlapping
  const featuredByLine = new Set();
  const ranked = [...lineBooks].sort((a, b) => {
    const tierRank = (bk) => (bk.tier === "imperdible" ? 0 : bk.tier === "recomendado" ? 1 : 2);
    return tierRank(a) - tierRank(b) || a.zone - b.zone || a.title.localeCompare(b.title, "es");
  });
  const chosenAngles = [];
  for (const bk of ranked) {
    if (featuredByLine.size >= 8) break;
    const pos = positions.get(bk.slug);
    if (!pos) continue;
    const tooClose = chosenAngles.some((ang) => {
      const diff = Math.abs(((pos.angle - ang + 540) % 360) - 180);
      return diff < 26;
    });
    if (!tooClose || featuredByLine.size < 3) {
      featuredByLine.add(bk.slug);
      chosenAngles.push(pos.angle);
    }
  }

  return { positions, lineBooks, inLine, effectiveParentMap, featuredByLine };
}

// concentric circular arc with smooth rounded fillets into radial spokes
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
  const arcR = sameRing ? a.r : Math.max(a.r, Math.min(b.r, a.r + 42));
  const sweepFlag = delta >= 0 ? 1 : 0;
  const sign = delta >= 0 ? 1 : -1;
  const largeArc = Math.abs(delta) > 180 ? 1 : 0;

  if (sameRing) {
    const end = polarToXY(arcR, b.angle);
    return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} A ${arcR.toFixed(1)} ${arcR.toFixed(1)} 0 ${largeArc} ${sweepFlag} ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
  }

  const radIn = Math.abs(arcR - a.r);
  const radOut = Math.abs(b.r - arcR);
  const arcLenPx = (Math.abs(delta) * Math.PI / 180) * arcR;
  const filletIn = Math.min(18, radIn * 0.45, arcLenPx * 0.25);
  const filletOut = Math.min(18, radOut * 0.45, arcLenPx * 0.25);
  const degIn = filletIn > 1 ? (filletIn / arcR) * (180 / Math.PI) : 0;
  const degOut = filletOut > 1 ? (filletOut / arcR) * (180 / Math.PI) : 0;

  const pInCorner = polarToXY(arcR, a.angle);
  const pOutCorner = polarToXY(arcR, b.angle);
  const pInBefore = filletIn > 1 ? polarToXY(arcR - Math.sign(arcR - a.r) * filletIn, a.angle) : pInCorner;
  const pInAfter = filletIn > 1 ? polarToXY(arcR, a.angle + sign * degIn) : pInCorner;
  const pOutBefore = filletOut > 1 ? polarToXY(arcR, b.angle - sign * degOut) : pOutCorner;
  const pOutAfter = filletOut > 1 ? polarToXY(arcR + Math.sign(b.r - arcR) * filletOut, b.angle) : pOutCorner;

  let d = `M ${a.x.toFixed(1)} ${a.y.toFixed(1)}`;
  if (filletIn > 1) {
    d += ` L ${pInBefore.x.toFixed(1)} ${pInBefore.y.toFixed(1)} Q ${pInCorner.x.toFixed(1)} ${pInCorner.y.toFixed(1)}, ${pInAfter.x.toFixed(1)} ${pInAfter.y.toFixed(1)}`;
  } else if (radIn > 0.5) {
    d += ` L ${pInCorner.x.toFixed(1)} ${pInCorner.y.toFixed(1)}`;
  }

  const remainingDelta = Math.abs(delta) - degIn - degOut;
  if (remainingDelta > 0.2) {
    const remLarge = remainingDelta > 180 ? 1 : 0;
    d += ` A ${arcR.toFixed(1)} ${arcR.toFixed(1)} 0 ${remLarge} ${sweepFlag} ${pOutBefore.x.toFixed(1)} ${pOutBefore.y.toFixed(1)}`;
  }

  if (filletOut > 1) {
    d += ` Q ${pOutCorner.x.toFixed(1)} ${pOutCorner.y.toFixed(1)}, ${pOutAfter.x.toFixed(1)} ${pOutAfter.y.toFixed(1)} L ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
  } else if (radOut > 0.5) {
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
  if (book.isOrigin) return 15;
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
  return title.length > 22 ? `${title.slice(0, 20)}...` : title;
}

function wrapHubName(name) {
  const upper = name.toUpperCase();
  if (upper.length <= 20) return [upper];
  const words = upper.split(" ");
  let l1 = "";
  let l2 = "";
  for (const w of words) {
    if (!l1 || (l1 + " " + w).length <= 20) {
      l1 = l1 ? `${l1} ${w}` : w;
    } else {
      l2 = l2 ? `${l2} ${w}` : w;
    }
  }
  return l2 ? [l1, l2] : [l1];
}

export function renderGrafoMap({ container, catalog, state, transition = null, onSelectBook, onSelectLine }) {
  const activeLine = state.activeLineSlug ? catalog.linesBySlug.get(state.activeLineSlug) : null;
  const singleMode = Boolean(activeLine);

  const fullLayout = singleMode ? null : computeGrafoLayout(catalog);
  const singleLayout = singleMode ? computeSingleLineLayout(catalog, activeLine) : null;

  const lineAngles = fullLayout?.lineAngles || new Map();
  const positions = singleMode ? singleLayout.positions : fullLayout.positions;
  const anchorByLine = fullLayout?.anchorByLine || new Map();
  const featuredByLine = singleMode ? singleLayout.featuredByLine : fullLayout.featuredByLine;
  const visibleBooks = singleMode ? [catalog.origin, ...singleLayout.lineBooks] : catalog.books;

  const selectedSlug = state.selectedBookSlug;
  const pathBooks = selectedSlug ? catalog.getPathFromOrigin(selectedSlug) : [];
  const pathSlugs = new Set(pathBooks.map((b) => b.slug));
  const pathEdgeKeys = new Set();
  for (let i = 1; i < pathBooks.length; i += 1) {
    pathEdgeKeys.add(`${pathBooks[i - 1].slug}->${pathBooks[i].slug}`);
  }

  const hasFilter = Boolean(state.query.trim() || state.activeTiers.size < 4 || (!singleMode && state.activeLineSlug));
  const activeFilterSet = new Set();
  for (const book of visibleBooks) {
    if (catalog.matchesFilters(book, state)) {
      activeFilterSet.add(book.slug);
    }
  }

  // subtle tinted 344-degree sector wedge in single-line mode (16-degree notch at 12 o'clock)
  let sectorSvg = "";
  if (singleMode) {
    const sectorR = HUB_RADIUS - 28;
    const pStart = polarToXY(sectorR, 8);
    const pEnd = polarToXY(sectorR, 352);
    sectorSvg = `<path class="grafo-focus-sector" d="M 0 0 L ${pStart.x.toFixed(1)} ${pStart.y.toFixed(1)} A ${sectorR} ${sectorR} 0 1 1 ${pEnd.x.toFixed(1)} ${pEnd.y.toFixed(1)} Z" fill="${esc(activeLine.hex)}"/>`;
  }

  const zoneRingsSvg = [1, 2, 3, 4].map((z) => {
    const r = ZONE_RADII[z];
    return `
      <circle class="zone-ring" cx="0" cy="0" r="${r}"/>
      <text class="zone-num" x="0" y="${-(r - 18)}" text-anchor="middle">${z}</text>
      ${singleMode ? "" : `<text class="zone-num" x="0" y="${r + 16}" text-anchor="middle">${z}</text>`}
    `;
  }).join("")
    + `<circle class="grafo-hub-ring" cx="0" cy="0" r="${HUB_RADIUS}"/>`
    + `<circle class="grafo-perimeter" cx="0" cy="0" r="${PERIMETER_RADIUS}"/>`;

  // subtle radial guide spokes tying every category cleanly to its disc on the circle
  const lineSpokesSvg = singleMode
    ? ""
    : catalog.lines.map((line) => {
      const angle = lineAngles.get(line.code);
      const p1 = polarToXY(ZONE_RADII[1] - 34, angle);
      const p2 = polarToXY(HUB_RADIUS - 24, angle);
      return `<line x1="${p1.x.toFixed(1)}" y1="${p1.y.toFixed(1)}" x2="${p2.x.toFixed(1)}" y2="${p2.y.toFixed(1)}" stroke="${esc(line.hex)}" stroke-width="1.2" opacity="0.18"/>`;
    }).join("");

  // edges
  const baseEdgesSvg = visibleBooks
    .filter((b) => !b.isOrigin && b.from)
    .map((book) => {
      const rawParent = catalog.booksBySlug.get(book.from);
      if (!rawParent) return "";
      const line = catalog.getLineForBook(book);
      let effectiveParent = rawParent;
      let isLineTrunk = false;

      if (singleMode) {
        const effSlug = singleLayout.effectiveParentMap.get(book.slug) || catalog.origin.slug;
        effectiveParent = catalog.booksBySlug.get(effSlug) || catalog.origin;
        isLineTrunk = effectiveParent.isOrigin;
      } else {
        const lineAnchor = anchorByLine.get(book.line);
        const isDirectToCenter = rawParent.isOrigin;
        isLineTrunk = isDirectToCenter && lineAnchor && lineAnchor.slug === book.slug;
        if (isDirectToCenter && !isLineTrunk && lineAnchor) {
          effectiveParent = lineAnchor;
        }
      }

      const a = positions.get(effectiveParent.slug);
      const b = positions.get(book.slug);
      if (!a || !b) return "";

      const color = line?.hex || "#f1eee7";
      const key = `${rawParent.slug}->${book.slug}`;
      const isPath = pathEdgeKeys.has(key);
      const matches = activeFilterSet.has(book.slug);
      const dimmed = (selectedSlug && !isPath) || (hasFilter && !matches && !isPath);
      const classes = ["edge-base"];
      if (book.status === "por-leer") classes.push("edge-base--wish");
      else if (book.walkGap) classes.push("edge-base--gap");
      if (dimmed) classes.push("is-dimmed");

      const isCrossLine = !singleMode && !rawParent.isOrigin && rawParent.line !== book.line;
      const sw = isPath ? (singleMode ? 4.8 : 4.2) : singleMode ? (isLineTrunk ? 4.4 : 3.6) : isLineTrunk ? 2.8 : isCrossLine ? 1.15 : book.status === "por-leer" ? 1.25 : 1.75;
      const op = isPath ? 0.98 : singleMode ? (isLineTrunk ? 0.96 : 0.88) : isLineTrunk ? 0.88 : isCrossLine ? 0.22 : 0.62;
      return `<path class="${classes.join(" ")}" d="${arcSpokePath(a, b)}" stroke="${esc(color)}" stroke-width="${sw}" opacity="${op}"/>`;
    })
    .join("");

  // subtle cross-line combination arcs when a book is selected in full-network mode
  const transferEdges = [];
  if (!singleMode && selectedSlug) {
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
      const a = positions.get(prev.slug) || (singleMode ? positions.get(catalog.origin.slug) : null);
      const b = positions.get(curr.slug);
      if (!a || !b) continue;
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
        traceSvg.push(`<path d="${d}" fill="none" stroke="${esc(color)}" stroke-width="5" stroke-dasharray="6 6" mask="url(#${maskId})"/>`);
      } else {
        traceSvg.push(`<path class="edge-trace" pathLength="1" d="${d}" stroke="${esc(color)}" stroke-width="5" style="--trace-color:${esc(color)};--i:${i - 1};--n:${n};"/>`);
      }
    }
  }

  // outer clickable line discs (all 12 in overview, or 1 bold bottom-center disc at 6 o'clock in single-line mode)
  const hubsSvg = singleMode
    ? (() => {
      const p = polarToXY(HUB_RADIUS, 180);
      const nameLines = wrapHubName(activeLine.name);
      const nameSvg = nameLines.map((ln, idx) =>
        `<text class="line-hub__name line-hub__name--focus" x="${p.x.toFixed(1)}" y="${(p.y + 44 + idx * 17).toFixed(1)}" text-anchor="middle">${esc(ln)}</text>`
      ).join("");
      return `
        <g class="line-hub is-active" data-line-slug="${esc(activeLine.slug)}" role="button" tabindex="0" aria-label="Volver a toda la red desde línea ${esc(activeLine.code)}">
          <circle class="line-hub__disc" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="26" fill="${esc(activeLine.hex)}" stroke="#ffffff" stroke-width="3.5"/>
          <text class="line-hub__code line-hub__code--focus" x="${p.x.toFixed(1)}" y="${p.y.toFixed(1)}">${esc(activeLine.code)}</text>
          ${nameSvg}
        </g>
      `;
    })()
    : catalog.lines.map((line) => {
      const angle = lineAngles.get(line.code);
      const p = polarToXY(HUB_RADIUS, angle);
      const labelY = p.y > 0 ? p.y + 39 : p.y - 34;
      return `
        <g class="line-hub" data-line-slug="${esc(line.slug)}" role="button" tabindex="0" aria-label="Filtrar línea ${esc(line.code)}: ${esc(line.name)}">
          <circle class="line-hub__disc" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="22" fill="${esc(line.hex)}" stroke="#191919" stroke-width="2"/>
          <text class="line-hub__code" x="${p.x.toFixed(1)}" y="${p.y.toFixed(1)}">${esc(line.code)}</text>
          <text class="line-hub__name" x="${p.x.toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="middle">${esc(line.shortName)}</text>
        </g>
      `;
    }).join("");

  // stations
  const nodesSvg = visibleBooks.map((book) => {
    const pos = positions.get(book.slug);
    if (!pos) return "";
    const line = catalog.getLineForBook(book);
    const color = line?.hex || "#f1eee7";
    const isRead = state.readBooks.has(book.slug);
    const isSelected = selectedSlug === book.slug;
    const isPath = pathSlugs.has(book.slug);
    const isFeatured = featuredByLine.has(book.slug);
    const matches = activeFilterSet.has(book.slug);
    const dimmed = (selectedSlug && !isPath) || (hasFilter && !matches && !isPath);

    const r = singleMode && !book.isOrigin
      ? (book.tier === "imperdible" ? 11.2 : book.tier === "recomendado" ? 8.6 : 7.4)
      : nodeRadius(book);
    const sw = singleMode && !book.isOrigin
      ? (book.tier === "imperdible" ? 3.8 : 2.8)
      : nodeStrokeWidth(book);
    const strokeDash = book.status === "por-leer" && !isRead ? 'stroke-dasharray="4 3"' : "";
    const fill = isRead ? color : book.isOrigin ? "#232323" : "#191919";
    const ringStroke = isRead || book.isOrigin || singleMode || book.tier === "imperdible" ? "#f1eee7" : color;

    const classes = ["station-node"];
    if (book.isOrigin) classes.push("is-origin");
    if (isSelected) classes.push("is-selected");
    if (isPath) classes.push("is-path");
    if (isFeatured) classes.push("is-featured");
    if (dimmed) classes.push("is-dimmed");

    // readable circular cross-line combination chips tucked cleanly below the dot so radial labels above never collide
    let comboChipsSvg = "";
    if (singleMode && !book.isOrigin && Array.isArray(book.combinations) && book.combinations.length) {
      comboChipsSvg = book.combinations.slice(0, 3).map((code, ci) => {
        const cLine = catalog.linesByCode.get(code);
        if (!cLine) return "";
        const cy = r + 13 + ci * 18;
        return `
          <g class="grafo-combo-chip" transform="translate(0 ${cy.toFixed(1)})">
            <circle r="8.2" fill="${esc(cLine.hex)}" stroke="#191919" stroke-width="1.8"/>
            <text x="0" y="0.4" text-anchor="middle" dominant-baseline="central">${esc(code)}</text>
          </g>
        `;
      }).join("");
    }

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
      const dx = placeLeft ? -(r + 13) : (r + 13);
      const dy = singleMode ? -12 : inward ? -8 : book.zone === 1 ? 13 : book.zone === 2 ? -9 : 4;
      labelEl = `
        <g transform="rotate(${textAngle.toFixed(1)})">
          <text class="station-node__label" x="${dx}" y="${dy}" text-anchor="${anchor}">${esc(singleMode ? book.title : shortTitle(book.title))}</text>
          ${book.status === "por-leer" ? `<text class="station-node__sublabel" x="${dx}" y="${dy + 11}" text-anchor="${anchor}">POR LEER</text>` : ""}
        </g>
      `;
    }

    return `
      <g class="${classes.join(" ")}" transform="translate(${pos.x.toFixed(1)} ${pos.y.toFixed(1)})" data-book-slug="${esc(book.slug)}" data-tier="${esc(book.tier)}" role="button" tabindex="0" aria-label="${esc(book.title)} - ${esc(book.author)}">
        <circle class="station-node__halo" r="${r + 7}"/>
        <circle class="station-node__hit" r="${Math.max(18, r + 10)}"/>
        <circle class="station-node__ring" r="${r}" fill="${esc(fill)}" stroke="${esc(ringStroke)}" stroke-width="${sw}" ${strokeDash}/>
        ${book.tier === "imperdible" && !book.isOrigin && !isRead ? `<circle r="${Math.max(2.2, r - 4.8)}" fill="${esc(color)}" opacity="0.45"/>` : ""}
        ${book.isOrigin ? `<circle r="4.5" fill="#e31b23"/>` : ""}
        ${comboChipsSvg}
        ${labelEl}
      </g>
    `;
  }).join("");

  const focusBannerHtml = singleMode
    ? `
      <div class="grafo-focus-banner" style="--line-color:${esc(activeLine.hex)}">
        <span class="line-disc" style="--line-color:${esc(activeLine.hex)}">${esc(activeLine.code)}</span>
        <div class="grafo-focus-banner__info">
          <span class="grafo-focus-banner__name">${esc(activeLine.name)}</span>
          <span class="grafo-focus-banner__meta">${singleLayout.lineBooks.length} ${singleLayout.lineBooks.length === 1 ? "estación" : "estaciones"}</span>
        </div>
        <button class="grafo-focus-banner__back" data-clear-line="1" type="button">Ver todo el mapa ×</button>
      </div>
    `
    : "";

  const lineChanged = Boolean(transition && transition.sameView && transition.fromLineSlug !== state.activeLineSlug);
  const enteringCategory = lineChanged && singleMode && !transition.fromLineSlug;
  const switchingCategory = lineChanged && singleMode && Boolean(transition.fromLineSlug);
  const exitingToFull = lineChanged && !singleMode && Boolean(transition.fromLineSlug);

  const catalogSize = visibleBooks.length <= 24 ? "compact" : "large";
  const filteredLine = singleMode ? "true" : "false";
  container.innerHTML = `
    <div class="map-viewport" data-density="${esc(state.densidad)}" data-catalog-size="${catalogSize}" data-filtered-line="${filteredLine}" data-single-line="${singleMode ? "true" : "false"}" data-zoom-tier="overview">
      <canvas class="spiral-canvas" aria-hidden="true"></canvas>
      ${focusBannerHtml}
      <svg class="map-svg" viewBox="${VIEWBOX.join(" ")}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Mapa radial de lecturas TotoBooks">
        <defs>${defs.join("")}</defs>
        <g class="map-camera ${lineChanged ? "is-focus-enter" : ""}">
          ${sectorSvg}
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

  let lastZoomTier = "overview";
  const updateCallout = (_viewRect, { animating = false } = {}) => {
    if (spiral) spiral.renderOnce();
    if (controller && !animating) {
      const p0 = controller.worldToScreen(0, 0);
      const p1 = controller.worldToScreen(1, 0);
      const pxPerWorld = p1.left - p0.left;
      const nextTier = pxPerWorld >= 0.72 ? "detail" : "overview";
      if (nextTier !== lastZoomTier) {
        lastZoomTier = nextTier;
        vpEl.dataset.zoomTier = nextTier;
      }
    }
    const targetSlug = hoveredSlug || selectedSlug;
    if (!controller || !targetSlug) {
      if (!callout.hidden) {
        callout.hidden = true;
        delete callout.dataset.slug;
        callout.classList.remove("is-animating");
      }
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

  spiral = createSpiralBackdrop({
    canvas: spiralCanvas,
    catalog: singleMode ? { books: singleLayout.lineBooks } : catalog,
    mode: "halo",
    getTransform: () => {
      const p0 = controller.worldToScreen(0, 0);
      const p1 = controller.worldToScreen(1, 0);
      return { cx: p0.left, cy: p0.top, pxPerWorld: Math.max(0.05, p1.left - p0.left) };
    }
  });

  // helper to bias camera slightly toward a line's wedge angle on the full circle
  const hubBiasForSlug = (slug, mult) => {
    const idx = catalog.lines.findIndex((l) => l.slug === slug);
    if (idx < 0) return { x: 0, y: 0 };
    const step = 360 / catalog.lines.length;
    const angleStart = catalog.lines.length === 12 ? step / 2 : 22.5;
    const p = polarToXY(HUB_RADIUS, idx * step + angleStart);
    return { x: -p.x * mult, y: -p.y * mult };
  };

  if (enteringCategory) {
    // smooth zoom-in into the chosen category from its wedge direction
    const bias = hubBiasForSlug(activeLine.slug, 0.16);
    controller.animateTo({
      x: 0,
      y: 0,
      scale: 0.9,
      duration: 500,
      from: { x: bias.x, y: bias.y, scale: 0.58 }
    });
  } else if (switchingCategory) {
    controller.animateTo({
      x: 0,
      y: 0,
      scale: 0.9,
      duration: 380,
      from: { x: 0, y: 0, scale: 0.76 }
    });
  } else if (exitingToFull) {
    // smooth zoom-out pulling back from the category into the full 12-line map
    const bias = hubBiasForSlug(transition.fromLineSlug, 0.18);
    controller.animateTo({
      x: 0,
      y: 0,
      scale: 0.9,
      duration: 500,
      from: { x: bias.x, y: bias.y, scale: 1.38 }
    });
  } else {
    controller.fit(0.9);
  }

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
    if (e.target.closest("[data-clear-line]")) {
      onSelectLine(null);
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
    fit: () => controller.fit(0.9, { animate: true, duration: 340 }),
    zoomBy: (f) => controller.zoomBy(f, null, null, { animate: true, duration: 220 }),
    centerSelected: () => {
      if (!selectedSlug) return controller.fit(0.9, { animate: true, duration: 340 });
      const pos = positions.get(selectedSlug);
      if (pos) controller.centerOn(pos.x, pos.y, 1.55, { animate: true, duration: 380 });
    },
    destroy: () => {
      if (spiral) spiral.destroy();
      controller.destroy();
    }
  };
}
