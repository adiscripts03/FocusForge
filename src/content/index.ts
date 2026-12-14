import type { NudgeTier, RuntimeMessage, TabTrackingStatus } from '../shared/types';
import { NudgeOverlayManager } from './nudgeOverlay';
import { ScrollMonitor } from './scrollMonitor';

const STORAGE_KEY = 'doomscroll_guardian_state_v1';

const scrollMonitor = new ScrollMonitor();
let currentUrl = window.location.href;
let showAwarenessPill = true;
let lastLoggedNudgeKey = '';
let heartbeatTimer: number | null = null;
let isTracked = false;

const overlay = new NudgeOverlayManager({
  onCloseTab: (siteId) => {
    chrome.runtime.sendMessage({
      type: 'HONOR_NUDGE_CLOSE_TAB',
      siteId,
    } satisfies RuntimeMessage);
  },
  onSnooze: (siteId, minutes, intent) => {
    chrome.runtime
      .sendMessage({
        type: 'SNOOZE_SITE',
        siteId,
        minutes,
        intent,
      } satisfies RuntimeMessage)
      .then(() => refreshStatus());
  },
  onDismissSoftNudge: () => {
    // Dismissed locally until next tier escalation
  },
  onOpenDashboard: () => {
    chrome.runtime.sendMessage({ type: 'OPEN_DASHBOARD' } satisfies RuntimeMessage);
  },
});

async function loadPillPreference(): Promise<void> {
  try {
    const res = await chrome.storage.local.get(STORAGE_KEY);
    const state = res[STORAGE_KEY] as { settings?: { showAwarenessPill?: boolean } } | undefined;
    showAwarenessPill = state?.settings?.showAwarenessPill ?? true;
  } catch {
    showAwarenessPill = true;
  }
}

function maybeRecordNudgeShown(status: TabTrackingStatus): void {
  if (!status.site) return;
  const tier: NudgeTier = status.nudgeTier;
  if (tier !== 'soft_nudge' && tier !== 'pause_overlay' && tier !== 'escalated') {
    return;
  }
  const key = `${status.site.id}:${tier}`;
  if (lastLoggedNudgeKey === key) return;
  lastLoggedNudgeKey = key;

  chrome.runtime
    .sendMessage({
      type: 'NUDGE_SHOWN',
      siteId: status.site.id,
      tier,
    } satisfies RuntimeMessage)
    .catch(() => undefined);
}

function handleStatusUpdate(status: TabTrackingStatus | null | undefined): void {
  if (!status) return;
  isTracked = status.matched && !status.paused;

  if (isTracked) {
    scrollMonitor.start();
    startHeartbeatLoop();
    maybeRecordNudgeShown(status);
  } else {
    scrollMonitor.stop();
    stopHeartbeatLoop();
    lastLoggedNudgeKey = '';
  }

  overlay.render(status, showAwarenessPill);
}

async function refreshStatus(): Promise<void> {
  try {
    const status = (await chrome.runtime.sendMessage({
      type: 'GET_TAB_STATUS',
      url: window.location.href,
    } satisfies RuntimeMessage)) as TabTrackingStatus | undefined;
    handleStatusUpdate(status);
  } catch {
    // Extension context may be reloading
  }
}

async function sendHeartbeat(): Promise<void> {
  if (document.visibilityState !== 'visible') return;
  if (window.location.href !== currentUrl) {
    currentUrl = window.location.href;
    lastLoggedNudgeKey = '';
    overlay.resetForNavigation();
    await refreshStatus();
    return;
  }

  if (!isTracked) return;

  const snap = scrollMonitor.consumeSnapshot();
  try {
    const status = (await chrome.runtime.sendMessage({
      type: 'SCROLL_HEARTBEAT',
      url: currentUrl,
      deltaPixels: snap.deltaPixels,
      burstSeconds: snap.burstSeconds,
      isBursting: snap.isBursting,
    } satisfies RuntimeMessage)) as TabTrackingStatus | undefined;
    handleStatusUpdate(status);
  } catch {
    // Ignore transient message errors
  }
}

function startHeartbeatLoop(): void {
  if (heartbeatTimer !== null) return;
  heartbeatTimer = window.setInterval(() => {
    sendHeartbeat();
  }, 5000);
}

function stopHeartbeatLoop(): void {
  if (heartbeatTimer !== null) {
    window.clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
}

chrome.runtime.onMessage.addListener((message: RuntimeMessage) => {
  if (message.type === 'PING_TRACKER') {
    if (window.location.href !== currentUrl) {
      currentUrl = window.location.href;
      lastLoggedNudgeKey = '';
      overlay.resetForNavigation();
    }
    refreshStatus();
  }
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === 'local' && changes[STORAGE_KEY]) {
    loadPillPreference().then(() => refreshStatus());
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    refreshStatus();
  }
});

// Boot
loadPillPreference().then(() => refreshStatus());
