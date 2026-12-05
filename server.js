/**
 * Pookie Pad — Server
 * A private, cute, doodle-filled DM website for best friends
 * 
 * Config block — tweak these constants to customize behavior
 */
const CONFIG = {
  APP_NAME: "Pookie Pad",
  MAX_USERS_PER_ROOM: 4,
  MAX_MESSAGE_LENGTH: 1000,
  MAX_DOODLE_SIZE: 200 * 1024, // ~200KB
  RATE_LIMIT_WINDOW_MS: 5000,
  RATE_LIMIT_MAX_MESSAGES: 8,
  MESSAGE_HISTORY_LIMIT: 200,
  ROOM_CLEANUP_DELAY_MS: 60 * 60 * 1000, // 1 hour after last user leaves
  ROOM_CODE_MIN_LENGTH: 6,
  SOCKET_IO_PATH: "/socket.io",
  HEALTH_CHECK_PATH: "/healthz",
  STATIC_PATH: "public",
};

// --- Imports ---
const express = require("express");
const { createServer } = require("http");
const { Server } = require("socket.io");
const crypto = require("crypto");
const path = require("path");
const fs = require("fs");
const helmet = require("helmet");

// --- App setup ---
const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  path: CONFIG.SOCKET_IO_PATH,
  cors: { origin: "*" }, // Render proxies through same origin anyway
  pingInterval: 25000,
  pingTimeout: 20000,
});

// Trust Render's proxy (for correct IP behind load balancer)
app.set("trust proxy", 1);

// --- Helmet + CSP ---
const cspDirectives = {
  defaultSrc: ["'self'"],
  scriptSrc: ["'self'", "'unsafe-inline'"], // inline scripts for vanilla JS modules
  styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
  fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
  imgSrc: ["'self'", "data:", "blob:"],
  connectSrc: ["'self'", "wss:", "https:"],
  frameAncestors: ["'none'"],
  baseUri: ["'self'"],
  formAction: ["'self'"],
};

app.use(helmet({
  contentSecurityPolicy: { directives: cspDirectives },
  referrerPolicy: { policy: "no-referrer" },
  crossOriginEmbedderPolicy: false, // allow loading fonts from Google
}));

// No robots, no index
app.use((req, res, next) => {
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  next();
});

// --- Body parser (limit for base64 images) ---
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

// --- Serve static files ---
app.use(express.static(path.join(__dirname, CONFIG.STATIC_PATH), {
  maxAge: "1h",
  etag: true,
  lastModified: true,
}));

// --- Health check ---
app.get(CONFIG.HEALTH_CHECK_PATH, (req, res) => {
  res.status(200).json({ status: "ok", timestamp: Date.now() });
});

// --- In-memory room store ---
/**
 * rooms: Map<roomHash, Room>
 * Room = {
 *   codeHash: string,
 *   users: Map<socketId, User>,
 *   messages: Message[],
 *   doodleState: { strokes: Stroke[], version: number },
 *   lastActivity: number,
 *   cleanupTimer: NodeJS.Timeout | null,
 * }
 */
const rooms = new Map();

/**
 * User = {
 *   id: string (socket.id),
 *   nickname: string,
 *   color: string,
 *   avatar: string,
 *   mood: string,
 *   joinedAt: number,
 * }
 */

/**
 * Message = {
 *   id: string (UUID),
 *   userId: string,
 *   nickname: string,
 *   color: string,
 *   avatar: string,
 *   type: "text" | "image" | "sticker" | "doodle" | "system",
 *   content: string, // text, base64 image, sticker name, doodle data URL
 *   replyTo: string | null, // message ID
 *   reactions: Map<emoji, Set<userId>>,
 *   createdAt: number,
 *   seenBy: Set<userId>,
 * }
 */

/**
 * Stroke = {
 *   id: string,
 *   userId: string,
 *   userColor: string,
 *   userNickname: string,
 *   points: {x, y, pressure}[],
 *   tool: string,
 *   color: string,
 *   size: number,
 *   timestamp: number,
 * }
 */

// --- Utility functions ---

function hashRoomCode(code) {
  const salt = process.env.ROOM_SALT || "default-salt-change-me";
  return crypto.createHash("sha256").update(salt + code).digest("hex");
}

function generateMessageId() {
  return crypto.randomUUID();
}

function sanitizeText(text) {
  // We'll use textContent on client, but sanitize here too for safety
  return String(text).slice(0, CONFIG.MAX_MESSAGE_LENGTH);
}

function validateRoomCode(code) {
  return typeof code === "string" && code.trim().length >= CONFIG.ROOM_CODE_MIN_LENGTH;
}

function validateNickname(name) {
  return typeof name === "string" && name.trim().length > 0 && name.trim().length <= 30;
}

function getOrCreateRoom(roomHash) {
  if (!rooms.has(roomHash)) {
    rooms.set(roomHash, {
      codeHash: roomHash,
      users: new Map(),
      messages: [],
      doodleState: { strokes: [], version: 0 },
      lastActivity: Date.now(),
      cleanupTimer: null,
    });
  }
  return rooms.get(roomHash);
}

function clearRoomCleanupTimer(room) {
  if (room.cleanupTimer) {
    clearTimeout(room.cleanupTimer);
    room.cleanupTimer = null;
  }
}

function scheduleRoomCleanup(roomHash) {
  const room = rooms.get(roomHash);
  if (!room) return;
  clearRoomCleanupTimer(room);
  room.cleanupTimer = setTimeout(() => {
    if (room.users.size === 0) {
      rooms.delete(roomHash);
      console.log(`[Room cleanup] Deleted empty room ${roomHash.slice(0, 8)}...`);
    }
  }, CONFIG.ROOM_CLEANUP_DELAY_MS);
}

function broadcastToRoom(roomHash, event, data, excludeSocketId = null) {
  const room = rooms.get(roomHash);
  if (!room) return;
  room.users.forEach((user, socketId) => {
    if (socketId !== excludeSocketId) {
      io.to(socketId).emit(event, data);
    }
  });
}

function getRoomUserList(room) {
  return Array.from(room.users.values()).map(u => ({
    id: u.id,
    nickname: u.nickname,
    color: u.color,
    avatar: u.avatar,
    mood: u.mood,
  }));
}

// --- Rate limiting per socket ---
const rateLimits = new Map(); // socketId -> { count, windowStart }

function checkRateLimit(socketId) {
  const now = Date.now();
  const limit = rateLimits.get(socketId);
  if (!limit || now - limit.windowStart > CONFIG.RATE_LIMIT_WINDOW_MS) {
    rateLimits.set(socketId, { count: 1, windowStart: now });
    return true;
  }
  if (limit.count >= CONFIG.RATE_LIMIT_MAX_MESSAGES) {
    return false;
  }
  limit.count++;
  return true;
}

// --- Socket.IO connection handling ---
io.on("connection", (socket) => {
  let currentRoomHash = null;
  let currentUser = null;

  // --- Join room ---
  socket.on("join", ({ roomCode, nickname, color, avatar, mood, sitePassword }) => {
    // Global site password check
    if (process.env.SITE_PASSWORD && sitePassword !== process.env.SITE_PASSWORD) {
      socket.emit("error-msg", { message: "Incorrect site password 🔐" });
      return;
    }

    if (!validateRoomCode(roomCode)) {
      socket.emit("error-msg", { message: "Room code must be at least 6 characters ✨" });
      return;
    }
    if (!validateNickname(nickname)) {
      socket.emit("error-msg", { message: "Nickname must be 1-30 characters 🌸" });
      return;
    }

    const roomHash = hashRoomCode(roomCode.trim());
    const room = getOrCreateRoom(roomHash);
    clearRoomCleanupTimer(room);

    // Check room capacity
    if (room.users.size >= CONFIG.MAX_USERS_PER_ROOM) {
      socket.emit("error-msg", { message: "Room is full! Max 4 pookies 🥺" });
      return;
    }

    // Check duplicate nickname in room
    let finalNickname = nickname.trim();
    const existingNames = new Set(Array.from(room.users.values()).map(u => u.nickname.toLowerCase()));
    let suffix = 1;
    while (existingNames.has(finalNickname.toLowerCase())) {
      finalNickname = `${nickname.trim()} ${suffix}`;
      suffix++;
    }

    // Create user
    currentUser = {
      id: socket.id,
      nickname: finalNickname,
      color: color || "#FF8FB8",
      avatar: avatar || "🐰",
      mood: mood || "",
      joinedAt: Date.now(),
    };
    room.users.set(socket.id, currentUser);
    currentRoomHash = roomHash;
    socket.join(roomHash);

    // Send join confirmation with recent messages & user list
    const recentMessages = room.messages.slice(-50).map(m => ({
      id: m.id,
      userId: m.userId,
      nickname: m.nickname,
      color: m.color,
      avatar: m.avatar,
      type: m.type,
      content: m.content,
      replyTo: m.replyTo,
      reactions: Object.fromEntries(
        Array.from(m.reactions.entries()).map(([emoji, users]) => [emoji, Array.from(users)])
      ),
      createdAt: m.createdAt,
      seenBy: Array.from(m.seenBy),
    }));

    socket.emit("joined", {
      roomHash,
      user: currentUser,
      users: getRoomUserList(room),
      messages: recentMessages,
      doodleState: room.doodleState,
      config: {
        maxMessageLength: CONFIG.MAX_MESSAGE_LENGTH,
        maxDoodleSize: CONFIG.MAX_DOODLE_SIZE,
      },
    });

    // Notify others
    broadcastToRoom(roomHash, "user-joined", {
      user: currentUser,
      users: getRoomUserList(room),
    }, socket.id);

    room.lastActivity = Date.now();
    console.log(`[Join] ${finalNickname} joined room ${roomHash.slice(0, 8)}... (${room.users.size}/${CONFIG.MAX_USERS_PER_ROOM})`);
  });

  // --- Chat message ---
  socket.on("message", ({ content, type = "text", replyTo = null }) => {
    if (!currentRoomHash || !currentUser) return;
    if (!checkRateLimit(socket.id)) {
      socket.emit("error-msg", { message: "Slow down! Too many messages 💨" });
      return;
    }

    const room = rooms.get(currentRoomHash);
    if (!room) return;

    const sanitized = sanitizeText(content);
    if (!sanitized && type === "text") return;

    // Validate doodle/image size
    if ((type === "doodle" || type === "image") && sanitized.length > CONFIG.MAX_DOODLE_SIZE) {
      socket.emit("error-msg", { message: "Drawing/image too large! Max ~200KB 🎨" });
      return;
    }

    const msg = {
      id: generateMessageId(),
      userId: currentUser.id,
      nickname: currentUser.nickname,
      color: currentUser.color,
      avatar: currentUser.avatar,
      type,
      content: sanitized,
      replyTo,
      reactions: new Map(),
      createdAt: Date.now(),
      seenBy: new Set([currentUser.id]),
    };

    room.messages.push(msg);
    if (room.messages.length > CONFIG.MESSAGE_HISTORY_LIMIT) {
      room.messages.shift();
    }
    room.lastActivity = Date.now();

    // Broadcast to all in room (including sender for ack)
    const msgOut = {
      id: msg.id,
      userId: msg.userId,
      nickname: msg.nickname,
      color: msg.color,
      avatar: msg.avatar,
      type: msg.type,
      content: msg.content,
      replyTo: msg.replyTo,
      reactions: {},
      createdAt: msg.createdAt,
      seenBy: [msg.userId],
    };
    io.to(currentRoomHash).emit("message", msgOut);

    // Send ack to sender
    socket.emit("message-ack", { id: msg.id, timestamp: msg.createdAt });
  });

  // --- Typing indicators ---
  socket.on("typing", () => {
    if (!currentRoomHash || !currentUser) return;
    socket.to(currentRoomHash).emit("typing", { userId: currentUser.id, nickname: currentUser.nickname });
  });

  socket.on("stop-typing", () => {
    if (!currentRoomHash || !currentUser) return;
    socket.to(currentRoomHash).emit("stop-typing", { userId: currentUser.id });
  });

  // --- Seen receipts ---
  socket.on("seen", ({ messageId }) => {
    if (!currentRoomHash || !currentUser) return;
    const room = rooms.get(currentRoomHash);
    if (!room) return;
    const msg = room.messages.find(m => m.id === messageId);
    if (msg && !msg.seenBy.has(currentUser.id)) {
      msg.seenBy.add(currentUser.id);
      io.to(currentRoomHash).emit("seen", { messageId, userId: currentUser.id });
    }
  });

  // --- Reactions ---
  socket.on("react", ({ messageId, emoji }) => {
    if (!currentRoomHash || !currentUser) return;
    const room = rooms.get(currentRoomHash);
    if (!room) return;
    const msg = room.messages.find(m => m.id === messageId);
    if (!msg) return;

    const validEmojis = ["❤️", "😂", "😭", "🥺", "✨", "🔥"];
    if (!validEmojis.includes(emoji)) return;

    if (!msg.reactions.has(emoji)) msg.reactions.set(emoji, new Set());
    const users = msg.reactions.get(emoji);
    const had = users.has(currentUser.id);
    if (had) {
      users.delete(currentUser.id);
      if (users.size === 0) msg.reactions.delete(emoji);
    } else {
      users.add(currentUser.id);
    }

    io.to(currentRoomHash).emit("react", {
      messageId,
      emoji,
      userId: currentUser.id,
      action: had ? "remove" : "add",
      counts: Object.fromEntries(
        Array.from(msg.reactions.entries()).map(([e, u]) => [e, u.size])
      ),
    });
  });

  // --- Delete own message ---
  socket.on("delete-message", ({ messageId }) => {
    if (!currentRoomHash || !currentUser) return;
    const room = rooms.get(currentRoomHash);
    if (!room) return;
    const idx = room.messages.findIndex(m => m.id === messageId);
    if (idx === -1) return;
    const msg = room.messages[idx];
    if (msg.userId !== currentUser.id) return; // only own messages
    room.messages.splice(idx, 1);
    io.to(currentRoomHash).emit("delete-message", { messageId });
  });

  // --- Clear chat (panic button) ---
  socket.on("clear-chat", () => {
    if (!currentRoomHash || !currentUser) return;
    const room = rooms.get(currentRoomHash);
    if (!room) return;
    room.messages = [];
    room.doodleState = { strokes: [], version: 0 };
    io.to(currentRoomHash).emit("clear-chat", { clearedBy: currentUser.nickname });
  });

  // --- Poke / nudge ---
  socket.on("poke", () => {
    if (!currentRoomHash || !currentUser) return;
    socket.to(currentRoomHash).emit("poke", { from: currentUser.nickname, fromId: currentUser.id });
  });

  // --- Heart floating ---
  socket.on("heart", () => {
    if (!currentRoomHash || !currentUser) return;
    socket.to(currentRoomHash).emit("heart", { from: currentUser.nickname, fromId: currentUser.id });
  });

  // --- Mood update ---
  socket.on("mood", ({ mood }) => {
    if (!currentRoomHash || !currentUser) return;
    const room = rooms.get(currentRoomHash);
    if (!room) return;
    currentUser.mood = mood || "";
    io.to(currentRoomHash).emit("mood", { userId: currentUser.id, mood: currentUser.mood });
  });

  // --- Doodle: send as message ---
  socket.on("doodle-send", ({ dataUrl }) => {
    if (!currentRoomHash || !currentUser) return;
    if (!checkRateLimit(socket.id)) return;
    if (dataUrl.length > CONFIG.MAX_DOODLE_SIZE) return;

    const room = rooms.get(currentRoomHash);
    if (!room) return;

    const msg = {
      id: generateMessageId(),
      userId: currentUser.id,
      nickname: currentUser.nickname,
      color: currentUser.color,
      avatar: currentUser.avatar,
      type: "doodle",
      content: dataUrl,
      replyTo: null,
      reactions: new Map(),
      createdAt: Date.now(),
      seenBy: new Set([currentUser.id]),
    };
    room.messages.push(msg);
    if (room.messages.length > CONFIG.MESSAGE_HISTORY_LIMIT) room.messages.shift();
    room.lastActivity = Date.now();

    const msgOut = {
      id: msg.id,
      userId: msg.userId,
      nickname: msg.nickname,
      color: msg.color,
      avatar: msg.avatar,
      type: msg.type,
      content: msg.content,
      replyTo: msg.replyTo,
      reactions: {},
      createdAt: msg.createdAt,
      seenBy: [msg.userId],
    };
    io.to(currentRoomHash).emit("message", msgOut);
    socket.emit("message-ack", { id: msg.id, timestamp: msg.createdAt });
  });

  // --- Live shared doodle ---
  socket.on("doodle-live-start", () => {
    if (!currentRoomHash || !currentUser) return;
    const room = rooms.get(currentRoomHash);
    if (!room) return;
    socket.to(currentRoomHash).emit("doodle-live-start", { userId: currentUser.id, nickname: currentUser.nickname, color: currentUser.color });
  });

  socket.on("doodle-stroke", ({ stroke }) => {
    if (!currentRoomHash || !currentUser) return;
    const room = rooms.get(currentRoomHash);
    if (!room) return;

    // Throttle: only broadcast every ~30ms per user (simple server-side throttle)
    const now = Date.now();
    if (!socket._lastStrokeTime || now - socket._lastStrokeTime > 30) {
      socket._lastStrokeTime = now;
      const fullStroke = {
        ...stroke,
        id: stroke.id || generateMessageId(),
        userId: currentUser.id,
        userColor: currentUser.color,
        userNickname: currentUser.nickname,
        timestamp: now,
      };
      room.doodleState.strokes.push(fullStroke);
      room.doodleState.version++;
      socket.to(currentRoomHash).emit("doodle-stroke", fullStroke);
    }
  });

  socket.on("doodle-clear", () => {
    if (!currentRoomHash || !currentUser) return;
    const room = rooms.get(currentRoomHash);
    if (!room) return;
    room.doodleState.strokes = [];
    room.doodleState.version++;
    io.to(currentRoomHash).emit("doodle-clear", { version: room.doodleState.version });
  });

  socket.on("doodle-undo", ({ strokeId }) => {
    if (!currentRoomHash || !currentUser) return;
    const room = rooms.get(currentRoomHash);
    if (!room) return;
    const idx = room.doodleState.strokes.findIndex(s => s.id === strokeId && s.userId === currentUser.id);
    if (idx !== -1) {
      room.doodleState.strokes.splice(idx, 1);
      room.doodleState.version++;
      io.to(currentRoomHash).emit("doodle-undo", { strokeId, version: room.doodleState.version });
    }
  });

  // --- Cursor position for live doodle ---
  socket.on("doodle-cursor", ({ x, y }) => {
    if (!currentRoomHash || !currentUser) return;
    socket.to(currentRoomHash).emit("doodle-cursor", {
      userId: currentUser.id,
      nickname: currentUser.nickname,
      color: currentUser.color,
      x, y,
    });
  });

  // --- Disconnect ---
  socket.on("disconnect", () => {
    if (!currentRoomHash || !currentUser) return;
    const room = rooms.get(currentRoomHash);
    if (!room) return;

    room.users.delete(socket.id);
    const leftUser = currentUser;

    broadcastToRoom(currentRoomHash, "user-left", {
      userId: leftUser.id,
      nickname: leftUser.nickname,
      users: getRoomUserList(room),
    });

    room.lastActivity = Date.now();

    // Schedule cleanup if room empty
    if (room.users.size === 0) {
      scheduleRoomCleanup(currentRoomHash);
    }

    console.log(`[Leave] ${leftUser.nickname} left room ${currentRoomHash.slice(0, 8)}... (${room.users.size}/${CONFIG.MAX_USERS_PER_ROOM})`);
    currentRoomHash = null;
    currentUser = null;
  });

  // --- Error handling ---
  socket.on("error", (err) => {
    console.error(`[Socket error] ${socket.id}:`, err);
  });
});

// --- Optional: persist messages to JSON file ---
if (process.env.PERSIST_MESSAGES === "true") {
  const PERSIST_FILE = path.join(__dirname, "rooms-data.json");
  const saveInterval = setInterval(() => {
    const data = {};
    rooms.forEach((room, hash) => {
      data[hash] = {
        messages: room.messages.map(m => ({
          ...m,
          reactions: Object.fromEntries(
            Array.from(m.reactions.entries()).map(([e, u]) => [e, Array.from(u)])
          ),
          seenBy: Array.from(m.seenBy),
        })),
        doodleState: room.doodleState,
      };
    });
    fs.writeFileSync(PERSIST_FILE, JSON.stringify(data, null, 2));
  }, 30000);

  // Load on startup
  if (fs.existsSync(PERSIST_FILE)) {
    try {
      const data = JSON.parse(fs.readFileSync(PERSIST_FILE, "utf8"));
      Object.entries(data).forEach(([hash, roomData]) => {
        const room = getOrCreateRoom(hash);
        room.messages = roomData.messages.map(m => ({
          ...m,
          reactions: new Map(Object.entries(m.reactions).map(([e, u]) => [e, new Set(u)])),
          seenBy: new Set(m.seenBy),
        }));
        room.doodleState = roomData.doodleState || { strokes: [], version: 0 };
      });
      console.log(`[Persist] Loaded ${Object.keys(data).length} rooms from disk`);
    } catch (e) {
      console.error("[Persist] Failed to load:", e);
    }
  }

  process.on("SIGINT", () => {
    clearInterval(saveInterval);
    process.exit(0);
  });
}

// --- Start server ---
const PORT = process.env.PORT || 3000;
httpServer.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════════════════════════╗
║  ${CONFIG.APP_NAME} server running on port ${PORT}           ║
║  Health check: http://localhost:${PORT}${CONFIG.HEALTH_CHECK_PATH}          ║
║  Room salt: ${process.env.ROOM_SALT ? "SET" : "DEFAULT (SET ROOM_SALT env!)"}                        ║
║  Site password: ${process.env.SITE_PASSWORD ? "SET" : "NONE"}                              ║
║  Persist messages: ${process.env.PERSIST_MESSAGES === "true" ? "YES" : "NO"}                             ║
╚══════════════════════════════════════════════════════════╝
  `);
});