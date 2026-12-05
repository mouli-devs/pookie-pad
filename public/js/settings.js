/**
 * Pookie Pad — Settings Manager
 * Handles theme, wallpaper, preferences, localStorage
 */

const Settings = (() => {
  const STORAGE_KEY = "pookie-pad-settings";
  const DEFAULTS = {
    theme: "strawberry",
    wallpaper: "none",
    cursorTrail: true,
    reducedMotion: false,
    sounds: true,
    pokeShake: true,
    nickname: "",
    color: "#FF8FB8",
    avatar: "🐰",
    rememberMe: false,
  };

  let state = { ...DEFAULTS };
  let listeners = new Set();

  // --- Theme definitions for UI ---
  const THEMES = [
    { id: "strawberry", name: "Strawberry Milk", emoji: "🍓" },
    { id: "matcha", name: "Matcha Latte", emoji: "🍵" },
    { id: "blueberry", name: "Blueberry Cloud", emoji: "🫐" },
    { id: "lavender", name: "Lavender Dream", emoji: "💜" },
    { id: "peach", name: "Peach Soda", emoji: "🍑" },
    { id: "midnight", name: "Midnight Candy", emoji: "🌙" },
  ];

  const WALLPAPERS = [
    { id: "none", name: "Plain", emoji: "⚪" },
    { id: "dots", name: "Dotted", emoji: "⚫" },
    { id: "lines", name: "Lined", emoji: "📝" },
    { id: "grid", name: "Grid", emoji: "📐" },
    { id: "hearts", name: "Hearts", emoji: "💖" },
    { id: "stars", name: "Stars", emoji: "✨" },
    { id: "clouds", name: "Clouds", emoji: "☁️" },
    { id: "gradient", name: "Gradient", emoji: "🌈" },
  ];

  // --- Init ---
  function init() {
    load();
    applyTheme(state.theme);
    applyWallpaper(state.wallpaper);
    applyReducedMotion(state.reducedMotion);
    document.documentElement.style.setProperty("--user-color", state.color);
    document.documentElement.style.setProperty("--user-color-light", lightenColor(state.color, 0.2));
    document.documentElement.style.setProperty("--user-color-border", darkenColor(state.color, 0.15));
    setupThemeOptions();
    setupWallpaperOptions();
    setupSettingsTabs();
    setupToggles();
  }

  function load() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        state = { ...DEFAULTS, ...parsed };
      }
    } catch (e) {
      console.warn("[Settings] Failed to load:", e);
    }
    // Sync reduced motion from system preference if not explicitly set
    if (!localStorage.getItem(STORAGE_KEY + ".reducedMotionExplicit")) {
      state.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn("[Settings] Failed to save:", e);
    }
  }

  function notify() {
    listeners.forEach(fn => fn(state));
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function get(key) {
    return state[key];
  }

  function set(key, value) {
    if (state[key] !== value) {
      state[key] = value;
      save();
      notify();
      return true;
    }
    return false;
  }

  // --- Theme ---
  function applyTheme(themeId) {
    document.documentElement.dataset.theme = themeId;
    document.documentElement.classList.add("theme-switching");
    requestAnimationFrame(() => document.documentElement.classList.remove("theme-switching"));
    // Update theme-color meta
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      const isDark = themeId === "midnight";
      meta.content = isDark ? "#1A1625" : "#FFF0F6";
      meta.media = isDark ? "(prefers-color-scheme: dark)" : "(prefers-color-scheme: light)";
    }
  }

  function setupThemeOptions() {
    const container = document.getElementById("theme-options");
    if (!container) return;
    container.innerHTML = THEMES.map(t => `
      <label class="theme-option" data-theme="${t.id}">
        <input type="radio" name="theme" value="${t.id}" ${state.theme === t.id ? "checked" : ""}>
        <span class="theme-label" aria-hidden="true">${t.emoji}</span>
        <span class="theme-name">${t.name}</span>
      </label>
    `).join("");
    container.querySelectorAll('input[name="theme"]').forEach(input => {
      input.addEventListener("change", () => {
        set("theme", input.value);
        applyTheme(input.value);
      });
    });
  }

  // --- Wallpaper ---
  function applyWallpaper(wallpaperId) {
    const main = document.getElementById("chat-main");
    if (main) {
      main.dataset.wallpaper = wallpaperId;
    }
  }

  function setupWallpaperOptions() {
    const container = document.getElementById("wallpaper-options");
    if (!container) return;
    container.innerHTML = WALLPAPERS.map(w => `
      <label class="wallpaper-option" data-wallpaper="${w.id}">
        <input type="radio" name="wallpaper" value="${w.id}" ${state.wallpaper === w.id ? "checked" : ""}>
        <span class="wallpaper-label" aria-hidden="true">${w.emoji}</span>
        <span class="wallpaper-name">${w.name}</span>
      </label>
    `).join("");
    container.querySelectorAll('input[name="wallpaper"]').forEach(input => {
      input.addEventListener("change", () => {
        set("wallpaper", input.value);
        applyWallpaper(input.value);
      });
    });
  }

  // --- Settings tabs ---
  function setupSettingsTabs() {
    const tabs = document.querySelectorAll(".settings-tabs button[role='tab']");
    const panels = document.querySelectorAll(".settings-panel");
    tabs.forEach(tab => {
      tab.addEventListener("click", () => {
        const target = tab.dataset.tab;
        tabs.forEach(t => t.setAttribute("aria-selected", t === tab));
        panels.forEach(p => p.classList.toggle("hidden", p.dataset.tab !== target));
      });
    });
  }

  // --- Toggles ---
  function setupToggles() {
    const toggles = [
      { id: "setting-cursor-trail", key: "cursorTrail", onChange: v => document.body.classList.toggle("cursor-trail-enabled", v) },
      { id: "setting-reduced-motion", key: "reducedMotion", onChange: v => applyReducedMotion(v) },
      { id: "setting-sounds", key: "sounds" },
      { id: "setting-poke-shake", key: "pokeShake" },
    ];
    toggles.forEach(({ id, key, onChange }) => {
      const el = document.getElementById(id);
      if (el) {
        el.checked = state[key];
        el.addEventListener("change", () => {
          const val = el.checked;
          set(key, val);
          if (onChange) onChange(val);
          if (key === "reducedMotion") {
            localStorage.setItem(STORAGE_KEY + ".reducedMotionExplicit", "true");
          }
        });
      }
    });
  }

  function applyReducedMotion(enabled) {
    document.documentElement.style.setProperty("--transition-fast", enabled ? "0ms" : "");
    document.documentElement.style.setProperty("--transition-base", enabled ? "0ms" : "");
    document.documentElement.style.setProperty("--transition-slow", enabled ? "0ms" : "");
  }

  // --- Clear local data ---
  function setupClearData() {
    const btn = document.getElementById("clear-local-data");
    if (btn) {
      btn.addEventListener("click", () => {
        if (confirm("Clear all your local data? This can't be undone.")) {
          localStorage.removeItem(STORAGE_KEY);
          localStorage.removeItem(STORAGE_KEY + ".reducedMotionExplicit");
          Object.assign(state, DEFAULTS);
          save();
          applyTheme(state.theme);
          applyWallpaper(state.wallpaper);
          applyReducedMotion(state.reducedMotion);
          setupThemeOptions();
          setupWallpaperOptions();
          setupToggles();
          window.dispatchEvent(new CustomEvent("settings-cleared"));
        }
      });
    }
  }

  // --- Color helpers ---
  function lightenColor(hex, amount) {
    const num = parseInt(hex.replace("#", ""), 16);
    const r = Math.min(255, Math.round((num >> 16) + (255 - (num >> 16)) * amount));
    const g = Math.min(255, Math.round(((num >> 8) & 0xFF) + (255 - ((num >> 8) & 0xFF)) * amount));
    const b = Math.min(255, Math.round((num & 0xFF) + (255 - (num & 0xFF)) * amount));
    return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
  }

  function darkenColor(hex, amount) {
    const num = parseInt(hex.replace("#", ""), 16);
    const r = Math.max(0, Math.round((num >> 16) * (1 - amount)));
    const g = Math.max(0, Math.round(((num >> 8) & 0xFF) * (1 - amount)));
    const b = Math.max(0, Math.round((num & 0xFF) * (1 - amount)));
    return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
  }

  // --- Public API ---
  return {
    init,
    get,
    set,
    subscribe,
    THEMES,
    WALLPAPERS,
    state: () => ({ ...state }),
  };
})();

// Auto-init when DOM ready
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => Settings.init());
} else {
  Settings.init();
}