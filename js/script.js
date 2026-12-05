/* =========================================================================
   PaletteForge — script.js
   Vanilla JS, no dependencies. Handles:
   - color math (HSL -> HEX) and harmony-mode generation
   - palette state (5 colors, each lockable)
   - render + the single "regenerate" motion moment
   - clipboard copy on hex click
   - favorites (localStorage)
   - Space-bar shortcut
   ========================================================================= */

(() => {
  "use strict";

  const STORAGE_KEY = "paletteforge_favorites_v1";
  const PALETTE_SIZE = 5;

  /* ---------------------------------------------------------------------
     DOM references
     --------------------------------------------------------------------- */

  const paletteRow = document.getElementById("paletteRow");
  const harmonySelect = document.getElementById("harmonySelect");
  const generateBtn = document.getElementById("generateBtn");
  const saveFavoriteBtn = document.getElementById("saveFavoriteBtn");
  const favoritesToggleBtn = document.getElementById("favoritesToggleBtn");
  const favoritesPanel = document.getElementById("favoritesPanel");
  const closeFavoritesBtn = document.getElementById("closeFavoritesBtn");
  const favoritesList = document.getElementById("favoritesList");
  const favCount = document.getElementById("favCount");
  const overlay = document.getElementById("overlay");
  const toastEl = document.getElementById("toast");

  const tabButtons = document.querySelectorAll(".tab-btn");
  const sectionOnlyEls = document.querySelectorAll("[data-section-only]");
  const wheelSection = document.getElementById("wheelSection");

  const wheelWrap = document.getElementById("wheelWrap");
  const wheelCanvas = document.getElementById("wheelCanvas");
  const wheelPointer = document.getElementById("wheelPointer");
  const lightnessSlider = document.getElementById("lightnessSlider");
  const wheelPreview = document.getElementById("wheelPreview");
  const wheelHexBtn = document.getElementById("wheelHexBtn");
  const wheelHexText = document.getElementById("wheelHex");
  const wheelRgbText = document.getElementById("wheelRgb");

  /* ---------------------------------------------------------------------
     State
     --------------------------------------------------------------------- */

  const state = {
    colors: [], // [{ hex, locked }]
    favorites: [], // [ [hex, hex, hex, hex, hex], ... ]
    section: "generator", // "generator" | "wheel"
  };

  const wheelState = { hue: 210, sat: 70, light: 50 };
  let wheelDrawn = false;

  /* ---------------------------------------------------------------------
     Color math
     --------------------------------------------------------------------- */

  function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    s /= 100;
    l /= 100;
    const k = (n) => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return [Math.round(255 * f(0)), Math.round(255 * f(8)), Math.round(255 * f(4))];
  }

  function hslToHex(h, s, l) {
    const [r, g, b] = hslToRgb(h, s, l);
    const toHex = (x) => x.toString(16).padStart(2, "0");
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function relativeLuminance(hex) {
    const { r, g, b } = hexToRgb(hex);
    const srgb = [r, g, b].map((v) => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
  }

  /* ---------------------------------------------------------------------
     Harmony generation — each mode returns PALETTE_SIZE hex strings
     --------------------------------------------------------------------- */

  const HARMONY_GENERATORS = {
    random() {
      return Array.from({ length: PALETTE_SIZE }, () =>
        hslToHex(randomInt(0, 359), randomInt(50, 85), randomInt(32, 70))
      );
    },

    monochromatic() {
      const h = randomInt(0, 359);
      const s = randomInt(45, 70);
      const lightnessSteps = [18, 34, 50, 66, 82];
      return lightnessSteps.map((l) => hslToHex(h, s, l));
    },

    analogous() {
      const base = randomInt(0, 359);
      const offsets = [-30, -15, 0, 15, 30];
      return offsets.map((o, i) =>
        hslToHex(base + o, randomInt(55, 78), [40, 50, 58, 50, 62][i])
      );
    },

    complementary() {
      const base = randomInt(0, 359);
      const comp = base + 180;
      const hues = [base, comp, base, comp, base];
      const lightnessSteps = [34, 46, 58, 70, 82];
      return hues.map((h, i) => hslToHex(h, randomInt(55, 78), lightnessSteps[i]));
    },

    triadic() {
      const base = randomInt(0, 359);
      const hues = [base, base + 120, base + 240, base, base + 120];
      const lightnessSteps = [36, 50, 64, 76, 46];
      return hues.map((h, i) => hslToHex(h, randomInt(55, 75), lightnessSteps[i]));
    },

    "split-complementary"() {
      const base = randomInt(0, 359);
      const s1 = base + 150;
      const s2 = base + 210;
      const hues = [base, s1, s2, base, s1];
      const lightnessSteps = [34, 48, 60, 72, 82];
      return hues.map((h, i) => hslToHex(h, randomInt(55, 78), lightnessSteps[i]));
    },
  };

  function generateHarmony(mode) {
    const fn = HARMONY_GENERATORS[mode] || HARMONY_GENERATORS.random;
    return fn();
  }

  /* ---------------------------------------------------------------------
     Palette generation + rendering
     --------------------------------------------------------------------- */

  function generatePalette() {
    const mode = harmonySelect.value;
    const fresh = generateHarmony(mode);

    if (state.colors.length !== PALETTE_SIZE) {
      state.colors = fresh.map((hex) => ({ hex, locked: false }));
    } else {
      state.colors = state.colors.map((c, i) => (c.locked ? c : { hex: fresh[i], locked: false }));
    }

    renderPalette();
    updateLiveAccent();
  }

  function updateLiveAccent() {
    // The chrome's single accent is borrowed live from whatever is on screen.
    const first = state.colors[0]?.hex;
    if (first) {
      document.documentElement.style.setProperty("--accent-live", first);
    }
  }

  function renderPalette() {
    paletteRow.innerHTML = "";

    state.colors.forEach((color, index) => {
      const band = document.createElement("div");
      band.className = "swatch is-changing" + (color.locked ? " is-locked" : "");
      band.style.backgroundColor = color.hex;
      band.dataset.index = String(index);

      const lockBtn = document.createElement("button");
      lockBtn.className = "lock-btn";
      lockBtn.type = "button";
      lockBtn.setAttribute(
        "aria-label",
        color.locked ? "Rangni qulfdan chiqarish" : "Rangni qulflash"
      );
      lockBtn.innerHTML = `
        <svg class="icon-open" viewBox="0 0 24 24"><path d="M6 10V8a6 6 0 0 1 11.5-2.4"/><rect x="5" y="10" width="14" height="10" rx="2"/></svg>
        <svg class="icon-closed" viewBox="0 0 24 24"><path d="M7 10V8a5 5 0 0 1 10 0v2"/><rect x="5" y="10" width="14" height="10" rx="2"/></svg>
      `;
      lockBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleLock(index);
      });

      const hexPill = document.createElement("button");
      hexPill.className = "hex-pill";
      hexPill.type = "button";
      hexPill.innerHTML = `
        <span class="hex-code">${color.hex.toUpperCase()}</span>
        <span class="copy-cue">Nusxalash</span>
      `;
      hexPill.addEventListener("click", () => copyHex(color.hex));

      band.appendChild(lockBtn);
      band.appendChild(hexPill);
      paletteRow.appendChild(band);
    });

    // Let the pulse animation play once per generation, then clear it so
    // a future class toggle (e.g. locking) doesn't replay it.
    requestAnimationFrame(() => {
      document.querySelectorAll(".swatch.is-changing").forEach((el) => {
        el.addEventListener("animationend", () => el.classList.remove("is-changing"), { once: true });
      });
    });
  }

  function toggleLock(index) {
    state.colors[index].locked = !state.colors[index].locked;
    const band = paletteRow.children[index];
    const locked = state.colors[index].locked;
    band.classList.toggle("is-locked", locked);
    band.querySelector(".lock-btn").setAttribute(
      "aria-label",
      locked ? "Rangni qulfdan chiqarish" : "Rangni qulflash"
    );
  }

  /* ---------------------------------------------------------------------
     Clipboard
     --------------------------------------------------------------------- */

  function copyHex(hex) {
    const value = hex.toUpperCase();

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(value)
        .then(() => showToast(`${value} nusxalandi`))
        .catch(() => fallbackCopy(value));
    } else {
      fallbackCopy(value);
    }
  }

  function fallbackCopy(value) {
    const textarea = document.createElement("textarea");
    textarea.value = value;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    try {
      document.execCommand("copy");
      showToast(`${value} nusxalandi`);
    } catch (err) {
      showToast("Nusxalab bo'lmadi");
    }
    document.body.removeChild(textarea);
  }

  /* ---------------------------------------------------------------------
     Favorites
     --------------------------------------------------------------------- */

  function loadFavorites() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      state.favorites = raw ? JSON.parse(raw) : [];
    } catch (err) {
      state.favorites = [];
    }
  }

  function persistFavorites() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.favorites));
    } catch (err) {
      // Storage full or unavailable — fail quietly, the session still works.
    }
  }

  function currentHexes() {
    return state.colors.map((c) => c.hex);
  }

  function isSamePalette(a, b) {
    return a.length === b.length && a.every((hex, i) => hex.toLowerCase() === b[i].toLowerCase());
  }

  function addCurrentToFavorites() {
    const hexes = currentHexes();
    const exists = state.favorites.some((fav) => isSamePalette(fav, hexes));
    if (exists) {
      showToast("Bu palitra allaqachon saqlangan");
      return;
    }
    state.favorites.unshift(hexes);
    persistFavorites();
    renderFavorites();
    updateFavCount();
    showToast("Sevimlilarga qo'shildi");
  }

  function loadFavoriteAt(index) {
    const hexes = state.favorites[index];
    if (!hexes) return;
    state.colors = hexes.map((hex) => ({ hex, locked: false }));
    renderPalette();
    updateLiveAccent();
    showToast("Palitra yuklandi");
  }

  function deleteFavoriteAt(index) {
    state.favorites.splice(index, 1);
    persistFavorites();
    renderFavorites();
    updateFavCount();
  }

  function renderFavorites() {
    favoritesList.innerHTML = "";

    if (state.favorites.length === 0) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "Hali sevimlilar yo'q. Yoqqan palitrani saqlab qo'ying.";
      favoritesList.appendChild(empty);
      return;
    }

    state.favorites.forEach((hexes, index) => {
      const item = document.createElement("div");
      item.className = "favorite-item";

      const strip = document.createElement("div");
      strip.className = "favorite-swatches";
      hexes.forEach((hex) => {
        const chip = document.createElement("span");
        chip.style.backgroundColor = hex;
        strip.appendChild(chip);
      });

      const actions = document.createElement("div");
      actions.className = "favorite-actions";

      const loadBtn = document.createElement("button");
      loadBtn.type = "button";
      loadBtn.setAttribute("aria-label", "Palitrani yuklash");
      loadBtn.innerHTML = `<svg class="icn" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
      loadBtn.addEventListener("click", () => loadFavoriteAt(index));

      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "delete-btn";
      deleteBtn.setAttribute("aria-label", "O'chirish");
      deleteBtn.innerHTML = `<svg class="icn" viewBox="0 0 24 24"><path d="M5 7h14M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2m2 0-1 13a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L6 7" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
      deleteBtn.addEventListener("click", () => deleteFavoriteAt(index));

      actions.appendChild(loadBtn);
      actions.appendChild(deleteBtn);

      item.appendChild(strip);
      item.appendChild(actions);
      favoritesList.appendChild(item);
    });
  }

  function updateFavCount() {
    const n = state.favorites.length;
    favCount.textContent = String(n);
    favCount.hidden = n === 0;
  }

  function openFavorites() {
    favoritesPanel.classList.add("is-open");
    favoritesPanel.setAttribute("aria-hidden", "false");
    overlay.classList.add("is-visible");
    favoritesToggleBtn.setAttribute("aria-expanded", "true");
  }

  function closeFavorites() {
    favoritesPanel.classList.remove("is-open");
    favoritesPanel.setAttribute("aria-hidden", "true");
    overlay.classList.remove("is-visible");
    favoritesToggleBtn.setAttribute("aria-expanded", "false");
  }

  /* ---------------------------------------------------------------------
     Color wheel — hue is the angle, saturation is the distance from the
     center; lightness comes from the slider underneath. Dragging updates
     everything live, matching the generator's own hex-copy convention.
     --------------------------------------------------------------------- */

  function drawWheel(lightness) {
    const ctx = wheelCanvas.getContext("2d");
    const size = wheelCanvas.width; // intrinsic pixels, square
    const radius = size / 2;
    const image = ctx.createImageData(size, size);
    const data = image.data;

    for (let y = 0; y < size; y++) {
      const dy = y - radius;
      for (let x = 0; x < size; x++) {
        const dx = x - radius;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const idx = (y * size + x) * 4;

        if (dist <= radius) {
          let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
          angle = (angle + 360) % 360;
          const sat = Math.min(dist / radius, 1) * 100;
          const [r, g, b] = hslToRgb(angle, sat, lightness);
          data[idx] = r;
          data[idx + 1] = g;
          data[idx + 2] = b;
          data[idx + 3] = 255;
        } else {
          data[idx + 3] = 0;
        }
      }
    }

    ctx.putImageData(image, 0, 0);
    wheelDrawn = true;
  }

  function placePointer(hue, sat) {
    const rect = wheelWrap.getBoundingClientRect();
    const radius = rect.width / 2;
    const angleRad = (hue * Math.PI) / 180;
    const dist = (sat / 100) * radius;
    const dx = Math.cos(angleRad) * dist;
    const dy = Math.sin(angleRad) * dist;
    wheelPointer.style.left = `${radius + dx}px`;
    wheelPointer.style.top = `${radius + dy}px`;
  }

  function updateLightnessTrackBackground() {
    const pure = hslToHex(wheelState.hue, wheelState.sat, 50);
    lightnessSlider.style.background = `linear-gradient(to right, #000, ${pure}, #fff)`;
  }

  function updateWheelResult() {
    const hex = hslToHex(wheelState.hue, wheelState.sat, wheelState.light);
    const [r, g, b] = hslToRgb(wheelState.hue, wheelState.sat, wheelState.light);

    wheelPreview.style.backgroundColor = hex;
    wheelHexText.textContent = hex.toUpperCase();
    wheelRgbText.textContent = `rgb(${r}, ${g}, ${b})`;

    if (state.section === "wheel") {
      document.documentElement.style.setProperty("--accent-live", hex);
    }
  }

  function setColorFromPointerEvent(evt) {
    const rect = wheelWrap.getBoundingClientRect();
    const radius = rect.width / 2;
    const point = evt.touches ? evt.touches[0] : evt;
    let dx = point.clientX - (rect.left + radius);
    let dy = point.clientY - (rect.top + radius);
    let dist = Math.sqrt(dx * dx + dy * dy);

    if (dist > radius) {
      const scale = radius / dist;
      dx *= scale;
      dy *= scale;
      dist = radius;
    }

    let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    angle = (angle + 360) % 360;

    wheelState.hue = angle;
    wheelState.sat = (dist / radius) * 100;

    wheelPointer.style.left = `${radius + dx}px`;
    wheelPointer.style.top = `${radius + dy}px`;

    updateLightnessTrackBackground();
    updateWheelResult();
  }

  let isDraggingWheel = false;

  function startWheelDrag(e) {
    isDraggingWheel = true;
    wheelWrap.classList.add("is-dragging");
    setColorFromPointerEvent(e);
    e.preventDefault();
  }

  function moveWheelDrag(e) {
    if (!isDraggingWheel) return;
    setColorFromPointerEvent(e);
    e.preventDefault();
  }

  function endWheelDrag() {
    isDraggingWheel = false;
    wheelWrap.classList.remove("is-dragging");
  }

  function initWheelIfNeeded() {
    if (wheelDrawn) return;
    drawWheel(wheelState.light);
    placePointer(wheelState.hue, wheelState.sat);
    updateLightnessTrackBackground();
    updateWheelResult();
  }

  /* ---------------------------------------------------------------------
     Section switcher — "Palitra" (generator) vs "Rang g'ildiragi" (wheel)
     --------------------------------------------------------------------- */

  function setActiveSection(section) {
    state.section = section;
    const isGenerator = section === "generator";

    paletteRow.hidden = !isGenerator;
    wheelSection.hidden = isGenerator;

    sectionOnlyEls.forEach((el) => {
      el.hidden = el.dataset.sectionOnly !== section;
    });

    tabButtons.forEach((btn) => {
      const active = btn.dataset.section === section;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
    });

    if (isGenerator) {
      updateLiveAccent();
    } else {
      initWheelIfNeeded();
      updateWheelResult();
    }
  }

  /* ---------------------------------------------------------------------
     Toast
     --------------------------------------------------------------------- */

  let toastTimer = null;

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 1700);
  }

  /* ---------------------------------------------------------------------
     Events
     --------------------------------------------------------------------- */

  generateBtn.addEventListener("click", generatePalette);
  saveFavoriteBtn.addEventListener("click", addCurrentToFavorites);
  favoritesToggleBtn.addEventListener("click", () => {
    const isOpen = favoritesPanel.classList.contains("is-open");
    if (isOpen) closeFavorites();
    else openFavorites();
  });
  closeFavoritesBtn.addEventListener("click", closeFavorites);
  overlay.addEventListener("click", closeFavorites);

  tabButtons.forEach((btn) => {
    btn.addEventListener("click", () => setActiveSection(btn.dataset.section));
  });

  wheelCanvas.addEventListener("mousedown", startWheelDrag);
  window.addEventListener("mousemove", moveWheelDrag);
  window.addEventListener("mouseup", endWheelDrag);
  wheelCanvas.addEventListener("touchstart", startWheelDrag, { passive: false });
  window.addEventListener("touchmove", moveWheelDrag, { passive: false });
  window.addEventListener("touchend", endWheelDrag);

  wheelHexBtn.addEventListener("click", () => copyHex(wheelHexText.textContent));

  lightnessSlider.addEventListener("input", () => {
    wheelState.light = Number(lightnessSlider.value);
    drawWheel(wheelState.light);
    updateWheelResult();
  });

  document.addEventListener("keydown", (e) => {
    if (e.code !== "Space" || state.section !== "generator") return;
    const tag = document.activeElement ? document.activeElement.tagName : "";
    if (tag === "SELECT" || tag === "INPUT" || tag === "TEXTAREA") return;
    e.preventDefault();
    generatePalette();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && favoritesPanel.classList.contains("is-open")) {
      closeFavorites();
    }
  });

  /* ---------------------------------------------------------------------
     Init
     --------------------------------------------------------------------- */

  loadFavorites();
  updateFavCount();
  renderFavorites();
  generatePalette();
  setActiveSection("generator");
})();
