// Automatic App Updates & PWA Install Manager (SemVer + Service Worker + Settings persistence)

export const APP_VERSION = '1.1.2';
const REPO_SLUG = 'p4kk4s4n/cinderline';
const PREF_KEY = 'cinderline_updater_v1';

export function parseSemVer(v) {
  const clean = String(v || '0.0.0').trim().replace(/^v/i, '').split('-')[0];
  const parts = clean.split('.').map((n) => parseInt(n, 10) || 0);
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
}

export function isNewerVersion(candidate, current = APP_VERSION) {
  const a = parseSemVer(candidate);
  const b = parseSemVer(current);
  for (let i = 0; i < 3; i++) {
    if (a[i] > b[i]) return true;
    if (a[i] < b[i]) return false;
  }
  return false;
}

export function createUpdaterManager({ isBusy, onChange, onToast }) {
  const prefs = loadPrefs();
  let latestVersion = APP_VERSION;
  let updateAvailable = false;
  let statusText = 'Up to date';
  let lastCheckedAt = null;
  let pollTimer = null;
  let swRegistration = null;
  let deferredInstallPrompt = null;
  let isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(PREF_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          autoUpdateEnabled: parsed.autoUpdateEnabled !== false,
          installMode: parsed.installMode === 'next_load' ? 'next_load' : 'idle',
          intervalMin: Number(parsed.intervalMin) || 15,
        };
      }
    } catch {
      // ignore
    }
    return { autoUpdateEnabled: true, installMode: 'idle', intervalMin: 15 };
  }

  function savePrefs() {
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
    } catch {
      // ignore
    }
  }

  function getSnapshot() {
    return {
      currentVersion: APP_VERSION,
      latestVersion,
      updateAvailable,
      statusText,
      lastCheckedAt,
      autoUpdateEnabled: prefs.autoUpdateEnabled,
      installMode: prefs.installMode,
      intervalMin: prefs.intervalMin,
      canInstallApp: !!deferredInstallPrompt && !isStandalone,
      isStandalone,
    };
  }

  function emit() {
    onChange?.(getSnapshot());
  }

  async function fetchLatestManifest() {
    // 1. Primary: cache-busted local/deployed version.json
    try {
      const res = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data?.version) return data.version;
      }
    } catch {
      // Fall through to GitHub Releases
    }

    // 2. Fallback: GitHub Releases API
    try {
      const res = await fetch(`https://api.github.com/repos/${REPO_SLUG}/releases/latest`, {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.tag_name) return data.tag_name;
      }
    } catch {
      // Offline or rate-limited
    }
    return null;
  }

  async function checkForUpdates(manual = false) {
    statusText = 'Checking for updates...';
    emit();

    const remoteVer = await fetchLatestManifest();
    lastCheckedAt = new Date().toLocaleTimeString();

    if (!remoteVer) {
      statusText = 'Unable to reach update server (offline)';
      emit();
      return false;
    }

    latestVersion = String(remoteVer).replace(/^v/i, '');
    if (isNewerVersion(latestVersion, APP_VERSION)) {
      updateAvailable = true;
      statusText = `Update v${latestVersion} available!`;
      emit();

      if (prefs.autoUpdateEnabled && prefs.installMode === 'idle' && !isBusy?.()) {
        onToast?.(`Auto-updating to v${latestVersion}...`, 'good');
        await installUpdate();
      } else {
        onToast?.(`Update v${latestVersion} ready in Settings!`, 'info');
      }
      return true;
    }

    updateAvailable = false;
    statusText = `Up to date (v${APP_VERSION})`;
    emit();
    if (manual) onToast?.(`Cinderline v${APP_VERSION} is up to date.`, 'good');
    return false;
  }

  async function installUpdate() {
    statusText = 'Installing update...';
    emit();

    try {
      if (swRegistration?.waiting) {
        swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
        return;
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      // Proceed to cache-busted reload
    }

    const url = new URL(window.location.href);
    url.searchParams.set('v', latestVersion || String(Date.now()));
    window.location.replace(url.toString());
  }

  async function promptInstallApp() {
    if (isStandalone) {
      onToast?.('Cinderline is already installed as an App!', 'info');
      return false;
    }
    if (!deferredInstallPrompt) {
      onToast?.('Use your browser address bar "Install App" icon to install Cinderline.', 'info');
      return false;
    }
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    if (choice?.outcome === 'accepted') {
      isStandalone = true;
      onToast?.('Cinderline installed!', 'good');
    }
    emit();
    return choice?.outcome === 'accepted';
  }

  function schedulePolling() {
    if (pollTimer) clearInterval(pollTimer);
    const ms = Math.max(5, prefs.intervalMin) * 60 * 1000;
    pollTimer = setInterval(() => {
      if (prefs.autoUpdateEnabled) checkForUpdates(false);
    }, ms);
  }

  function setAutoUpdate(enabled) {
    prefs.autoUpdateEnabled = !!enabled;
    savePrefs();
    emit();
  }

  function setInstallMode(mode) {
    prefs.installMode = mode === 'next_load' ? 'next_load' : 'idle';
    savePrefs();
    emit();
  }

  function init() {
    // Capture PWA install prompt
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      emit();
    });

    window.addEventListener('appinstalled', () => {
      isStandalone = true;
      deferredInstallPrompt = null;
      emit();
    });

    // Register Service Worker
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('./sw.js')
        .then((reg) => {
          swRegistration = reg;
          reg.addEventListener('updatefound', () => {
            const nw = reg.installing;
            if (!nw) return;
            nw.addEventListener('statechange', () => {
              if (nw.state === 'installed' && navigator.serviceWorker.controller) {
                updateAvailable = true;
                statusText = 'New version ready to install';
                emit();
              }
            });
          });
        })
        .catch(() => {});

      navigator.serviceWorker.addEventListener('controllerchange', () => {
        window.location.reload();
      });
    }

    // Check when returning to foreground
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && prefs.autoUpdateEnabled) {
        checkForUpdates(false);
      }
    });

    // Non-blocking boot check + recurring interval
    setTimeout(() => checkForUpdates(false), 1800);
    schedulePolling();
    emit();
  }

  return {
    init,
    getSnapshot,
    checkForUpdates,
    installUpdate,
    promptInstallApp,
    setAutoUpdate,
    setInstallMode,
  };
}
