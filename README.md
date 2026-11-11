# YouTube Subscriber Badge

<p align="center">
  <strong>Instant YouTube subscriber counts, video online age badges, and interactive creator cards without an API key.</strong>
</p>

<p align="center">
  <a href="https://github.com/aajli-Abdallah/YouTube-Subscriber-Badge/releases/tag/v3.0.2">
    <img src="https://img.shields.io/badge/Release-v3.0.2-red.svg" alt="Release">
  </a>
  <img src="https://img.shields.io/badge/Platform-Chrome%20%7C%20Edge%20%7C%20Brave-green.svg" alt="Platform">
  <img src="https://img.shields.io/badge/UI-Manifest%20V3%20%7C%20Vanilla%20JS-blue.svg" alt="Technology">
  <img src="https://img.shields.io/badge/Privacy-100%25%20Client--Side%20%7C%20Zero%20Telemetry-success.svg" alt="Privacy">
  <img src="https://img.shields.io/badge/License-Copyright%20%C2%A9%202026%20AAJLI%20Abdallah-lightgrey.svg" alt="License">
</p>

---

## 📖 Table of Contents

- [💡 Highlights & Principles](#-highlights--principles)
- [🎯 Key Features](#-key-features)
- [🎨 Design & User Experience](#-design--user-experience)
- [🔒 Privacy & Offline First](#-privacy--offline-first)
- [🏗️ Technical Architecture](#-technical-architecture)
- [📦 Installation & Setup](#-installation--setup)
- [📚 Documentation & Blueprint](#-documentation--blueprint)
- [📦 Changelog & Releases](#-changelog--releases)
- [🗺️ Roadmap](#-roadmap)
- [👤 Author](#-author)

---

## 💡 Highlights & Principles

- **Zero API Keys & Quota-Free**: Discovers public creator subscriber counts and video online age without requiring Google Cloud credentials or billing accounts.
- **100% Client-Side & Private**: All data is parsed in-browser directly from same-origin YouTube endpoints and stored in local extension storage with zero telemetry or third-party servers.
- **Side-by-Side Unified Badges**: Subscriber counts and video online age appear in a unified, neatly aligned badge group right below channel headers and beside video titles.
- **Battery & Hardware Efficient**: Employs `IntersectionObserver` lazy loading and pauses execution when the active browser tab is hidden.

---

## 🎯 Key Features

### ⏱️ Video Online Age Badge ("Time Online" — New in v3.0.2)
- **Instant Video Age at a Glance**: Placed directly beside the subscriber count badge to show how long the video has been online (`3h`, `4d`, `1m`/`1mo`, `3y`, `🔴 LIVE`).
- **Dynamic Recency Color Coding**:
  - ⚡ **Fresh (<24 Hours)**: Emerald neon glow (`#34d399`) with `⚡ 3h` or `🔥 45m` icons.
  - 🕒 **Recent (1–6 Days)**: Electric Sky Cyan (`#38bdf8`) with `🕒 4d`.
  - 📅 **Weekly (1–4 Weeks)**: Modern Violet (`#a78bfa`) with `📅 2w`.
  - ⏳ **Monthly (1–11 Months)**: Warm Amber (`#fbbf24`) with `⏳ 1mo` / `⏳ 1m`.
  - 🏛️ **Classic (1+ Years)**: Vintage Rose Gold (`#fb7185`) with `🏛️ 3y`.
  - 🔴 **LIVE / Premieres**: Pulsing Crimson indicator with breathing animation.
- **Interactive Click Toggle**: Click any age badge to toggle between compact (`3h`) and full detailed description (`3 hours ago`).
- **Hover Insights Tooltip**: Shows precise publication timestamp on hover and integrates video age into the creator hover card.

### 🖼️ Interactive Creator Profile Cards
- **Rich Floating Glassmorphic Card**: Hovering over any subscriber badge displays the creator's avatar, official title, and verified channel checkmark (`✓`).
- **4-Metric Insights Grid**: Subscribers, total video count, total views, join date, and public country/location.
- **Bio & Description Snippet**: Instant preview of the channel's description without navigating away.
- **Direct Access Navigation**: One-click pills to jump straight to `/videos`, `/shorts`, `/playlists`, and `/community`.
- **One-Click Link Copy**: Copy channel URL with animated `✅ Copied!` feedback.
- **Hover-Bridge UX**: Allows mouse to glide seamlessly from badge into card.

### 🔍 Right-Click YouTube Search
- **Instant Search on Selection**: Highlight text on any page, right-click, and select **Search YouTube for "..."**.
- **Filter Directly to Channels**: Dedicated submenu to filter search results exclusively to YouTube channels.
- **Foreground / Background Tabs**: Configurable via the settings popup.

### 🏆 Milestone Tier Color-Coding & Highlights
- 🥉 **Bronze**: &lt; 10K subscribers
- 🥈 **Silver**: 10K – 100K subscribers
- 🥇 **Gold**: 100K – 1M subscribers
- 💎 **Diamond**: 1M+ subscribers
- ⭐ **Small Creator Highlight**: Emerald glow for promising rising creators under 10K.

---

## 🎨 Design & User Experience

- **Native YouTube Aesthetics**: Badges and hover cards adapt naturally to YouTube's ambient light and dark themes using CSS variables and backdrop blur (`backdrop-filter: blur(16px)`).
- **Non-Intrusive Layout**: Badges are wrapped inside an ergonomic flex group (`.yt-badge-group`) to prevent visual jitter and keep video cards clean.
- **Interactive Popup Dashboard**: Clean toggle switches for all display locations (Feed, Search, Sidebar, Comments), format radio selectors, milestone color toggles, and cache clearing.

---

## 🔒 Privacy & Offline First

- **0 External Network Requests**: The extension interacts exclusively with `https://www.youtube.com/*`.
- **Zero Telemetry or Analytics**: No user tracking, no analytics pings, no advertising trackers, and no external CDNs.
- **100% Local Persistence**: Cached channel records and preferences reside strictly within `chrome.storage.local`.
- **Auto Cache Pruning**: Background worker automatically prunes stale cached entries older than 7 days and enforces a 1,500-channel limit.

---

## 🏗️ Technical Architecture

- **Manifest**: Chrome Manifest V3
- **Languages**: Modern Vanilla JavaScript (ES2022+), CSS3
- **Core Modules**:
  - `background.js`: Service worker handling context menu actions and storage maintenance.
  - `content.js`: Shadow-DOM-piercing observer, regex scraper, lazy loader, and badge renderer.
  - `styles.css`: Hardware-accelerated transitions, tier animations, and glassmorphic card styling.
  - `popup/`: Settings dashboard controller and storage synchronization.
- **Dependencies**: 0 external runtime dependencies.

---

## 📦 Installation & Setup

1. Clone or download the repository:
   ```bash
   git clone https://github.com/aajli-Abdallah/YouTube-Subscriber-Badge.git
   ```
2. Open your Chromium browser extension manager (`chrome://extensions`, `edge://extensions`, or `brave://extensions`).
3. Enable **Developer mode** in the top right corner.
4. Click **Load unpacked** and select the `YouTube-Subscriber-Badge` directory.

---

## 📚 Documentation & Blueprint

- [`CHANGELOG.md`](./CHANGELOG.md): Comprehensive version-by-version release history.
- [`docs/ROADMAP.md`](./docs/ROADMAP.md): Future architectural milestones and feature backlog.
- [`manifest.json`](./manifest.json): Extension permissions and entrypoint specifications.

---

## 📦 Changelog & Releases

- View the complete changelog in [CHANGELOG.md](./CHANGELOG.md).
- Browse all packaged releases on [GitHub Releases](https://github.com/aajli-Abdallah/YouTube-Subscriber-Badge/releases).

---

## 🗺️ Roadmap

- [x] **v1.0.0**: Core subscriber scraping without API keys.
- [x] **v2.0.0**: Multi-surface injection, milestone tiers, and settings popup.
- [x] **v3.0.0**: Right-click search, small creator highlight, background cache pruner.
- [x] **v3.0.1**: Interactive Creator Profile Cards with avatar, bio, and direct quick access pills.
- [x] **v3.0.2**: Video Online Age Badge ("Time Online") beside subscriber badge with dynamic recency color tiers (`⚡ 3h`, `🕒 4d`, `⏳ 1mo`, `🏛️ 3y`, `🔴 LIVE`), click-to-toggle format, and popup controls.
- [ ] **Custom Recency Intervals**: User-configurable thresholds for age color tiers.
- [ ] **Firefox / Safari Port**: Cross-browser packaging for Mozilla AMO and Safari.

---

## 👤 Author

**AAJLI Abdallah**  
- 📧 Email: [ingenieur.aajli@gmail.com](mailto:ingenieur.aajli@gmail.com)  
- 🐙 GitHub: [@aajli-Abdallah](https://github.com/aajli-Abdallah)  
- 🌐 Website: [aajli.com](https://aajli.com)  

© 2026 AAJLI Abdallah. All rights reserved.
