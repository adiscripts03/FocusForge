import { assessDoomscrollState, getLocalDateKey } from '../shared/analytics';
import {
  clearFocusSessionHistory,
  getActiveSnooze,
  getOrCreateDailyStats,
  loadExtensionState,
  mutateExtensionState,
} from '../shared/storage';
import { getRemainingSeconds } from '../shared/focusSession';
import type {
  ExtensionState,
  RuntimeMessage,
  TabTrackingStatus,
  TrackedSite,
} from '../shared/types';
import { matchUrlToTrackedSite } from '../shared/urlMatcher';
import { updateTabBadge } from './badgeManager';
import {
  buildContextFromTab,
  endActiveFocusSession,
  ensureFocusSessionLifecycle,
  FOCUS_END_ALARM,
  getLiveFocusStatus,
  handleFocusDismissWarning,
  handleFocusGrace5Min,
  handleFocusMarkRelevant,
  handleFocusRecoverToWork,
  pauseActiveFocusSession,
  processFocusHeartbeat,
  resumeActiveFocusSession,
  startNewFocusSession,
  updateActiveFocusIntention,
} from './focusTracker';

interface TabSession {
  siteId: string;
  startedAt: number;
  lastHeartbeatAt: number;
  sessionSeconds: number;
  burstSeconds: number;
  burstPixels: number;
  lastNudgeTierCounted?: string;
}

const SESSION_KEY = 'guardian_tab_sessions_v1';
const WEEKLY_NOTIFY_KEY = 'guardian_last_weekly_notify_v1';

// Serializes storage mutations inside the service worker to prevent lost updates
let mutationQueue: Promise<unknown> = Promise.resolve();
function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  const next = mutationQueue.then(fn, fn);
  mutationQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

async function getTabSessions(): Promise<Record<string, TabSession>> {
  try {
    const res = await chrome.storage.session.get(SESSION_KEY);
    return (res[SESSION_KEY] as Record<string, TabSession>) ?? {};
  } catch {
    return {};
  }
}

async function saveTabSessions(sessions: Record<string, TabSession>): Promise<void> {
  try {
    await chrome.storage.session.set({ [SESSION_KEY]: sessions });
  } catch {
    // Ignore if session storage unavailable
  }
}

function isGuardianPaused(state: ExtensionState, now = Date.now()): boolean {
  return Boolean(state.settings.pauseUntil && now < state.settings.pauseUntil);
}

async function buildTabStatus(
  tabId: number | undefined,
  url: string | undefined,
  state: ExtensionState,
  burstSeconds = 0,
  burstPixels = 0
): Promise<TabTrackingStatus> {
  const now = Date.now();
  const paused = isGuardianPaused(state, now);
  const site = matchUrlToTrackedSite(url, state.trackedSites);

  if (!site) {
    return {
      matched: false,
      paused,
      site: null,
      todaySeconds: 0,
      todayScrollPixels: 0,
      sessionSeconds: 0,
      snoozedUntil: null,
      snoozeCountToday: 0,
      nudgeTier: 'none',
    };
  }

  const today = getLocalDateKey(new Date(now));
  const stats = state.dailyUsage[today]?.bySiteId[site.id];
  const todaySeconds = stats?.activeSeconds ?? 0;
  const todayScrollPixels = stats?.scrollPixels ?? 0;

  const sessions = await getTabSessions();
  const tabSession = tabId !== undefined ? sessions[String(tabId)] : undefined;
  const sessionSeconds =
    tabSession && tabSession.siteId === site.id ? tabSession.sessionSeconds : 0;

  const { snoozedUntil, snoozeCountToday } = getActiveSnooze(
    state.snoozes,
    site.id,
    now
  );

  if (paused) {
    return {
      matched: true,
      paused: true,
      site,
      todaySeconds,
      todayScrollPixels,
      sessionSeconds,
      snoozedUntil,
      snoozeCountToday,
      nudgeTier: 'none',
    };
  }

  const assessment = assessDoomscrollState({
    todaySeconds,
    sessionSeconds,
    scrollBurstSeconds: burstSeconds,
    scrollPixelsInBurst: burstPixels,
    dailyLimitMinutes: site.dailyLimitMinutes,
    sessionNudgeMinutes: site.sessionNudgeMinutes,
    scrollSensitivity: site.scrollSensitivity,
    snoozedUntil,
    snoozeCountToday,
    now,
  });

  return {
    matched: true,
    paused: false,
    site,
    todaySeconds,
    todayScrollPixels,
    sessionSeconds,
    snoozedUntil,
    snoozeCountToday,
    nudgeTier: assessment.tier,
  };
}

async function recordVisitIfNew(
  tabId: number,
  site: TrackedSite
): Promise<void> {
  const sessions = await getTabSessions();
  const key = String(tabId);
  const existing = sessions[key];
  const now = Date.now();

  if (existing && existing.siteId === site.id) {
    return;
  }

  sessions[key] = {
    siteId: site.id,
    startedAt: now,
    lastHeartbeatAt: now,
    sessionSeconds: 0,
    burstSeconds: 0,
    burstPixels: 0,
  };
  await saveTabSessions(sessions);

  await enqueue(() =>
    mutateExtensionState((state) => {
      const today = getLocalDateKey(new Date(now));
      const { record, stats } = getOrCreateDailyStats(
        state.dailyUsage,
        site.id,
        today
      );
      stats.visits += 1;
      record.bySiteId[site.id] = stats;
      return {
        ...state,
        dailyUsage: {
          ...state.dailyUsage,
          [today]: record,
        },
      };
    })
  );
}

async function refreshTabAndBadge(tab: chrome.tabs.Tab): Promise<void> {
  if (!tab.id) return;
  const state = await loadExtensionState();
  const site = matchUrlToTrackedSite(tab.url, state.trackedSites);
  if (site) {
    await recordVisitIfNew(tab.id, site);
  } else {
    const sessions = await getTabSessions();
    if (sessions[String(tab.id)]) {
      delete sessions[String(tab.id)];
      await saveTabSessions(sessions);
    }
  }

  const status = await buildTabStatus(tab.id, tab.url, state);
  const focusRemainingSeconds =
    state.activeFocusSession && state.activeFocusSession.status === 'active'
      ? getRemainingSeconds(state.activeFocusSession)
      : null;

  await updateTabBadge({
    tabId: tab.id,
    matched: status.matched,
    paused: status.paused,
    todaySeconds: status.todaySeconds,
    tier: status.nudgeTier,
    focusRemainingSeconds,
  });

  if (
    state.activeFocusSession &&
    state.activeFocusSession.status === 'active' &&
    tab.active
  ) {
    const ctx = buildContextFromTab(tab);
    if (ctx) {
      await enqueue(() =>
        processFocusHeartbeat({
          tabId: tab.id!,
          context: ctx,
          isActiveAndFocused: true,
          triggerInterventions: false,
        })
      );
    }
  }
}

async function handleHeartbeat(
  tabId: number,
  url: string,
  deltaPixels: number,
  burstSeconds: number,
  isBursting: boolean
): Promise<TabTrackingStatus> {
  const now = Date.now();
  const idleState = await chrome.idle.queryState(60);

  let tabFocusedAndActive = true;
  try {
    const tab = await chrome.tabs.get(tabId);
    const win = tab.windowId ? await chrome.windows.get(tab.windowId) : null;
    tabFocusedAndActive = Boolean(tab.active && (win ? win.focused : true));
  } catch {
    tabFocusedAndActive = false;
  }

  const state = await loadExtensionState();
  const site = matchUrlToTrackedSite(url, state.trackedSites);
  const paused = isGuardianPaused(state, now);

  if (!site) {
    return buildTabStatus(tabId, url, state);
  }

  if (paused || idleState !== 'active' || !tabFocusedAndActive) {
    const status = await buildTabStatus(tabId, url, state, burstSeconds, deltaPixels);
    await updateTabBadge({
      tabId,
      matched: status.matched,
      paused: status.paused,
      todaySeconds: status.todaySeconds,
      tier: status.nudgeTier,
    });
    return status;
  }

  const sessions = await getTabSessions();
  const key = String(tabId);
  const prev = sessions[key];

  // Clamp elapsed seconds per tick to prevent sleep/wake inflation
  let elapsedSec = 5;
  if (prev && prev.siteId === site.id) {
    const diff = Math.round((now - prev.lastHeartbeatAt) / 1000);
    elapsedSec = Math.max(1, Math.min(10, diff));
  }

  const nextSessionSeconds =
    prev && prev.siteId === site.id ? prev.sessionSeconds + elapsedSec : elapsedSec;

  sessions[key] = {
    siteId: site.id,
    startedAt: prev && prev.siteId === site.id ? prev.startedAt : now,
    lastHeartbeatAt: now,
    sessionSeconds: nextSessionSeconds,
    burstSeconds,
    burstPixels: (prev && prev.siteId === site.id ? prev.burstPixels : 0) + deltaPixels,
  };
  await saveTabSessions(sessions);

  const nextState = await enqueue(() =>
    mutateExtensionState((current) => {
      const d = new Date(now);
      const today = getLocalDateKey(d);
      const hour = d.getHours();
      const { record, stats } = getOrCreateDailyStats(
        current.dailyUsage,
        site.id,
        today
      );

      stats.activeSeconds += elapsedSec;
      stats.scrollPixels += Math.max(0, Math.round(deltaPixels));
      if (isBursting && prev?.burstSeconds === 0) {
        stats.continuousScrollBursts += 1;
      }
      if (hour >= 0 && hour < 24) {
        stats.hourlySeconds[hour] += elapsedSec;
      }

      // Clear expired pause if needed
      const pauseUntil =
        current.settings.pauseUntil && now >= current.settings.pauseUntil
          ? null
          : current.settings.pauseUntil;

      record.bySiteId[site.id] = stats;
      return {
        ...current,
        dailyUsage: {
          ...current.dailyUsage,
          [today]: record,
        },
        settings: {
          ...current.settings,
          pauseUntil,
        },
      };
    })
  );

  const status = await buildTabStatus(
    tabId,
    url,
    nextState,
    burstSeconds,
    sessions[key].burstPixels
  );

  await updateTabBadge({
    tabId,
    matched: status.matched,
    paused: status.paused,
    todaySeconds: status.todaySeconds,
    tier: status.nudgeTier,
  });

  return status;
}

async function checkWeeklyReportNotification(): Promise<void> {
  const now = new Date();
  // Sunday evening >= 19:00 local time
  if (now.getDay() !== 0 || now.getHours() < 19) return;
  const weekKey = getLocalDateKey(now);

  const res = await chrome.storage.local.get(WEEKLY_NOTIFY_KEY);
  if (res[WEEKLY_NOTIFY_KEY] === weekKey) return;

  await chrome.storage.local.set({ [WEEKLY_NOTIFY_KEY]: weekKey });
  chrome.notifications.create(`weekly_report_${weekKey}`, {
    type: 'basic',
    iconUrl: chrome.runtime.getURL('icons/icon128.png'),
    title: 'Your Weekly Distraction Report is ready',
    message:
      'See how much focus time you reclaimed this week and download your shareable card.',
    priority: 1,
  });
}

// Lifecycle & Listeners
chrome.runtime.onInstalled.addListener(async (details) => {
  await loadExtensionState();
  await chrome.alarms.create('guardian_tick', { periodInMinutes: 1 });

  if (details.reason === 'install') {
    await chrome.tabs.create({
      url: chrome.runtime.getURL('dashboard.html?onboarding=1'),
    });
  }
});

chrome.runtime.onStartup.addListener(async () => {
  await chrome.alarms.create('guardian_tick', { periodInMinutes: 1 });
  const active = await ensureFocusSessionLifecycle();
  if (active && active.status === 'active') {
    await chrome.alarms
      .create(FOCUS_END_ALARM, { when: active.plannedEndAt })
      .catch(() => undefined);
  }
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === FOCUS_END_ALARM) {
    await enqueue(() => ensureFocusSessionLifecycle());
    return;
  }

  if (alarm.name === 'guardian_tick') {
    await enqueue(() => ensureFocusSessionLifecycle());
    const [activeTab] = await chrome.tabs.query({
      active: true,
      lastFocusedWindow: true,
    });
    if (activeTab) {
      await refreshTabAndBadge(activeTab);
    }
    await checkWeeklyReportNotification();
  }
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  try {
    const tab = await chrome.tabs.get(tabId);
    await refreshTabAndBadge(tab);
  } catch {
    // Ignore closed tabs
  }
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.url || changeInfo.status === 'complete') {
    await refreshTabAndBadge(tab);
    if (changeInfo.url) {
      chrome.tabs.sendMessage(tabId, { type: 'PING_TRACKER' }).catch(() => {
        // Content script may not be loaded on chrome:// pages
      });
    }
  }
});

chrome.tabs.onRemoved.addListener(async (tabId) => {
  const sessions = await getTabSessions();
  if (sessions[String(tabId)]) {
    delete sessions[String(tabId)];
    await saveTabSessions(sessions);
  }
});

chrome.notifications.onClicked.addListener(async (notificationId) => {
  if (notificationId.startsWith('weekly_report_')) {
    await chrome.tabs.create({
      url: chrome.runtime.getURL('dashboard.html#report'),
    });
  }
});

chrome.runtime.onMessage.addListener(
  (message: RuntimeMessage, sender, sendResponse) => {
    const tabId = sender.tab?.id;

    (async () => {
      switch (message.type) {
        case 'GET_TAB_STATUS': {
          const state = await loadExtensionState();
          let targetTabId = tabId;
          let targetUrl = message.url ?? sender.tab?.url;
          if (!targetUrl) {
            const [active] = await chrome.tabs.query({
              active: true,
              lastFocusedWindow: true,
            });
            targetTabId = active?.id;
            targetUrl = active?.url;
          }
          const status = await buildTabStatus(targetTabId, targetUrl, state);
          sendResponse(status);
          break;
        }

        case 'SCROLL_HEARTBEAT': {
          if (tabId === undefined) {
            sendResponse(null);
            break;
          }
          const status = await handleHeartbeat(
            tabId,
            message.url,
            message.deltaPixels,
            message.burstSeconds,
            message.isBursting
          );
          sendResponse(status);
          break;
        }

        case 'NUDGE_SHOWN': {
          await enqueue(() =>
            mutateExtensionState((current) => {
              const today = getLocalDateKey();
              const { record, stats } = getOrCreateDailyStats(
                current.dailyUsage,
                message.siteId,
                today
              );
              stats.nudgesShown += 1;
              record.bySiteId[message.siteId] = stats;
              return {
                ...current,
                dailyUsage: { ...current.dailyUsage, [today]: record },
              };
            })
          );
          sendResponse({ ok: true });
          break;
        }

        case 'SNOOZE_SITE': {
          const now = Date.now();
          const today = getLocalDateKey(new Date(now));
          await enqueue(() =>
            mutateExtensionState((current) => {
              const existingSnooze = current.snoozes[message.siteId];
              const count =
                existingSnooze && existingSnooze.date === today
                  ? existingSnooze.snoozeCountToday + 1
                  : 1;
              const { record, stats } = getOrCreateDailyStats(
                current.dailyUsage,
                message.siteId,
                today
              );
              stats.snoozes += 1;
              record.bySiteId[message.siteId] = stats;
              return {
                ...current,
                dailyUsage: { ...current.dailyUsage, [today]: record },
                snoozes: {
                  ...current.snoozes,
                  [message.siteId]: {
                    snoozeUntil: now + message.minutes * 60_000,
                    snoozeCountToday: count,
                    date: today,
                  },
                },
              };
            })
          );
          if (tabId !== undefined) {
            const tab = await chrome.tabs.get(tabId).catch(() => null);
            if (tab) await refreshTabAndBadge(tab);
          }
          sendResponse({ ok: true });
          break;
        }

        case 'HONOR_NUDGE_CLOSE_TAB': {
          await enqueue(() =>
            mutateExtensionState((current) => {
              const today = getLocalDateKey();
              const { record, stats } = getOrCreateDailyStats(
                current.dailyUsage,
                message.siteId,
                today
              );
              stats.nudgesHonored += 1;
              record.bySiteId[message.siteId] = stats;
              return {
                ...current,
                dailyUsage: { ...current.dailyUsage, [today]: record },
              };
            })
          );
          if (tabId !== undefined) {
            await chrome.tabs.remove(tabId).catch(() => undefined);
          }
          sendResponse({ ok: true });
          break;
        }

        case 'OPEN_DASHBOARD': {
          const hash = message.tab ? `#${message.tab}` : '';
          await chrome.tabs.create({
            url: chrome.runtime.getURL(`dashboard.html${hash}`),
          });
          sendResponse({ ok: true });
          break;
        }

        case 'START_FOCUS_SESSION': {
          const res = await enqueue(() =>
            startNewFocusSession({
              intention: message.intention,
              websites: message.websites,
              durationMinutes: message.durationMinutes,
              interventionMode: message.interventionMode,
              strictBlockingEnabled: message.strictBlockingEnabled,
              replaceExisting: message.replaceExisting,
            })
          );
          const [activeTab] = await chrome.tabs.query({
            active: true,
            lastFocusedWindow: true,
          });
          if (activeTab) await refreshTabAndBadge(activeTab);
          sendResponse(res);
          break;
        }

        case 'PAUSE_FOCUS_SESSION': {
          const session = await enqueue(() => pauseActiveFocusSession());
          sendResponse({ ok: true, session });
          break;
        }

        case 'RESUME_FOCUS_SESSION': {
          const session = await enqueue(() => resumeActiveFocusSession());
          sendResponse({ ok: true, session });
          break;
        }

        case 'END_FOCUS_SESSION': {
          const completed = await enqueue(() =>
            endActiveFocusSession(Boolean(message.abandon))
          );
          const [activeTab] = await chrome.tabs.query({
            active: true,
            lastFocusedWindow: true,
          });
          if (activeTab) await refreshTabAndBadge(activeTab);
          sendResponse({ ok: true, session: completed });
          break;
        }

        case 'UPDATE_FOCUS_INTENTION': {
          const session = await enqueue(() =>
            updateActiveFocusIntention(message.intention)
          );
          sendResponse({ ok: Boolean(session), session });
          break;
        }

        case 'GET_FOCUS_STATUS': {
          let fallbackCtx = null;
          const [activeTab] = await chrome.tabs.query({
            active: true,
            lastFocusedWindow: true,
          });
          if (activeTab) {
            fallbackCtx = buildContextFromTab(activeTab);
          }
          const focusStatus = await enqueue(() => getLiveFocusStatus(fallbackCtx));
          sendResponse(focusStatus);
          break;
        }

        case 'FOCUS_HEARTBEAT': {
          if (tabId === undefined) {
            sendResponse(null);
            break;
          }
          const idleState = await chrome.idle.queryState(60);
          let isTabFocused = true;
          try {
            const tab = await chrome.tabs.get(tabId);
            const win = tab.windowId ? await chrome.windows.get(tab.windowId) : null;
            isTabFocused = Boolean(tab.active && (win ? win.focused : true));
          } catch {
            isTabFocused = false;
          }
          const focusStatus = await enqueue(() =>
            processFocusHeartbeat({
              tabId,
              context: message.context,
              isActiveAndFocused: idleState === 'active' && isTabFocused,
            })
          );
          sendResponse(focusStatus);
          break;
        }

        case 'FOCUS_RECOVER_TO_WORK': {
          const result = await enqueue(() => handleFocusRecoverToWork(tabId));
          sendResponse(result);
          break;
        }

        case 'FOCUS_GRACE_5_MIN': {
          await enqueue(() => handleFocusGrace5Min(message.domain));
          sendResponse({ ok: true });
          break;
        }

        case 'FOCUS_MARK_RELEVANT': {
          await enqueue(() =>
            handleFocusMarkRelevant({
              domain: message.domain,
              url: message.url,
              pageTitle: message.pageTitle,
            })
          );
          sendResponse({ ok: true });
          break;
        }

        case 'FOCUS_DISMISS_WARNING': {
          await enqueue(() => handleFocusDismissWarning());
          sendResponse({ ok: true });
          break;
        }

        case 'FOCUS_CLEAR_HISTORY': {
          await enqueue(() => clearFocusSessionHistory());
          sendResponse({ ok: true });
          break;
        }

        default:
          sendResponse({ ok: false });
      }
    })();

    return true; // keep message channel open for async response
  }
);
