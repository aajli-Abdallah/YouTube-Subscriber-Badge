# YouTube Subscriber Badge v3.0.1

![Version](https://img.shields.io/badge/version-3.0.1-red.svg)
![Manifest](https://img.shields.io/badge/manifest-v3-blue.svg)
![Platform](https://img.shields.io/badge/platform-Chrome%20%7C%20Edge%20%7C%20Brave-green.svg)

A lightweight, high-performance, API-key-free browser extension that displays subscriber counts and creator insights across YouTube feeds, watch sidebar, and comments — plus instant right-click YouTube search and interactive creator profile cards.

---

## 🚀 What's New in v3.0.1

- 🎬 **Direct Quick Access Navigation**: The hover card now features interactive direct-access buttons:
  - **🎬 Videos**: Jump directly to the channel's `/videos` tab.
  - **⚡ Shorts**: View the creator's `/shorts` catalog.
  - **📑 Playlists**: Browse curated `/playlists`.
  - **💬 Community**: Read recent `/community` posts.
  - **📋 One-Click Copy Link**: Instantly copy the channel's clean URL to your clipboard with animated confirmation.
- 🖼️ **Rich Creator Profile Cards**:
  - Displays channel avatar/logo, official title, and verified creator checkmark (`✓`).
  - Channel bio/description preview.
  - Expanded stats grid: Subscribers, Total Videos, Total Views, Join Date, and Country/Location.
  - Smooth bridge UX: mouse can freely glide from the badge into the card to click links without premature closing.
- 🔍 **Instant Right-Click YouTube Search**: Highlight any text on any webpage or YouTube, right click, and jump directly to YouTube search results (or filter directly to Channels).
- ⭐ **Small Creator ("Hidden Gem") Highlight**: Optional toggle in settings that gives rising creators under 10K subscribers a subtle emerald glow and star badge.
- ⚡ **Battery & Performance Optimization**: `IntersectionObserver` lazy loading and background tab hibernation (`document.hidden`).
- 🧹 **Smart Cache Auto-Pruning**: Automatic purge of stale cache records older than 7 days.

---

## ✨ Full Feature Overview

- 📊 **Universal Subscriber Badges**: Badges appear on home feed cards, watch sidebar recommendations, search results, and comments.
- ⚙️ **Interactive Settings Dashboard**:
  - Master toggle to quickly turn badges on or off.
  - Granular display surface toggles (Home, Search, Sidebar, Comments).
  - Right-click search preferences (channels-only submenu, open in background/foreground).
  - Multiple badge formats: `👥 12.3K`, `12.3K subs`, or compact `12.3K`.
  - Cache management dashboard with live channel count and manual "Clear Cache" button.
- 🏆 **Milestone Tier Color-Coding**:
  - 🥉 **Bronze**: &lt; 10K subscribers
  - 🥈 **Silver**: 10K – 100K subscribers
  - 🥇 **Gold**: 100K – 1M subscribers
  - 💎 **Diamond**: 1M+ subscribers
- 💬 **Comments Section Integration**: Automatically shows subscriber counts for comment authors.
- 🚀 **High Performance & Resilience**:
  - Deep-scans modern YouTube Web Components & open Shadow DOM.
  - Multi-pattern regex extraction with fallback support for modern and legacy YouTube channel URLs (`/@handle`, `/channel/`, `/c/`, `/user/`).
  - Network-safe rate limiting with exponential backoff on HTTP 429.
  - Local caching with 6-hour TTL (`chrome.storage.local`).
- 🎨 **Official Extension Branding**: Custom-designed icons (16px, 32px, 48px, 128px) with native light & dark theme integration.

---

## 📦 Installation

### Option 1: Load Unpacked in Developer Mode (Fastest)
1. Download or clone this repository to your computer:
   ```bash
   git clone https://github.com/aajli-Abdallah/YouTube-Subscriber-Badge.git
   ```
2. Open your browser extension manager:
   - Chrome: `chrome://extensions`
   - Edge: `edge://extensions`
   - Brave: `brave://extensions`
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the `YouTube-Subscriber-Badge` folder.

---

## 🛠️ How It Works

YouTube doesn't embed subscriber counts directly into suggested feed cards or comments. This extension:
1. Performs background same-origin requests to the channel's public `/about` page (no Google API key or quota needed).
2. Parses public metadata using multi-layer regex fallbacks (subscriber count, video count, joined date).
3. Caches counts per-channel in `chrome.storage.local` to minimize network overhead.
4. Uses `IntersectionObserver` to only fetch data for cards as they enter the screen.
5. Throttles concurrent requests with rate-limiting protection.
6. Dynamically injects styled badges under channel titles and inline next to comment usernames.
7. Registers a background service worker for instant right-click context menu searches anywhere on the web.

---

## 📂 Project Structure

```text
YouTube-Subscriber-Badge/
├── background.js         # Manifest V3 service worker (context menu & auto-pruning)
├── icons/
│   ├── icon16.png        # 16x16 toolbar icon
│   ├── icon32.png        # 32x32 retina icon
│   ├── icon48.png        # 48x48 extensions management icon
│   └── icon128.png       # 128x128 webstore / high-res icon
├── popup/
│   ├── popup.html        # Settings dashboard markup
│   ├── popup.css         # Modern YouTube-themed styling
│   └── popup.js          # Settings persistence & cache manager
├── content.js            # Core scanner, scraper, cache, lazy loader, & DOM injector
├── styles.css            # Badge styles, animations, milestone tiers, & tooltip styling
├── manifest.json         # Manifest V3 extension configuration
└── README.md             # Documentation
```

---

## 🔒 Permissions

- `storage`: Required for saving user preferences and caching channel counts locally.
- `contextMenus`: Required for right-click text selection search shortcuts.
- `https://www.youtube.com/*`: Required to inject badges and fetch public channel metadata.
- **No external API keys, tracking, analytics, or third-party servers.**
