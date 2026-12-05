/**
 * Pookie Pad — Doodle Canvas
 * Send-a-doodle modal + Live shared doodle wall
 * Pointer Events, smoothing, devicePixelRatio, tools, stickers
 */

const Doodle = (() => {
  // --- State ---
  let sendCanvas = null, sendCtx = null;
  let liveCanvas = null, liveCtx = null;
  let currentTool = "pen";
  let currentColor = "#FF5C9A";
  let currentSize = 3;
  let currentBg = "white";
  let isDrawing = false;
  let lastPoint = null;
  let strokePoints = [];
  let strokes = []; // For send doodle
  let liveStrokes = new Map(); // strokeId -> stroke data
  let undoStack = [], redoStack = [];
  let liveUndoStack = [], liveRedoStack = [];
  let selectedSticker = null;
  let dragSticker = null;
  let dragOffset = { x: 0, y: 0 };
  let userColor = "#FF8FB8";
  let userId = null;

  // --- Tool definitions ---
  const TOOLS = [
    { id: "pen", name: "Pen", icon: `<svg viewBox="0 0 24 24"><path d="M12 19l7-7 3 3-7 7-3 3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><path d="M2 2l7.586 7.586"/><circle cx="11" cy="11" r="2"/></svg>` },
    { id: "marker", name: "Marker", icon: `<svg viewBox="0 0 24 24"><path d="M12 19l7-7 3 3-7 7-3 3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><path d="M2 2l7.586 7.586"/><rect x="6" y="6" width="8" height="8" rx="1"/></svg>` },
    { id: "glitter", name: "Glitter", icon: `<svg viewBox="0 0 24 24"><path d="M12 2l1 4h4l-3 3 1 4-4-2-4 2 1-4-3-3h4z"/><path d="M18 18l1 2h2l-1.5-1.5 1-2-2-1 1-2-2 1-1 2h2z"/><path d="M6 6l.5 1.5h1.5l-.8.8.5 1.5-1-.5-1 .5.5-1.5h-1.5l.8-.8z"/></svg>` },
    { id: "rainbow", name: "Rainbow", icon: `<svg viewBox="0 0 24 24"><path d="M12 2v20"/><path d="M8 6h8"/><path d="M6 10h12"/><path d="M4 14h16"/><path d="M2 18h20"/></svg>` },
    { id: "heart", name: "Heart", icon: `<svg viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>` },
    { id: "eraser", name: "Eraser", icon: `<svg viewBox="0 0 24 24"><path d="M20 20H7L19 8V4a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/></svg>` },
    { id: "sticker", name: "Sticker", icon: `<svg viewBox="0 0 24 24"><path d="M21 11V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5"/><polyline points="17 5 22 5 22 10"/><circle cx="12" cy="12" r="3"/></svg>` },
  ];

  const COLORS = [
    "#FF5C9A", "#FF8FB8", "#C9B6FF", "#B8A8FF", "#6BCB77", "#8FD892",
    "#B8F2E6", "#7AE8D8", "#FFF3B0", "#FFE87A", "#FFD3B6", "#FFB88A",
    "#BDE3FF", "#7AC8FF", "#FFEFE0", "#FFFFFF", "#5A3A4A", "#000000",
  ];

  const BACKGROUNDS = [
    { id: "white", name: "White", css: "white" },
    { id: "dots", name: "Dots", css: "radial-gradient(circle, var(--border-soft) 1.5px, transparent 1.5px) 0 0 / 20px 20px" },
    { id: "lines", name: "Lines", css: "repeating-linear-gradient(0deg, transparent, transparent 19px, var(--border-soft) 20px)" },
    { id: "grid", name: "Grid", css: "linear-gradient(var(--border-soft) 1px, transparent 1px), linear-gradient(90deg, var(--border-soft) 1px, transparent 1px) 0 0 / 20px 20px" },
    { id: "gradient", name: "Gradient", css: "linear-gradient(135deg, var(--accent-soft), var(--secondary-soft), var(--mint-soft), var(--peach-soft)) 0 0 / 400% 400%" },
  ];

  // --- Helpers ---
  function getCanvasContext(canvas) {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    canvas.style.width = rect.width + "px";
    canvas.style.height = rect.height + "px";
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    return ctx;
  }

  function resizeCanvas(canvas) {
    const ctx = getCanvasContext(canvas);
    // Redraw existing strokes
    if (canvas === sendCanvas) {
      redrawSendStrokes();
    } else if (canvas === liveCanvas) {
      redrawLiveStrokes();
    }
    return ctx;
  }

  function getPoint(e) {
    const rect = e.target.getBoundingClientRect();
    return {
      x: (e.clientX || e.touches?.[0]?.clientX || 0) - rect.left,
      y: (e.clientY || e.touches?.[0]?.clientY || 0) - rect.top,
      pressure: e.pressure || 1,
    };
  }

  function addPoint(point) {
    strokePoints.push(point);
  }

  function smoothPoints(points, tension = 0.5) {
    if (points.length < 3) return points;
    const smoothed = [points[0]];
    for (let i = 1; i < points.length - 1; i++) {
      const p0 = points[i - 1];
      const p1 = points[i];
      const p2 = points[i + 1];
      const cp1x = p1.x - (p2.x - p0.x) * tension / 2;
      const cp1y = p1.y - (p2.y - p0.y) * tension / 2;
      const cp2x = p1.x + (p2.x - p0.x) * tension / 2;
      const cp2y = p1.y + (p2.y - p0.y) * tension / 2;
      smoothed.push({ x: cp1x, y: cp1y, pressure: p1.pressure });
      smoothed.push({ x: p1.x, y: p1.y, pressure: p1.pressure });
      smoothed.push({ x: cp2x, y: cp2y, pressure: p1.pressure });
    }
    smoothed.push(points[points.length - 1]);
    return smoothed;
  }

  function drawStroke(ctx, points, tool, color, size, isEraser = false) {
    if (points.length < 2) return;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = size;

    if (tool === "eraser" || isEraser) {
      ctx.globalCompositeOperation = "destination-out";
      ctx.strokeStyle = "rgba(0,0,0,1)";
    } else if (tool === "glitter") {
      drawGlitter(ctx, points, color, size);
      ctx.restore();
      return;
    } else if (tool === "rainbow") {
      drawRainbow(ctx, points, size);
      ctx.restore();
      return;
    } else if (tool === "heart") {
      drawHearts(ctx, points, color, size);
      ctx.restore();
      return;
    } else if (tool === "marker") {
      ctx.globalAlpha = 0.4;
      ctx.strokeStyle = color;
    } else {
      ctx.strokeStyle = color;
    }

    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawGlitter(ctx, points, color, size) {
    const sparkles = ["✨", "⭐", "✦", "✧"];
    for (let i = 0; i < points.length; i += 3) {
      const p = points[i];
      const count = 2 + Math.floor(Math.random() * 3);
      for (let j = 0; j < count; j++) {
        const angle = Math.random() * Math.PI * 2;
        const dist = size * (0.5 + Math.random() * 1.5);
        const sx = p.x + Math.cos(angle) * dist;
        const sy = p.y + Math.sin(angle) * dist;
        const s = size * (0.3 + Math.random() * 0.5);
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(Math.random() * Math.PI * 2);
        ctx.font = `${s}px serif`;
        ctx.fillStyle = color;
        ctx.fillText(sparkles[Math.floor(Math.random() * sparkles.length)], 0, 0);
        ctx.restore();
      }
    }
  }

  function drawRainbow(ctx, points, size) {
    const colors = ["#FF5C9A", "#FF9F6B", "#FFF3B0", "#6BCB77", "#7AC8FF", "#C9B6FF"];
    const segmentLength = points.length / colors.length;
    for (let c = 0; c < colors.length; c++) {
      const start = Math.floor(c * segmentLength);
      const end = Math.min(Math.floor((c + 1) * segmentLength) + 1, points.length);
      if (end - start < 2) continue;
      ctx.save();
      ctx.strokeStyle = colors[c];
      ctx.lineWidth = size;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(points[start].x, points[start].y);
      for (let i = start + 1; i < end; i++) {
        ctx.lineTo(points[i].x, points[i].y);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawHearts(ctx, points, color, size) {
    for (let i = 0; i < points.length; i += 4) {
      const p = points[i];
      const s = size * 0.8;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(s / 24, s / 24);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(12, 20.84);
      ctx.bezierCurveTo(12, 15.5, 6.5, 11, 0.5, 11);
      ctx.bezierCurveTo(-5.5, 11, -11, 15.5, -11, 20.84);
      ctx.bezierCurveTo(-11, 26, -5.5, 31, 0.5, 31);
      ctx.bezierCurveTo(6.5, 31, 12, 26, 12, 20.84);
      ctx.fill();
      ctx.restore();
    }
  }

  // --- Send Doodle Modal ---
  function initSendDoodle() {
    sendCanvas = document.getElementById("doodle-canvas");
    if (!sendCanvas) return;
    sendCtx = getCanvasContext(sendCanvas);
    setupSendToolbar();
    setupSendCanvasEvents();
    setupSendModal();
    loadStickerStamps();
  }

  function setupSendToolbar() {
    const toolbar = document.getElementById("doodle-toolbar");
    if (!toolbar) return;

    // Tools
    const toolsGroup = document.createElement("div");
    toolsGroup.className = "tool-group";
    toolsGroup.innerHTML = TOOLS.map(t => `
      <button class="doodle-tool${t.id === currentTool ? " active" : ""}" data-tool="${t.id}" aria-label="${t.name}" title="${t.name}">
        ${t.icon}
        <span class="tool-label">${t.name}</span>
      </button>
    `).join("");
    toolbar.appendChild(toolsGroup);

    // Colors
    const colorsGroup = document.createElement("div");
    colorsGroup.className = "tool-group";
    colorsGroup.innerHTML = `
      <span class="tool-label">Color</span>
      <div class="toolbar-colors">
        ${COLORS.map(c => `<button class="color-swatch${c === currentColor ? " active" : ""}" data-color="${c}" style="background:${c}" aria-label="Color ${c}"></button>`).join("")}
        <label class="color-swatch custom" aria-label="Custom color"><input type="color" value="${currentColor}"></label>
      </div>
    `;
    toolbar.appendChild(colorsGroup);

    // Size
    const sizeGroup = document.createElement("div");
    sizeGroup.className = "tool-group";
    sizeGroup.innerHTML = `
      <span class="tool-label">Size</span>
      <div class="brush-size-wrap">
        <input type="range" class="brush-size-slider" min="1" max="30" value="${currentSize}" aria-label="Brush size">
        <span class="size-value">${currentSize}</span>
      </div>
    `;
    toolbar.appendChild(sizeGroup);

    // Background
    const bgGroup = document.createElement("div");
    bgGroup.className = "tool-group";
    bgGroup.innerHTML = `
      <span class="tool-label">Background</span>
      <div class="toolbar-colors">
        ${BACKGROUNDS.map(b => `<button class="color-swatch${b.id === currentBg ? " active" : ""}" data-bg="${b.id}" style="background:${b.css}" aria-label="${b.name}" title="${b.name}"></button>`).join("")}
      </div>
    `;
    toolbar.appendChild(bgGroup);

    // Actions
    const actionsGroup = document.createElement("div");
    actionsGroup.className = "tool-group";
    actionsGroup.innerHTML = `
      <button class="doodle-tool" data-action="undo" aria-label="Undo" title="Undo"><svg viewBox="0 0 24 24"><path d="M3 10h10a5 5 0 0 1 5 5v2"/><path d="M3 10l6 6-6 6"/></svg><span class="tool-label">Undo</span></button>
      <button class="doodle-tool" data-action="redo" aria-label="Redo" title="Redo"><svg viewBox="0 0 24 24"><path d="M21 10H11a5 5 0 0 1-5-5v-2"/><path d="M21 10l-6 6 6 6"/></svg><span class="tool-label">Redo</span></button>
      <button class="doodle-tool" data-action="clear" aria-label="Clear" title="Clear"><svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg><span class="tool-label">Clear</span></button>
      <button class="doodle-tool" data-action="save" aria-label="Save as PNG" title="Save PNG"><svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg><span class="tool-label">Save</span></button>
    `;
    toolbar.appendChild(actionsGroup);

    // Event listeners
    toolbar.addEventListener("click", e => {
      const toolBtn = e.target.closest("[data-tool]");
      if (toolBtn) {
        selectTool(toolBtn.dataset.tool);
        return;
      }
      const colorBtn = e.target.closest("[data-color]");
      if (colorBtn) {
        selectColor(colorBtn.dataset.color);
        return;
      }
      const customColor = e.target.closest(".color-swatch.custom input");
      if (customColor) {
        selectColor(customColor.value);
        return;
      }
      const bgBtn = e.target.closest("[data-bg]");
      if (bgBtn) {
        selectBackground(bgBtn.dataset.bg);
        return;
      }
      const actionBtn = e.target.closest("[data-action]");
      if (actionBtn) {
        handleAction(actionBtn.dataset.action);
        return;
      }
      const sizeInput = e.target.closest(".brush-size-slider");
      if (sizeInput) {
        currentSize = parseInt(sizeInput.value);
        sizeInput.nextElementSibling.textContent = currentSize;
        return;
      }
    });
  }

  function setupSendCanvasEvents() {
    sendCanvas.addEventListener("pointerdown", onSendPointerDown);
    sendCanvas.addEventListener("pointermove", onSendPointerMove);
    sendCanvas.addEventListener("pointerup", onSendPointerUp);
    sendCanvas.addEventListener("pointerleave", onSendPointerUp);
    sendCanvas.addEventListener("pointercancel", onSendPointerUp);
    window.addEventListener("resize", () => sendCtx = resizeCanvas(sendCanvas));
  }

  function onSendPointerDown(e) {
    if (e.button !== 0 && e.button !== undefined) return;
    isDrawing = true;
    lastPoint = getPoint(e);
    strokePoints = [lastPoint];

    if (currentTool === "sticker" && selectedSticker) {
      placeSticker(lastPoint);
      return;
    }

    sendCanvas.setPointerCapture(e.pointerId);
  }

  function onSendPointerMove(e) {
    if (!isDrawing) return;
    if (currentTool === "sticker") return;

    const point = getPoint(e);
    addPoint(point);
    drawStroke(sendCtx, smoothPoints(strokePoints), currentTool, currentColor, currentSize);
    lastPoint = point;
  }

  function onSendPointerUp(e) {
    if (!isDrawing) return;
    isDrawing = false;
    sendCanvas.releasePointerCapture(e.pointerId);

    if (strokePoints.length >= 2) {
      saveStrokeForUndo();
      strokes.push({
        id: crypto.randomUUID(),
        points: [...strokePoints],
        tool: currentTool,
        color: currentColor,
        size: currentSize,
      });
      redoStack = [];
    }
    strokePoints = [];
  }

  function placeSticker(point) {
    const sticker = Stickers.getSticker(selectedSticker);
    if (!sticker) return;
    const scale = 80; // base size
    const s = document.createElement("div");
    s.className = "canvas-sticker";
    s.style.cssText = `
      left: ${point.x - scale/2}px;
      top: ${point.y - scale/2}px;
      width: ${scale}px;
      height: ${scale}px;
      transform-origin: center center;
    `;
    s.innerHTML = sticker.svg;
    s.querySelector("svg").style.width = "100%";
    s.querySelector("svg").style.height = "100%";
    sendCanvas.parentElement.appendChild(s);

    // Make draggable
    let dragging = false, offsetX = 0, offsetY = 0;
    s.addEventListener("pointerdown", e => {
      dragging = true;
      const rect = s.getBoundingClientRect();
      const canvasRect = sendCanvas.getBoundingClientRect();
      offsetX = e.clientX - rect.left;
      offsetY = e.clientY - rect.top;
      s.style.zIndex = 100;
      s.classList.add("dragging");
      s.setPointerCapture(e.pointerId);
    });
    s.addEventListener("pointermove", e => {
      if (!dragging) return;
      const canvasRect = sendCanvas.getBoundingClientRect();
      const x = e.clientX - canvasRect.left - offsetX;
      const y = e.clientY - canvasRect.top - offsetY;
      s.style.left = `${x}px`;
      s.style.top = `${y}px`;
    });
    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      s.classList.remove("dragging");
      // Flatten onto canvas
      flattenSticker(s);
      s.remove();
    };
    s.addEventListener("pointerup", endDrag);
    s.addEventListener("pointerleave", endDrag);
    s.addEventListener("pointercancel", endDrag);
  }

  function flattenSticker(stickerEl) {
    const rect = stickerEl.getBoundingClientRect();
    const canvasRect = sendCanvas.getBoundingClientRect();
    const x = rect.left - canvasRect.left + rect.width / 2;
    const y = rect.top - canvasRect.top + rect.height / 2;
    const svg = stickerEl.querySelector("svg");
    const img = new Image();
    img.src = "data:image/svg+xml," + encodeURIComponent(svg.outerHTML);
    img.onload = () => {
      sendCtx.save();
      sendCtx.translate(x, y);
      sendCtx.drawImage(img, -rect.width/2, -rect.height/2, rect.width, rect.height);
      sendCtx.restore();
      saveStrokeForUndo();
    };
  }

  function selectTool(toolId) {
    currentTool = toolId;
    document.querySelectorAll("#doodle-toolbar [data-tool]").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.tool === toolId);
    });
    sendCanvas.style.cursor = toolId === "sticker" ? "grab" : "crosshair";
    sendCanvas.parentElement.dataset.tool = toolId;
  }

  function selectColor(color) {
    currentColor = color;
    document.querySelectorAll("#doodle-toolbar [data-color]").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.color === color);
    });
    const customInput = document.querySelector("#doodle-toolbar .color-swatch.custom input");
    if (customInput) customInput.value = color;
  }

  function selectBackground(bgId) {
    currentBg = bgId;
    sendCanvas.parentElement.dataset.bg = bgId;
    document.querySelectorAll("#doodle-toolbar [data-bg]").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.bg === bgId);
    });
  }

  function handleAction(action) {
    switch (action) {
      case "undo": undoSend(); break;
      case "redo": redoSend(); break;
      case "clear": clearSend(); break;
      case "save": saveSendAsPNG(); break;
    }
  }

  function saveStrokeForUndo() {
    const dataUrl = sendCanvas.toDataURL();
    undoStack.push(dataUrl);
    if (undoStack.length > 50) undoStack.shift();
  }

  function undoSend() {
    if (undoStack.length === 0) return;
    redoStack.push(sendCanvas.toDataURL());
    const prev = undoStack.pop();
    const img = new Image();
    img.src = prev;
    img.onload = () => {
      sendCtx.clearRect(0, 0, sendCanvas.width, sendCanvas.height);
      sendCtx.drawImage(img, 0, 0, sendCanvas.width / (window.devicePixelRatio || 1), sendCanvas.height / (window.devicePixelRatio || 1));
    };
  }

  function redoSend() {
    if (redoStack.length === 0) return;
    undoStack.push(sendCanvas.toDataURL());
    const next = redoStack.pop();
    const img = new Image();
    img.src = next;
    img.onload = () => {
      sendCtx.clearRect(0, 0, sendCanvas.width, sendCanvas.height);
      sendCtx.drawImage(img, 0, 0, sendCanvas.width / (window.devicePixelRatio || 1), sendCanvas.height / (window.devicePixelRatio || 1));
    };
  }

  function clearSend() {
    if (!confirm("Clear the canvas?")) return;
    saveStrokeForUndo();
    sendCtx.clearRect(0, 0, sendCanvas.width, sendCanvas.height);
    strokes = [];
    redoStack = [];
    // Remove any sticker elements
    sendCanvas.parentElement.querySelectorAll(".canvas-sticker").forEach(el => el.remove());
  }

  function saveSendAsPNG() {
    const link = document.createElement("a");
    link.download = `pookie-doodle-${Date.now()}.png`;
    link.href = sendCanvas.toDataURL("image/png");
    link.click();
  }

  function setupSendModal() {
    const modal = document.getElementById("doodle-modal");
    const closeBtn = document.getElementById("doodle-modal-close");
    const sendBtn = document.getElementById("doodle-send");
    const clearBtn = document.getElementById("doodle-clear");

    closeBtn?.addEventListener("click", () => closeSendModal());
    clearBtn?.addEventListener("click", clearSend);
    sendBtn?.addEventListener("click", () => {
      const dataUrl = sendCanvas.toDataURL("image/png");
      if (dataUrl.length > 200 * 1024) {
        Effects.toast("Drawing too large! Try a simpler doodle 🎨", { type: "warning" });
        return;
      }
      window.dispatchEvent(new CustomEvent("doodle-send", { detail: { dataUrl } }));
      closeSendModal();
    });

    modal?.addEventListener("click", e => {
      if (e.target === modal) closeSendModal();
    });
  }

  function openSendModal() {
    const modal = document.getElementById("doodle-modal");
    if (!modal) return;
    modal.classList.remove("hidden");
    // Reset canvas
    sendCtx = resizeCanvas(sendCanvas);
    sendCtx.clearRect(0, 0, sendCanvas.width, sendCanvas.height);
    strokes = [];
    undoStack = [];
    redoStack = [];
    // Remove sticker elements
    sendCanvas.parentElement.querySelectorAll(".canvas-sticker").forEach(el => el.remove());
    selectTool("pen");
    selectColor(currentColor);
    selectBackground(currentBg);
    document.body.style.overflow = "hidden";
  }

  function closeSendModal() {
    const modal = document.getElementById("doodle-modal");
    if (!modal) return;
    modal.classList.add("hidden");
    document.body.style.overflow = "";
  }

  function redrawSendStrokes() {
    sendCtx.clearRect(0, 0, sendCanvas.width, sendCanvas.height);
    for (const stroke of strokes) {
      drawStroke(sendCtx, smoothPoints(stroke.points), stroke.tool, stroke.color, stroke.size);
    }
  }

  // --- Live Doodle Wall ---
  function initLiveDoodle(socket) {
    liveCanvas = document.getElementById("live-doodle-canvas");
    if (!liveCanvas) return;
    liveCtx = getCanvasContext(liveCanvas);
    setupLiveToolbar();
    setupLiveCanvasEvents();
    setupLiveModal(socket);
    window.addEventListener("resize", () => liveCtx = resizeCanvas(liveCanvas));
  }

  function setupLiveToolbar() {
    const toolbar = document.getElementById("live-doodle-toolbar");
    if (!toolbar) return;
    // Simplified toolbar for live (no stickers, no save)
    const toolsGroup = document.createElement("div");
    toolsGroup.className = "tool-group";
    toolsGroup.innerHTML = TOOLS.filter(t => t.id !== "sticker" && t.id !== "save").map(t => `
      <button class="doodle-tool${t.id === currentTool ? " active" : ""}" data-tool="${t.id}" aria-label="${t.name}" title="${t.name}">
        ${t.icon}
        <span class="tool-label">${t.name}</span>
      </button>
    `).join("");
    toolbar.appendChild(toolsGroup);

    const colorsGroup = document.createElement("div");
    colorsGroup.className = "tool-group";
    colorsGroup.innerHTML = `
      <span class="tool-label">Color</span>
      <div class="toolbar-colors">
        ${COLORS.map(c => `<button class="color-swatch${c === currentColor ? " active" : ""}" data-color="${c}" style="background:${c}" aria-label="Color ${c}"></button>`).join("")}
        <label class="color-swatch custom"><input type="color" value="${currentColor}"></label>
      </div>
    `;
    toolbar.appendChild(colorsGroup);

    const sizeGroup = document.createElement("div");
    sizeGroup.className = "tool-group";
    sizeGroup.innerHTML = `
      <span class="tool-label">Size</span>
      <div class="brush-size-wrap">
        <input type="range" class="brush-size-slider" min="1" max="30" value="${currentSize}" aria-label="Brush size">
        <span class="size-value">${currentSize}</span>
      </div>
    `;
    toolbar.appendChild(sizeGroup);

    const actionsGroup = document.createElement("div");
    actionsGroup.className = "tool-group";
    actionsGroup.innerHTML = `
      <button class="doodle-tool" data-action="undo" aria-label="Undo" title="Undo"><svg viewBox="0 0 24 24"><path d="M3 10h10a5 5 0 0 1 5 5v2"/><path d="M3 10l6 6-6 6"/></svg><span class="tool-label">Undo</span></button>
      <button class="doodle-tool" data-action="clear" aria-label="Clear All" title="Clear All"><svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg><span class="tool-label">Clear</span></button>
    `;
    toolbar.appendChild(actionsGroup);

    toolbar.addEventListener("click", e => {
      const toolBtn = e.target.closest("[data-tool]");
      if (toolBtn) { selectLiveTool(toolBtn.dataset.tool); return; }
      const colorBtn = e.target.closest("[data-color]");
      if (colorBtn) { selectLiveColor(colorBtn.dataset.color); return; }
      const customColor = e.target.closest(".color-swatch.custom input");
      if (customColor) { selectLiveColor(customColor.value); return; }
      const actionBtn = e.target.closest("[data-action]");
      if (actionBtn) { handleLiveAction(actionBtn.dataset.action); return; }
      const sizeInput = e.target.closest(".brush-size-slider");
      if (sizeInput) { currentSize = parseInt(sizeInput.value); sizeInput.nextElementSibling.textContent = currentSize; return; }
    });
  }

  function setupLiveCanvasEvents() {
    liveCanvas.addEventListener("pointerdown", onLivePointerDown);
    liveCanvas.addEventListener("pointermove", onLivePointerMove);
    liveCanvas.addEventListener("pointerup", onLivePointerUp);
    liveCanvas.addEventListener("pointerleave", onLivePointerUp);
    liveCanvas.addEventListener("pointercancel", onLivePointerUp);
  }

  let lastLiveEmit = 0;
  function onLivePointerDown(e) {
    if (e.button !== 0 && e.button !== undefined) return;
    isDrawing = true;
    lastPoint = getPoint(e);
    strokePoints = [lastPoint];
    liveCanvas.setPointerCapture(e.pointerId);
  }

  function onLivePointerMove(e) {
    if (!isDrawing) return;
    const point = getPoint(e);
    addPoint(point);
    drawStroke(liveCtx, smoothPoints(strokePoints), currentTool, currentColor, currentSize);
    lastPoint = point;

    // Throttle socket emit
    const now = performance.now();
    if (now - lastLiveEmit > 30) {
      lastLiveEmit = now;
      // Emit stroke segment
      window.dispatchEvent(new CustomEvent("live-stroke", {
        detail: {
          points: [strokePoints[strokePoints.length - 2], point].filter(Boolean),
          tool: currentTool,
          color: currentColor,
          size: currentSize,
        }
      }));
    }
  }

  function onLivePointerUp(e) {
    if (!isDrawing) return;
    isDrawing = false;
    liveCanvas.releasePointerCapture(e.pointerId);

    if (strokePoints.length >= 2) {
      const strokeData = {
        id: crypto.randomUUID(),
        points: [...strokePoints],
        tool: currentTool,
        color: currentColor,
        size: currentSize,
      };
      liveUndoStack.push(strokeData);
      liveRedoStack = [];
      window.dispatchEvent(new CustomEvent("live-stroke-end", { detail: strokeData }));
    }
    strokePoints = [];
  }

  function selectLiveTool(toolId) {
    currentTool = toolId;
    document.querySelectorAll("#live-doodle-toolbar [data-tool]").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.tool === toolId);
    });
    liveCanvas.parentElement.dataset.tool = toolId;
  }

  function selectLiveColor(color) {
    currentColor = color;
    document.querySelectorAll("#live-doodle-toolbar [data-color]").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.color === color);
    });
    const customInput = document.querySelector("#live-doodle-toolbar .color-swatch.custom input");
    if (customInput) customInput.value = color;
  }

  function handleLiveAction(action) {
    switch (action) {
      case "undo": undoLive(); break;
      case "clear": clearLive(); break;
    }
  }

  function undoLive() {
    if (liveUndoStack.length === 0) return;
    const stroke = liveUndoStack.pop();
    liveRedoStack.push(stroke);
    window.dispatchEvent(new CustomEvent("live-undo", { detail: { strokeId: stroke.id } }));
    redrawLiveStrokes();
  }

  function clearLive() {
    if (!confirm("Clear the shared canvas for everyone?")) return;
    liveUndoStack = [];
    liveRedoStack = [];
    window.dispatchEvent(new CustomEvent("live-clear"));
    liveCtx.clearRect(0, 0, liveCanvas.width, liveCanvas.height);
  }

  function redrawLiveStrokes() {
    liveCtx.clearRect(0, 0, liveCanvas.width, liveCanvas.height);
    for (const stroke of liveUndoStack) {
      drawStroke(liveCtx, smoothPoints(stroke.points), stroke.tool, stroke.color, stroke.size);
    }
  }

  function setupLiveModal(socket) {
    const modal = document.getElementById("live-doodle-modal");
    const closeBtn = document.getElementById("live-doodle-close");

    closeBtn?.addEventListener("click", () => closeLiveModal());
    modal?.addEventListener("click", e => {
      if (e.target === modal) closeLiveModal();
    });

    // Listen for incoming strokes
    window.addEventListener("live-stroke", e => {
      const { points, tool, color, size } = e.detail;
      drawStroke(liveCtx, smoothPoints(points), tool, color, size);
    });

    window.addEventListener("live-stroke-end", e => {
      liveUndoStack.push(e.detail);
      liveRedoStack = [];
    });

    window.addEventListener("live-undo", e => {
      const { strokeId } = e.detail;
      const idx = liveUndoStack.findIndex(s => s.id === strokeId);
      if (idx !== -1) {
        liveUndoStack.splice(idx, 1);
        redrawLiveStrokes();
      }
    });

    window.addEventListener("live-clear", () => {
      liveUndoStack = [];
      liveRedoStack = [];
      liveCtx.clearRect(0, 0, liveCanvas.width, liveCanvas.height);
    });

    // Remote cursors
    window.addEventListener("live-cursor", e => {
      updateRemoteCursor(e.detail);
    });
  }

  function updateRemoteCursor(data) {
    const layer = document.getElementById("live-cursor-layer");
    if (!layer) return;
    let cursor = layer.querySelector(`[data-user="${data.userId}"]`);
    if (!cursor) {
      cursor = document.createElement("div");
      cursor.className = "remote-cursor";
      cursor.dataset.user = data.userId;
      cursor.style.cssText = `--cursor-color: ${data.color};`;
      cursor.innerHTML = `
        <div class="cursor-dot" style="background: ${data.color}"></div>
        <div class="cursor-label" style="background: ${data.color}">${escapeHtml(data.nickname)}</div>
      `;
      layer.appendChild(cursor);
    }
    cursor.style.transform = `translate(${data.x}px, ${data.y}px)`;
  }

  function openLiveModal() {
    const modal = document.getElementById("live-doodle-modal");
    if (!modal) return;
    modal.classList.remove("hidden");
    liveCtx = resizeCanvas(liveCanvas);
    // Redraw existing strokes
    redrawLiveStrokes();
    document.body.style.overflow = "hidden";
    window.dispatchEvent(new CustomEvent("live-doodle-start"));
  }

  function closeLiveModal() {
    const modal = document.getElementById("live-doodle-modal");
    if (!modal) return;
    modal.classList.add("hidden");
    document.body.style.overflow = "";
    window.dispatchEvent(new CustomEvent("live-doodle-end"));
  }

  // --- Sticker stamps ---
  function loadStickerStamps() {
    // Stickers are available via Stickers.STICKERS
  }

  function setSelectedSticker(stickerId) {
    selectedSticker = stickerId;
    if (stickerId) {
      selectTool("sticker");
    }
  }

  // --- Set user info for live cursors ---
  function setUserInfo(id, color) {
    userId = id;
    userColor = color;
  }

  // --- Receive remote stroke ---
  function receiveStroke(stroke) {
    drawStroke(liveCtx, smoothPoints(stroke.points), stroke.tool, stroke.color, stroke.size);
    liveUndoStack.push(stroke);
  }

  // --- Receive remote undo ---
  function receiveUndo(strokeId) {
    const idx = liveUndoStack.findIndex(s => s.id === strokeId);
    if (idx !== -1) {
      liveUndoStack.splice(idx, 1);
      redrawLiveStrokes();
    }
  }

  // --- Receive remote clear ---
  function receiveClear() {
    liveUndoStack = [];
    liveRedoStack = [];
    liveCtx.clearRect(0, 0, liveCanvas.width, liveCanvas.height);
  }

  // --- Helpers ---
  function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }

  // --- Public API ---
  return {
    initSendDoodle,
    openSendModal,
    closeSendModal,
    initLiveDoodle,
    openLiveModal,
    closeLiveModal,
    setSelectedSticker,
    setUserInfo,
    receiveStroke,
    receiveUndo,
    receiveClear,
    getSendDataUrl: () => sendCanvas?.toDataURL("image/png"),
  };
})();

// Auto-init send doodle
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => Doodle.initSendDoodle());
} else {
  Doodle.initSendDoodle();
}