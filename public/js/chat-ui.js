/**
 * Pookie Pad — Chat UI
 * Message rendering, bubbles, reactions, composer, scroll handling
 */

const ChatUI = (() => {
  // --- State ---
  let currentUser = null;
  let users = new Map(); // userId -> user
  let messages = new Map(); // messageId -> message element
  let messageData = new Map(); // messageId -> message data
  let typingUsers = new Map(); // userId -> timeoutId
  let seenMessages = new Set(); // messageIds seen by current user
  let replyToId = null;
  let selectedMessageId = null;
  let isScrolledUp = false;

  // --- DOM references ---
  const els = {
    messagesList: null,
    messagesContainer: null,
    msgInput: null,
    btnSend: null,
    newMessageBtn: null,
    emptyState: null,
    typingIndicator: null,
    typingText: null,
    roomAvatarCluster: null,
    onlineText: null,
    roomName: null,
  };

  // --- Templates ---
  const templates = {
    dateDivider: null,
    message: null,
    reactionBtn: null,
    stickerMsg: null,
  };

  // --- Init ---
  function init(user, userList) {
    currentUser = user;
    users.clear();
    userList.forEach(u => users.set(u.id, u));

    // Cache DOM
    els.messagesList = document.getElementById("messages-list");
    els.messagesContainer = document.getElementById("messages-container");
    els.msgInput = document.getElementById("msg-input");
    els.btnSend = document.getElementById("btn-send");
    els.newMessageBtn = document.getElementById("new-message-btn");
    els.emptyState = document.getElementById("empty-state");
    els.typingIndicator = document.getElementById("typing-indicator");
    els.typingText = document.querySelector(".typing-text");
    els.roomAvatarCluster = document.getElementById("room-avatar-cluster");
    els.onlineText = document.getElementById("online-text");
    els.roomName = document.getElementById("room-name");

    // Cache templates
    templates.dateDivider = document.getElementById("tpl-date-divider");
    templates.message = document.getElementById("tpl-message");
    templates.reactionBtn = document.getElementById("tpl-reaction-btn");
    templates.stickerMsg = document.getElementById("tpl-sticker-msg");

    // Setup composer
    setupComposer();

    // Setup scroll handling
    setupScroll();

    // Render initial user list
    renderUserList();

    // Hide empty state if messages exist
    updateEmptyState();
  }

  function setupComposer() {
    if (!els.msgInput || !els.btnSend) return;

    // Auto-grow textarea
    els.msgInput.addEventListener("input", () => {
      els.msgInput.style.height = "auto";
      els.msgInput.style.height = Math.min(els.msgInput.scrollHeight, 140) + "px";
      updateSendButton();
      checkEasterEgg();
    });

    // Enter to send, Shift+Enter for newline
    els.msgInput.addEventListener("keydown", e => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    });

    // Focus handler for slash commands
    els.msgInput.addEventListener("focus", () => {
      document.body.classList.add("composer-focused");
    });
    els.msgInput.addEventListener("blur", () => {
      document.body.classList.remove("composer-focused");
    });

    // Send button
    els.btnSend.addEventListener("click", sendMessage);

    // New message button
    if (els.newMessageBtn) {
      els.newMessageBtn.addEventListener("click", scrollToBottom);
    }
  }

  function setupScroll() {
    if (!els.messagesContainer) return;
    let scrollTimeout;
    els.messagesContainer.addEventListener("scroll", () => {
      const { scrollTop, scrollHeight, clientHeight } = els.messagesContainer;
      const threshold = 100;
      isScrolledUp = scrollHeight - scrollTop - clientHeight > threshold;
      els.newMessageBtn?.classList.toggle("hidden", !isScrolledUp);

      // Mark messages as seen when scrolled to bottom
      if (!isScrolledUp) {
        markVisibleAsSeen();
      }
    });
  }

  function updateSendButton() {
    const hasText = els.msgInput.value.trim().length > 0;
    els.btnSend.disabled = !hasText;
    els.btnSend.classList.toggle("has-text", hasText);
  }

  function checkEasterEgg() {
    const text = els.msgInput.value.trim();
    if (text.startsWith("/")) {
      // Could show hint
    }
  }

  function sendMessage() {
    const text = els.msgInput.value.trim();
    if (!text) return;

    // Check for slash commands
    if (text.startsWith("/")) {
      const cmd = text.slice(1).split(" ")[0].toLowerCase();
      const easterEggs = ["hug", "confetti", "shrug", "tableflip", "unflip", "poke", "heart"];
      if (easterEggs.includes(cmd)) {
        window.dispatchEvent(new CustomEvent("slash-command", { detail: { command: cmd } }));
        els.msgInput.value = "";
        els.msgInput.style.height = "auto";
        updateSendButton();
        return;
      }
    }

    const payload = {
      content: text,
      type: "text",
      replyTo: replyToId,
    };
    window.dispatchEvent(new CustomEvent("send-message", { detail: payload }));

    // Clear
    els.msgInput.value = "";
    els.msgInput.style.height = "auto";
    updateSendButton();
    clearReply();
  }

  // --- Message rendering ---
  function addMessage(msg) {
    // Hide empty state
    if (els.emptyState) els.emptyState.classList.add("hidden");

    // Check for date divider
    const lastMsg = els.messagesList.lastElementChild;
    const lastDate = lastMsg?.dataset?.date;
    const msgDate = formatDate(msg.createdAt);
    if (lastDate !== msgDate) {
      appendDateDivider(msgDate);
    }

    // Create message element
    const el = createMessageElement(msg);
    els.messagesList.appendChild(el);
    messages.set(msg.id, el);
    messageData.set(msg.id, msg);

    // Animate in
    requestAnimationFrame(() => el.classList.add("visible"));

    // Handle grouped messages
    updateGrouping(msg.id);

    // Auto-scroll if at bottom
    if (!isScrolledUp) {
      scrollToBottom();
    } else {
      els.newMessageBtn?.classList.remove("hidden");
    }

    // Mark as seen if at bottom
    if (!isScrolledUp) {
      markAsSeen(msg.id);
    }

    // Play receive sound for others' messages
    if (msg.userId !== currentUser.id) {
      Effects.sounds.receive();
    }

    // Check for confetti triggers
    checkConfettiTriggers(msg);
  }

  function createMessageElement(msg) {
    const tpl = templates.message.content.cloneNode(true);
    const article = tpl.querySelector(".message");
    article.dataset.id = msg.id;
    article.dataset.date = formatDate(msg.createdAt);

    const isOwn = msg.userId === currentUser.id;
    article.classList.toggle("own", isOwn);

    // Set user color vars for bubble
    article.style.setProperty("--user-color", msg.color);
    article.style.setProperty("--user-color-light", lightenColor(msg.color, 0.2));
    article.style.setProperty("--user-color-border", darkenColor(msg.color, 0.15));

    // Avatar
    const avatar = article.querySelector(".message-avatar");
    avatar.textContent = msg.avatar;
    avatar.style.background = msg.color;

    // Bubble content
    const bubble = article.querySelector(".message-bubble");
    const content = article.querySelector(".message-content");
    const meta = article.querySelector(".message-meta");
    const timeEl = article.querySelector(".message-time");
    const seenEl = article.querySelector(".message-seen");
    const reactionsEl = article.querySelector(".message-reactions");

    // Reply preview
    if (msg.replyTo) {
      const replyData = messageData.get(msg.replyTo);
      if (replyData) {
        const replyEl = article.querySelector(".message-reply");
        replyEl.classList.remove("hidden");
        replyEl.innerHTML = `
          <span class="message-reply-author">${escapeHtml(replyData.nickname)}</span>
          <span class="message-reply-text">${escapeHtml(truncate(replyData.content, 40))}</span>
        `;
        replyEl.style.borderLeftColor = isOwn ? "var(--accent-contrast)" : "var(--accent)";
        replyEl.addEventListener("click", () => scrollToMessage(msg.replyTo));
      }
    }

    // Content by type
    switch (msg.type) {
      case "text":
        content.textContent = msg.content;
        // Check for emoji-only message
        if (isEmojiOnly(msg.content)) {
          article.classList.add("emoji-big");
        }
        break;
      case "image":
        content.innerHTML = `<img class="message-image" src="${msg.content}" alt="Shared image" loading="lazy">`;
        break;
      case "sticker":
        const sticker = Stickers.getSticker(msg.content);
        if (sticker) {
          content.innerHTML = Stickers.renderStickerBubble(msg.content);
          article.classList.add("sticker-msg");
        }
        break;
      case "doodle":
        content.innerHTML = `<img class="message-image" src="${msg.content}" alt="Doodle" loading="lazy">`;
        article.classList.add("message-doodle");
        break;
    }

    // Timestamp
    timeEl.textContent = formatTime(msg.createdAt);
    timeEl.dateTime = new Date(msg.createdAt).toISOString();

    // Seen receipt
    updateSeenIndicator(seenEl, msg);

    // Reactions
    renderReactions(reactionsEl, msg, isOwn);

    // Message actions (hover/long-press)
    setupMessageActions(article, msg);

    // Double-click for heart
    let lastClick = 0;
    bubble.addEventListener("click", e => {
      const now = Date.now();
      if (now - lastClick < 300) {
        // Double click - add heart reaction
        window.dispatchEvent(new CustomEvent("react-message", { detail: { messageId: msg.id, emoji: "❤️" } }));
        Effects.heartBurst({ x: e.clientX, y: e.clientY });
      }
      lastClick = now;
    });

    // Long press / right click for reaction picker
    let pressTimer;
    bubble.addEventListener("pointerdown", e => {
      if (e.button === 2) return; // Right click handled by contextmenu
      pressTimer = setTimeout(() => showReactionPicker(bubble, msg, e), 500);
    });
    bubble.addEventListener("pointerup", () => clearTimeout(pressTimer));
    bubble.addEventListener("pointerleave", () => clearTimeout(pressTimer));
    bubble.addEventListener("contextmenu", e => {
      e.preventDefault();
      clearTimeout(pressTimer);
      showReactionPicker(bubble, msg, e);
    });

    return article;
  }

  function isEmojiOnly(text) {
    const trimmed = text.trim();
    if (!trimmed) return false;
    // Check if all characters are emoji
    const emojiRegex = /^[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F\u200D]+$/u;
    return emojiRegex.test(trimmed.replace(/\s/g, ""));
  }

  function truncate(text, max) {
    return text.length > max ? text.slice(0, max) + "…" : text;
  }

  function formatDate(ts) {
    const date = new Date(ts);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (date.toDateString() === today.toDateString()) return "Today";
    if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
    return date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  }

  function formatTime(ts) {
    return new Date(ts).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", hour12: true });
  }

  function appendDateDivider(dateStr) {
    if (!templates.dateDivider) return;
    const div = templates.dateDivider.content.cloneNode(true);
    div.querySelector("span").textContent = dateStr;
    els.messagesList.appendChild(div);
  }

  function updateSeenIndicator(el, msg) {
    const isOwn = msg.userId === currentUser.id;
    const seenCount = msg.seenBy?.length || 0;
    const allSeen = users.size > 1 && seenCount >= users.size;

    el.innerHTML = `
      <svg viewBox="0 0 24 24"><path d="M18 6L7 17l-5-5"/></svg>
      <svg class="second-check" viewBox="0 0 24 24"><path d="M18 6L7 17l-5-5"/></svg>
    `;
    el.classList.toggle("delivered", !allSeen && seenCount > 0);
    el.classList.toggle("seen", allSeen);
    el.setAttribute("aria-label", allSeen ? "Seen by everyone" : "Delivered");
  }

  function renderReactions(container, msg, isOwn) {
    container.innerHTML = "";
    const reactions = msg.reactions || {};
    for (const [emoji, users] of Object.entries(reactions)) {
      const btn = templates.reactionBtn.content.cloneNode(true).querySelector(".reaction-btn");
      btn.querySelector(".reaction-emoji").textContent = emoji;
      btn.querySelector(".reaction-count").textContent = users.length;
      btn.classList.toggle("own", users.includes(currentUser.id));
      btn.addEventListener("click", e => {
        e.stopPropagation();
        window.dispatchEvent(new CustomEvent("react-message", { detail: { messageId: msg.id, emoji } }));
      });
      container.appendChild(btn);
    }
  }

  function setupMessageActions(article, msg) {
    const isOwn = msg.userId === currentUser.id;
    const actionsEl = article.querySelector(".message-actions");
    const replyBtn = actionsEl.querySelector("[data-action='reply']");
    const reactBtn = actionsEl.querySelector("[data-action='react']");
    const deleteBtn = actionsEl.querySelector("[data-action='delete']");

    if (!isOwn) deleteBtn.remove();

    replyBtn.addEventListener("click", e => {
      e.stopPropagation();
      startReply(msg);
    });

    reactBtn.addEventListener("click", e => {
      e.stopPropagation();
      showReactionPicker(article.querySelector(".message-bubble"), msg, e);
    });

    deleteBtn.addEventListener("click", e => {
      e.stopPropagation();
      if (confirm("Delete this message?")) {
        window.dispatchEvent(new CustomEvent("delete-message", { detail: { messageId: msg.id } }));
      }
    });

    // Swipe to reply on mobile
    let startX = 0;
    article.addEventListener("touchstart", e => { startX = e.touches[0].clientX; }, { passive: true });
    article.addEventListener("touchend", e => {
      const diff = e.changedTouches[0].clientX - startX;
      if (diff > 80) startReply(msg);
    }, { passive: true });
  }

  function startReply(msg) {
    replyToId = msg.id;
    const replyBar = document.createElement("div");
    replyBar.className = "reply-bar";
    replyBar.innerHTML = `
      <span>Replying to ${escapeHtml(msg.nickname)}</span>
      <span class="reply-preview">${escapeHtml(truncate(msg.content, 40))}</span>
      <button class="reply-close" aria-label="Cancel reply">✕</button>
    `;
    replyBar.querySelector(".reply-close").addEventListener("click", clearReply);
    document.querySelector(".composer-center").prepend(replyBar);
    els.msgInput.focus();
  }

  function clearReply() {
    replyToId = null;
    const replyBar = document.querySelector(".reply-bar");
    replyBar?.remove();
  }

  function showReactionPicker(anchor, msg, e) {
    // Remove existing picker
    document.querySelectorAll(".reaction-picker").forEach(el => el.remove());

    const picker = document.createElement("div");
    picker.className = "reaction-picker";
    const emojis = ["❤️", "😂", "😭", "🥺", "✨", "🔥"];
    picker.innerHTML = emojis.map(emoji => `
      <button class="reaction-picker-btn" data-emoji="${emoji}" aria-label="React with ${emoji}">${emoji}</button>
    `).join("");

    document.body.appendChild(picker);

    // Position near anchor
    const rect = anchor.getBoundingClientRect();
    picker.style.left = `${Math.min(rect.left + rect.width / 2 - picker.offsetWidth / 2, window.innerWidth - picker.offsetWidth - 12)}px`;
    picker.style.top = `${rect.top - picker.offsetHeight - 8}px`;

    picker.querySelectorAll(".reaction-picker-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        window.dispatchEvent(new CustomEvent("react-message", { detail: { messageId: msg.id, emoji: btn.dataset.emoji } }));
        picker.remove();
      });
    });

    // Close on outside click
    const closePicker = (ev) => {
      if (!picker.contains(ev.target)) {
        picker.remove();
        document.removeEventListener("click", closePicker);
      }
    };
    setTimeout(() => document.addEventListener("click", closePicker), 0);
  }

  function updateGrouping(newMsgId) {
    const newMsg = messages.get(newMsgId);
    if (!newMsg) return;

    const prev = newMsg.previousElementSibling;
    const next = newMsg.nextElementSibling;

    // Check previous
    if (prev && prev.classList.contains("message")) {
      const prevData = messageData.get(prev.dataset.id);
      const newData = messageData.get(newMsgId);
      if (prevData && newData && prevData.userId === newData.userId) {
        prev.classList.remove("grouped-bottom");
        prev.classList.add("grouped-middle");
        newMsg.classList.add("grouped-top");
      } else {
        prev.classList.add("grouped-bottom");
        newMsg.classList.add("grouped-top");
      }
    } else {
      newMsg.classList.add("grouped-top");
    }

    // Check next
    if (next && next.classList.contains("message")) {
      const nextData = messageData.get(next.dataset.id);
      const newData = messageData.get(newMsgId);
      if (nextData && newData && nextData.userId === newData.userId) {
        next.classList.remove("grouped-top");
        next.classList.add("grouped-middle");
        newMsg.classList.add("grouped-bottom");
      } else {
        next.classList.add("grouped-top");
        newMsg.classList.add("grouped-bottom");
      }
    } else {
      newMsg.classList.add("grouped-bottom");
    }
  }

  // --- Message updates ---
  function updateMessage(msg) {
    const el = messages.get(msg.id);
    if (!el) return;
    const data = messageData.get(msg.id);
    if (!data) return;

    // Update reactions
    const reactionsEl = el.querySelector(".message-reactions");
    const isOwn = msg.userId === currentUser.id;
    renderReactions(reactionsEl, msg, isOwn);

    // Update seen
    const seenEl = el.querySelector(".message-seen");
    updateSeenIndicator(seenEl, msg);

    messageData.set(msg.id, msg);
  }

  function removeMessage(messageId) {
    const el = messages.get(messageId);
    if (el) {
      el.style.animation = "messageIn 200ms ease-in reverse";
      el.addEventListener("animationend", () => {
        el.remove();
        updateGroupingAfterRemoval(el);
      });
    }
    messages.delete(messageId);
    messageData.delete(messageId);
    updateEmptyState();
  }

  function updateGroupingAfterRemoval(removedEl) {
    const prev = removedEl.previousElementSibling;
    const next = removedEl.nextElementSibling;
    if (prev && prev.classList.contains("message") && next && next.classList.contains("message")) {
      const prevData = messageData.get(prev.dataset.id);
      const nextData = messageData.get(next.dataset.id);
      if (prevData && nextData && prevData.userId === nextData.userId) {
        prev.classList.remove("grouped-bottom");
        prev.classList.add("grouped-middle");
        next.classList.remove("grouped-top");
        next.classList.add("grouped-middle");
      } else {
        prev.classList.add("grouped-bottom");
        next.classList.add("grouped-top");
      }
    } else if (prev && prev.classList.contains("message")) {
      prev.classList.add("grouped-bottom");
    } else if (next && next.classList.contains("message")) {
      next.classList.add("grouped-top");
    }
  }

  function clearAllMessages() {
    els.messagesList.innerHTML = "";
    messages.clear();
    messageData.clear();
    updateEmptyState();
  }

  function updateEmptyState() {
    if (els.emptyState) {
      els.emptyState.classList.toggle("hidden", messageData.size > 0);
    }
  }

  // --- Seen receipts ---
  function markAsSeen(messageId) {
    if (seenMessages.has(messageId)) return;
    const msg = messageData.get(messageId);
    if (!msg) return;
    if (msg.userId === currentUser.id) return;
    seenMessages.add(messageId);
    window.dispatchEvent(new CustomEvent("mark-seen", { detail: { messageId } }));
    updateSeenIndicator(document.querySelector(`[data-id="${messageId}"] .message-seen`), msg);
  }

  function markVisibleAsSeen() {
    if (!els.messagesList) return;
    const messages = els.messagesList.querySelectorAll(".message");
    messages.forEach(el => {
      const msgId = el.dataset.id;
      if (msgId) markAsSeen(msgId);
    });
  }

  // --- Typing indicators ---
  function showTyping(userId, nickname) {
    typingUsers.set(userId, nickname);
    updateTypingIndicator();
  }

  function hideTyping(userId) {
    typingUsers.delete(userId);
    updateTypingIndicator();
  }

  function updateTypingIndicator() {
    if (!els.typingIndicator || !els.typingText) return;
    const count = typingUsers.size;
    if (count === 0) {
      els.typingIndicator.classList.add("hidden");
      return;
    }
    const names = Array.from(typingUsers.values());
    let text = "";
    if (count === 1) text = `${names[0]} is typing…`;
    else if (count === 2) text = `${names[0]} and ${names[1]} are typing…`;
    else text = `${names[0]} and ${count - 1} others are typing…`;
    els.typingText.textContent = text;
    els.typingIndicator.classList.remove("hidden");
  }

  // --- User list ---
  function renderUserList() {
    if (!els.roomAvatarCluster || !els.onlineText) return;
    els.roomAvatarCluster.innerHTML = "";
    const userArray = Array.from(users.values());
    userArray.forEach((user, i) => {
      const avatar = document.createElement("div");
      avatar.className = "room-avatar";
      avatar.textContent = user.avatar;
      avatar.style.background = user.color;
      if (user.id !== currentUser.id) avatar.classList.add("online");
      avatar.title = user.nickname + (user.mood ? ` ${user.mood}` : "");
      els.roomAvatarCluster.appendChild(avatar);
    });
    const others = userArray.filter(u => u.id !== currentUser.id);
    if (others.length === 0) {
      els.onlineText.textContent = "waiting for friends… 🌙";
    } else if (others.length === 1) {
      els.onlineText.textContent = `${others[0].nickname} is here ✨`;
    } else {
      els.onlineText.textContent = `${others.length} pookies here ✨`;
    }
  }

  function addUser(user) {
    users.set(user.id, user);
    renderUserList();
    updateEmptyState();
  }

  function removeUser(userId) {
    users.delete(userId);
    renderUserList();
    updateEmptyState();
  }

  function updateUserMood(userId, mood) {
    const user = users.get(userId);
    if (user) {
      user.mood = mood;
      renderUserList();
    }
  }

  // --- Scroll ---
  function scrollToBottom() {
    if (els.messagesContainer) {
      els.messagesContainer.scrollTop = els.messagesContainer.scrollHeight;
      isScrolledUp = false;
      els.newMessageBtn?.classList.add("hidden");
    }
  }

  function scrollToMessage(messageId) {
    const el = messages.get(messageId);
    if (el && els.messagesContainer) {
      els.messagesContainer.scrollTop = el.offsetTop - 100;
      el.classList.add("highlight");
      setTimeout(() => el.classList.remove("highlight"), 2000);
    }
  }

  // --- Reactions ---
  function addReaction(messageId, emoji, userId) {
    const msg = messageData.get(messageId);
    if (!msg) return;
    if (!msg.reactions) msg.reactions = {};
    if (!msg.reactions[emoji]) msg.reactions[emoji] = [];
    if (!msg.reactions[emoji].includes(userId)) {
      msg.reactions[emoji].push(userId);
    }
    updateMessage(msg);
  }

  function removeReaction(messageId, emoji, userId) {
    const msg = messageData.get(messageId);
    if (!msg || !msg.reactions?.[emoji]) return;
    msg.reactions[emoji] = msg.reactions[emoji].filter(id => id !== userId);
    if (msg.reactions[emoji].length === 0) delete msg.reactions[emoji];
    updateMessage(msg);
  }

  // --- Confetti triggers ---
  function checkConfettiTriggers(msg) {
    const text = msg.content.toLowerCase();
    const triggers = ["congrats", "congratulations", "yay", "happy birthday", "🎉", "🎂"];
    if (triggers.some(t => text.includes(t))) {
      setTimeout(() => Effects.confetti({ count: 80 }), 300);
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

  function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }

  // --- Public API ---
  return {
    init,
    addMessage,
    updateMessage,
    removeMessage,
    clearAllMessages,
    addUser,
    removeUser,
    updateUserMood,
    showTyping,
    hideTyping,
    markAsSeen,
    addReaction,
    removeReaction,
    scrollToBottom,
    getReplyTo: () => replyToId,
    setCurrentUser: (user) => { currentUser = user; },
  };
})();