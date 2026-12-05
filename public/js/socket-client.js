/**
 * Pookie Pad — Socket Client
 * Socket.IO connection, events, reconnection handling
 */

const SocketClient = (() => {
  // --- State ---
  let socket = null;
  let roomCode = null;
  let roomHash = null;
  let currentUser = null;
  let reconnectAttempts = 0;
  let reconnectToast = null;
  let isReconnecting = false;
  let messageQueue = []; // For offline queue
  let heartbeatInterval = null;

  // --- Init ---
  function init(config) {
    // Load Socket.IO from server
    socket = io(window.location.origin, {
      path: "/socket.io",
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 20000,
      autoConnect: true,
    });

    setupSocketEvents();
    setupHeartbeat();

    return socket;
  }

  function setupSocketEvents() {
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("reconnect_attempt", onReconnectAttempt);
    socket.on("reconnect", onReconnect);
    socket.on("reconnect_failed", onReconnectFailed);
    socket.on("connect_error", onConnectError);

    // Server events
    socket.on("joined", onJoined);
    socket.on("user-joined", onUserJoined);
    socket.on("user-left", onUserLeft);
    socket.on("message", onMessage);
    socket.on("message-ack", onMessageAck);
    socket.on("typing", onTyping);
    socket.on("stop-typing", onStopTyping);
    socket.on("seen", onSeen);
    socket.on("react", onReact);
    socket.on("delete-message", onDeleteMessage);
    socket.on("clear-chat", onClearChat);
    socket.on("poke", onPoke);
    socket.on("heart", onHeart);
    socket.on("mood", onMood);
    socket.on("doodle-stroke", onDoodleStroke);
    socket.on("doodle-clear", onDoodleClear);
    socket.on("doodle-undo", onDoodleUndo);
    socket.on("doodle-cursor", onDoodleCursor);
    socket.on("error-msg", onErrorMsg);
  }

  function setupHeartbeat() {
    heartbeatInterval = setInterval(() => {
      if (socket?.connected) {
        socket.emit("ping");
      }
    }, 25000);
  }

  // --- Connection handlers ---
  function onConnect() {
    console.log("[Socket] Connected:", socket.id);
    reconnectAttempts = 0;
    if (isReconnecting) {
      isReconnecting = false;
      Effects.hideReconnecting(reconnectToast);
      reconnectToast = null;
      // Re-join room if we have credentials
      if (roomCode && currentUser) {
        joinRoom(roomCode, currentUser);
      }
    }
    // Flush message queue
    flushMessageQueue();
  }

  function onDisconnect(reason) {
    console.log("[Socket] Disconnected:", reason);
    if (reason === "io server disconnect") {
      // Server initiated, don't auto-reconnect
      socket.connect();
    }
    // Show reconnecting toast after a delay
    setTimeout(() => {
      if (!socket.connected && !isReconnecting) {
        isReconnecting = true;
        reconnectToast = Effects.showReconnecting();
      }
    }, 1000);
  }

  function onReconnectAttempt(attempt) {
    reconnectAttempts = attempt;
    console.log("[Socket] Reconnect attempt:", attempt);
  }

  function onReconnect(attempt) {
    console.log("[Socket] Reconnected after", attempt, "attempts");
  }

  function onReconnectFailed() {
    console.error("[Socket] Reconnection failed");
    Effects.hideReconnecting(reconnectToast);
    Effects.toast("Connection lost. Please refresh the page 😢", { type: "error", duration: 0 });
  }

  function onConnectError(err) {
    console.error("[Socket] Connection error:", err);
  }

  // --- Room events ---
  function joinRoom(code, user) {
    roomCode = code;
    currentUser = user;
    const payload = {
      roomCode: code,
      nickname: user.nickname,
      color: user.color,
      avatar: user.avatar,
      mood: user.mood || "",
      sitePassword: user.sitePassword,
    };
    socket.emit("join", payload);
  }

  function onJoined(data) {
    console.log("[Socket] Joined room:", data.roomHash);
    roomHash = data.roomHash;
    currentUser = data.user;
    // Initialize chat UI
    ChatUI.init(data.user, data.users);
    // Load messages
    data.messages.forEach(msg => ChatUI.addMessage(msg));
    // Load doodle state
    if (data.doodleState?.strokes?.length) {
      Doodle.initLiveDoodle(socket);
      data.doodleState.strokes.forEach(stroke => Doodle.receiveStroke(stroke));
    }
    // Setup event listeners for chat actions
    setupChatEventListeners();
    // Setup doodle event listeners
    setupDoodleEventListeners();
    // Scroll to bottom
    ChatUI.scrollToBottom();
  }

  function onUserJoined(data) {
    ChatUI.addUser(data.user);
    Effects.toast(`${data.user.nickname} joined! 🎉`, { type: "success", icon: "🎉" });
    Effects.confetti({ count: 30, origin: { x: 0.5, y: 0.1 } });
    ChatUI.renderUserList();
  }

  function onUserLeft(data) {
    ChatUI.removeUser(data.userId);
    const user = data.nickname ? { nickname: data.nickname } : null;
    if (user) {
      Effects.toast(`${user.nickname} left 👋`, { type: "info", icon: "👋" });
    }
    ChatUI.renderUserList();
  }

  // --- Message events ---
  function onMessage(msg) {
    ChatUI.addMessage(msg);
  }

  function onMessageAck(data) {
    // Message acknowledged by server
    console.log("[Socket] Message ack:", data.id);
  }

  function onTyping(data) {
    if (data.userId !== currentUser.id) {
      ChatUI.showTyping(data.userId, data.nickname);
    }
  }

  function onStopTyping(data) {
    ChatUI.hideTyping(data.userId);
  }

  function onSeen(data) {
    ChatUI.updateMessage({
      id: data.messageId,
      seenBy: [...new Set([...(messageData.get(data.messageId)?.seenBy || []), data.userId])],
    });
    // Update seen indicator
    const msg = messageData.get(data.messageId);
    if (msg) {
      msg.seenBy = [...new Set([...(msg.seenBy || []), data.userId])];
      ChatUI.updateMessage(msg);
    }
  }

  function onReact(data) {
    if (data.action === "add") {
      ChatUI.addReaction(data.messageId, data.emoji, data.userId);
    } else {
      ChatUI.removeReaction(data.messageId, data.emoji, data.userId);
    }
  }

  function onDeleteMessage(data) {
    ChatUI.removeMessage(data.messageId);
  }

  function onClearChat(data) {
    ChatUI.clearAllMessages();
    Effects.toast(`${data.clearedBy} cleared the chat 🧹`, { type: "warning", icon: "🧹" });
  }

  // --- Interaction events ---
  function onPoke(data) {
    if (data.fromId !== currentUser.id) {
      Effects.pokeShake();
      Effects.toast(`${data.from} poked you! 👉`, { type: "cute", icon: "👉", duration: 3000 });
    }
  }

  function onHeart(data) {
    if (data.fromId !== currentUser.id) {
      Effects.thinkingOfYou();
    }
  }

  function onMood(data) {
    ChatUI.updateUserMood(data.userId, data.mood);
  }

  // --- Doodle events ---
  function onDoodleStroke(stroke) {
    Doodle.receiveStroke(stroke);
  }

  function onDoodleClear(data) {
    Doodle.receiveClear();
  }

  function onDoodleUndo(data) {
    Doodle.receiveUndo(data.strokeId);
  }

  function onDoodleCursor(data) {
    if (data.userId !== currentUser.id) {
      window.dispatchEvent(new CustomEvent("live-cursor", { detail: data }));
    }
  }

  function onErrorMsg(data) {
    // Handle site password error - show the gate
    if (data.message?.includes("site password") || data.message?.includes("🔐")) {
      showSitePasswordGate();
    } else {
      Effects.toast(data.message, { type: "error" });
    }
  }

  function showSitePasswordGate() {
    const gate = document.getElementById("site-password-gate");
    const form = document.getElementById("site-password-form");
    const input = document.getElementById("site-password-input");
    if (gate && form && input) {
      gate.classList.remove("hidden");
      form.onsubmit = (e) => {
        e.preventDefault();
        const password = input.value;
        if (password) {
          gate.classList.add("hidden");
          input.value = "";
          // Retry join with the password
          if (roomCode && currentUser) {
            currentUser.sitePassword = password;
            joinRoom(roomCode, currentUser);
          }
        }
      };
    }
  }

  // --- Chat event listeners ---
  function setupChatEventListeners() {
    // Send message
    window.addEventListener("send-message", e => {
      sendMessage(e.detail);
    });

    // React to message
    window.addEventListener("react-message", e => {
      socket.emit("react", e.detail);
    });

    // Delete message
    window.addEventListener("delete-message", e => {
      socket.emit("delete-message", e.detail);
    });

    // Clear chat
    window.addEventListener("clear-chat", () => {
      socket.emit("clear-chat");
    });

    // Typing
    const msgInput = document.getElementById("msg-input");
    let typingTimeout;
    msgInput?.addEventListener("input", () => {
      socket.emit("typing");
      clearTimeout(typingTimeout);
      typingTimeout = setTimeout(() => socket.emit("stop-typing"), 2000);
    });
    msgInput?.addEventListener("blur", () => {
      socket.emit("stop-typing");
    });

    // Seen
    window.addEventListener("mark-seen", e => {
      socket.emit("seen", e.detail);
    });

    // Poke
    window.addEventListener("send-poke", () => {
      socket.emit("poke");
    });

    // Heart
    window.addEventListener("send-heart", () => {
      socket.emit("heart");
    });

    // Mood
    window.addEventListener("send-mood", e => {
      socket.emit("mood", e.detail);
    });

    // Slash commands
    window.addEventListener("slash-command", e => {
      handleSlashCommand(e.detail.command);
    });

    // Sticker selected
    window.addEventListener("sticker-selected", e => {
      sendSticker(e.detail.id);
    });

    // Doodle send
    window.addEventListener("doodle-send", e => {
      sendDoodle(e.detail.dataUrl);
    });

    // Live doodle events
    window.addEventListener("live-stroke", e => {
      socket.emit("doodle-stroke", { stroke: e.detail });
    });
    window.addEventListener("live-stroke-end", e => {
      // Stroke already broadcasted in segments
    });
    window.addEventListener("live-undo", e => {
      socket.emit("doodle-undo", e.detail);
    });
    window.addEventListener("live-clear", () => {
      socket.emit("doodle-clear");
    });
    window.addEventListener("live-doodle-start", () => {
      socket.emit("doodle-live-start");
    });
    window.addEventListener("live-doodle-end", () => {
      // Could emit end event if needed
    });
    window.addEventListener("live-cursor", e => {
      socket.emit("doodle-cursor", e.detail);
    });
  }

  function setupDoodleEventListeners() {
    // Open send doodle modal
    document.getElementById("btn-doodle")?.addEventListener("click", () => {
      Doodle.openSendModal();
    });

    // Open live doodle modal
    document.getElementById("btn-doodle")?.addEventListener("dblclick", () => {
      Doodle.openLiveModal();
    });

    // Image upload
    document.getElementById("btn-image")?.addEventListener("click", () => {
      document.getElementById("image-input")?.click();
    });
    document.getElementById("image-input")?.addEventListener("change", handleImageUpload);

    // Emoji picker
    document.getElementById("btn-emoji")?.addEventListener("click", toggleEmojiPicker);

    // Sticker tray
    document.getElementById("btn-sticker")?.addEventListener("click", () => {
      // Handled in stickers.js
    });

    // Settings
    document.getElementById("btn-settings")?.addEventListener("click", openSettings);
    document.getElementById("btn-menu")?.addEventListener("click", toggleMenu);

    // Theme button
    document.getElementById("btn-theme")?.addEventListener("click", toggleThemePicker);

    // Back/Leave
    document.getElementById("btn-back")?.addEventListener("click", leaveRoom);
  }

  // --- Send functions ---
  function sendMessage(payload) {
    if (!socket?.connected) {
      queueMessage(payload);
      return;
    }
    socket.emit("message", payload);
    Effects.sounds.send();
  }

  function sendSticker(stickerId) {
    if (!socket?.connected) return;
    socket.emit("message", {
      content: stickerId,
      type: "sticker",
      replyTo: ChatUI.getReplyTo(),
    });
    Effects.sounds.send();
  }

  function sendDoodle(dataUrl) {
    if (!socket?.connected) return;
    socket.emit("doodle-send", { dataUrl });
    Effects.sounds.send();
  }

  function sendImage(dataUrl) {
    if (!socket?.connected) return;
    socket.emit("message", {
      content: dataUrl,
      type: "image",
      replyTo: ChatUI.getReplyTo(),
    });
    Effects.sounds.send();
  }

  // --- Slash commands ---
  function handleSlashCommand(cmd) {
    switch (cmd) {
      case "hug":
        socket.emit("message", { content: "/hug", type: "text" });
        break;
      case "confetti":
        socket.emit("message", { content: "/confetti", type: "text" });
        break;
      case "shrug":
        socket.emit("message", { content: "¯\\_(ツ)_/¯", type: "text" });
        break;
      case "tableflip":
        socket.emit("message", { content: "(╯°□°)╯︵ ┻━┻", type: "text" });
        break;
      case "unflip":
        socket.emit("message", { content: "┬─┬ノ(ಠ_ಠノ)", type: "text" });
        break;
      case "poke":
        socket.emit("poke");
        break;
      case "heart":
        socket.emit("heart");
        break;
    }
  }

  // --- Image upload ---
  function handleImageUpload(e) {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = "";

    if (!file.type.startsWith("image/")) {
      Effects.toast("Please select an image 📷", { type: "warning" });
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      Effects.toast("Image too large! Max 5MB 📏", { type: "warning" });
      return;
    }

    const reader = new FileReader();
    reader.onload = async (event) => {
      const img = new Image();
      img.src = event.target.result;
      await new Promise(resolve => { img.onload = resolve; });

      // Resize to max 800px
      const maxDim = 800;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round(height * maxDim / width);
          width = maxDim;
        } else {
          width = Math.round(width * maxDim / height);
          height = maxDim;
        }
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, width, height);

      // Compress to JPEG
      const dataUrl = canvas.toDataURL("image/jpeg", 0.75);
      if (dataUrl.length > 200 * 1024) {
        Effects.toast("Image still too large after compression 😅", { type: "warning" });
        return;
      }

      sendImage(dataUrl);
    };
    reader.readAsDataURL(file);
  }

  // --- Emoji picker ---
  function toggleEmojiPicker() {
    // Simple emoji picker implementation
    const picker = document.getElementById("emoji-picker");
    if (!picker) return;
    const isHidden = picker.classList.toggle("hidden");
    document.getElementById("btn-emoji")?.setAttribute("aria-expanded", !isHidden);
    if (!isHidden) {
      renderEmojiPicker();
    }
  }

  function renderEmojiPicker() {
    const picker = document.getElementById("emoji-picker");
    const categories = {
      "Smileys": ["😀","😃","😄","😁","😆","😅","🤣","😂","🙂","😊","😇","🥰","😍","🤩","😘","😗","☺️","😚","😙","🥲","😋","😛","😜","🤪","😝","🤑","🤗","🤭","🤫","🤔","🤐","🤨","😐","😑","😶","😏","😒","🙄","😬","🤥","😌","😔","😪","🤤","😴","😷","🤒","🤕","🤢","🤮","🤧","🥵","🥶","🥴","😵","🤯","🤠","🥳","😎","🤓","🧐","😕","😟","🙁","☹️","😮","😯","😲","😳","🥺","😦","😧","😨","😰","😥","😢","😭","😱","😖","😣","😞","😓","😩","😫","🥱","😤","😡","😠","🤬","😈","👿","💀","☠️","💩","🤡","👹","👺","👻","👽","👾","🤖","😺","😸","😹","😻","😼","😽","🙀","😿","😾"],
      "Hearts": ["❤️","🧡","💛","💚","💙","💜","🖤","🤍","🤎","💔","❣️","💕","💞","💓","💗","💖","💘","💝","💟","♥️"],
      "Animals": ["🐶","🐱","🐭","🐹","🐰","🦊","🐻","🐼","🐻‍❄️","🐨","🐯","🦁","🐮","🐷","🐸","🐵","🙈","🙉","🙊","🐒","🐔","🐧","🐦","🐤","🐣","🐥","🦆","🦅","🦉","🦇","🐺","🐗","🐴","🦄","🐝","🐛","🦋","🐌","🐞","🐜","🦟","🦗","🕷️","🦂","🐢","🐍","🦎","🦖","🦕","🐙","🦑","🦐","🦞","🦀","🐡","🐠","🐟","🐬","🐳","🐋","🦈","🐊","🐅","🐆","🦓","🦍","🦧","🦣","🐘","🦛","🦏","🐪","🐫","🦒","🦘","🦬","🐃","🐂","🐄","🐎","🐖","🐏","🐑","🦙","🐐","🦌","🐕","🐩","🦮","🐈","🐓","🦃","🦚","🦜","🦢","🕊️"],
      "Food": ["🍏","🍎","🍐","🍊","🍋","🍌","🍉","🍇","🍓","🫐","🍈","🍒","🍑","🥭","🍍","🥥","🥝","🍅","🍆","🥑","🥦","🥬","🥒","🌶️","🫑","🌽","🥕","🫒","🧄","🧅","🥔","🍠","🥐","🥯","🍞","🥖","🥨","🧀","🥚","🍳","🧈","🥞","🧇","🥓","🥩","🍗","🍖","🦴","🌭","🍔","🍟","🍕","🫓","🥪","🥙","🧆","🌮","🌯","🫔","🥗","🥘","🥫","🍝","🍜","🍲","🍛","🍣","🍱","🥟","🥠","🥡","🦀","🦞","🦐","🦑","🍦","🍧","🍨","🍩","🍪","🎂","🍰","🧁","🥧","🍫","🍬","🍭","🍮","🍯","🍼","🥛","☕","🫖","🍵","🧃","🥤","🍶","🍺","🍻","🥂","🍷","🥃","🍸","🍹","🧉","🍾","🧊"],
      "Activities": ["⚽","🏀","🏈","⚾","🥎","🎾","🏐","🏉","🥏","🎱","🔮","🪀","🏓","🏸","🏒","🏑","🥍","🏏","🪃","🥅","⛳","🪁","🏹","🎣","🤿","🥽","🎿","🛷","🥌","🎯","🎱","🪄","🎮","🕹️","🎰","🎲","🧩","🧸","🪅","🪆","♠️","♥️","♦️","♣️","🃏","🀄","🎴","🎭","🖼️","🎨","🧵","🪡","🧶","🪢","🎣"],
      "Travel": ["🚗","🚕","🚙","🚌","🚎","🏎️","🚓","🚑","🚒","🚐","🛻","🚚","🚛","🚜","🦯","🦽","🦼","🛴","🚲","🛵","🏍️","🛺","🚨","🚔","🚍","🚘","🚖","🚡","🚠","🚟","🚃","🚋","🚞","🚝","🚄","🚅","🚈","🚂","🚆","🚇","🚊","🚉","✈️","🛫","🛬","🛩️","💺","🛰️","🚀","🛸","🛶","⛵","🚤","🛥️","🛳️","⛴️","🚢","⚓","⛽","🚧","🚦","🚥","🚏","🗺️","🗿","🗽","🗼","🏰","🏯","🏟️","🎡","🎢","🎠","⛲","⛱️","🏖️","🏝️","🏜️","🌋","⛰️","🏔️","🗻","🏕️","⛺","🏠","🏡","🏘️","🏚️","🏗️","🏭","🏢","🏬","🏣","🏤","🏥","🏦","🏨","🏪","🏫","🏩","💒","🏛️","⛪","🕌","🕍","🛕","🕋","⛩️","🕎","🎪","🎭","🎨","🧵","🪡","🧶"],
      "Objects": ["💡","🔦","🕯️","🪔","🧯","🛢️","💸","💵","💴","💶","💷","🪙","💰","💳","🧾","💹","✉️","📧","📨","📩","📤","📥","📦","📫","📪","📬","📭","📮","🗳️","✏️","✒️","🖋️","🖊️","🖌️","🖍️","📝","💼","📁","📂","🗂️","📅","📆","🗒️","🗓️","📇","📈","📉","📊","📋","📌","📍","📎","🖇️","📏","📐","✂️","🗃️","🗄️","🗑️","🔒","🔓","🔏","🔐","🔑","🗝️","🔨","🪓","⛏️","⚒️","🛠️","🗡️","⚔️","🔫","🪃","🏹","🛡️","🔧","🔩","⚙️","🗜️","⚖️","🦯","🔗","⛓️","🧰","🧲","🪜","🪝","🧱","🧱","🪨","🪵","🛖","🏠","🏡","🏘️","🏚️","🏗️","🏭","🏢","🏬","🏣","🏤","🏥","🏦","🏨","🏪","🏫","🏩","💒","🏛️","⛪","🕌","🕍","🛕","🕋","⛩️","🕎","⛲","⛱️","🏖️","🏝️","🏜️","🌋","⛰️","🏔️","🗻","🏕️","⛺"],
      "Symbols": ["❤️","🧡","💛","💚","💙","💜","🖤","🤍","🤎","💔","❣️","💕","💞","💓","💗","💖","💘","💝","💟","♥️","♠️","♦️","♣️","♣️","🃏","🀄","🎴","🔴","🟠","🟡","🟢","🔵","🟣","🟤","⚫","⚪","🔶","🔷","🔸","🔹","🔺","🔻","💠","🔘","🔳","🔲","⬜","⬛","◼️","◻️","◾","◽","▪️","▫️","🔻","🔺","🔸","🔹","🔶","🔷","🔴","🟠","🟡","🟢","🔵","🟣","🟤","⚫","⚪","💯","💢","♨️","🚸","⛔","🚫","🚳","🚭","🚯","🚱","🚷","🚯","🚱","🔞","📵","☢️","☣️","⬆️","↗️","➡️","↘️","⬇️","↙️","⬅️","↖️","↕️","↔️","↩️","↪️","⤴️","⤵️","🔃","🔄","🔙","🔚","🔛","🔜","🔝","🛐","⚛️","🕉️","✡️","☸️","☯️","✝️","☦️","☪️","☮️","🕎","🔯","🪯","♈","♉","♊","♋","♌","♍","♎","♏","♐","♑","♒","♓","⛎","🔀","🔁","🔂","▶️","⏩","⏭️","⏯️","◀️","⏪","⏮️","🔼","⏫","🔽","⏬","⏸️","⏹️","⏺️","🎦","🔅","🔆","📶","📳","📴","📟","📠","#️⃣","*️⃣","0️⃣","1️⃣","2️⃣","3️⃣","4️⃣","5️⃣","6️⃣","7️⃣","8️⃣","9️⃣","🔟","🔠","🔡","🔢","🔣","🔤","🅰️","🆎","🅱️","🆑","🆒","🆓","🆔","🆕","🆖","🆗","🆘","🆙","🆚","🈁","🈂️","🈷️","🈸","🉐","🉑","🈯","🈳","🈵","🈶","🈷️","🈸","🈹","🈺","🈻","🈼","🈽","🈾","🈿","㊗️","㊙️","🈁","🈂️","🈷️","🈸","🉐","🉑","🈯","🈳","🈵","🈶","🈷️","🈸","🈹","🈺","🈻","🈼","🈽","🈾","🈿"],
      "Flags": ["🏁","🚩","🎌","🏴","🏳️","🏳️‍🌈","🏳️‍⚧️","🏴‍☠️","🇦🇨","🇦🇩","🇦🇪","🇦🇫","🇦🇬","🇦🇮","🇦🇱","🇦🇲","🇦🇴","🇦🇶","🇦🇷","🇦🇸","🇦🇹","🇦🇺","🇦🇼","🇦🇽","🇦🇿","🇧🇦","🇧🇧","🇧🇩","🇧🇪","🇧🇫","🇧🇬","🇧🇭","🇧🇮","🇧🇯","🇧🇱","🇧🇲","🇧🇳","🇧🇴","🇧🇶","🇧🇷","🇧🇸","🇧🇹","🇧🇻","🇧🇼","🇧🇾","🇧🇿","🇨🇦","🇨🇨","🇨🇩","🇨🇫","🇨🇬","🇨🇭","🇨🇮","🇨🇰","🇨🇱","🇨🇲","🇨🇳","🇨🇴","🇨🇵","🇨🇷","🇨🇺","🇨🇻","🇨🇼","🇨🇽","🇨🇾","🇨🇿","🇩🇪","🇩🇬","🇩🇯","🇩🇰","🇩🇲","🇩🇴","🇩🇿","🇪🇦","🇪🇨","🇪🇪","🇪🇬","🇪🇭","🇪🇷","🇪🇸","🇪🇹","🇪🇺","🇫🇮","🇫🇯","🇫🇰","🇫🇲","🇫🇴","🇫🇷","🇬🇦","🇬🇧","🇬🇩","🇬🇪","🇬🇫","🇬🇬","🇬🇭","🇬🇮","🇬🇱","🇬🇲","🇬🇳","🇬🇵","🇬🇶","🇬🇷","🇬🇸","🇬🇹","🇬🇺","🇬🇼","🇬🇾","🇭🇰","🇭🇲","🇭🇳","🇭🇷","🇭🇹","🇭🇺","🇮🇨","🇮🇩","🇮🇪","🇮🇱","🇮🇲","🇮🇳","🇮🇴","🇮🇶","🇮🇷","🇮🇸","🇮🇹","🇯🇪","🇯🇲","🇯🇴","🇯🇵","🇰🇪","🇰🇬","🇰🇭","🇰🇮","🇰🇲","🇰🇳","🇰🇵","🇰🇷","🇰🇼","🇰🇾","🇰🇿","🇱🇦","🇱🇧","🇱🇨","🇱🇮","🇱🇰","🇱🇷","🇱🇸","🇱🇹","🇱🇺","🇱🇻","🇱🇾","🇲🇦","🇲🇨","🇲🇩","🇲🇪","🇲🇫","🇲🇬","🇲🇭","🇲🇰","🇲🇱","🇲🇲","🇲🇳","🇲🇴","🇲🇵","🇲🇶","🇲🇷","🇲🇸","🇲🇹","🇲🇺","🇲🇻","🇲🇼","🇲🇽","🇲🇾","🇲🇿","🇳🇦","🇳🇨","🇳🇪","🇳🇫","🇳🇬","🇳🇮","🇳🇱","🇳🇴","🇳🇵","🇳🇷","🇳🇺","🇳🇿","🇴🇲","🇵🇦","🇵🇪","🇵🇫","🇵🇬","🇵🇭","🇵🇰","🇵🇱","🇵🇲","🇵🇳","🇵🇷","🇵🇸","🇵🇹","🇵🇼","🇵🇾","🇶🇦","🇷🇪","🇷🇴","🇷🇸","🇷🇺","🇷🇼","🇸🇦","🇸🇧","🇸🇨","🇸🇩","🇸🇪","🇸🇬","🇸🇭","🇸🇮","🇸🇯","🇸🇰","🇸🇱","🇸🇲","🇸🇳","🇸🇴","🇸🇷","🇸🇸","🇸🇹","🇸🇻","🇸🇽","🇸🇾","🇸🇿","🇹🇦","🇹🇨","🇹🇩","🇹🇫","🇹🇬","🇹🇭","🇹🇯","🇹🇰","🇹🇱","🇹🇲","🇹🇳","🇹🇴","🇹🇷","🇹🇹","🇹🇻","🇹🇼","🇹🇿","🇺🇦","🇺🇬","🇺🇲","🇺🇳","🇺🇸","🇺🇾","🇺🇿","🇻🇦","🇻🇨","🇻🇪","🇻🇬","🇻🇮","🇻🇳","🇻🇺","🇼🇫","🇼🇸","🇽🇰","🇾🇪","🇾🇹","🇿🇦","🇿🇲","🇿🇼"],
    };

    let html = "";
    for (const [cat, emojis] of Object.entries(categories)) {
      html += `<div class="emoji-category"><h4>${cat}</h4><div class="emoji-grid">`;
      html += emojis.map(e => `<button class="emoji-btn" data-emoji="${e}">${e}</button>`).join("");
      html += `</div></div>`;
    }
    picker.querySelector(".picker-content").innerHTML = html;

    picker.querySelectorAll(".emoji-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        insertEmoji(btn.dataset.emoji);
        picker.classList.add("hidden");
        document.getElementById("btn-emoji")?.setAttribute("aria-expanded", "false");
      });
    });
  }

  function insertEmoji(emoji) {
    const input = document.getElementById("msg-input");
    const start = input.selectionStart;
    const end = input.selectionEnd;
    const text = input.value;
    input.value = text.slice(0, start) + emoji + text.slice(end);
    input.selectionStart = input.selectionEnd = start + emoji.length;
    input.dispatchEvent(new Event("input"));
    input.focus();
  }

  // --- Theme picker ---
  function toggleThemePicker() {
    // Could open settings modal to appearance tab
    openSettings("appearance");
  }

  function openSettings(tab = "appearance") {
    const modal = document.getElementById("settings-modal");
    if (!modal) return;
    modal.classList.remove("hidden");
    document.querySelectorAll(".settings-tabs button[role='tab']").forEach(btn => {
      const active = btn.dataset.tab === tab;
      btn.setAttribute("aria-selected", active);
    });
    document.querySelectorAll(".settings-panel").forEach(p => {
      p.classList.toggle("hidden", p.dataset.tab !== tab);
    });
  }

  function toggleMenu() {
    const menu = document.getElementById("header-menu");
    const btn = document.getElementById("btn-menu");
    const isHidden = menu.classList.toggle("hidden");
    btn?.setAttribute("aria-expanded", !isHidden);
  }

  function leaveRoom() {
    const modal = document.getElementById("confirm-modal");
    const msg = document.getElementById("confirm-message");
    const title = document.getElementById("confirm-title");
    title.textContent = "Leave room?";
    msg.textContent = "You'll leave this room. You can rejoin anytime with the room code.";
    modal.classList.remove("hidden");
    document.getElementById("confirm-ok").onclick = () => {
      modal.classList.add("hidden");
      doLeaveRoom();
    };
    document.getElementById("confirm-cancel").onclick = () => modal.classList.add("hidden");
  }

  function doLeaveRoom() {
    if (socket?.connected) {
      socket.emit("leave");
    }
    // Reset UI
    ChatUI.clearAllMessages();
    document.getElementById("screen-chat")?.classList.add("hidden");
    document.getElementById("screen-enter")?.classList.remove("hidden");
    roomCode = null;
    roomHash = null;
    currentUser = null;
    // Clear typing
    ChatUI.hideTyping(currentUser?.id);
  }

  // --- Message queue for offline ---
  function queueMessage(payload) {
    messageQueue.push(payload);
  }

  function flushMessageQueue() {
    while (messageQueue.length > 0) {
      const payload = messageQueue.shift();
      socket.emit("message", payload);
    }
  }

  // --- Cleanup ---
  function destroy() {
    if (heartbeatInterval) clearInterval(heartbeatInterval);
    if (socket) {
      socket.disconnect();
      socket = null;
    }
  }

  // --- Public API ---
  return {
    init,
    joinRoom,
    sendMessage,
    sendSticker,
    sendDoodle,
    sendImage,
    destroy,
    getSocket: () => socket,
    isConnected: () => socket?.connected,
  };
})();