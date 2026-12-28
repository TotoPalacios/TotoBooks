// inline svg icons and shared markup helpers

export function logoMarkSvg() {
  return `
    <svg viewBox="0 0 36 36" aria-hidden="true">
      <circle cx="18" cy="18" r="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-dasharray="3 3" opacity="0.5"/>
      <circle cx="18" cy="18" r="8.5" fill="currentColor" opacity="0.12" stroke="currentColor" stroke-width="2.2"/>
      <circle cx="18" cy="18" r="3.4" fill="var(--ca-accent)"/>
      <path d="M18 3v6M18 27v6M3 18h6M27 18h6" stroke="var(--ca-accent)" stroke-width="2"/>
    </svg>
  `;
}

export function viewGrafoIcon() {
  return `
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
      <circle cx="10" cy="10" r="7.5" fill="none" stroke="currentColor" stroke-width="1.3" stroke-dasharray="2 2"/>
      <path d="M10 10L10 2.8M10 10L16 14.2M10 10L4 14.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="square"/>
      <circle cx="10" cy="10" r="2.2" fill="currentColor"/>
    </svg>
  `;
}

export function viewSubteIcon() {
  return `
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
      <path d="M3 5h5l3 5h6M3 10h14M3 15h8l2-5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square" stroke-linejoin="round"/>
      <circle cx="3.5" cy="5" r="1.4" fill="currentColor"/>
      <circle cx="16.5" cy="10" r="1.4" fill="currentColor"/>
      <circle cx="3.5" cy="15" r="1.4" fill="currentColor"/>
    </svg>
  `;
}

export function viewArbolIcon() {
  return `
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
      <path d="M3 10h4M7 10V5h4M7 10v5h4M11 5h6M11 15h6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square"/>
      <rect x="2" y="8.5" width="3" height="3" fill="currentColor"/>
      <circle cx="16.5" cy="5" r="1.5" fill="currentColor"/>
      <circle cx="16.5" cy="15" r="1.5" fill="currentColor"/>
    </svg>
  `;
}

export function densityDotsIcon(count) {
  const xs = count === 1 ? [10] : count === 2 ? [6.5, 13.5] : [4.5, 10, 15.5];
  return `
    <svg viewBox="0 0 20 12" width="18" height="11" aria-hidden="true">
      ${xs.map((x) => `<circle cx="${x}" cy="6" r="2.1" fill="currentColor"/>`).join("")}
    </svg>
  `;
}

export function tierRingIcon(tier, isRead = false, size = 16) {
  const r = 5.4;
  if (isRead) {
    return `
      <svg viewBox="0 0 16 16" width="${size}" height="${size}" aria-hidden="true">
        <circle cx="8" cy="8" r="${r}" fill="currentColor" stroke="currentColor" stroke-width="1.8"/>
      </svg>
    `;
  }
  if (tier === "imperdible") {
    return `
      <svg viewBox="0 0 16 16" width="${size}" height="${size}" aria-hidden="true">
        <circle cx="8" cy="8" r="${r}" fill="none" stroke="currentColor" stroke-width="3.2"/>
      </svg>
    `;
  }
  if (tier === "recomendado") {
    return `
      <svg viewBox="0 0 16 16" width="${size}" height="${size}" aria-hidden="true">
        <circle cx="8" cy="8" r="${r}" fill="none" stroke="currentColor" stroke-width="2"/>
      </svg>
    `;
  }
  if (tier === "curioso") {
    return `
      <svg viewBox="0 0 16 16" width="${size}" height="${size}" aria-hidden="true">
        <circle cx="8" cy="8" r="${r}" fill="none" stroke="currentColor" stroke-width="1.2"/>
      </svg>
    `;
  }
  return `
    <svg viewBox="0 0 16 16" width="${size}" height="${size}" aria-hidden="true">
      <circle cx="8" cy="8" r="${r}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-dasharray="2.6 2.1"/>
    </svg>
  `;
}

export function ticketIcon(size = 22) {
  return `
    <svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">
      <path d="M3 7a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v3a2 2 0 1 0 0 4v3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-3a2 2 0 1 0 0-4V7z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>
      <path d="M10 6v12" stroke="currentColor" stroke-width="1.5" stroke-dasharray="2 2"/>
      <circle cx="15.5" cy="12" r="2" fill="currentColor"/>
    </svg>
  `;
}

export function closeIcon(size = 18) {
  return `
    <svg viewBox="0 0 20 20" width="${size}" height="${size}" aria-hidden="true">
      <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" stroke-width="2" stroke-linecap="square"/>
    </svg>
  `;
}

export function searchIcon(size = 16) {
  return `
    <svg viewBox="0 0 20 20" width="${size}" height="${size}" aria-hidden="true">
      <circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" stroke-width="1.8"/>
      <path d="M13 13l4 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/>
    </svg>
  `;
}

export function zoomInIcon() {
  return `<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M10 4v12M4 10h12" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"/></svg>`;
}

export function zoomOutIcon() {
  return `<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M4 10h12" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"/></svg>`;
}

export function fitIcon() {
  return `<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M3 8V3h5M17 8V3h-5M3 12v5h5M17 12v5h-5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="square"/></svg>`;
}

export function centerIcon() {
  return `<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><circle cx="10" cy="10" r="4" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M10 2v4M10 14v4M2 10h4M14 10h4" stroke="currentColor" stroke-width="1.7" stroke-linecap="square"/></svg>`;
}

export function chevronIcon(size = 15) {
  return `<svg viewBox="0 0 20 20" width="${size}" height="${size}" aria-hidden="true"><path d="M5 12l5-5 5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"/></svg>`;
}

export function externalIcon(size = 14) {
  return `<svg viewBox="0 0 20 20" width="${size}" height="${size}" aria-hidden="true"><path d="M8 4H4v12h12v-4M11 4h5v5M16 4l-7 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/></svg>`;
}

export function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function lineDiscHtml(line, sizeClass = "") {
  if (!line || line === "KM0" || line.code === "KM0") {
    return `<span class="line-disc line-disc--km0 ${sizeClass}" title="Kilómetro 0">KM0</span>`;
  }
  const color = line.hex || "var(--fg)";
  return `<span class="line-disc ${sizeClass}" style="--line-color: ${esc(color)}" title="${esc(line.name)}">${esc(line.code)}</span>`;
}

export function openLibraryCoverUrl(isbn) {
  if (!isbn) return null;
  const clean = String(isbn).replace(/[^0-9Xx]/g, "");
  if (!clean) return null;
  return `https://covers.openlibrary.org/b/isbn/${clean}-M.jpg?default=false`;
}

export function bookCoverHtml(book, line) {
  const color = line?.hex || "var(--ca-accent)";
  const lineTag = book.isOrigin ? "KM 0" : `LÍNEA ${line?.code || ""}`;
  const coverUrl = openLibraryCoverUrl(book.isbn);
  return `
    <div class="book-cover" style="--line-color: ${esc(color)}">
      <div class="book-cover__fallback">
        <span class="book-cover__line">${esc(lineTag)}</span>
        <span class="book-cover__title">${esc(book.title)}</span>
        <span class="book-cover__author">${esc(book.author)}</span>
      </div>
      ${coverUrl ? `<img class="book-cover__img" src="${esc(coverUrl)}" alt="Tapa de ${esc(book.title)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : ""}
    </div>
  `;
}

// attach fade-in / silent fallback handlers so missing covers never leave broken icons
export function hydrateCovers(root = document) {
  const imgs = root.querySelectorAll("img.book-cover__img");
  for (const img of imgs) {
    if (img.dataset.hydrated === "1") continue;
    img.dataset.hydrated = "1";
    const wrapper = img.closest(".book-cover");
    if (!wrapper) continue;
    if (img.complete && img.naturalWidth > 1) {
      wrapper.classList.add("has-img");
      continue;
    }
    img.addEventListener("load", () => {
      if (img.naturalWidth > 1) {
        wrapper.classList.add("has-img");
      } else {
        img.remove();
      }
    }, { once: true });
    img.addEventListener("error", () => {
      img.remove();
    }, { once: true });
  }
}

export function statusBadgeHtml(book, isRead = false) {
  if (isRead) {
    return `<span class="status-badge status-badge--read">Picado</span>`;
  }
  if (book.status === "por-leer") {
    return `<span class="status-badge status-badge--por-leer">Por leer</span>`;
  }
  return `<span class="status-badge status-badge--recomendado">${esc(tierLabel(book.tier))}</span>`;
}

export function tierLabel(tier) {
  switch (tier) {
    case "imperdible": return "Imperdible";
    case "recomendado": return "Muy bueno";
    case "curioso": return "Para chusmear";
    case "por-leer": return "Por leer";
    default: return tier;
  }
}

export function openLibrarySearchUrl(book) {
  const q = encodeURIComponent(`${book.title} ${book.author}`);
  return `https://openlibrary.org/search?q=${q}`;
}
