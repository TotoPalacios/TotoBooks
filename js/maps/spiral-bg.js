// rotating concentric text rings inspired by contentarchitecture.dev, driven by catalog titles

function buildCatalogTitles(catalog) {
  const titles = (catalog.books || [])
    .map((b) => String(b.title || "").trim().toUpperCase())
    .filter(Boolean);
  return titles.length ? titles : ["TOTOBOOKS"];
}

// pack whole titles with even gaps so angle 0 never splices mid-word
function buildRingText(titles, slots, ringIdx) {
  const minGap = 3;
  const picked = [];
  let used = 0;
  let idx = (ringIdx * 3) % titles.length;
  let misses = 0;

  while (misses < titles.length) {
    const title = titles[idx % titles.length];
    idx += 1;
    if (used + title.length + minGap <= slots) {
      picked.push(title);
      used += title.length + minGap;
      misses = 0;
    } else if (picked.length > 0 && slots - used < 18) {
      break;
    } else {
      misses += 1;
    }
  }

  if (!picked.length) return " ".repeat(slots);

  const charsLen = picked.reduce((sum, t) => sum + t.length, 0);
  const gapTotal = slots - charsLen;
  const baseGap = Math.floor(gapTotal / picked.length);
  const extra = gapTotal % picked.length;
  return picked.map((t, i) => t + " ".repeat(baseGap + (i < extra ? 1 : 0))).join("");
}

export function createSpiralBackdrop({ canvas, catalog, mode = "backdrop", getTransform = null }) {
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return { renderOnce: () => {}, destroy: () => {} };
  }

  const titles = buildCatalogTitles(catalog);
  const ringCache = new Map();
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || false;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let rafId = null;
  let destroyed = false;
  let elapsed = 0;
  let lastTs = null;
  let lastRenderTs = 0;

  function resize() {
    const parent = canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    width = Math.max(1, Math.round(rect.width));
    height = Math.max(1, Math.round(rect.height));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
  }

  function renderFrame() {
    if (destroyed || width <= 0 || height <= 0) return;
    lastRenderTs = performance.now();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    let cx = width / 2;
    let cy = height / 2;
    let pxPerWorld = 1;
    let startRadius = 38;
    let ringSpacing = 30;
    let charArc = 11.5;
    let fontPx = 11;
    let dotAlpha = 0.08;
    let charMaxAlpha = 0.22;
    let maxRings = 44;

    if (mode === "halo") {
      const tr = getTransform ? getTransform() : { cx, cy, pxPerWorld: 0.45 };
      cx = tr.cx;
      cy = tr.cy;
      pxPerWorld = Math.max(0.05, tr.pxPerWorld);
      // stay strictly outside PERIMETER_RADIUS (746) around HUB_RADIUS (682) discs
      startRadius = 770;
      ringSpacing = 64;
      charArc = 24;
      fontPx = Math.round(Math.max(8, Math.min(18, 25 * pxPerWorld)));
      dotAlpha = 0.17;
      charMaxAlpha = 0.5;
      maxRings = 22;
    }

    const farDistPx = Math.max(
      Math.hypot(cx, cy),
      Math.hypot(width - cx, cy),
      Math.hypot(cx, height - cy),
      Math.hypot(width - cx, height - cy)
    );
    const farDistUnits = mode === "halo" ? farDistPx / pxPerWorld : farDistPx;
    const endRing = Math.min(maxRings, Math.max(1, Math.ceil((farDistUnits - startRadius) / ringSpacing) + 1));

    ctx.font = `500 ${fontPx}px "Geist Mono", ui-monospace, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#f1eee7";

    const dotSize = mode === "halo" ? Math.max(1.2, Math.min(2.2, 2.2 * pxPerWorld)) : 1.5;
    const halfDot = dotSize * 0.5;
    const margin = 24;
    const maxX = width + margin;
    const maxY = height + margin;
    const twoPi = Math.PI * 2;
    const tA = elapsed * 0.36;
    const tB = elapsed * 0.24;
    const tC = elapsed * 0.16;
    let identityTransform = true;

    for (let ringIdx = 0; ringIdx < endRing; ringIdx += 1) {
      const rUnits = startRadius + ringIdx * ringSpacing;
      const rPx = mode === "halo" ? rUnits * pxPerWorld : rUnits;
      if (rPx < 8) continue;

      const circUnits = twoPi * rUnits;
      const slots = Math.max(16, Math.round(circUnits / charArc));
      const cacheKey = `${ringIdx}:${slots}`;
      let ringText = ringCache.get(cacheKey);
      if (!ringText) {
        ringText = buildRingText(titles, slots, ringIdx);
        ringCache.set(cacheKey, ringText);
      }

      const dir = ringIdx % 2 === 0 ? 1 : -1;
      const speed = (dir * (0.018 + (ringIdx % 4) * 0.005)) / (1 + ringIdx * 0.045);
      const angleOffset = elapsed * speed;
      const ringFade = mode === "halo" && ringIdx === 0 ? 0.78 : 1;
      const ringDotAlpha = dotAlpha * ringFade;
      const ringCharScale = charMaxAlpha * ringFade;
      const stepTheta = twoPi / slots;
      const pA = ringIdx * 0.72 - tA;
      const pB = -ringIdx * 0.55 + tB;
      const pC = ringIdx * 1.15 + tC;

      for (let s = 0; s < slots; s += 1) {
        const theta = s * stepTheta + angleOffset;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);
        const gx = cx + cosT * rPx;
        const gy = cy + sinT * rPx;
        if (gx < -margin || gx > maxX || gy < -margin || gy > maxY) {
          continue;
        }

        const ch = ringText.charCodeAt(slots - 1 - s);
        const v = (
          Math.sin(theta * 2 + pA) * 0.5 +
          Math.cos(theta * 3 + pB) * 0.35 +
          Math.sin(theta * 5 + pC) * 0.15 +
          1
        ) * 0.5;

        if (ch === 32 || v < 0.34) {
          if (!identityTransform) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            identityTransform = true;
          }
          ctx.globalAlpha = ringDotAlpha;
          ctx.fillRect(gx - halfDot, gy - halfDot, dotSize, dotSize);
        } else {
          const t = Math.min(1, (v - 0.34) / 0.42);
          ctx.globalAlpha = t * t * (3 - 2 * t) * ringCharScale;
          // rotate(theta - pi/2) + translate(gx, gy) directly without save/restore
          ctx.setTransform(sinT * dpr, -cosT * dpr, cosT * dpr, sinT * dpr, gx * dpr, gy * dpr);
          identityTransform = false;
          ctx.fillText(ringText[slots - 1 - s], 0, 0);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  function tick(ts) {
    if (destroyed || document.hidden || reducedMotion) {
      rafId = null;
      return;
    }
    if (lastTs === null) {
      lastTs = ts;
    } else {
      const dt = Math.min(0.1, (ts - lastTs) / 1000);
      elapsed += dt;
      lastTs = ts;
    }
    // throttle idle rotation to ~30fps and skip if renderOnce() already painted this frame
    if (performance.now() - lastRenderTs >= 30) {
      renderFrame();
    }
    rafId = requestAnimationFrame(tick);
  }

  function startLoop() {
    if (destroyed || reducedMotion || document.hidden || rafId !== null) return;
    lastTs = null;
    rafId = requestAnimationFrame(tick);
  }

  function onVisibility() {
    if (document.hidden) {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      lastTs = null;
    } else {
      startLoop();
    }
  }

  const ro = new ResizeObserver(() => {
    resize();
    renderFrame();
  });
  if (canvas.parentElement) ro.observe(canvas.parentElement);
  document.addEventListener("visibilitychange", onVisibility);

  resize();
  renderFrame();
  document.fonts?.ready?.then(() => {
    if (!destroyed) renderFrame();
  });
  startLoop();

  return {
    renderOnce: () => renderFrame(),
    destroy: () => {
      destroyed = true;
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    }
  };
}
