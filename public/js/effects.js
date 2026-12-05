/**
 * Pookie Pad — Effects
 * Confetti, floating hearts, sparkles, sounds (WebAudio)
 */

const Effects = (() => {
  // --- WebAudio context ---
  let audioCtx = null;
  function getAudioCtx() {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
    return audioCtx;
  }

  // --- Sound generators ---
  const sounds = {
    pop: () => playTone({ freq: 800, type: "sine", duration: 0.1, volume: 0.3, attack: 0.01, decay: 0.08 }),
    poke: () => playTone({ freq: 400, type: "triangle", duration: 0.15, volume: 0.25, attack: 0.01, decay: 0.1 }),
    heart: () => playTone({ freq: 600, type: "sine", duration: 0.2, volume: 0.2, attack: 0.05, decay: 0.15 }),
    send: () => playTone({ freq: 523, type: "sine", duration: 0.08, volume: 0.15, attack: 0.005, decay: 0.05 }),
    receive: () => playTone({ freq: 659, type: "sine", duration: 0.1, volume: 0.15, attack: 0.01, decay: 0.08 }),
    confetti: () => playTone({ freq: 880, type: "triangle", duration: 0.3, volume: 0.2, attack: 0.01, decay: 0.2 }),
    doodle: () => playTone({ freq: 440, type: "sine", duration: 0.05, volume: 0.1, attack: 0.001, decay: 0.04 }),
    error: () => playTone({ freq: 200, type: "sawtooth", duration: 0.2, volume: 0.2, attack: 0.01, decay: 0.15 }),
  };

  function playTone({ freq, type = "sine", duration = 0.1, volume = 0.2, attack = 0.01, decay = 0.1 }) {
    if (!Settings.get("sounds")) return;
    try {
      const ctx = getAudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(volume, ctx.currentTime + attack);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + attack + decay);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + attack + decay + 0.05);
    } catch (e) {
      // Fail silently
    }
  }

  // --- Confetti ---
  function confetti(options = {}) {
    const {
      count = 60,
      colors = ["#FF5C9A", "#FF8FB8", "#C9B6FF", "#B8F2E6", "#FFF3B0", "#BDE3FF", "#FFD3B6"],
      origin = { x: 0.5, y: 0.3 },
      spread = 60,
      gravity = 0.8,
      drift = 0,
    } = options;

    const container = document.getElementById("shake-container") || document.body;
    const pieces = [];

    for (let i = 0; i < count; i++) {
      const el = document.createElement("div");
      el.className = "confetti-piece";
      const size = 8 + Math.random() * 6;
      const color = colors[Math.floor(Math.random() * colors.length)];
      const shape = Math.random() > 0.5 ? "square" : "circle";
      const rotation = Math.random() * 360;
      const rotationSpeed = (Math.random() - 0.5) * 720;

      el.style.cssText = `
        position: fixed;
        left: ${origin.x * 100}%;
        top: ${origin.y * 100}%;
        width: ${size}px;
        height: ${size}px;
        background: ${color};
        border-radius: ${shape === "circle" ? "50%" : "0"};
        transform: rotate(${rotation}deg);
        pointer-events: none;
        z-index: 9999;
        will-change: transform, opacity;
      `;

      const angle = (Math.random() - 0.5) * spread * (Math.PI / 180);
      const velocity = 8 + Math.random() * 12;
      const vx = Math.cos(angle) * velocity + drift;
      const vy = -Math.sin(angle) * velocity;

      container.appendChild(el);
      pieces.push({ el, x: origin.x * window.innerWidth, y: origin.y * window.innerHeight, vx, vy, rotation, rotationSpeed, life: 0, maxLife: 2 + Math.random() * 1.5 });
    }

    let frame = 0;
    function animate() {
      frame++;
      let alive = 0;
      for (const p of pieces) {
        if (p.life >= p.maxLife) continue;
        alive++;
        p.vy += gravity * 0.15;
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.rotationSpeed * 0.016;
        p.life += 0.016;
        const opacity = 1 - p.life / p.maxLife;
        p.el.style.transform = `translate(${p.x}px, ${p.y}px) rotate(${p.rotation}deg)`;
        p.el.style.opacity = opacity;
      }
      if (alive > 0) {
        requestAnimationFrame(animate);
      } else {
        pieces.forEach(p => p.el.remove());
      }
    }
    requestAnimationFrame(animate);
    sounds.confetti();
  }

  // --- Floating heart burst ---
  function heartBurst(options = {}) {
    const { x, y, count = 8, colors = ["#FF5C9A", "#FF8FB8", "#C9B6FF"] } = options;
    const container = document.getElementById("shake-container") || document.body;

    for (let i = 0; i < count; i++) {
      const el = document.createElement("div");
      el.className = "floating-heart";
      const size = 20 + Math.random() * 20;
      const color = colors[Math.floor(Math.random() * colors.length)];
      const angle = (Math.random() - 0.5) * Math.PI * 0.6 - Math.PI / 2; // upward bias
      const velocity = 60 + Math.random() * 80;

      el.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" style="transform: rotate(${Math.random() * 30 - 15}deg)"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" fill="${color}"/></svg>`;
      el.style.cssText = `
        position: fixed;
        left: ${x}px;
        top: ${y}px;
        pointer-events: none;
        z-index: 9999;
        will-change: transform, opacity;
      `;
      container.appendChild(el);

      const vx = Math.cos(angle) * velocity;
      const vy = Math.sin(angle) * velocity;
      let life = 0;
      const maxLife = 1.2 + Math.random() * 0.8;

      function animateHeart() {
        life += 0.016;
        if (life >= maxLife) {
          el.remove();
          return;
        }
        const progress = life / maxLife;
        const curX = x + vx * progress;
        const curY = y + vy * progress - 100 * progress * progress; // arc upward
        const scale = 1 - progress * 0.3;
        const opacity = 1 - progress;
        el.style.transform = `translate(${curX}px, ${curY}px) scale(${scale})`;
        el.style.opacity = opacity;
        requestAnimationFrame(animateHeart);
      }
      requestAnimationFrame(animateHeart);
    }
    sounds.heart();
  }

  // --- Poke screen shake ---
  function pokeShake() {
    const container = document.getElementById("shake-container");
    if (!container) return;
    if (!Settings.get("pokeShake")) return;
    container.classList.add("shaking");
    sounds.poke();
    setTimeout(() => container.classList.remove("shaking"), 400);
  }

  // --- Floating "Thinking of you" heart ---
  function thinkingOfYou() {
    const container = document.getElementById("shake-container") || document.body;
    const el = document.createElement("div");
    el.className = "thinking-heart";
    el.innerHTML = `<svg viewBox="0 0 24 24" width="48" height="48"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" fill="#FF5C9A"/></svg><span style="position:absolute;bottom:-20px;left:50%;transform:translateX(-50%);font-size:0.7rem;white-space:nowrap;color:#5A3A4A;font-weight:600;">Thinking of you 💗</span>`;
    el.style.cssText = `
      position: fixed;
      left: 50%;
      top: 20%;
      transform: translateX(-50%) scale(0);
      pointer-events: none;
      z-index: 9999;
      animation: thinkingHeartIn 2.5s ease-out forwards;
    `;
    container.appendChild(el);
    setTimeout(() => el.remove(), 2500);
    sounds.heart();
  }

  // --- Cursor sparkle trail ---
  let cursorTrailEnabled = true;
  let lastCursorTime = 0;
  const cursorParticles = [];

  function initCursorTrail() {
    const trail = document.getElementById("cursor-trail");
    if (!trail) return;

    document.addEventListener("mousemove", e => {
      if (!cursorTrailEnabled) return;
      if (!Settings.get("cursorTrail")) return;
      if (Settings.get("reducedMotion")) return;
      const now = performance.now();
      if (now - lastCursorTime < 30) return;
      lastCursorTime = now;

      const particle = document.createElement("div");
      particle.className = "cursor-particle";
      const size = 4 + Math.random() * 6;
      const colors = ["#FF5C9A", "#FF8FB8", "#C9B6FF", "#B8F2E6", "#FFF3B0"];
      const color = colors[Math.floor(Math.random() * colors.length)];
      particle.style.cssText = `
        left: ${e.clientX}px;
        top: ${e.clientY}px;
        width: ${size}px;
        height: ${size}px;
        background: ${color};
        border-radius: 50%;
        opacity: 0.6;
      `;
      trail.appendChild(particle);
      setTimeout(() => particle.remove(), 800);
    });
  }

  function setCursorTrail(enabled) {
    cursorTrailEnabled = enabled;
    document.body.classList.toggle("cursor-trail-enabled", enabled);
  }

  // --- Toast notifications ---
  function toast(message, options = {}) {
    const { type = "info", duration = 3000, icon } = options;
    const container = document.getElementById("toast-container");
    if (!container) return;

    const el = document.createElement("div");
    el.className = `toast toast-${type}`;
    const icons = { info: "ℹ️", success: "✅", warning: "⚠️", error: "❌", cute: "✨" };
    el.innerHTML = `
      <span class="toast-icon">${icon || icons[type]}</span>
      <span class="toast-message">${escapeHtml(message)}</span>
      <button class="toast-close" aria-label="Dismiss">✕</button>
    `;
    el.querySelector(".toast-close").addEventListener("click", () => dismiss(el));
    container.appendChild(el);

    if (duration > 0) {
      setTimeout(() => dismiss(el), duration);
    }
    return el;
  }

  function dismiss(el) {
    el.classList.add("leaving");
    el.addEventListener("animationend", () => el.remove());
  }

  // --- Easter egg triggers ---
  function triggerEasterEgg(command) {
    switch (command) {
      case "hug": hugAnimation(); break;
      case "confetti": confetti({ count: 100 }); break;
      case "shrug": toast("¯\\_(ツ)_/¯", { type: "cute", icon: "🤷" }); break;
      case "tableflip": toast("(╯°□°)╯︵ ┻━┻", { type: "cute", icon: "😤" }); break;
      case "unflip": toast("┬─┬ノ(ಠ_ಠノ)", { type: "cute", icon: "😌" }); break;
      case "poke": pokeShake(); break;
      case "heart": thinkingOfYou(); break;
    }
  }

  function hugAnimation() {
    const container = document.getElementById("shake-container") || document.body;
    const el = document.createElement("div");
    el.className = "hug-animation";
    el.innerHTML = `
      <div class="hug-arms">
        <svg viewBox="0 0 100 60" width="120" height="72"><path d="M10 30 Q30 10 50 30 Q70 10 90 30" stroke="#FF5C9A" stroke-width="6" fill="none" stroke-linecap="round"/></svg>
      </div>
      <div class="hug-text">🤗 Virtual Hug! 🤗</div>
    `;
    el.style.cssText = `
      position: fixed;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      pointer-events: none;
      z-index: 9999;
      background: rgba(255,240,246,0.9);
      backdrop-filter: blur(4px);
      animation: hugIn 2s ease-out forwards;
    `;
    container.appendChild(el);
    setTimeout(() => el.remove(), 2000);
    sounds.heart();
  }

  // --- Reconnecting toast ---
  function showReconnecting() {
    return toast("Reconnecting… 🥺", { type: "warning", icon: "📡", duration: 0 });
  }

  function hideReconnecting(toastEl) {
    if (toastEl) dismiss(toastEl);
  }

  // --- Helpers ---
  function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }

  // Inject keyframe animations for dynamic effects
  const style = document.createElement("style");
  style.textContent = `
    @keyframes thinkingHeartIn {
      0% { transform: translateX(-50%) scale(0); opacity: 0; }
      15% { transform: translateX(-50%) scale(1.1); opacity: 1; }
      30% { transform: translateX(-50%) scale(1); }
      80% { transform: translateX(-50%) translateY(-30px) scale(1); opacity: 1; }
      100% { transform: translateX(-50%) translateY(-60px) scale(0.8); opacity: 0; }
    }
    @keyframes hugIn {
      0% { opacity: 0; transform: scale(0.8); }
      20% { opacity: 1; transform: scale(1.05); }
      80% { opacity: 1; transform: scale(1); }
      100% { opacity: 0; transform: scale(1.1); }
    }
  `;
  document.head.appendChild(style);

  // Init cursor trail on load
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initCursorTrail);
  } else {
    initCursorTrail();
  }

  // Listen for settings changes
  Settings.subscribe(s => {
    setCursorTrail(s.cursorTrail);
  });

  // --- Public API ---
  return {
    confetti,
    heartBurst,
    pokeShake,
    thinkingOfYou,
    toast,
    triggerEasterEgg,
    showReconnecting,
    hideReconnecting,
    sounds,
  };
})();