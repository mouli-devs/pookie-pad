# Pookie Pad 🎀✨

A private, cute, doodle-filled DM website for you and your best friend(s). Think Instagram DMs crossed with a pastel sticker book — soft, bubbly, playful, and very alive.

![Pookie Pad Preview](preview.gif)

## ✨ Features

- **Private rooms** — Enter with a secret room code (min 6 chars) + nickname
- **Real-time chat** — Instant messages, typing indicators, seen receipts (✓✓ turns pink when read)
- **Reactions** — Double-tap to ❤️, long-press for 😂😭🥺✨🔥
- **Doodles** — Send drawings as messages OR collaborate on a live shared canvas
- **Stickers** — 20+ built-in cute SVG stickers with wiggle animations
- **Images** — Send photos (auto-resized to 800px, compressed to JPEG)
- **Poke & Hearts** — Nudge your friend (screen shake + pop sound) or send floating hearts
- **Mood status** — 😴🥰😭🔥🍜 shows next to your name
- **Themes** — Strawberry Milk, Matcha Latte, Blueberry Cloud, Lavender Dream, Peach Soda, Midnight Candy
- **PWA** — Install on your phone like a native app
- **Easter eggs** — `/hug`, `/confetti`, `/shrug`, `/tableflip`
- **Zero tracking** — No accounts, no database, no analytics, no third-party scripts (except Google Fonts)

## 🏗 Tech Stack

- **Backend**: Node.js 20 + Express + Socket.IO
- **Frontend**: Plain HTML + CSS + Vanilla JS (no build step, no framework)
- **Storage**: In-memory only (messages vanish on restart = extra private)
- **Optional persistence**: Set `PERSIST_MESSAGES=true` to save to local JSON file
- **Deploy**: Render (Web Service)

## 🚀 Quick Start (Local)

```bash
# 1. Clone and enter
git clone <your-repo>
cd pookie-pad

# 2. Install dependencies
npm install

# 3. Set required env var (generate a random string)
export ROOM_SALT="$(openssl rand -hex 32)"

# 4. Optional: set a global site password
# export SITE_PASSWORD="our-secret-password"

# 5. Start server
npm start

# 6. Open http://localhost:3000
```

## 🌐 Deploy on Render

### Option A: Blueprint (render.yaml)
1. Push this repo to GitHub
2. Go to [render.com](https://render.com) → **New** → **Blueprint**
3. Connect your repo — Render will read `render.yaml` and configure everything
4. Set `SITE_PASSWORD` in the dashboard if you want a global gate
5. Deploy!

### Option B: Manual Web Service
1. Push this repo to GitHub
2. On Render → **New** → **Web Service**
3. Connect your repo
4. Settings:
   - **Runtime**: Node
   - **Build Command**: `npm install`
   - **Start Command**: `node server.js`
   - **Health Check Path**: `/healthz`
5. Environment Variables:
   - `NODE_VERSION` = `20`
   - `ROOM_SALT` = (generate a random 64-char hex string, or use Render's "Generate Value")
   - `SITE_PASSWORD` = (optional, your global password)
   - `PERSIST_MESSAGES` = `false` (or `true` to persist to disk)
6. Deploy!

### After Deploy
- Share the **service URL** + your **secret room code** with your friend(s)
- On Render's free plan, the service **sleeps after 15 min of inactivity** — first load takes ~30–60s
- Messages are **in-memory** — they reset on restart/redeploy
- For 24/7 uptime: upgrade to a paid plan or use a free uptime pinger (e.g., UptimeRobot)

### WebSockets on Render
✅ Works out of the box! Render's proxy supports WebSocket upgrades automatically. No extra config needed.

## 📱 Install as an App

### iOS (Safari)
1. Open the URL in Safari
2. Tap **Share** (square with arrow up)
3. Scroll down → **Add to Home Screen**
4. Name it "Pookie Pad" → **Add**

### Android (Chrome)
1. Open the URL in Chrome
2. Tap menu (⋮) → **Install app** / **Add to Home Screen**
3. Confirm

Now it lives on your home screen like a native app! 📲

## 🔧 Configuration

Edit the `CONFIG` object at the top of `server.js`:

```js
const CONFIG = {
  APP_NAME: "Pookie Pad",           // Change the app name here
  MAX_USERS_PER_ROOM: 4,            // Max people per room
  MAX_MESSAGE_LENGTH: 1000,         // Character limit
  MAX_DOODLE_SIZE: 200 * 1024,      // ~200KB for doodles/images
  RATE_LIMIT_WINDOW_MS: 5000,       // Rate limit window
  RATE_LIMIT_MAX_MESSAGES: 8,       // Max messages per window
  MESSAGE_HISTORY_LIMIT: 200,       // Messages kept in memory
  ROOM_CLEANUP_DELAY_MS: 3600000,   // 1 hour after last user leaves
};
```

## 🎨 Themes

| Theme | Palette |
|-------|---------|
| **Strawberry Milk** | Pink, lavender, mint, butter |
| **Matcha Latte** | Sage, cream, moss, pistachio |
| **Blueberry Cloud** | Sky, periwinkle, cloud, lavender |
| **Lavender Dream** | Lilac, thistle, pearl, mauve |
| **Peach Soda** | Peach, coral, apricot, cream |
| **Midnight Candy** | Dark mode with candy accents |

Saved in localStorage, syncs across tabs.

## 🛡 Privacy & Security

- **No accounts, no database** — rooms created on first join, deleted 1hr after last leave
- **Room codes hashed** — SHA-256 with server secret (`ROOM_SALT`), never logged
- **Rate limited** — 8 messages per 5 seconds per connection
- **XSS safe** — All user content rendered via `textContent`, never `innerHTML`
- **CSP headers** — Helmet with strict policy (only Google Fonts allowed externally)
- **No index/no follow** — `robots.txt` + meta tags block search engines
- **Panic button** — "Clear chat" wipes everything for everyone instantly

## 📁 Project Structure

```
pookie-pad/
├─ server.js              # Express + Socket.IO server
├─ package.json           # Dependencies
├─ render.yaml            # Render Blueprint config
├─ README.md              # This file
├─ .gitignore
└─ public/
   ├─ index.html          # Single HTML entry point
   ├─ css/
   │  ├─ base.css        # Reset, variables, utilities
   │  ├─ themes.css      # All 6 theme definitions
   │  ├─ chat.css        # Chat screen styles
   │  └─ doodle.css      # Doodle canvas styles
   ├─ js/
   │  ├─ app.js          # Main entry, routing, init
   │  ├─ socket-client.js# Socket.IO wrapper, events
   │  ├─ chat-ui.js      # Chat rendering, bubbles, reactions
   │  ├─ doodle.js       # Canvas drawing, live collaboration
   │  ├─ stickers.js     # Sticker definitions, picker
   │  ├─ effects.js      # Confetti, hearts, sparkles, sounds
   │  └─ settings.js     # Theme, preferences, localStorage
   ├─ manifest.webmanifest # PWA manifest
   ├─ sw.js              # Service worker (app shell only)
   ├─ robots.txt         # Disallow all
   └─ icons/
      └─ icon.svg        # App icon (SVG)
```

## 🎮 Keyboard Shortcuts

| Key | Action |
|-----|--------|
| `Enter` | Send message |
| `Shift+Enter` | New line |
| `/` | Focus composer (when not typing) |
| `Escape` | Close modals, clear selection |
| `↑` | Edit last message (own) |

## 🥚 Easter Eggs (Slash Commands)

Type these in chat and press Enter:

| Command | Effect |
|---------|--------|
| `/hug` | Animated hug bubbles |
| `/confetti` | Confetti blast |
| `/shrug` | ¯\\_(ツ)_/¯ |
| `/tableflip` | (╯°□°)╯︵ ┻━┻ |
| `/unflip` | ┬─┬ノ(ಠ_ಠノ) |
| `/poke` | Sends a poke |
| `/heart` | Sends floating heart |

## 🐛 Troubleshooting

| Issue | Fix |
|-------|-----|
| "Room is full" | Max 4 users per room. Wait for someone to leave. |
| Messages not sending | Check network tab — WebSocket may be blocked on corp WiFi |
| Doodle canvas blank | Try refreshing; ensure `touch-action: none` works on mobile |
| Service sleeping on Render | Free tier sleeps after 15 min. First load = cold start (~30s). |
| "Incorrect site password" | Check `SITE_PASSWORD` env var matches exactly (case-sensitive) |

## 💡 5 Cute Ideas for Next Version

1. **Voice notes** — Hold 🎤 to record, send as playable bubble (WebAudio + MediaRecorder)
2. **Shared playlist** — YouTube/Spotify links auto-embed, sync playback position
3. **Countdown timer** — Days until next hangout, shows in header with 🎂 confetti on day
4. **Photo booth strips** — Take 4 photos, auto-arrange into a vertical strip sticker
5. **Daily question** — "What made you smile today?" prompt at configurable time

---

Made with 💖 for best friends everywhere.  
**Pookie Pad** — your tiny private world. 🎀✨