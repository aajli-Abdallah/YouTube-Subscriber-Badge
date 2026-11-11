// YouTube Subscriber Badge v3.0.2 - Background Service Worker
// Manages Context Menu searches and storage auto-maintenance.

const CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const MAX_CACHED_CHANNELS = 1500;

const DEFAULT_SETTINGS = {
  masterEnabled: true,
  showOnFeed: true,
  showOnSearch: true,
  showOnSidebar: true,
  showOnComments: true,
  badgeFormat: 'emoji',
  colorTiers: true,
  contextMenuSearch: true,
  searchChannelsOnly: true,
  openSearchInBackground: false,
  highlightSmallCreators: false,
  showTooltips: true,
  showVideoAge: true,
  videoAgeFormat: 'creative',
  colorAgeTiers: true
};

// ---------------------------------------------------------------------------
// Context Menus
// ---------------------------------------------------------------------------

function updateContextMenus() {
  chrome.storage.local.get(['yt_subs_settings'], (result) => {
    const settings = Object.assign({}, DEFAULT_SETTINGS, result.yt_subs_settings || {});

    chrome.contextMenus.removeAll(() => {
      if (!settings.contextMenuSearch) return;

      chrome.contextMenus.create({
        id: 'yt-search-all',
        title: 'Search YouTube for "%s"',
        contexts: ['selection']
      });

      if (settings.searchChannelsOnly) {
        chrome.contextMenus.create({
          id: 'yt-search-channels',
          title: 'Search Channels for "%s"',
          contexts: ['selection']
        });
      }
    });
  });
}

chrome.runtime.onInstalled.addListener(() => {
  updateContextMenus();
  pruneCache();
});

chrome.runtime.onStartup.addListener(() => {
  updateContextMenus();
  pruneCache();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.yt_subs_settings) {
    updateContextMenus();
  }
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (!info.selectionText) return;

  const query = encodeURIComponent(info.selectionText.trim());
  let targetUrl = `https://www.youtube.com/results?search_query=${query}`;

  if (info.menuItemId === 'yt-search-channels') {
    // YouTube filter parameter for type: Channel
    targetUrl += '&sp=EgIQAg%253D%253D';
  }

  chrome.storage.local.get(['yt_subs_settings'], (result) => {
    const settings = Object.assign({}, DEFAULT_SETTINGS, result.yt_subs_settings || {});
    const openInBackground = !!settings.openSearchInBackground;

    chrome.tabs.create({
      url: targetUrl,
      index: tab ? tab.index + 1 : undefined,
      active: !openInBackground
    });
  });
});

// ---------------------------------------------------------------------------
// Cache Auto-Maintenance & Pruning
// ---------------------------------------------------------------------------

function pruneCache() {
  chrome.storage.local.get(null, (items) => {
    if (!items) return;

    const now = Date.now();
    const channelEntries = [];
    const keysToRemove = [];

    for (const key in items) {
      if (key.startsWith('yt-subs-v3:') || (items[key] && items[key].subs !== undefined)) {
        const entry = items[key];
        // Remove expired entries older than 7 days
        if (entry && entry.ts && (now - entry.ts > CACHE_MAX_AGE_MS)) {
          keysToRemove.push(key);
        } else if (entry && entry.ts) {
          channelEntries.push({ key, ts: entry.ts });
        }
      }
    }

    // If still exceeds maximum channel capacity, evict oldest entries
    if (channelEntries.length > MAX_CACHED_CHANNELS) {
      channelEntries.sort((a, b) => a.ts - b.ts);
      const excess = channelEntries.length - MAX_CACHED_CHANNELS;
      for (let i = 0; i < excess; i++) {
        keysToRemove.push(channelEntries[i].key);
      }
    }

    if (keysToRemove.length > 0) {
      chrome.storage.local.remove(keysToRemove, () => {
        console.info(`[yt-subs-badge] Auto-pruned ${keysToRemove.length} stale cache entries.`);
      });
    }
  });
}
