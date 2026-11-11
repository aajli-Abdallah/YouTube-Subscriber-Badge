// YouTube Subscriber Badge v3.0.2 - Popup Controller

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

const elements = {
  master: document.getElementById('toggle-master'),
  mainContent: document.getElementById('main-content'),
  contextMenu: document.getElementById('toggle-context-menu'),
  searchChannels: document.getElementById('toggle-search-channels'),
  searchBackground: document.getElementById('toggle-search-background'),
  feed: document.getElementById('toggle-feed'),
  search: document.getElementById('toggle-search'),
  sidebar: document.getElementById('toggle-sidebar'),
  comments: document.getElementById('toggle-comments'),
  tiers: document.getElementById('toggle-tiers'),
  tierLegend: document.getElementById('tier-legend'),
  tooltips: document.getElementById('toggle-tooltips'),
  smallCreators: document.getElementById('toggle-small-creators'),
  videoAge: document.getElementById('toggle-video-age'),
  ageColors: document.getElementById('toggle-age-colors'),
  ageTierLegend: document.getElementById('age-tier-legend'),
  ageFormatRadios: document.querySelectorAll('input[name="age-badge-format"]'),
  cacheStatus: document.getElementById('cache-status'),
  btnClearCache: document.getElementById('btn-clear-cache'),
  actionFeedback: document.getElementById('action-feedback'),
  formatRadios: document.querySelectorAll('input[name="badge-format"]')
};

async function loadSettings() {
  return new Promise((resolve) => {
    chrome.storage.local.get(['yt_subs_settings'], (result) => {
      const settings = Object.assign({}, DEFAULT_SETTINGS, result.yt_subs_settings || {});
      resolve(settings);
    });
  });
}

function saveSettings(settings) {
  chrome.storage.local.set({ yt_subs_settings: settings });
}

function updateUI(settings) {
  elements.master.checked = settings.masterEnabled;
  elements.contextMenu.checked = settings.contextMenuSearch;
  elements.searchChannels.checked = settings.searchChannelsOnly;
  elements.searchBackground.checked = settings.openSearchInBackground;
  elements.feed.checked = settings.showOnFeed;
  elements.search.checked = settings.showOnSearch;
  elements.sidebar.checked = settings.showOnSidebar;
  elements.comments.checked = settings.showOnComments;
  elements.tiers.checked = settings.colorTiers;
  elements.tooltips.checked = settings.showTooltips;
  elements.smallCreators.checked = settings.highlightSmallCreators;
  elements.videoAge.checked = settings.showVideoAge;
  elements.ageColors.checked = settings.colorAgeTiers;

  elements.formatRadios.forEach((radio) => {
    radio.checked = radio.value === settings.badgeFormat;
  });

  elements.ageFormatRadios.forEach((radio) => {
    radio.checked = radio.value === (settings.videoAgeFormat || 'creative');
  });

  if (settings.masterEnabled) {
    elements.mainContent.classList.remove('disabled-content');
  } else {
    elements.mainContent.classList.add('disabled-content');
  }

  elements.tierLegend.style.opacity = settings.colorTiers ? '1' : '0.35';
  elements.ageTierLegend.style.opacity = settings.colorAgeTiers ? '1' : '0.35';
}

function gatherSettingsFromUI() {
  let selectedFormat = 'emoji';
  elements.formatRadios.forEach((radio) => {
    if (radio.checked) selectedFormat = radio.value;
  });

  let selectedAgeFormat = 'creative';
  elements.ageFormatRadios.forEach((radio) => {
    if (radio.checked) selectedAgeFormat = radio.value;
  });

  return {
    masterEnabled: elements.master.checked,
    contextMenuSearch: elements.contextMenu.checked,
    searchChannelsOnly: elements.searchChannels.checked,
    openSearchInBackground: elements.searchBackground.checked,
    showOnFeed: elements.feed.checked,
    showOnSearch: elements.search.checked,
    showOnSidebar: elements.sidebar.checked,
    showOnComments: elements.comments.checked,
    badgeFormat: selectedFormat,
    colorTiers: elements.tiers.checked,
    showTooltips: elements.tooltips.checked,
    highlightSmallCreators: elements.smallCreators.checked,
    showVideoAge: elements.videoAge.checked,
    videoAgeFormat: selectedAgeFormat,
    colorAgeTiers: elements.ageColors.checked
  };
}

function onSettingChanged() {
  const settings = gatherSettingsFromUI();
  updateUI(settings);
  saveSettings(settings);
}

function updateCacheStats() {
  chrome.storage.local.get(null, (items) => {
    let count = 0;
    for (const key in items) {
      if (key.startsWith('yt-subs-v3:') || key.startsWith('https://www.youtube.com/') || (items[key] && items[key].subs !== undefined)) {
        count++;
      }
    }
    elements.cacheStatus.textContent = `${count} channel${count === 1 ? '' : 's'} stored • 7d auto-prune`;
  });
}

function clearCache() {
  chrome.storage.local.get(null, (items) => {
    const keysToRemove = [];
    for (const key in items) {
      if (key !== 'yt_subs_settings') {
        keysToRemove.push(key);
      }
    }
    if (keysToRemove.length > 0) {
      chrome.storage.local.remove(keysToRemove, () => {
        elements.actionFeedback.textContent = 'Cache cleared!';
        updateCacheStats();
        setTimeout(() => {
          elements.actionFeedback.textContent = '';
        }, 2000);
      });
    } else {
      elements.actionFeedback.textContent = 'Cache already empty';
      setTimeout(() => {
        elements.actionFeedback.textContent = '';
      }, 2000);
    }
  });
}

async function init() {
  const settings = await loadSettings();
  updateUI(settings);
  updateCacheStats();

  // Attach event listeners
  elements.master.addEventListener('change', onSettingChanged);
  elements.contextMenu.addEventListener('change', onSettingChanged);
  elements.searchChannels.addEventListener('change', onSettingChanged);
  elements.searchBackground.addEventListener('change', onSettingChanged);
  elements.feed.addEventListener('change', onSettingChanged);
  elements.search.addEventListener('change', onSettingChanged);
  elements.sidebar.addEventListener('change', onSettingChanged);
  elements.comments.addEventListener('change', onSettingChanged);
  elements.tiers.addEventListener('change', onSettingChanged);
  elements.tooltips.addEventListener('change', onSettingChanged);
  elements.smallCreators.addEventListener('change', onSettingChanged);
  elements.videoAge.addEventListener('change', onSettingChanged);
  elements.ageColors.addEventListener('change', onSettingChanged);

  elements.formatRadios.forEach((radio) => {
    radio.addEventListener('change', onSettingChanged);
  });

  elements.ageFormatRadios.forEach((radio) => {
    radio.addEventListener('change', onSettingChanged);
  });

  elements.btnClearCache.addEventListener('click', clearCache);
}

document.addEventListener('DOMContentLoaded', init);
