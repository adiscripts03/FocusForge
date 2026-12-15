import type {
  ActiveFocusLiveStatus,
  NudgeTier,
  RuntimeMessage,
  TabTrackingStatus,
} from '../shared/types';
import { extractPageContext } from './contextExtractor';
import { IntentInterventionOverlay } from './intentInterventionOverlay';
import { NudgeOverlayManager } from './nudgeOverlay';
import { ScrollMonitor } from './scrollMonitor';

const STORAGE_KEY = 'doomscroll_guardian_state_v1';

const scrollMonitor = new ScrollMonitor();
let currentUrl = window.location.href;
let showAwarenessPill = true;
let hasActiveFocusSession = false;
let lastLoggedNudgeKey = '';
let heartbeatTimer: number | null = null;
let focusHeartbeatTimer: number | null = null;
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

const intentOverlay = new IntentInterventionOverlay({
  onRecoverToWork: () => {
    chrome.runtime
      .sendMessage({ type: 'FOCUS_RECOVER_TO_WORK' } satisfies RuntimeMessage)
      .catch(() => undefined);
  },
  onGrace5Min: (domain) => {
    chrome.runtime
      .sendMessage({ type: 'FOCUS_GRACE_5_MIN', domain } satisfies RuntimeMessage)
      .catch(() => undefined);
  },
  onMarkRelevant: (domain, url, pageTitle) => {
    chrome.runtime
      .sendMessage({
        type: 'FOCUS_MARK_RELEVANT',
        domain,
        url,
        pageTitle,
      } satisfies RuntimeMessage)
      .catch(() => undefined);
  },
  onChangeIntention: (intention) => {
    chrome.runtime
      .sendMessage({
        type: 'UPDATE_FOCUS_INTENTION',
        intention,
      } satisfies RuntimeMessage)
      .catch(() => undefined);
  },
  onDismiss: () => {
    chrome.runtime
      .sendMessage({ type: 'FOCUS_DISMISS_WARNING' } satisfies RuntimeMessage)
      .catch(() => undefined);
  },
});

async function loadContentPreferences(): Promise<void> {
  try {
    const res = await chrome.storage.local.get(STORAGE_KEY);
    const state = res[STORAGE_KEY] as
      | {
          settings?: { showAwarenessPill?: boolean };
          activeFocusSession?: { status?: string } | null;
        }
      | undefined;
    showAwarenessPill = state?.settings?.showAwarenessPill ?? true;
    hasActiveFocusSession = state?.activeFocusSession?.status === 'active';
  } catch {
    showAwarenessPill = true;
    hasActiveFocusSession = false;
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

async function sendFocusHeartbeat(): Promise<void> {
  if (!hasActiveFocusSession || document.visibilityState !== 'visible') return;
  if (window.location.href !== currentUrl) {
    currentUrl = window.location.href;
    intentOverlay.clear();
  }
  try {
    const context = extractPageContext();
    const status = (await chrome.runtime.sendMessage({
      type: 'FOCUS_HEARTBEAT',
      context,
    } satisfies RuntimeMessage)) as ActiveFocusLiveStatus | undefined;

    if (!status?.hasSession || status.session?.status !== 'active') {
      hasActiveFocusSession = false;
      stopFocusHeartbeatLoop();
      intentOverlay.clear();
      return;
    }

    if (status.intervention?.active) {
      intentOverlay.show(status.intervention);
    }
  } catch {
    // Ignore transient message errors
  }
}

function startFocusHeartbeatLoop(): void {
  if (focusHeartbeatTimer !== null) return;
  sendFocusHeartbeat();
  focusHeartbeatTimer = window.setInterval(() => {
    sendFocusHeartbeat();
  }, 5000);
}

function stopFocusHeartbeatLoop(): void {
  if (focusHeartbeatTimer !== null) {
    window.clearInterval(focusHeartbeatTimer);
    focusHeartbeatTimer = null;
  }
}

function syncFocusMonitoring(): void {
  if (hasActiveFocusSession) {
    startFocusHeartbeatLoop();
  } else {
    stopFocusHeartbeatLoop();
    intentOverlay.clear();
  }
}

chrome.runtime.onMessage.addListener((message: RuntimeMessage) => {
  if (message.type === 'PING_TRACKER') {
    if (window.location.href !== currentUrl) {
      currentUrl = window.location.href;
      lastLoggedNudgeKey = '';
      overlay.resetForNavigation();
      intentOverlay.clear();
    }
    refreshStatus();
    if (hasActiveFocusSession) {
      sendFocusHeartbeat();
      // YouTube and similar SPAs update video title DOM slightly after URL changes
      window.setTimeout(() => {
        if (hasActiveFocusSession) sendFocusHeartbeat();
      }, 900);
    }
  }
});

// Listen for YouTube SPA finish event so switching videos re-evaluates immediately
window.addEventListener('yt-navigate-finish', () => {
  if (hasActiveFocusSession) {
    intentOverlay.clear();
    window.setTimeout(() => {
      if (hasActiveFocusSession) sendFocusHeartbeat();
    }, 450);
  }
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === 'local' && changes[STORAGE_KEY]) {
    loadContentPreferences().then(() => {
      refreshStatus();
      syncFocusMonitoring();
    });
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    refreshStatus();
    if (hasActiveFocusSession) {
      sendFocusHeartbeat();
      // YouTube and similar SPAs update video title DOM slightly after URL changes
      window.setTimeout(() => {
        if (hasActiveFocusSession) sendFocusHeartbeat();
      }, 900);
    }
  }
});

// Listen for YouTube SPA finish event so switching videos re-evaluates immediately
window.addEventListener('yt-navigate-finish', () => {
  if (hasActiveFocusSession) {
    intentOverlay.clear();
    window.setTimeout(() => {
      if (hasActiveFocusSession) sendFocusHeartbeat();
    }, 450);
  }
});

// Boot
loadContentPreferences().then(() => {
  refreshStatus();
  syncFocusMonitoring();
});
