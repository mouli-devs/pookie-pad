/**
 * Pookie Pad — Stickers
 * Built-in cute SVG stickers + picker UI
 */

const Stickers = (() => {
  // --- Sticker definitions (inline SVG) ---
  const STICKERS = [
    { id: "heart", name: "Heart", emoji: "❤️", svg: `<svg viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" fill="#FF5C9A"/></svg>` },
    { id: "sparkles", name: "Sparkles", emoji: "✨", svg: `<svg viewBox="0 0 24 24"><path d="M12 2l1 4h4l-3 3 1 4-4-2-4 2 1-4-3-3h4z" fill="#FFD700"/><path d="M18 18l1 2h2l-1.5-1.5 1-2-2-1 1-2-2 1-1 2h2z" fill="#FFD700" opacity="0.7"/><path d="M6 6l.5 1.5h1.5l-.8.8.5 1.5-1-.5-1 .5.5-1.5h-1.5l.8-.8z" fill="#FFD700" opacity="0.5"/></svg>` },
    { id: "star", name: "Star", emoji: "⭐", svg: `<svg viewBox="0 0 24 24"><path d="M12 2l1.5 5h5l-4 3 1.5 5-4.5-3-4.5 3 1.5-5H4l5-5z" fill="#FFD700"/></svg>` },
    { id: "cloud", name: "Cloud", emoji: "☁️", svg: `<svg viewBox="0 0 24 24"><path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z" fill="#BDE3FF" stroke="#6B8CFF" stroke-width="1.5"/></svg>` },
    { id: "bunny", name: "Bunny", emoji: "🐰", svg: `<svg viewBox="0 0 24 24"><circle cx="12" cy="16" r="6" fill="#FFE4F0"/><ellipse cx="12" cy="12" rx="5" ry="4" fill="#FFE4F0"/><ellipse cx="8" cy="6" rx="2" ry="5" fill="#FFE4F0"/><ellipse cx="8" cy="6" rx="1" ry="3" fill="#FFB8D0"/><ellipse cx="16" cy="6" rx="2" ry="5" fill="#FFE4F0"/><ellipse cx="16" cy="6" rx="1" ry="3" fill="#FFB8D0"/><circle cx="10" cy="11" r="1.5" fill="#5A3A4A"/><circle cx="14" cy="11" r="1.5" fill="#5A3A4A"/><ellipse cx="12" cy="14" rx="2" ry="1" fill="#FF8FB8"/></svg>` },
    { id: "cat", name: "Cat", emoji: "🐱", svg: `<svg viewBox="0 0 24 24"><circle cx="12" cy="16" r="6" fill="#E8E2FF"/><circle cx="12" cy="12" r="5" fill="#E8E2FF"/><triangle points="8,6 10,2 12,6" fill="#E8E2FF"/><triangle points="14,6 16,2 18,6" fill="#E8E2FF"/><circle cx="10" cy="11" r="1.5" fill="#5A3A4A"/><circle cx="14" cy="11" r="1.5" fill="#5A3A4A"/><path d="M10 14 Q12 16 14 14" stroke="#FF8FB8" stroke-width="1.5" fill="none"/></svg>` },
    { id: "bear", name: "Bear", emoji: "🐻", svg: `<svg viewBox="0 0 24 24"><circle cx="12" cy="16" r="6" fill="#D4A574"/><circle cx="12" cy="12" r="5" fill="#D4A574"/><circle cx="8" cy="8" r="2.5" fill="#D4A574"/><circle cx="8" cy="8" r="1.2" fill="#F5D0A9"/><circle cx="16" cy="8" r="2.5" fill="#D4A574"/><circle cx="16" cy="8" r="1.2" fill="#F5D0A9"/><circle cx="10" cy="11" r="1.5" fill="#5A3A4A"/><circle cx="14" cy="11" r="1.5" fill="#5A3A4A"/><ellipse cx="12" cy="14" rx="2" ry="1.5" fill="#F5D0A9"/><circle cx="11" cy="13.5" r="0.5" fill="#5A3A4A"/><circle cx="13" cy="13.5" r="0.5" fill="#5A3A4A"/></svg>` },
    { id: "strawberry", name: "Strawberry", emoji: "🍓", svg: `<svg viewBox="0 0 24 24"><path d="M12 20.5C7 20.5 3 16.5 3 11.5S7 2.5 12 2.5s9 4 9 9-4 9-9 9z" fill="#FF5C9A"/><path d="M9 7h6M10 10h4M11 13h2" stroke="white" stroke-width="1.5" stroke-linecap="round" opacity="0.6"/><path d="M12 4v-2M12 20v2M4 12H2M20 12h2" stroke="#FF8FB8" stroke-width="2" stroke-linecap="round"/></svg>` },
    { id: "cherry", name: "Cherry", emoji: "🍒", svg: `<svg viewBox="0 0 24 24"><circle cx="8" cy="16" r="5" fill="#FF5C9A"/><circle cx="16" cy="14" r="5" fill="#FF5C9A"/><path d="M8 11 Q10 6 16 7" stroke="#8B5A3A" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M16 9 Q18 4 10 5" stroke="#8B5A3A" stroke-width="3" fill="none" stroke-linecap="round"/></svg>` },
    { id: "frog", name: "Frog", emoji: "🐸", svg: `<svg viewBox="0 0 24 24"><circle cx="12" cy="15" r="7" fill="#A8E6CF"/><circle cx="9" cy="10" r="2.5" fill="#A8E6CF"/><circle cx="9" cy="10" r="1" fill="#5A3A4A"/><circle cx="15" cy="10" r="2.5" fill="#A8E6CF"/><circle cx="15" cy="10" r="1" fill="#5A3A4A"/><path d="M9 15 Q12 18 15 15" stroke="#5A3A4A" stroke-width="2" fill="none" stroke-linecap="round"/></svg>` },
    { id: "butterfly", name: "Butterfly", emoji: "🦋", svg: `<svg viewBox="0 0 24 24"><path d="M4 12 Q8 8 12 12 Q8 16 4 12" fill="#C9B6FF" stroke="#B8A8FF" stroke-width="1.5"/><path d="M20 12 Q16 8 12 12 Q16 16 20 12" fill="#C9B6FF" stroke="#B8A8FF" stroke-width="1.5"/><ellipse cx="12" cy="12" rx="1.5" ry="5" fill="#5A3A4A"/><circle cx="11" cy="10" r="1" fill="#5A3A4A"/><circle cx="13" cy="10" r="1" fill="#5A3A4A"/></svg>` },
    { id: "boba", name: "Boba", emoji: "🧋", svg: `<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="16" rx="2" fill="#F5F0FF" stroke="#C9B6FF" stroke-width="1.5"/><circle cx="12" cy="10" r="2" fill="#5A3A4A"/><circle cx="10" cy="14" r="2" fill="#5A3A4A"/><circle cx="14" cy="14" r="2" fill="#5A3A4A"/><circle cx="12" cy="18" r="2" fill="#5A3A4A"/><path d="M12 4v2M10 22v2M6 10H4M20 10h2" stroke="#C9B6FF" stroke-width="1.5" stroke-linecap="round"/></svg>` },
    { id: "flower", name: "Flower", emoji: "🌸", svg: `<svg viewBox="0 0 24 24"><circle cx="12" cy="6" r="4" fill="#FFB8D0"/><circle cx="12" cy="18" r="4" fill="#FFB8D0"/><circle cx="6" cy="12" r="4" fill="#FFB8D0"/><circle cx="18" cy="12" r="4" fill="#FFB8D0"/><circle cx="12" cy="12" r="3" fill="#FF5C9A"/></svg>` },
    { id: "omg", name: "OMG", emoji: "😱", svg: `<svg viewBox="0 0 24 24"><text x="50%" y="55%" dominant-baseline="middle" text-anchor="middle" font-size="20" font-family="Fredoka" font-weight="700" fill="#FF5C9A">OMG</text></svg>` },
    { id: "lol", name: "LOL", emoji: "😂", svg: `<svg viewBox="0 0 24 24"><text x="50%" y="55%" dominant-baseline="middle" text-anchor="middle" font-size="20" font-family="Fredoka" font-weight="700" fill="#FF9F6B">LOL</text></svg>` },
    { id: "missu", name: "Miss U", emoji: "🥺", svg: `<svg viewBox="0 0 24 24"><text x="50%" y="55%" dominant-baseline="middle" text-anchor="middle" font-size="16" font-family="Fredoka" font-weight="700" fill="#C9B6FF">miss u</text></svg>` },
    { id: "hug", name: "Hug", emoji: "🤗", svg: `<svg viewBox="0 0 24 24"><path d="M4 12 Q8 6 12 12 Q8 18 4 12" stroke="#FF5C9A" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M20 12 Q16 6 12 12 Q16 18 20 12" stroke="#FF5C9A" stroke-width="4" fill="none" stroke-linecap="round"/></svg>` },
    { id: "kiss", name: "Kiss", emoji: "💋", svg: `<svg viewBox="0 0 24 24"><path d="M5 12 Q9 8 12 12 Q9 16 5 12" fill="#FF5C9A"/><path d="M19 12 Q15 8 12 12 Q15 16 19 12" fill="#FF5C9A"/></svg>` },
    { id: "sleep", name: "Sleepy", emoji: "😴", svg: `<svg viewBox="0 0 24 24"><path d="M18 6c0 2-2 4-4 4H6c-2 0-4-2-4-4V4c0-2 2-4 4-4h8c2 0 4 2 4 4v2z" fill="#E8E2FF" stroke="#C9B6FF" stroke-width="1.5"/><path d="M8 8h8M10 12h4" stroke="#5A3A4A" stroke-width="2" stroke-linecap="round"/></svg>` },
    { id: "party", name: "Party", emoji: "🎉", svg: `<svg viewBox="0 0 24 24"><path d="M4 14l4-4 4 4" stroke="#FF5C9A" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M20 14l-4-4-4 4" stroke="#6BCB77" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="14" r="3" fill="#FFF3B0"/><path d="M12 11v6M9 14h6" stroke="#FF5C9A" stroke-width="2" stroke-linecap="round"/></svg>` },
  ];

  // --- State ---
  let currentSticker = null;

  // --- Init ---
  function init() {
    renderStickerGrid();
    setupStickerTray();
  }

  function renderStickerGrid() {
    const grid = document.getElementById("sticker-grid");
    if (!grid) return;
    grid.innerHTML = STICKERS.map(s => `
      <button class="sticker-item" role="option" data-sticker="${s.id}" aria-label="${s.name}" title="${s.name}">
        ${s.svg}
      </button>
    `).join("");
    grid.querySelectorAll(".sticker-item").forEach(btn => {
      btn.addEventListener("click", () => selectSticker(btn.dataset.sticker));
    });
  }

  function setupStickerTray() {
    const btn = document.getElementById("btn-sticker");
    const tray = document.getElementById("sticker-tray");
    if (!btn || !tray) return;

    btn.addEventListener("click", () => toggleTray(tray, btn));
    document.addEventListener("click", e => {
      if (!tray.classList.contains("hidden") && !tray.contains(e.target) && e.target !== btn) {
        hideTray(tray, btn);
      }
    });
  }

  function toggleTray(tray, btn) {
    if (tray.classList.contains("hidden")) {
      showTray(tray, btn);
    } else {
      hideTray(tray, btn);
    }
  }

  function showTray(tray, btn) {
    tray.classList.remove("hidden");
    btn.setAttribute("aria-expanded", "true");
    // Position above composer
    const composer = document.querySelector(".chat-composer");
    if (composer) {
      tray.style.bottom = `${composer.offsetHeight + 8}px`;
    }
  }

  function hideTray(tray, btn) {
    tray.classList.add("hidden");
    btn.setAttribute("aria-expanded", "false");
  }

  function selectSticker(id) {
    const sticker = STICKERS.find(s => s.id === id);
    if (!sticker) return;
    currentSticker = sticker;
    hideTray(document.getElementById("sticker-tray"), document.getElementById("btn-sticker"));
    // Dispatch event for app to handle sending
    window.dispatchEvent(new CustomEvent("sticker-selected", { detail: sticker }));
  }

  function getSticker(id) {
    return STICKERS.find(s => s.id === id);
  }

  function renderStickerBubble(stickerId) {
    const sticker = getSticker(stickerId);
    if (!sticker) return "";
    return `<div class="sticker-bubble" data-sticker="${stickerId}">${sticker.svg}</div>`;
  }

  // --- Public API ---
  return {
    init,
    STICKERS,
    getSticker,
    renderStickerBubble,
    selectSticker,
    getCurrent: () => currentSticker,
  };
})();

// Auto-init
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => Stickers.init());
} else {
  Stickers.init();
}