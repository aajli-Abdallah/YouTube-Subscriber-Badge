// YouTube Subscriber Badge v3.0.1
// Displays channel subscriber counts, milestone badges, creator insights,
// and rich interactive hover cards with direct access to videos, shorts,
// playlists, and community posts on YouTube without requiring an API key.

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
    showTooltips: true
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

  function insertBadge(link, surface, isComment, channelUrl) {
    const anchor = getInsertionAnchor(link, isComment);
    if (anchor.nextElementSibling && anchor.nextElementSibling.classList.contains('yt-subs-badge')) {
      return anchor.nextElementSibling;
    }

    const badge = document.createElement('span');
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

    anchor.insertAdjacentElement('afterend', badge);
    return badge;
  }

  function resolveBadge(badge, meta) {
    if (!badge || !badge.isConnected) return;
    if (!meta || !meta.subs) {
      badge.remove();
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

    const badge = insertBadge(link, surface, isComment, channelUrl);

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
