# Changelog

All notable changes to the **YouTube Subscriber Badge** extension are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [3.0.2] - 2026-11-10

### 🚀 Added
- **Video Online Age Badge ("Time Online")**:
  - Dynamically displays how long each video has been online (`3h`, `4d`, `1m`/`1mo`, `3y`, `🔴 LIVE`) right beside the subscriber count badge.
  - Multi-tiered recency color styling:
    - ⚡ **Fresh (<24h)**: Vibrant Emerald glow (`#34d399`) with `⚡ 3h` or `🔥 45m` indicators.
    - 🕒 **Recent (1–6d)**: Sky Cyan (`#38bdf8`) with `🕒 4d`.
    - 📅 **Weekly (1–4w)**: Electric Violet (`#a78bfa`) with `📅 2w`.
    - ⏳ **Monthly (1–11mo)**: Warm Amber (`#fbbf24`) with `⏳ 1mo` / `⏳ 1m`.
    - 🏛️ **Classic (1y+)**: Vintage Rose Gold (`#fb7185`) with `🏛️ 3y`.
    - 🔴 **LIVE / Premieres**: Pulsing Crimson alert with breathing animation.
- **Click-to-Toggle Age Format**:
  - Clicking any video age badge toggles between compact format (`3h`, `4d`) and full detailed description (`3 hours ago`).
- **Hover Insights Tooltip**:
  - Shows full published timestamp and status on hover (`title="⚡ Fresh Release • Uploaded: 3 hours ago (Click to toggle format)"`).
  - Added video age integration directly into the interactive creator hover profile card.
- **Settings Dashboard Controls (Popup)**:
  - Master toggle for video age badge (`showVideoAge`).
  - Format radio selector: `⚡ Creative (⚡ 3h)`, `Compact (3h, 4d, 1m, 3y)`, or `Descriptive (3h ago)`.
  - Recency color-coding toggle with interactive legend preview.
- **Multilingual Relative Age Support**:
  - Regex parser supporting English, French, Spanish, German, Portuguese, Italian, Chinese, Japanese, Korean, Arabic, and ISO absolute dates.

### ⚡ Optimized
- Unified `.yt-badge-group` flex container ensuring channel subscriber badges and video online age badges remain neatly aligned side-by-side across all YouTube display surfaces.
- Multi-attempt DOM extraction with progressive retry to capture video timestamps even when YouTube hydrates metadata asynchronously.

---

## [3.0.1] - 2026-09-24

### 🚀 Added
- **Interactive Creator Profile Cards**:
  - Hovering over subscriber badge opens a floating glassmorphic profile card.
  - Channel avatar, verified creator badge (`✓`), bio/description snippet, and 4-metric stats grid (Subscribers, Videos, Total Views, Join Date, Country).
- **Direct Quick Access Navigation**:
  - One-click navigation pills to jump directly to `/videos`, `/shorts`, `/playlists`, `/community`.
  - Instant one-click copy button for channel URLs with animated `✅ Copied!` confirmation.
  - Hover-bridge UX allowing mouse to glide smoothly from badge into the card.

---

## [3.0.0] - 2026-09-24

### 🚀 Added
- **Right-Click YouTube Search**:
  - Highlight any text anywhere on the web, right-click, and search YouTube instantly.
  - Dedicated "Search Channels for..." context menu submenu.
  - Background tab or foreground tab opening preferences.
- **Background Service Worker (`background.js`)**:
  - Automated local cache auto-pruning (7-day TTL, 1500 channel cap).
- **Small Creator Highlight**:
  - Emerald glow and star (`⭐`) for rising creators with under 10K subscribers.
- **IntersectionObserver Lazy Loading**:
  - Throttled scraping that only queries channels when visible in the viewport.
- **Tab Hibernation**:
  - Automatic pause of background scans when tab is hidden (`document.hidden`).

---

## [2.0.0] - 2026-09-14

### 🚀 Added
- **Universal Multi-Surface Injection**: Support for Home Feed, Search Results, Watch Sidebar, and Comments.
- **Milestone Tier Badges**: Color-coded Bronze, Silver, Gold, and Diamond tiers.
- **Extension Settings Dashboard**: Full popup controller with customizable badge format (`👥 12.3K`, `12.3K subs`, `12.3K`).
- **Local Storage Caching**: In-browser caching to prevent redundant channel queries.

---

## [1.0.3] - 2026-09-08

### 🚀 Added
- Initial public release displaying channel subscriber count badges on YouTube video cards without requiring a Google API key.
