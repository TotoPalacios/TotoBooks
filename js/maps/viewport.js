// reusable pan/zoom svg controller with pointer drag threshold and zoom-invariant --k var

export function createViewportController({ container, group, viewBox, minScale = 0.4, maxScale = 3.8, onChange = null }) {
  const [vbX, vbY, vbW, vbH] = viewBox;
  const state = {
    x: 0,
    y: 0,
    scale: 1,
    dragging: false,
    moved: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0
  };

  const pointers = new Map();
  let lastPinchDist = null;
  let animRaf = null;
  let isAnimating = false;
  let lastK = null;
  let cachedRect = null;
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || false;

  function refreshRect() {
    const r = container.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      cachedRect = { left: r.left, top: r.top, width: r.width, height: r.height };
    }
    return cachedRect || r;
  }

  function rect() {
    return cachedRect || refreshRect();
  }

  function syncK() {
    const k = Math.max(0.45, state.scale * baseScale());
    if (lastK === null || Math.abs(k - lastK) >= 0.008) {
      lastK = k;
      container.style.setProperty("--k", k.toFixed(3));
    }
  }

  function cancelAnim() {
    if (animRaf !== null) {
      cancelAnimationFrame(animRaf);
      animRaf = null;
    }
    if (isAnimating) {
      isAnimating = false;
      container.classList.remove("is-animating");
      syncK();
    }
  }

  function baseScale() {
    const r = rect();
    if (!r.width || !r.height) return 1;
    return Math.min(r.width / vbW, r.height / vbH);
  }

  function apply(animating = false) {
    group.setAttribute("transform", `translate(${state.x.toFixed(2)} ${state.y.toFixed(2)}) scale(${state.scale.toFixed(4)})`);
    // skip --k recalc on intermediate zoom frames to avoid re-laying out 250+ SVG labels per frame
    if (!animating) {
      syncK();
    }
    if (onChange) {
      onChange(getViewRect(), { animating });
    }
  }

  function getViewRect() {
    const r = rect();
    const s = baseScale() || 1;
    const vw = r.width / (s * state.scale);
    const vh = r.height / (s * state.scale);
    // svg maps viewBox centered by default with preserveAspectRatio="xMidYMid meet"
    const renderedW = r.width / s;
    const renderedH = r.height / s;
    const offsetX = vbX - (renderedW - vbW) / 2;
    const offsetY = vbY - (renderedH - vbH) / 2;
    const worldX = (offsetX - state.x) / state.scale;
    const worldY = (offsetY - state.y) / state.scale;
    return { x: worldX, y: worldY, width: vw, height: vh };
  }

  function fitTarget(padding = 0.94) {
    const scale = padding;
    return {
      scale,
      x: vbX + vbW / 2 - (vbX + vbW / 2) * scale,
      y: vbY + vbH / 2 - (vbY + vbH / 2) * scale
    };
  }

  function animateTo({ x, y, scale, duration = 420, from = null }) {
    cancelAnim();
    refreshRect();
    const toScale = Math.min(maxScale, Math.max(minScale, scale));
    if (reducedMotion || duration <= 0) {
      state.x = x;
      state.y = y;
      state.scale = toScale;
      apply(false);
      return;
    }

    const startX = from ? from.x : state.x;
    const startY = from ? from.y : state.y;
    const startScale = from ? from.scale : state.scale;
    // pre-set --k to the target scale once so label sizes stay stable during the glide
    const targetK = Math.max(0.45, toScale * baseScale());
    lastK = targetK;
    container.style.setProperty("--k", targetK.toFixed(3));

    isAnimating = true;
    container.classList.add("is-animating");
    state.x = startX;
    state.y = startY;
    state.scale = startScale;
    apply(true);

    let t0 = null;
    const step = (now) => {
      if (t0 === null) t0 = now;
      const raw = Math.max(0, Math.min(1, (now - t0) / duration));
      // easeOutCubic gives a visible, silky camera glide without a long dead tail
      const p = 1 - Math.pow(1 - raw, 3);
      state.x = startX + (x - startX) * p;
      state.y = startY + (y - startY) * p;
      state.scale = startScale + (toScale - startScale) * p;
      const done = raw >= 1;
      if (done) {
        animRaf = null;
        isAnimating = false;
        container.classList.remove("is-animating");
      }
      apply(!done);
      if (!done) {
        animRaf = requestAnimationFrame(step);
      }
    };
    animRaf = requestAnimationFrame(step);
  }

  function fit(padding = 0.94, { animate = false, duration = 340 } = {}) {
    const target = fitTarget(padding);
    if (animate) {
      animateTo({ ...target, duration });
      return;
    }
    cancelAnim();
    state.scale = target.scale;
    state.x = target.x;
    state.y = target.y;
    apply(false);
  }

  function centerOn(worldX, worldY, targetScale = state.scale, { animate = false, duration = 340 } = {}) {
    const clamped = Math.min(maxScale, Math.max(minScale, targetScale));
    const cx = vbX + vbW / 2;
    const cy = vbY + vbH / 2;
    const tx = cx - worldX * clamped;
    const ty = cy - worldY * clamped;
    if (animate) {
      animateTo({ x: tx, y: ty, scale: clamped, duration });
      return;
    }
    cancelAnim();
    state.scale = clamped;
    state.x = tx;
    state.y = ty;
    apply(false);
  }

  function zoomBy(factor, clientX = null, clientY = null, { animate = false, duration = 220 } = {}) {
    const prev = state.scale;
    const next = Math.min(maxScale, Math.max(minScale, prev * factor));
    if (Math.abs(next - prev) < 0.0001) return;

    const r = rect();
    const s = baseScale() || 1;
    let pivotX = vbX + vbW / 2;
    let pivotY = vbY + vbH / 2;

    if (clientX !== null && clientY !== null) {
      const renderedW = r.width / s;
      const renderedH = r.height / s;
      pivotX = vbX - (renderedW - vbW) / 2 + (clientX - r.left) / s;
      pivotY = vbY - (renderedH - vbH) / 2 + (clientY - r.top) / s;
    }

    const worldX = (pivotX - state.x) / prev;
    const worldY = (pivotY - state.y) / prev;
    const tx = pivotX - worldX * next;
    const ty = pivotY - worldY * next;
    if (animate) {
      animateTo({ x: tx, y: ty, scale: next, duration });
      return;
    }
    cancelAnim();
    state.scale = next;
    state.x = tx;
    state.y = ty;
    apply(false);
  }

  function worldToScreen(worldX, worldY) {
    const r = rect();
    const s = baseScale() || 1;
    const renderedW = r.width / s;
    const renderedH = r.height / s;
    const originX = vbX - (renderedW - vbW) / 2;
    const originY = vbY - (renderedH - vbH) / 2;
    const svgX = state.x + worldX * state.scale;
    const svgY = state.y + worldY * state.scale;
    return {
      left: (svgX - originX) * s,
      top: (svgY - originY) * s
    };
  }

  function handleWheel(e) {
    e.preventDefault();
    cancelAnim();
    refreshRect();
    const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
    zoomBy(factor, e.clientX, e.clientY);
  }

  function handlePointerDown(e) {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    cancelAnim();
    refreshRect();
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      state.dragging = true;
      state.moved = false;
      state.startX = e.clientX;
      state.startY = e.clientY;
      state.origX = state.x;
      state.origY = state.y;
    } else if (pointers.size === 2) {
      const pts = [...pointers.values()];
      lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
  }

  function handlePointerMove(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size === 2) {
      const pts = [...pointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (lastPinchDist && dist > 10) {
        const midX = (pts[0].x + pts[1].x) / 2;
        const midY = (pts[0].y + pts[1].y) / 2;
        zoomBy(dist / lastPinchDist, midX, midY);
      }
      lastPinchDist = dist;
      state.moved = true;
      return;
    }

    if (!state.dragging) return;
    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;
    if (!state.moved && Math.hypot(dx, dy) > 4) {
      state.moved = true;
      container.classList.add("is-dragging");
    }
    if (state.moved) {
      const s = baseScale() || 1;
      state.x = state.origX + dx / s;
      state.y = state.origY + dy / s;
      apply(false);
    }
  }

  function handlePointerUp(e) {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) lastPinchDist = null;
    if (pointers.size === 0) {
      state.dragging = false;
      container.classList.remove("is-dragging");
    }
  }

  const ro = new ResizeObserver(() => {
    refreshRect();
    apply(isAnimating);
  });
  ro.observe(container);

  container.addEventListener("wheel", handleWheel, { passive: false });
  container.addEventListener("pointerdown", handlePointerDown);
  window.addEventListener("pointermove", handlePointerMove);
  window.addEventListener("pointerup", handlePointerUp);
  window.addEventListener("pointercancel", handlePointerUp);

  fit(0.92);

  return {
    fit,
    zoomBy,
    centerOn,
    animateTo,
    worldToScreen,
    getViewRect,
    wasDragged: () => state.moved,
    resetDragged: () => { state.moved = false; },
    destroy() {
      cancelAnim();
      ro.disconnect();
      container.removeEventListener("wheel", handleWheel);
      container.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    }
  };
}
