// YouTube Subscriber Badge v3.0.2
// Displays channel subscriber counts, milestone badges, creator insights,
// video online age badges, and rich interactive hover cards with direct access
// to videos, shorts, playlists, and community posts on YouTube without requiring an API key.

(() => {
  const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours for valid counts
  const ERROR_RETRY_TTL_MS = 2 * 60 * 1000; // 2 minutes retry for network errors
  const MAX_CONCURRENT_FETCHES = 2;
  const FETCH_SPACING_MS = 200;
  const MAX_LINK_RETRIES = 10;
  const LINK_RETRY_DELAY_MS = 300;
  const RESCAN_INTERVAL_MS = 2000;
  const DEBOUNCE_MUTATION_MS = 200;

  const DEBUG = false;

  const DEFAULT_SETTINGS = {
    masterEnabled: true,
    showOnFeed: true,
    showOnSearch: true,
    showOnSidebar: true,
    showOnComments: true,
    badgeFormat: 'emoji', // 'emoji' | 'label' | 'compact'
    colorTiers: true,
    contextMenuSearch: true,
    searchChannelsOnly: true,
    openSearchInBackground: false,
    highlightSmallCreators: false,
    showTooltips: true,
    showVideoAge: true,
    videoAgeFormat: 'creative', // 'creative' | 'compact' | 'descriptive'
    colorAgeTiers: true
  };

  let currentSettings = Object.assign({}, DEFAULT_SETTINGS);

  const RENDERER_SELECTOR = [
    // Video cards
    'ytd-compact-video-renderer', // watch-page sidebar (legacy)
    'ytd-video-renderer', // search results (legacy)
    'ytd-rich-item-renderer', // home page grid (legacy wrapper)
    'ytd-grid-video-renderer', // channel/grid pages (legacy)
    'ytd-reel-item-renderer', // shorts shelf (legacy)
    'yt-lockup-view-model', // modern unified video card (sidebar, grid, search)
    'ytm-shorts-lockup-view-model', // shorts
    'ytm-shorts-lockup-view-model-v2', // shorts v2
    'grid-shelf-view-model', // shelf items
    'ytd-channel-renderer', // search channel cards
    // Comments
    'ytd-comment-view-model', // modern comments
    'ytd-comment-thread-renderer' // legacy comment threads
  ].join(', ');

  function log(...args) {
    if (DEBUG) console.debug('[yt-subs-badge]', ...args);
  }

  function escapeHtml(str) {
    if (!str) return '';
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // ---------------------------------------------------------------------
  // Settings Management
  // ---------------------------------------------------------------------

  function loadSettings() {
    try {
      chrome.storage.local.get(['yt_subs_settings'], (result) => {
        if (result && result.yt_subs_settings) {
          currentSettings = Object.assign({}, DEFAULT_SETTINGS, result.yt_subs_settings);
        }
        applySettingsToAllBadges();
      });
    } catch {
      /* Extension context may be invalidated during reload */
    }
  }

  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes.yt_subs_settings) {
        currentSettings = Object.assign({}, DEFAULT_SETTINGS, changes.yt_subs_settings.newValue || {});
        applySettingsToAllBadges();
      }
    });
  } catch {
    /* ignore */
  }

  function isSurfaceEnabled(surface) {
    if (!currentSettings.masterEnabled) return false;
    if (surface === 'feed') return currentSettings.showOnFeed;
    if (surface === 'search') return currentSettings.showOnSearch;
    if (surface === 'sidebar') return currentSettings.showOnSidebar;
    if (surface === 'comments') return currentSettings.showOnComments;
    return true;
  }

  function parseSubscriberCount(str) {
    if (!str) return null;
    const clean = str.trim().toUpperCase().replace(/,/g, '');
    const match = clean.match(/^([\d.]+)\s*([KMB])?$/);
    if (!match) return null;
    const val = parseFloat(match[1]);
    if (isNaN(val)) return null;
    const multiplier = match[2];
    if (multiplier === 'K') return val * 1e3;
    if (multiplier === 'M') return val * 1e6;
    if (multiplier === 'B') return val * 1e9;
    return val;
  }

  function getSubscriberTier(num) {
    if (num === null || num === undefined) return null;
    if (num < 10000) return 'bronze';
    if (num < 100000) return 'silver';
    if (num < 1000000) return 'gold';
    return 'diamond';
  }

  function getTierLabel(tier) {
    switch (tier) {
      case 'bronze': return '🥉 Bronze Creator (<10K)';
      case 'silver': return '🥈 Silver Creator (10K–100K)';
      case 'gold': return '🥇 Gold Creator (100K–1M)';
      case 'diamond': return '💎 Diamond Creator (1M+)';
      default: return 'Creator';
    }
  }

  function formatBadgeText(rawSubs) {
    if (!rawSubs) return '';
    switch (currentSettings.badgeFormat) {
      case 'label':
        return `${rawSubs} subs`;
      case 'compact':
        return rawSubs;
      case 'emoji':
      default:
        return `👥 ${rawSubs}`;
    }
  }

  function applySettingsToBadge(badge) {
    if (!badge || !badge.isConnected) return;
    const surface = badge.dataset.surface || 'feed';
    const enabled = isSurfaceEnabled(surface);

    if (!enabled) {
      badge.classList.add('yt-subs-badge-hidden');
      return;
    }
    badge.classList.remove('yt-subs-badge-hidden');

    const subs = badge.dataset.subs;
    if (!subs) return;

    badge.textContent = formatBadgeText(subs);

    // Remove existing tier & highlight classes
    badge.classList.remove(
      'yt-subs-tier-bronze',
      'yt-subs-tier-silver',
      'yt-subs-tier-gold',
      'yt-subs-tier-diamond',
      'yt-subs-highlight-small'
    );

    const count = parseSubscriberCount(subs);
    const tier = getSubscriberTier(count);

    if (currentSettings.colorTiers && tier) {
      badge.classList.add(`yt-subs-tier-${tier}`);
    }

    if (currentSettings.highlightSmallCreators && count !== null && count < 10000) {
      badge.classList.add('yt-subs-highlight-small');
    }
  }

  function applySettingsToAllBadges() {
    const badges = document.querySelectorAll('.yt-subs-badge');
    badges.forEach(applySettingsToBadge);

    const ageBadges = document.querySelectorAll('.yt-video-age-badge');
    ageBadges.forEach(applySettingsToAgeBadge);
  }

  // ---------------------------------------------------------------------
  // Video Online Age Engine (v3.0.2)
  // ---------------------------------------------------------------------

  function parseVideoAge(str) {
    if (!str || typeof str !== 'string') return null;
    const s = str.trim();
    if (!s) return null;

    // 1. Live stream detection
    if (/^(?:🔴\s*)?(?:LIVE|EN DIRECT|EN VIVO|DIRECTO|STREAMING NOW)\b/i.test(s)) {
      return { value: 0, unit: 'live', display: '🔴 LIVE', full: 'Streaming live now', type: 'live' };
    }

    // 2. Upcoming Premiere
    let m = s.match(/(?:Premieres in|Premiere dans|Estreno en)\s+(\d+)\s*(hour|hr|h|day|d|minute|min|m)s?/i);
    if (m) {
      const val = parseInt(m[1], 10);
      const raw = m[2].toLowerCase();
      const u = raw.startsWith('h') ? 'h' : (raw.startsWith('d') ? 'd' : 'm');
      return { value: val, unit: u, display: `in ${val}${u}`, full: m[0].trim(), type: 'fresh' };
    }

    // 3. Just now / seconds ago
    if (/just now|moments ago|à l'instant|hace un momento/i.test(s)) {
      return { value: 0, unit: 'm', display: 'now', full: 'Just now', type: 'fresh' };
    }

    // 4. English & Compact (e.g. "3 hours ago", "4 days ago", "1 month ago", "3 years ago", "Streamed 2 days ago", "3h ago", "4d ago", etc.)
    m = s.match(/(?:Streamed(?:\s+live)?|Premiered)?\s*(\d+)\s*(second|sec|s|minute|min|m|hour|hr|h|day|d|week|wk|w|month|mo|year|yr|y)s?\s*ago/i);
    if (m) {
      const val = parseInt(m[1], 10);
      const raw = m[2].toLowerCase();
      let unit = 'm';
      let type = 'fresh';

      if (raw.startsWith('sec') || raw === 's') {
        unit = 's';
        type = 'fresh';
      } else if (raw.startsWith('min') || raw === 'm') {
        unit = 'm';
        type = 'fresh';
      } else if (raw.startsWith('h')) {
        unit = 'h';
        type = val <= 24 ? 'fresh' : 'recent';
      } else if (raw.startsWith('d')) {
        unit = 'd';
        type = val <= 6 ? 'recent' : 'weekly';
      } else if (raw.startsWith('w')) {
        unit = 'w';
        type = 'weekly';
      } else if (raw.startsWith('mo')) {
        unit = 'mo';
        type = 'monthly';
      } else if (raw.startsWith('y')) {
        unit = 'y';
        type = 'classic';
      }

      return { value: val, unit, display: `${val}${unit}`, full: m[0].trim(), type };
    }

    // 5. French: "il y a 3 heures", "il y a 4 jours", "il y a 1 mois", "il y a 2 ans"
    m = s.match(/il y a\s+(\d+)\s*(seconde|minute|heure|jour|semaine|mois|an|année)s?/i);
    if (m) {
      const val = parseInt(m[1], 10);
      const u = m[2].toLowerCase();
      let unit = 'h';
      let type = 'recent';
      if (u.startsWith('sec')) { unit = 's'; type = 'fresh'; }
      else if (u.startsWith('min')) { unit = 'm'; type = 'fresh'; }
      else if (u.startsWith('heur')) { unit = 'h'; type = val <= 24 ? 'fresh' : 'recent'; }
      else if (u.startsWith('jour')) { unit = 'd'; type = val <= 6 ? 'recent' : 'weekly'; }
      else if (u.startsWith('sem')) { unit = 'w'; type = 'weekly'; }
      else if (u.startsWith('moi')) { unit = 'mo'; type = 'monthly'; }
      else if (u.startsWith('an')) { unit = 'y'; type = 'classic'; }
      return { value: val, unit, display: `${val}${unit}`, full: m[0].trim(), type };
    }

    // 6. Spanish: "hace 3 horas", "hace 4 días", "hace 1 mes", "hace 3 años"
    m = s.match(/hace\s+(\d+)\s*(segundo|minuto|hora|día|dia|semana|mes|año)s?/i);
    if (m) {
      const val = parseInt(m[1], 10);
      const u = m[2].toLowerCase();
      let unit = 'h';
      let type = 'recent';
      if (u.startsWith('seg')) { unit = 's'; type = 'fresh'; }
      else if (u.startsWith('min')) { unit = 'm'; type = 'fresh'; }
      else if (u.startsWith('hor')) { unit = 'h'; type = val <= 24 ? 'fresh' : 'recent'; }
      else if (u.startsWith('d')) { unit = 'd'; type = val <= 6 ? 'recent' : 'weekly'; }
      else if (u.startsWith('sem')) { unit = 'w'; type = 'weekly'; }
      else if (u.startsWith('mes')) { unit = 'mo'; type = 'monthly'; }
      else if (u.startsWith('a')) { unit = 'y'; type = 'classic'; }
      return { value: val, unit, display: `${val}${unit}`, full: m[0].trim(), type };
    }

    // 7. German: "vor 3 Stunden", "vor 4 Tagen", "vor 1 Monat", "vor 2 Jahren"
    m = s.match(/vor\s+(\d+)\s*(sekunde|minute|stunde|tag|woche|monat|jahr)(?:n|en)?/i);
    if (m) {
      const val = parseInt(m[1], 10);
      const u = m[2].toLowerCase();
      let unit = 'h';
      let type = 'recent';
      if (u.startsWith('sek')) { unit = 's'; type = 'fresh'; }
      else if (u.startsWith('min')) { unit = 'm'; type = 'fresh'; }
      else if (u.startsWith('stu')) { unit = 'h'; type = val <= 24 ? 'fresh' : 'recent'; }
      else if (u.startsWith('tag')) { unit = 'd'; type = val <= 6 ? 'recent' : 'weekly'; }
      else if (u.startsWith('woch')) { unit = 'w'; type = 'weekly'; }
      else if (u.startsWith('mon')) { unit = 'mo'; type = 'monthly'; }
      else if (u.startsWith('jah')) { unit = 'y'; type = 'classic'; }
      return { value: val, unit, display: `${val}${unit}`, full: m[0].trim(), type };
    }

    // 8. CJK (Chinese / Japanese / Korean)
    m = s.match(/(\d+)\s*(時間前|小时前|小時前|시간\s*전)/);
    if (m) {
      const val = parseInt(m[1], 10);
      return { value: val, unit: 'h', display: `${val}h`, full: m[0], type: val <= 24 ? 'fresh' : 'recent' };
    }
    m = s.match(/(\d+)\s*(日前|天前|일\s*전)/);
    if (m) {
      const val = parseInt(m[1], 10);
      return { value: val, unit: 'd', display: `${val}d`, full: m[0], type: val <= 6 ? 'recent' : 'weekly' };
    }
    m = s.match(/(\d+)\s*(週間前|周前|주\s*전)/);
    if (m) {
      const val = parseInt(m[1], 10);
      return { value: val, unit: 'w', display: `${val}w`, full: m[0], type: 'weekly' };
    }
    m = s.match(/(\d+)\s*(か月前|個月前|个月前|개월\s*전)/);
    if (m) {
      const val = parseInt(m[1], 10);
      return { value: val, unit: 'mo', display: `${val}mo`, full: m[0], type: 'monthly' };
    }
    m = s.match(/(\d+)\s*(年前|년\s*전)/);
    if (m) {
      const val = parseInt(m[1], 10);
      return { value: val, unit: 'y', display: `${val}y`, full: m[0], type: 'classic' };
    }

    // 9. Absolute date fallback
    const parsedDate = Date.parse(s);
    if (!isNaN(parsedDate) && parsedDate < Date.now() && parsedDate > Date.parse('2005-01-01')) {
      const diffMs = Date.now() - parsedDate;
      const diffDays = Math.floor(diffMs / (24 * 60 * 60 * 1000));
      const diffHours = Math.floor(diffMs / (60 * 60 * 1000));
      const diffMonths = Math.floor(diffDays / 30.4375);
      const diffYears = Math.floor(diffDays / 365.25);

      if (diffYears >= 1) return { value: diffYears, unit: 'y', display: `${diffYears}y`, full: s, type: 'classic' };
      if (diffMonths >= 1) return { value: diffMonths, unit: 'mo', display: `${diffMonths}mo`, full: s, type: 'monthly' };
      if (diffDays >= 7) {
        const weeks = Math.floor(diffDays / 7);
        return { value: weeks, unit: 'w', display: `${weeks}w`, full: s, type: 'weekly' };
      }
      if (diffDays >= 1) return { value: diffDays, unit: 'd', display: `${diffDays}d`, full: s, type: diffDays <= 6 ? 'recent' : 'weekly' };
      if (diffHours >= 1) return { value: diffHours, unit: 'h', display: `${diffHours}h`, full: s, type: 'fresh' };
      return { value: 0, unit: 'm', display: 'now', full: s, type: 'fresh' };
    }

    return null;
  }

  function findVideoAge(container) {
    if (!container) return null;

    // 1. Live stream indicators
    const isLive = container.querySelector(
      '.badge-style-type-live-now, [aria-label*="LIVE"], .yt-badge-shape-wiz--thumbnail-live, ytd-thumbnail-overlay-time-status-renderer[overlay-style="LIVE"]'
    );
    if (isLive) {
      return { value: 0, unit: 'live', display: '🔴 LIVE', full: 'Streaming live now', type: 'live' };
    }

    // 2. Metadata line items & spans (standard YouTube cards & modern view models)
    const metaSpans = deepQueryAll(container, [
      '#metadata-line span',
      '.inline-metadata-item',
      '.yt-content-metadata-view-model-wiz__metadata-text',
      'yt-content-metadata-view-model span',
      'ytd-video-meta-block #metadata-line span',
      'span#video-info',
      'div#metadata span'
    ].join(', '));

    for (const span of metaSpans) {
      const text = span.textContent;
      if (!text) continue;
      const parsed = parseVideoAge(text);
      if (parsed) return parsed;
    }

    // 3. Title / thumbnail aria-label and title attributes
    const titleElements = deepQueryAll(container, [
      'a#video-title',
      'a#video-title-link',
      'h3 a',
      'a.yt-lockup-metadata-view-model-wiz__title',
      'a#thumbnail',
      'ytd-thumbnail a'
    ].join(', '));

    for (const el of titleElements) {
      const aria = el.getAttribute('aria-label');
      if (aria) {
        const parsed = parseVideoAge(aria);
        if (parsed) return parsed;
      }
      const titleAttr = el.getAttribute('title');
      if (titleAttr) {
        const parsed = parseVideoAge(titleAttr);
        if (parsed) return parsed;
      }
    }

    // 4. Watch page header fallback
    if (location.pathname === '/watch') {
      const watchDateEl = document.querySelector(
        '#info-container #info span, #info-strings yt-formatted-string, ytd-watch-metadata #description-inline-expander span'
      );
      if (watchDateEl && watchDateEl.textContent) {
        const parsed = parseVideoAge(watchDateEl.textContent);
        if (parsed) return parsed;
      }
      const metaDate = document.querySelector('meta[itemprop="uploadDate"], meta[itemprop="datePublished"]');
      if (metaDate && metaDate.content) {
        const parsed = parseVideoAge(metaDate.content);
        if (parsed) return parsed;
      }
    }

    return null;
  }

  function formatAgeBadgeText(unit, value, display, type) {
    if (type === 'live') {
      return '🔴 LIVE';
    }

    const format = currentSettings.videoAgeFormat || 'creative';

    if (format === 'compact') {
      return display;
    }

    if (format === 'descriptive') {
      if (unit === 's') return `${value}s ago`;
      if (unit === 'm') return `${value}m ago`;
      if (unit === 'h') return `${value}h ago`;
      if (unit === 'd') return `${value}d ago`;
      if (unit === 'w') return `${value}w ago`;
      if (unit === 'mo') return `${value}mo ago`;
      if (unit === 'y') return `${value}y ago`;
      return `${display} ago`;
    }

    // 'creative' mode: adds recency icons
    let icon = '🕒';
    if (type === 'fresh') {
      icon = (unit === 'm' || (unit === 'h' && value <= 3)) ? '🔥' : '⚡';
    } else if (type === 'recent') {
      icon = '🕒';
    } else if (type === 'weekly') {
      icon = '📅';
    } else if (type === 'monthly') {
      icon = '⏳';
    } else if (type === 'classic') {
      icon = '🏛️';
    }

    return `${icon} ${display}`;
  }

  function updateAgeBadgeContent(badge) {
    if (!badge) return;
    const unit = badge.dataset.ageUnit;
    const value = parseInt(badge.dataset.ageValue || '0', 10);
    const display = badge.dataset.ageDisplay;
    const type = badge.dataset.ageType;
    const full = badge.dataset.ageFull || display;

    badge.textContent = formatAgeBadgeText(unit, value, display, type);

    let statusDesc = 'Online';
    if (type === 'fresh') statusDesc = '⚡ Fresh Release';
    else if (type === 'recent') statusDesc = '🕒 Recent Video';
    else if (type === 'weekly') statusDesc = '📅 Published this month';
    else if (type === 'monthly') statusDesc = '⏳ Published months ago';
    else if (type === 'classic') statusDesc = '🏛️ Classic Evergreen Video';
    else if (type === 'live') statusDesc = '🔴 Streaming Live';

    badge.title = `${statusDesc} • Uploaded: ${full} (Click to toggle format)`;
  }

  function createVideoAgeBadge(ageInfo, surface, container) {
    const badge = document.createElement('span');
    badge.className = 'yt-video-age-badge';
    badge.dataset.surface = surface;
    badge.dataset.ageValue = ageInfo.value;
    badge.dataset.ageUnit = ageInfo.unit;
    badge.dataset.ageType = ageInfo.type;
    badge.dataset.ageFull = ageInfo.full;
    badge.dataset.ageDisplay = ageInfo.display;

    updateAgeBadgeContent(badge);

    // Click to toggle between compact ('3h') and full ('3 hours ago')
    badge.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      const isExpanded = badge.dataset.expanded === '1';
      if (isExpanded) {
        badge.dataset.expanded = '0';
        updateAgeBadgeContent(badge);
      } else {
        badge.dataset.expanded = '1';
        badge.textContent = `⏱️ ${badge.dataset.ageFull}`;
      }
    });

    return badge;
  }

  function applySettingsToAgeBadge(badge) {
    if (!badge || !badge.isConnected) return;
    const surface = badge.dataset.surface || 'feed';
    const enabled = isSurfaceEnabled(surface) && currentSettings.showVideoAge;

    if (!enabled) {
      badge.classList.add('yt-subs-badge-hidden');
      return;
    }
    badge.classList.remove('yt-subs-badge-hidden');

    if (badge.dataset.expanded !== '1') {
      updateAgeBadgeContent(badge);
    }

    badge.classList.remove(
      'yt-age-tier-fresh',
      'yt-age-tier-recent',
      'yt-age-tier-weekly',
      'yt-age-tier-monthly',
      'yt-age-tier-classic',
      'yt-age-tier-live'
    );

    const type = badge.dataset.ageType;
    if (currentSettings.colorAgeTiers && type) {
      badge.classList.add(`yt-age-tier-${type}`);
    }
  }

  function tryAttachVideoAgeBadge(group, container, surface, retries = 4) {
    if (!group || !group.isConnected || !container) return null;

    let ageBadge = group.querySelector('.yt-video-age-badge');
    if (ageBadge) {
      applySettingsToAgeBadge(ageBadge);
      return ageBadge;
    }

    const ageInfo = findVideoAge(container);
    if (ageInfo) {
      ageBadge = createVideoAgeBadge(ageInfo, surface, container);
      group.appendChild(ageBadge);
      applySettingsToAgeBadge(ageBadge);
      return ageBadge;
    }

    if (retries > 0) {
      setTimeout(() => {
        if (group && group.isConnected && !group.querySelector('.yt-video-age-badge')) {
          tryAttachVideoAgeBadge(group, container, surface, retries - 1);
        }
      }, 300);
    }

    return null;
  }

  // ---------------------------------------------------------------------
  // Shadow-DOM-piercing query helper
  // ---------------------------------------------------------------------

  function deepQueryAll(root, selector) {
    const out = [];
    const stack = [root];
    while (stack.length) {
      const node = stack.pop();
      if (!node || !node.querySelectorAll) continue;
      const children = node.querySelectorAll('*');
      for (const child of children) {
        if (child.matches && child.matches(selector)) out.push(child);
        if (child.shadowRoot) stack.push(child.shadowRoot);
      }
    }
    return out;
  }

  // ---------------------------------------------------------------------
  // Fetch queue + cache
  // ---------------------------------------------------------------------

  const inFlight = new Map();
  const queue = [];
  let activeFetches = 0;

  function pump() {
    while (activeFetches < MAX_CONCURRENT_FETCHES && queue.length) {
      const job = queue.shift();
      activeFetches++;
      job().finally(() => {
        activeFetches--;
        setTimeout(pump, FETCH_SPACING_MS);
      });
    }
  }

  function enqueue(job) {
    queue.push(job);
    pump();
  }

  function normalizeChannelUrl(href) {
    if (!href) return null;
    try {
      const url = new URL(href, location.origin);
      const path = url.pathname.replace(/\/+$/, '');
      if (!/^\/(@[^/]+|channel\/[^/]+|c\/[^/]+|user\/[^/]+)$/.test(path)) return null;
      return `https://www.youtube.com${path}`;
    } catch {
      return null;
    }
  }

  function extractMetadata(html, channelUrl) {
    if (!html) return { subs: null, isError: true };

    let subs = null;
    let videoCount = null;
    let joinedDate = null;
    let viewCount = null;
    let country = null;
    let avatar = null;
    let title = null;
    let description = null;
    let isVerified = false;

    // 1. Extract subscriber text
    try {
      const requestedPath = new URL(channelUrl).pathname.toLowerCase();
      const countPattern = /"subscriberCountText":"([^"]+)"/g;
      let countMatch;
      while ((countMatch = countPattern.exec(html))) {
        const following = html.slice(countMatch.index, countMatch.index + 4000).toLowerCase();
        const isRequestedChannel =
          following.includes(`"canonicalchannelurl":"http://www.youtube.com${requestedPath}`) ||
          following.includes(`"canonicalchannelurl":"https://www.youtube.com${requestedPath}`);
        const normalized = countMatch[1].replace(/\s*subscribers?/i, '').trim();
        if (isRequestedChannel && parseSubscriberCount(normalized) !== null) {
          subs = normalized;
          break;
        }
      }
    } catch {
      // Continue with fallbacks
    }

    if (!subs) {
      const candidates = [];
      let offset = 0;
      while (true) {
        const index = html.indexOf('"subscriberCountText":', offset);
        if (index === -1) break;

        const field = html.slice(index, index + 1200);
        const textMatch =
          field.match(/"simpleText":"([^"]+)"/) ||
          field.match(/"text":"([^"]+)"/) ||
          field.match(/"label":"([^"]+subscribers?)"/i);
        const raw = textMatch && textMatch[1];
        const normalized = raw && raw.replace(/\s*subscribers?/i, '').trim();

        if (normalized && parseSubscriberCount(normalized) !== null) {
          const context = html.slice(Math.max(0, index - 12000), index + 1200);
          let score = 0;
          if (/c4TabbedHeaderRenderer|channelHeaderRenderer|pageHeaderRenderer|channelMetadataRenderer/i.test(context)) {
            score += 100;
          }
          if (/videoRenderer|compactVideoRenderer|richItemRenderer|reelItemRenderer/i.test(context)) {
            score -= 10;
          }
          candidates.push({ normalized, score, index });
        }
        offset = index + 1;
      }

      if (candidates.length) {
        candidates.sort((a, b) => b.score - a.score || a.index - b.index);
        subs = candidates[0].normalized;
      }
    }

    if (!subs) {
      const subtitle = html.match(/"subtitle":\{"runs":\[\{"text":"([^"]+)"\}\]\}/);
      if (subtitle && /subscribers?/i.test(subtitle[1])) {
        subs = subtitle[1].replace(/\s*subscribers?/i, '').trim();
      }
    }

    // 2. Extract Channel Title
    try {
      const titleMatch =
        html.match(/"channelMetadataRenderer":\s*\{[^}]*"title":\s*"([^"]+)"/) ||
        html.match(/"pageHeaderViewModel":\s*\{[^}]*"content":\s*"([^"]+)"/) ||
        html.match(/<meta property="og:title" content="([^"]+)">/);
      if (titleMatch) title = titleMatch[1];
    } catch {
      /* ignore */
    }

    // 3. Extract Avatar Image
    try {
      const avatarMatch =
        html.match(/"avatar":\s*\{\s*"thumbnails":\s*\[\s*\{\s*"url":\s*"([^"]+)"/) ||
        html.match(/"avatarViewModel":\s*\{[^}]*"sources":\s*\[\s*\{\s*"url":\s*"([^"]+)"/) ||
        html.match(/<meta property="og:image" content="([^"]+)">/);
      if (avatarMatch) {
        avatar = avatarMatch[1].replace(/&amp;/g, '&');
      }
    } catch {
      /* ignore */
    }

    // 4. Extract Video Count
    try {
      const videoMatch =
        html.match(/"videosCountText":\s*\{\s*"runs":\s*\[\{\s*"text":\s*"([^"]+)"\}/) ||
        html.match(/"videosCountText":\s*\{\s*"simpleText":\s*"([^"]+)"\}/) ||
        html.match(/"videoCountText":\s*\{\s*"runs":\s*\[\{\s*"text":\s*"([^"]+)"\}/);
      if (videoMatch) {
        videoCount = videoMatch[1].trim();
      }
    } catch {
      /* ignore */
    }

    // 5. Extract Joined Date
    try {
      const joinedMatch =
        html.match(/"joinedDateText":\s*\{[^}]*"text":\s*"([^"]+)"/) ||
        html.match(/Joined\s+([A-Za-z]+\s+\d{1,2},\s+\d{4})/i) ||
        html.match(/Joined\s+(\d{1,2}\s+[A-Za-z]+\s+\d{4})/i);
      if (joinedMatch) {
        joinedDate = joinedMatch[1].trim();
      }
    } catch {
      /* ignore */
    }

    // 6. Extract Total View Count
    try {
      const viewMatch =
        html.match(/"viewCountText":\s*\{\s*"simpleText":\s*"([^"]+)"/) ||
        html.match(/"viewCountText":\s*\{\s*"runs":\s*\[\{\s*"text":\s*"([^"]+)"\}/) ||
        html.match(/"viewsCountText":\s*\{\s*"simpleText":\s*"([^"]+)"/);
      if (viewMatch) {
        viewCount = viewMatch[1].trim();
      }
    } catch {
      /* ignore */
    }

    // 7. Extract Country / Location
    try {
      const countryMatch = html.match(/"country":\s*\{\s*"simpleText":\s*"([^"]+)"/);
      if (countryMatch) {
        country = countryMatch[1].trim();
      }
    } catch {
      /* ignore */
    }

    // 8. Extract Description / Bio Snippet
    try {
      const descMatch =
        html.match(/"description":\s*\{\s*"simpleText":\s*"([^"]+)"/) ||
        html.match(/<meta property="og:description" content="([^"]+)">/);
      if (descMatch) {
        description = descMatch[1].replace(/\\n/g, ' ').trim();
        if (description.length > 130) {
          description = description.slice(0, 127) + '...';
        }
      }
    } catch {
      /* ignore */
    }

    // 9. Check Verification Badge
    try {
      isVerified = html.includes('"CHECK_CIRCLE_THICK"') || html.includes('BADGE_STYLE_TYPE_VERIFIED');
    } catch {
      /* ignore */
    }

    return {
      subs,
      videoCount,
      joinedDate,
      viewCount,
      country,
      avatar,
      title,
      description,
      isVerified
    };
  }

  function getCached(key) {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get([key], (res) => resolve(res ? res[key] || null : null));
      } catch {
        resolve(null);
      }
    });
  }

  function setCached(key, value) {
    try {
      chrome.storage.local.set({ [key]: value });
    } catch {
      /* ignore quota/errors */
    }
  }

  async function fetchSubscriberCount(channelUrl) {
    const aboutUrl = `${channelUrl}/about`;
    const res = await fetch(aboutUrl, { credentials: 'same-origin' });
    if (!res.ok) {
      if (res.status === 429) {
        log('rate limited (429) for', channelUrl);
      }
      return { subs: null, isError: true };
    }
    const html = await res.text();
    const meta = extractMetadata(html, channelUrl);
    return { ...meta, isError: false };
  }

  async function getChannelMetadata(channelUrl) {
    const cacheKey = `yt-subs-v3:${channelUrl}`;
    const cached = await getCached(cacheKey);
    const ttl = (cached && cached.isError) ? ERROR_RETRY_TTL_MS : CACHE_TTL_MS;

    if (cached && Date.now() - cached.ts < ttl) {
      return cached;
    }
    if (inFlight.has(channelUrl)) return inFlight.get(channelUrl);

    const promise = new Promise((resolve) => {
      enqueue(async () => {
        let result = { subs: null, isError: false };
        try {
          result = await fetchSubscriberCount(channelUrl);
        } catch {
          result = { subs: null, isError: true };
        }
        const cachePayload = {
          subs: result.subs,
          videoCount: result.videoCount || null,
          joinedDate: result.joinedDate || null,
          viewCount: result.viewCount || null,
          country: result.country || null,
          avatar: result.avatar || null,
          title: result.title || null,
          description: result.description || null,
          isVerified: !!result.isVerified,
          isError: result.isError,
          ts: Date.now()
        };
        setCached(cacheKey, cachePayload);
        resolve(cachePayload);
      });
    });
    inFlight.set(channelUrl, promise);
    promise.finally(() => inFlight.delete(channelUrl));
    return promise;
  }

  // ---------------------------------------------------------------------
  // Rich Interactive Hover Card (Direct Access to Videos, Shorts, Playlists, etc.)
  // ---------------------------------------------------------------------

  let tooltipEl = null;
  let activeTooltipBadge = null;
  let tooltipHideTimeout = null;

  function ensureTooltip() {
    if (tooltipEl && tooltipEl.isConnected) return tooltipEl;
    tooltipEl = document.createElement('div');
    tooltipEl.id = 'yt-subs-tooltip';
    tooltipEl.className = 'yt-subs-tooltip yt-subs-tooltip-hidden';

    // Keep card alive when user moves mouse into it
    tooltipEl.addEventListener('mouseenter', () => {
      if (tooltipHideTimeout) {
        clearTimeout(tooltipHideTimeout);
        tooltipHideTimeout = null;
      }
    });

    tooltipEl.addEventListener('mouseleave', () => {
      scheduleHideTooltip();
    });

    // Delegate copy button clicks
    tooltipEl.addEventListener('click', (e) => {
      const copyBtn = e.target.closest('.yt-subs-copy-btn');
      if (copyBtn) {
        e.preventDefault();
        e.stopPropagation();
        const urlToCopy = copyBtn.dataset.url;
        if (urlToCopy) {
          navigator.clipboard.writeText(urlToCopy).then(() => {
            const originalText = copyBtn.innerHTML;
            copyBtn.innerHTML = '✅ Copied!';
            copyBtn.classList.add('copied');
            setTimeout(() => {
              copyBtn.innerHTML = originalText;
              copyBtn.classList.remove('copied');
            }, 1800);
          });
        }
      }
    });

    document.body.appendChild(tooltipEl);
    return tooltipEl;
  }

  function scheduleHideTooltip(delay = 280) {
    if (tooltipHideTimeout) clearTimeout(tooltipHideTimeout);
    tooltipHideTimeout = setTimeout(() => {
      hideTooltip();
    }, delay);
  }

  function showTooltip(badge) {
    if (!currentSettings.showTooltips || !badge || !badge.dataset.subs) return;
    if (tooltipHideTimeout) {
      clearTimeout(tooltipHideTimeout);
      tooltipHideTimeout = null;
    }

    const tt = ensureTooltip();
    activeTooltipBadge = badge;

    const subs = badge.dataset.subs;
    const count = parseSubscriberCount(subs);
    const tier = getSubscriberTier(count);
    const channelUrl = badge.dataset.channelUrl || '#';
    const channelTitle = badge.dataset.title || 'YouTube Creator';
    const avatar = badge.dataset.avatar || '';
    const videoCount = badge.dataset.videoCount || null;
    const joinedDate = badge.dataset.joinedDate || null;
    const viewCount = badge.dataset.viewCount || null;
    const country = badge.dataset.country || null;
    const description = badge.dataset.description || null;
    const isVerified = badge.dataset.isVerified === '1';

    let tierBadgeHtml = '';
    if (tier) {
      tierBadgeHtml = `<div class="yt-subs-tooltip-tier yt-subs-tooltip-tier-${tier}">${getTierLabel(tier)}</div>`;
    }

    let avatarHtml = '';
    if (avatar) {
      avatarHtml = `<img class="yt-subs-tooltip-avatar" src="${escapeHtml(avatar)}" alt="${escapeHtml(channelTitle)}" onerror="this.style.display='none'">`;
    } else {
      avatarHtml = `<div class="yt-subs-tooltip-avatar yt-subs-tooltip-avatar-placeholder">👤</div>`;
    }

    let statsGridHtml = `
      <div class="yt-subs-tooltip-stat">
        <span class="yt-subs-tooltip-stat-val">👥 ${subs}</span>
        <span class="yt-subs-tooltip-stat-label">Subscribers</span>
      </div>
    `;

    if (videoCount) {
      statsGridHtml += `
        <div class="yt-subs-tooltip-stat">
          <span class="yt-subs-tooltip-stat-val">🎬 ${escapeHtml(videoCount)}</span>
          <span class="yt-subs-tooltip-stat-label">Videos</span>
        </div>
      `;
    }

    if (viewCount) {
      statsGridHtml += `
        <div class="yt-subs-tooltip-stat">
          <span class="yt-subs-tooltip-stat-val">👁️ ${escapeHtml(viewCount.replace(/views?/i, '').trim())}</span>
          <span class="yt-subs-tooltip-stat-label">Views</span>
        </div>
      `;
    }

    if (joinedDate) {
      statsGridHtml += `
        <div class="yt-subs-tooltip-stat">
          <span class="yt-subs-tooltip-stat-val">📅 ${escapeHtml(joinedDate.replace(/Joined/i, '').trim())}</span>
          <span class="yt-subs-tooltip-stat-label">Joined</span>
        </div>
      `;
    }

    const ageBadge = badge.parentElement ? badge.parentElement.querySelector('.yt-video-age-badge') : null;
    if (ageBadge && ageBadge.dataset.ageFull) {
      statsGridHtml += `
        <div class="yt-subs-tooltip-stat">
          <span class="yt-subs-tooltip-stat-val">⏱️ ${escapeHtml(ageBadge.dataset.ageDisplay)}</span>
          <span class="yt-subs-tooltip-stat-label">${escapeHtml(ageBadge.dataset.ageFull)}</span>
        </div>
      `;
    }

    tt.innerHTML = `
      <div class="yt-subs-tooltip-header">
        ${avatarHtml}
        <div class="yt-subs-tooltip-identity">
          <div class="yt-subs-tooltip-name-row">
            <a href="${escapeHtml(channelUrl)}" target="_blank" rel="noopener noreferrer" class="yt-subs-tooltip-name">
              ${escapeHtml(channelTitle)}
            </a>
            ${isVerified ? '<span class="yt-subs-tooltip-verified" title="Verified Channel">✓</span>' : ''}
          </div>
          ${tierBadgeHtml}
        </div>
      </div>

      ${description ? `<div class="yt-subs-tooltip-desc">${escapeHtml(description)}</div>` : ''}

      <div class="yt-subs-tooltip-stats-grid">
        ${statsGridHtml}
      </div>

      ${country ? `<div class="yt-subs-tooltip-country">📍 <span>${escapeHtml(country)}</span></div>` : ''}

      <!-- Direct Access Quick Navigation -->
      <div class="yt-subs-tooltip-nav-section">
        <div class="yt-subs-tooltip-nav-title">Direct Quick Access</div>
        <div class="yt-subs-tooltip-nav-links">
          <a href="${escapeHtml(channelUrl)}/videos" target="_blank" rel="noopener noreferrer" class="yt-subs-action-pill" title="Watch Videos">
            🎬 Videos
          </a>
          <a href="${escapeHtml(channelUrl)}/shorts" target="_blank" rel="noopener noreferrer" class="yt-subs-action-pill" title="View Shorts">
            ⚡ Shorts
          </a>
          <a href="${escapeHtml(channelUrl)}/playlists" target="_blank" rel="noopener noreferrer" class="yt-subs-action-pill" title="View Playlists">
            📑 Playlists
          </a>
          <a href="${escapeHtml(channelUrl)}/community" target="_blank" rel="noopener noreferrer" class="yt-subs-action-pill" title="Community Posts">
            💬 Community
          </a>
          <button type="button" class="yt-subs-action-pill yt-subs-copy-btn" data-url="${escapeHtml(channelUrl)}" title="Copy Channel Link">
            📋 Copy Link
          </button>
        </div>
      </div>
    `;

    // Position floating card
    const rect = badge.getBoundingClientRect();
    const tooltipWidth = 270;
    let left = rect.left + (rect.width / 2) - (tooltipWidth / 2);
    if (left < 10) left = 10;
    if (left + tooltipWidth > window.innerWidth - 10) left = window.innerWidth - tooltipWidth - 10;

    let top = rect.bottom + 8;
    const estimatedHeight = 260;
    if (top + estimatedHeight > window.innerHeight) {
      top = Math.max(10, rect.top - estimatedHeight - 8);
    }

    tt.style.left = `${Math.round(left)}px`;
    tt.style.top = `${Math.round(top)}px`;
    tt.classList.remove('yt-subs-tooltip-hidden');
  }

  function hideTooltip() {
    if (tooltipEl) {
      tooltipEl.classList.add('yt-subs-tooltip-hidden');
    }
    activeTooltipBadge = null;
  }

  window.addEventListener('scroll', () => scheduleHideTooltip(100), { passive: true });

  // ---------------------------------------------------------------------
  // Channel link discovery & surface detection
  // ---------------------------------------------------------------------

  function detectSurface(container) {
    if (container.closest('ytd-comments, #comments, ytd-comment-thread-renderer, ytd-comment-view-model')) {
      return 'comments';
    }
    if (location.pathname === '/results' || container.closest('ytd-search, #search')) {
      return 'search';
    }
    if (location.pathname === '/watch') {
      if (container.closest('#secondary, #related, ytd-watch-next-secondary-results-renderer')) {
        return 'sidebar';
      }
      if (container.closest('ytd-watch-metadata, #owner')) {
        return 'sidebar';
      }
    }
    return 'feed';
  }

  function findChannelLink(container, isComment) {
    if (isComment) {
      const commentAuthor =
        container.querySelector('a#author-text, #author-text a, a.yt-simple-endpoint') ||
        deepQueryAll(container, 'a#author-text, a.yt-simple-endpoint')[0];
      if (commentAuthor && normalizeChannelUrl(commentAuthor.getAttribute('href'))) {
        return commentAuthor;
      }
    }

    const anchors = deepQueryAll(container, 'a[href]');
    let fallback = null;
    for (const a of anchors) {
      const channelUrl = normalizeChannelUrl(a.getAttribute('href'));
      if (!channelUrl) continue;
      if (!fallback) fallback = a;
      if (a.textContent && a.textContent.trim().length > 0) {
        return a;
      }
    }
    return fallback;
  }

  function getInsertionAnchor(link, isComment) {
    if (isComment) {
      return (
        link.closest('#header-author, #author-comment-badge, #author-text') ||
        link.parentElement ||
        link
      );
    }

    return (
      link.closest(
        'yt-content-metadata-view-model, ytd-channel-name, #channel-name, #byline-container, #metadata'
      ) ||
      link.parentElement ||
      link
    );
  }

  function insertBadge(link, surface, isComment, channelUrl, container) {
    const anchor = getInsertionAnchor(link, isComment);

    let group = null;
    if (anchor.nextElementSibling && anchor.nextElementSibling.classList.contains('yt-badge-group')) {
      group = anchor.nextElementSibling;
    } else if (anchor.nextElementSibling && anchor.nextElementSibling.classList.contains('yt-subs-badge')) {
      const existingBadge = anchor.nextElementSibling;
      group = document.createElement('div');
      group.className = 'yt-badge-group';
      if (isComment) group.classList.add('yt-badge-group--comment');
      group.dataset.surface = surface;
      anchor.insertAdjacentElement('afterend', group);
      group.appendChild(existingBadge);
    }

    let badge = group ? group.querySelector('.yt-subs-badge') : null;

    if (!group) {
      group = document.createElement('div');
      group.className = 'yt-badge-group';
      if (isComment) {
        group.classList.add('yt-badge-group--comment');
      }
      group.dataset.surface = surface;

      badge = document.createElement('span');
      badge.className = 'yt-subs-badge yt-subs-badge--pending';
      if (isComment) {
        badge.classList.add('yt-subs-badge--comment');
      }
      badge.dataset.surface = surface;
      badge.dataset.channelUrl = channelUrl;

      if (!isSurfaceEnabled(surface)) {
        badge.classList.add('yt-subs-badge-hidden');
      }

      badge.textContent = '👥 •••';
      badge.title = 'Hover for Creator Insights & Direct Access';

      // Interactive tooltip and click listeners
      badge.addEventListener('mouseenter', () => showTooltip(badge));
      badge.addEventListener('mouseleave', () => scheduleHideTooltip());
      badge.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        if (badge.dataset.channelUrl) {
          window.open(badge.dataset.channelUrl, '_blank', 'noopener,noreferrer');
        }
      });

      group.appendChild(badge);
      anchor.insertAdjacentElement('afterend', group);
    }

    // Attach Video Online Age Badge right beside subscriber badge (if not a comment)
    if (!isComment && container) {
      tryAttachVideoAgeBadge(group, container, surface);
    }

    if (!isSurfaceEnabled(surface)) {
      group.classList.add('yt-subs-badge-hidden');
    } else {
      group.classList.remove('yt-subs-badge-hidden');
    }

    return badge;
  }

  function resolveBadge(badge, meta) {
    if (!badge || !badge.isConnected) return;
    if (!meta || !meta.subs) {
      const group = badge.parentElement;
      badge.remove();
      if (group && group.classList.contains('yt-badge-group') && !group.hasChildNodes()) {
        group.remove();
      }
      return;
    }
    badge.dataset.subs = meta.subs;
    if (meta.videoCount) badge.dataset.videoCount = meta.videoCount;
    if (meta.joinedDate) badge.dataset.joinedDate = meta.joinedDate;
    if (meta.viewCount) badge.dataset.viewCount = meta.viewCount;
    if (meta.country) badge.dataset.country = meta.country;
    if (meta.avatar) badge.dataset.avatar = meta.avatar;
    if (meta.title) badge.dataset.title = meta.title;
    if (meta.description) badge.dataset.description = meta.description;
    badge.dataset.isVerified = meta.isVerified ? '1' : '0';

    badge.classList.remove('yt-subs-badge--pending');
    applySettingsToBadge(badge);
  }

  // ---------------------------------------------------------------------
  // Lazy Loading via Intersection Observer (Battery & Network Optimization)
  // ---------------------------------------------------------------------

  let badgeObserver = null;
  if ('IntersectionObserver' in window) {
    badgeObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          const badge = entry.target;
          badgeObserver.unobserve(badge);
          const channelUrl = badge.dataset.channelUrl;
          if (channelUrl) {
            getChannelMetadata(channelUrl).then((meta) => {
              resolveBadge(badge, meta);
            });
          }
        }
      }
    }, { rootMargin: '350px 0px' });
  }

  function handleContainer(container, attempt = 0) {
    const isComment = !!container.closest('ytd-comment-view-model, ytd-comment-thread-renderer');
    const surface = detectSurface(container);

    if (!isSurfaceEnabled(surface)) return;

    const link = findChannelLink(container, isComment);
    if (!link) {
      if (attempt < MAX_LINK_RETRIES) {
        setTimeout(() => handleContainer(container, attempt + 1), LINK_RETRY_DELAY_MS);
      } else {
        log('gave up finding channel link', container);
      }
      return;
    }
    if (link.dataset.subsBadgeDone) return;

    const channelUrl = normalizeChannelUrl(link.getAttribute('href'));
    if (!channelUrl) return;
    link.dataset.subsBadgeDone = '1';

    const badge = insertBadge(link, surface, isComment, channelUrl, container);

    if (badgeObserver) {
      badgeObserver.observe(badge);
    } else {
      getChannelMetadata(channelUrl).then((meta) => {
        resolveBadge(badge, meta);
      });
    }
  }

  // ---------------------------------------------------------------------
  // Discovery & Rescan Engine (with Tab Visibility Optimization)
  // ---------------------------------------------------------------------

  const seenContainers = new WeakSet();
  let rescanIntervalId = null;

  function scan(root) {
    if (!currentSettings.masterEnabled || document.hidden) return;
    const containers = deepQueryAll(root, RENDERER_SELECTOR);
    let found = 0;
    for (const container of containers) {
      if (seenContainers.has(container)) continue;
      seenContainers.add(container);
      found++;
      handleContainer(container);
    }
    if (found) log(`scan found ${found} new container(s)`);
  }

  function rescan() {
    scan(document);
  }

  let debounceTimer = null;
  function debouncedRescan() {
    if (document.hidden) return;
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      rescan();
    }, DEBOUNCE_MUTATION_MS);
  }

  function startRescanTimer() {
    if (rescanIntervalId) clearInterval(rescanIntervalId);
    rescanIntervalId = setInterval(() => {
      if (!document.hidden) {
        rescan();
      }
    }, RESCAN_INTERVAL_MS);
  }

  function stopRescanTimer() {
    if (rescanIntervalId) {
      clearInterval(rescanIntervalId);
      rescanIntervalId = null;
    }
  }

  function init() {
    loadSettings();
    rescan();
    startRescanTimer();

    // YouTube SPA navigation
    document.addEventListener('yt-navigate-finish', () => {
      log('yt-navigate-finish -> rescanning');
      hideTooltip();
      rescan();
    });

    // Debounced MutationObserver for dynamic infinite scroll
    const targetNode = document.querySelector('ytd-app') || document.body || document.documentElement;
    const mo = new MutationObserver(() => debouncedRescan());
    mo.observe(targetNode, { childList: true, subtree: true });

    // Battery / CPU Saver: Pause processing when tab is backgrounded
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        stopRescanTimer();
        hideTooltip();
      } else {
        startRescanTimer();
        rescan();
      }
    });
  }

  if (document.body) init();
  else document.addEventListener('DOMContentLoaded', init);
})();
