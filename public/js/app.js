/**
 * Pookie Pad — Main App Entry Point
 * Initialization, routing, global event handlers
 */

// --- Global constants ---
const APP_NAME = "Pookie Pad";
const AVATARS = ["🐰", "🐱", "🐻", "🍓", "🌸", "🍒", "🐸", "🦋", "🐨", "🐯", "🦁", "🐮", "🐷", "🐵", "🐧", "🦊", "🐹", "🐿️", "🦔", "🦦", "🦥", "🦨", "🦘", "🦡"];
const COLORS = [
  "#FF5C9A", "#FF8FB8", "#C9B6FF", "#B8A8FF", "#6BCB77", "#8FD892",
  "#B8F2E6", "#7AE8D8", "#FFF3B0", "#FFE87A", "#FFD3B6", "#FFB88A",
  "#BDE3FF", "#7AC8FF", "#FFEFE0", "#FFFFFF", "#5A3A4A", "#000000",
];

// --- State ---
let currentScreen = "enter";
let currentUser = null;
let roomCode = "";

// --- DOM Elements ---
const screens = {
  enter: document.getElementById("screen-enter"),
  chat: document.getElementById("screen-chat"),
};

const enterForm = document.getElementById("enter-form");
const nicknameInput = document.getElementById("nickname");
const roomCodeInput = document.getElementById("room-code");
const colorSwatches = document.getElementById("color-swatches");
const avatarPicker = document.getElementById("avatar-picker");
const customColorInput = document.getElementById("custom-color");
const rememberCheckbox = document.getElementById("remember-me");
const btnEnter = document.getElementById("btn-enter");
const sitePasswordGate = document.getElementById("site-password-gate");
const sitePasswordForm = document.getElementById("site-password-form");
const sitePasswordInput = document.getElementById("site-password-input");
const toggleRoomCode = document.getElementById("toggle-room-code");
const mascot = document.getElementById("mascot");
const mascotFace = document.getElementById("mascot-face");
const mascotEyeL = document.getElementById("mascot-eye-l");
const mascotEyeR = document.getElementById("mascot-eye-r");
const mascotLidL = document.getElementById("mascot-lid-l");
const mascotLidR = document.getElementById("mascot-lid-r");
const mascotMouth = document.getElementById("mascot-mouth");

// --- Init ---
async function init() {
  // Load saved preferences
  loadSavedPreferences();

  // Render color swatches
  renderColorSwatches();

  // Render avatar picker
  renderAvatarPicker();

  // Setup enter form
  setupEnterForm();

  // Setup site password gate
  setupSitePasswordGate();

  // Setup mascot animation
  setupMascot();

  // Setup global event listeners
  setupGlobalListeners();

  // Initialize modules
  // Settings already auto-inits
  // Stickers already auto-inits
  // Doodle send modal already auto-inits
  // Effects already auto-inits

  // Initialize socket client (will connect automatically)
  SocketClient.init();

  // Listen for socket events
  window.addEventListener("sticker-selected", e => {
    Doodle.setSelectedSticker(e.detail.id);
  });

  window.addEventListener("doodle-send", e => {
    SocketClient.sendDoodle(e.detail.dataUrl);
  });

  // Check URL for room code
  checkUrlForRoomCode();

  console.log(`🎀 ${APP_NAME} initialized`);
}

function loadSavedPreferences() {
  const saved = Settings.get("nickname");
  if (saved) {
    nicknameInput.value = saved;
    currentUser = {
      nickname: saved,
      color: Settings.get("color") || COLORS[0],
      avatar: Settings.get("avatar") || AVATARS[0],
      rememberMe: Settings.get("rememberMe") || false,
    };
    rememberCheckbox.checked = currentUser.rememberMe;
    // Pre-select color
    selectColor(currentUser.color);
    // Pre-select avatar
    selectAvatar(currentUser.avatar);
  }
}

function renderColorSwatches() {
  colorSwatches.innerHTML = COLORS.map((color, i) => `
    <label class="color-swatch-label" data-color="${color}" title="${color}">
      <input type="radio" name="bubbleColor" value="${color}" ${i === 0 ? "checked" : ""}>
      <span class="color-swatch" style="background: ${color}"></span>
    </label>
  `).join("");

  colorSwatches.querySelectorAll('input[name="bubbleColor"]').forEach(input => {
    input.addEventListener("change", () => selectColor(input.value));
  });

  customColorInput.addEventListener("input", e => {
    selectColor(e.target.value);
    // Also update the radio selection
    colorSwatches.querySelectorAll('input[name="bubbleColor"]').forEach(r => r.checked = false);
  });
}

function renderAvatarPicker() {
  avatarPicker.innerHTML = AVATARS.map((avatar, i) => `
    <label class="avatar-option" data-avatar="${avatar}" title="${avatar}">
      <input type="radio" name="avatar" value="${avatar}" ${i === 0 ? "checked" : ""}>
      <span class="avatar-emoji">${avatar}</span>
    </label>
  `).join("");

  avatarPicker.querySelectorAll('input[name="avatar"]').forEach(input => {
    input.addEventListener("change", () => selectAvatar(input.value));
  });
}

function selectColor(color) {
  currentUser = currentUser || { nickname: "", color: COLORS[0], avatar: AVATARS[0] };
  currentUser.color = color;
  customColorInput.value = color;
  colorSwatches.querySelectorAll('input[name="bubbleColor"]').forEach(r => {
    r.checked = r.value === color;
  });
  colorSwatches.querySelectorAll(".color-swatch-label").forEach(l => {
    l.classList.toggle("active", l.dataset.color === color);
  });
}

function selectAvatar(avatar) {
  currentUser = currentUser || { nickname: "", color: COLORS[0], avatar: AVATARS[0] };
  currentUser.avatar = avatar;
  avatarPicker.querySelectorAll('input[name="avatar"]').forEach(r => {
    r.checked = r.value === avatar;
  });
  avatarPicker.querySelectorAll(".avatar-option").forEach(l => {
    l.classList.toggle("active", l.dataset.avatar === avatar);
  });
}

function setupEnterForm() {
  // Toggle room code visibility
  toggleRoomCode.addEventListener("click", () => {
    const isPassword = roomCodeInput.type === "password";
    roomCodeInput.type = isPassword ? "text" : "password";
    toggleRoomCode.setAttribute("aria-pressed", isPassword);
  });

  // Form submit
  enterForm.addEventListener("submit", async e => {
    e.preventDefault();
    await handleEnter();
  });

  // Auto-focus nickname
  nicknameInput.focus();
}

function setupSitePasswordGate() {
  if (!process.env.SITE_PASSWORD) {
    // Check if server has site password by trying to join without it
    // We'll handle this server-side
    return;
  }

  sitePasswordGate.classList.remove("hidden");
  sitePasswordForm.addEventListener("submit", e => {
    e.preventDefault();
    const password = sitePasswordInput.value;
    if (password) {
      sitePasswordGate.classList.add("hidden");
      sitePasswordInput.value = "";
      // Store for join
      currentUser = currentUser || {};
      currentUser.sitePassword = password;
    }
  });
}

function setupMascot() {
  // Blink animation
  let blinkInterval = setInterval(() => {
    if (document.hidden) return;
    mascotLidL.style.transform = "translateY(10px)";
    mascotLidR.style.transform = "translateY(10px)";
    mascotMouth.setAttribute("d", "M50 80 Q60 75 70 80");
    setTimeout(() => {
      mascotLidL.style.transform = "translateY(0)";
      mascotLidR.style.transform = "translateY(0)";
      mascotMouth.setAttribute("d", "M50 80 Q60 88 70 80");
    }, 150);
  }, 3000 + Math.random() * 4000);

  // Follow cursor with eyes
  document.addEventListener("mousemove", e => {
    if (document.hidden) return;
    const rect = mascot.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const angle = Math.atan2(dy, dx);
    const dist = Math.min(Math.sqrt(dx * dx + dy * dy) / 100, 1);
    const offsetX = Math.cos(angle) * dist * 3;
    const offsetY = Math.sin(angle) * dist * 3;

    mascotEyeL.style.transform = `translate(${offsetX}px, ${offsetY}px)`;
    mascotEyeR.style.transform = `translate(${offsetX}px, ${offsetY}px)`;
  });

  // Bounce animation
  const bounceEl = document.querySelector(".mascot-bounce");
  let bounceDir = 1;
  setInterval(() => {
    if (document.hidden) return;
    bounceDir *= -1;
    mascot.style.transform = `translateY(${bounceDir * 4}px)`;
  }, 2000);
}

function setupGlobalListeners() {
  // Keyboard shortcuts
  document.addEventListener("keydown", e => {
    // Escape closes modals/pickers
    if (e.key === "Escape") {
      closeAllModals();
      hideAllPickers();
      ChatUI.clearReply?.();
    }
    // "/" focuses composer when not in input
    if (e.key === "/" && document.activeElement.tagName !== "TEXTAREA" && document.activeElement.tagName !== "INPUT") {
      e.preventDefault();
      const msgInput = document.getElementById("msg-input");
      if (msgInput && !document.getElementById("screen-chat").classList.contains("hidden")) {
        msgInput.focus();
      }
    }
    // Up arrow to edit last message
    if (e.key === "ArrowUp" && document.activeElement === document.getElementById("msg-input")) {
      const input = document.getElementById("msg-input");
      if (input.value === "" && input.selectionStart === 0) {
        e.preventDefault();
        editLastMessage();
      }
    }
  });

  // Click outside to close dropdowns
  document.addEventListener("click", e => {
    if (!e.target.closest(".dropdown") && !e.target.closest("#btn-menu")) {
      document.getElementById("header-menu")?.classList.add("hidden");
      document.getElementById("btn-menu")?.setAttribute("aria-expanded", "false");
    }
    if (!e.target.closest(".picker") && !e.target.closest("#btn-emoji")) {
      document.getElementById("emoji-picker")?.classList.add("hidden");
      document.getElementById("btn-emoji")?.setAttribute("aria-expanded", "false");
    }
    if (!e.target.closest(".picker") && !e.target.closest("#btn-sticker")) {
      document.getElementById("sticker-tray")?.classList.add("hidden");
      document.getElementById("btn-sticker")?.setAttribute("aria-expanded", "false");
    }
    if (!e.target.closest(".picker") && !e.target.closest("#btn-mood")) {
      document.getElementById("mood-picker")?.classList.add("hidden");
    }
  });

  // Visibility change
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      // Pause animations
      document.body.classList.add("page-hidden");
    } else {
      document.body.classList.remove("page-hidden");
    }
  });

  // Window resize
  window.addEventListener("resize", () => {
    // Update picker positions
    updatePickerPositions();
  });
}

function closeAllModals() {
  document.querySelectorAll(".modal:not(.hidden)").forEach(modal => {
    modal.classList.add("hidden");
  });
  document.body.style.overflow = "";
}

function hideAllPickers() {
  document.querySelectorAll(".picker:not(.hidden)").forEach(picker => {
    picker.classList.add("hidden");
  });
}

function updatePickerPositions() {
  const composer = document.querySelector(".chat-composer");
  if (!composer) return;
  document.querySelectorAll(".picker:not(.hidden)").forEach(picker => {
    picker.style.bottom = `${composer.offsetHeight + 8}px`;
  });
}

async function handleEnter() {
  const nickname = nicknameInput.value.trim();
  const code = roomCodeInput.value.trim();
  const color = currentUser?.color || COLORS[0];
  const avatar = currentUser?.avatar || AVATARS[0];
  const remember = rememberCheckbox.checked;

  if (!nickname) {
    Effects.toast("Please enter a nickname 🌸", { type: "warning" });
    nicknameInput.focus();
    return;
  }
  if (!code || code.length < 6) {
    Effects.toast("Room code must be at least 6 characters 🔑", { type: "warning" });
    roomCodeInput.focus();
    return;
  }

  // Save preferences if remember checked
  if (remember) {
    Settings.set("nickname", nickname);
    Settings.set("color", color);
    Settings.set("avatar", avatar);
    Settings.set("rememberMe", true);
  } else {
    // Clear saved but keep in memory for session
    Settings.set("nickname", "");
    Settings.set("rememberMe", false);
  }

  // Show loading
  btnEnter.disabled = true;
  btnEnter.querySelector(".btn-text").classList.add("hidden");
  btnEnter.querySelector(".btn-loader").classList.remove("hidden");

  try {
    // Join room via socket
    currentUser = { nickname, color, avatar, sitePassword: currentUser?.sitePassword };
    roomCode = code;
    SocketClient.joinRoom(code, currentUser);
    // Screen switch handled by onJoined event
  } catch (err) {
    console.error("Enter error:", err);
    Effects.toast("Failed to join. Try again? 😢", { type: "error" });
    btnEnter.disabled = false;
    btnEnter.querySelector(".btn-text").classList.remove("hidden");
    btnEnter.querySelector(".btn-loader").classList.add("hidden");
  }
}

function checkUrlForRoomCode() {
  const params = new URLSearchParams(window.location.search);
  const urlCode = params.get("room");
  if (urlCode) {
    roomCodeInput.value = urlCode;
    if (currentUser?.nickname) {
      // Auto-submit if we have nickname
      setTimeout(() => enterForm.dispatchEvent(new Event("submit")), 500);
    }
  }
}

// --- Screen management ---
function showScreen(screenName) {
  Object.values(screens).forEach(s => s?.classList.add("hidden"));
  screens[screenName]?.classList.remove("hidden");
  currentScreen = screenName;
}

// --- Edit last message ---
function editLastMessage() {
  // Find last own message
  const messages = document.querySelectorAll(".message.own");
  const lastMsg = messages[messages.length - 1];
  if (!lastMsg) return;

  const msgId = lastMsg.dataset.id;
  const msgData = messageData.get(msgId);
  if (!msgData || msgData.type !== "text") return;

  // Populate composer
  const input = document.getElementById("msg-input");
  input.value = msgData.content;
  input.style.height = "auto";
  input.style.height = Math.min(input.scrollHeight, 140) + "px";
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
  ChatUI.updateSendButton?.();

  // Delete the original
  SocketClient.getSocket()?.emit("delete-message", { messageId: msgId });
  ChatUI.removeMessage(msgId);
}

// --- Data for message editing ---
const messageData = ChatUI.messageData || new Map();

// --- Mood picker ---
function setupMoodPicker() {
  const moods = [
    { emoji: "😴", label: "sleepy" },
    { emoji: "🥰", label: "happy" },
    { emoji: "😭", label: "sad" },
    { emoji: "🔥", label: "hyped" },
    { emoji: "🍜", label: "hungry" },
  ];

  const chips = document.getElementById("mood-chips");
  if (!chips) return;
  chips.innerHTML = moods.map(m => `
    <label class="mood-chip" data-mood="${m.label}">
      <input type="radio" name="mood" value="${m.label}">
      <span>${m.emoji}</span>
      <span>${m.label}</span>
    </label>
  `).join("");

  chips.querySelectorAll('input[name="mood"]').forEach(input => {
    input.addEventListener("change", () => {
      const mood = input.value;
      const moodEmoji = moods.find(m => m.label === mood)?.emoji || "";
      SocketClient.getSocket()?.emit("mood", { mood: moodEmoji });
      document.getElementById("mood-picker")?.classList.add("hidden");
    });
  });
}

// --- Service Worker registration ---
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(err => {
      console.log("SW registration failed:", err);
    });
  });
}

// --- Start app ---
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}

// --- Export for debugging ---
window.PookiePad = {
  SocketClient,
  ChatUI,
  Doodle,
  Stickers,
  Effects,
  Settings,
};