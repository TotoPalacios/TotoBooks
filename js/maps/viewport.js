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

  function rect() {
    return container.getBoundingClientRect();
  }

  function baseScale() {
    const r = rect();
    if (!r.width || !r.height) return 1;
    return Math.min(r.width / vbW, r.height / vbH);
  }

  function apply() {
    group.setAttribute("transform", `translate(${state.x.toFixed(2)} ${state.y.toFixed(2)}) scale(${state.scale.toFixed(4)})`);
    // effective pixel scale used by svg labels so halos stay crisp across zoom levels
    const k = Math.max(0.45, state.scale * baseScale());
    container.style.setProperty("--k", k.toFixed(3));
    if (onChange) {
      onChange(getViewRect());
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

  function fit(padding = 0.94) {
    state.scale = padding;
    state.x = vbX + vbW / 2 - (vbX + vbW / 2) * state.scale;
    state.y = vbY + vbH / 2 - (vbY + vbH / 2) * state.scale;
    apply();
  }

  function centerOn(worldX, worldY, targetScale = state.scale) {
    state.scale = Math.min(maxScale, Math.max(minScale, targetScale));
    const cx = vbX + vbW / 2;
    const cy = vbY + vbH / 2;
    state.x = cx - worldX * state.scale;
    state.y = cy - worldY * state.scale;
    apply();
  }

  function zoomBy(factor, clientX = null, clientY = null) {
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
    state.scale = next;
    state.x = pivotX - worldX * next;
    state.y = pivotY - worldY * next;
    apply();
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
    const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
    zoomBy(factor, e.clientX, e.clientY);
  }

  function handlePointerDown(e) {
    if (e.button !== 0 && e.pointerType === "mouse") return;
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
      apply();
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

  const ro = new ResizeObserver(() => apply());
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
    worldToScreen,
    getViewRect,
    wasDragged: () => state.moved,
    resetDragged: () => { state.moved = false; },
    destroy() {
      ro.disconnect();
      container.removeEventListener("wheel", handleWheel);
      container.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    }
  };
}
