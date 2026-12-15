import {
  completeFocusSession,
  createFocusSession,
  getEffectiveElapsedSeconds,
  getRemainingSeconds,
  pauseFocusSession,
  resumeFocusSession,
  summarizeSessionTime,
} from '../shared/focusSession';
import { classifyBrowsingIntent } from '../shared/intentMatcher';
import {
  archiveFocusSession,
  loadExtensionState,
  mutateExtensionState,
  setActiveFocusSession,
} from '../shared/storage';
import type {
  ActiveFocusLiveStatus,
  FocusInterventionPayload,
  FocusSession,
  IntentMatchResult,
  InterventionMode,
  PageContextSnapshot,
} from '../shared/types';
import { isTrackableWebUrl } from '../shared/urlMatcher';

const FOCUS_RUNTIME_KEY = 'guardian_focus_runtime_v1';
export const FOCUS_END_ALARM = 'guardian_focus_end';

interface FocusRuntimeCache {
  suspiciousDomain: string | null;
  suspiciousUrl: string | null;
  suspiciousStartedAt: number | null;
  suspiciousSeconds: number;
  lastHeartbeatAt: number | null;
  activeInterventionEpisodeId: string | null;
  lastTabId: number | null;
  lastContext: PageContextSnapshot | null;
  lastMatch: IntentMatchResult | null;
}

const EMPTY_RUNTIME: FocusRuntimeCache = {
  suspiciousDomain: null,
  suspiciousUrl: null,
  suspiciousStartedAt: null,
  suspiciousSeconds: 0,
  lastHeartbeatAt: null,
  activeInterventionEpisodeId: null,
  lastTabId: null,
  lastContext: null,
  lastMatch: null,
};

const THRESHOLDS: Record<
  InterventionMode,
  { possibleSec: number; strongSec: number; cooldownSec: number }
> = {
  gentle: { possibleSec: 25, strongSec: 10, cooldownSec: 90 },
  balanced: { possibleSec: 5, strongSec: 0, cooldownSec: 45 },
  strict: { possibleSec: 0, strongSec: 0, cooldownSec: 20 },
};

async function getRuntimeCache(): Promise<FocusRuntimeCache> {
  try {
    const res = await chrome.storage.session.get(FOCUS_RUNTIME_KEY);
    return { ...EMPTY_RUNTIME, ...(res[FOCUS_RUNTIME_KEY] as Partial<FocusRuntimeCache>) };
  } catch {
    return { ...EMPTY_RUNTIME };
  }
}

async function saveRuntimeCache(cache: FocusRuntimeCache): Promise<void> {
  try {
    await chrome.storage.session.set({ [FOCUS_RUNTIME_KEY]: cache });
  } catch {
    // Ignore if session storage unavailable
  }
}

export async function clearFocusRuntimeCache(): Promise<void> {
  await saveRuntimeCache({ ...EMPTY_RUNTIME });
}

export function buildContextFromTab(tab: chrome.tabs.Tab): PageContextSnapshot | null {
  if (!isTrackableWebUrl(tab.url)) return null;
  try {
    const parsed = new URL(tab.url);
    return {
      url: tab.url,
      domain: parsed.hostname.toLowerCase().replace(/^www\./, ''),
      pageTitle: tab.title ?? '',
      headings: [],
    };
  } catch {
    return null;
  }
}

export async function ensureFocusSessionLifecycle(
  now = Date.now()
): Promise<FocusSession | null> {
  const state = await loadExtensionState();
  const active = state.activeFocusSession;
  if (!active) return null;

  if (active.status === 'active' && now >= active.plannedEndAt) {
    const completed = completeFocusSession(active, 'completed', active.plannedEndAt);
    await archiveFocusSession(completed);
    await clearFocusRuntimeCache();
    await chrome.alarms.clear(FOCUS_END_ALARM).catch(() => undefined);

    try {
      chrome.notifications.create(`focus_done_${completed.id}`, {
        type: 'basic',
        iconUrl: chrome.runtime.getURL('icons/icon128.png'),
        title: 'Focus session complete',
        message: `Completed "${completed.intention}". Score: ${completed.focusScore ?? 100}/100.`,
        priority: 1,
      });
    } catch {
      // Ignore notification errors
    }

    return null;
  }

  return active;
}

export async function startNewFocusSession(params: {
  intention: string;
  websites: string[];
  durationMinutes: number;
  interventionMode: InterventionMode;
  strictBlockingEnabled: boolean;
  replaceExisting?: boolean;
}): Promise<{ ok: boolean; session?: FocusSession; error?: string }> {
  const now = Date.now();
  const existing = await ensureFocusSessionLifecycle(now);

  if (existing && !params.replaceExisting) {
    return {
      ok: false,
      error: 'A focus session is already active. Confirm replacement or end it first.',
    };
  }

  if (existing && params.replaceExisting) {
    const abandoned = completeFocusSession(existing, 'abandoned', now);
    await archiveFocusSession(abandoned);
  }

  const created = createFocusSession({ ...params, now });
  if (!created.session) {
    return { ok: false, error: created.error };
  }

  await setActiveFocusSession(created.session);
  await clearFocusRuntimeCache();
  await chrome.alarms
    .create(FOCUS_END_ALARM, { when: created.session.plannedEndAt })
    .catch(() => undefined);

  return { ok: true, session: created.session };
}

export async function pauseActiveFocusSession(): Promise<FocusSession | null> {
  const now = Date.now();
  const active = await ensureFocusSessionLifecycle(now);
  if (!active || active.status !== 'active') return active;

  const paused = pauseFocusSession(active, now);
  await setActiveFocusSession(paused);
  await chrome.alarms.clear(FOCUS_END_ALARM).catch(() => undefined);
  return paused;
}

export async function resumeActiveFocusSession(): Promise<FocusSession | null> {
  const now = Date.now();
  const state = await loadExtensionState();
  const active = state.activeFocusSession;
  if (!active || active.status !== 'paused') return active;

  const resumed = resumeFocusSession(active, now);
  await setActiveFocusSession(resumed);
  await chrome.alarms
    .create(FOCUS_END_ALARM, { when: resumed.plannedEndAt })
    .catch(() => undefined);
  return resumed;
}

export async function endActiveFocusSession(
  abandon = false
): Promise<FocusSession | null> {
  const now = Date.now();
  const active = await ensureFocusSessionLifecycle(now);
  if (!active) return null;

  const finalized = completeFocusSession(
    active,
    abandon ? 'abandoned' : 'completed',
    now
  );
  await archiveFocusSession(finalized);
  await clearFocusRuntimeCache();
  await chrome.alarms.clear(FOCUS_END_ALARM).catch(() => undefined);
  return finalized;
}

export async function updateActiveFocusIntention(
  intention: string
): Promise<FocusSession | null> {
  const trimmed = intention.trim();
  if (trimmed.length < 3) return null;

  const now = Date.now();
  const active = await ensureFocusSessionLifecycle(now);
  if (!active) return null;

  let updatedSession: FocusSession | null = null;
  await mutateExtensionState((current) => {
    if (!current.activeFocusSession) return current;
    const events = current.activeFocusSession.distractionEvents.map((ev, idx, arr) =>
      idx === arr.length - 1 && ev.actionTaken === 'pending'
        ? { ...ev, actionTaken: 'changed_intention' as const }
        : ev
    );
    updatedSession = {
      ...current.activeFocusSession,
      intention: trimmed,
      distractionEvents: events,
    };
    return {
      ...current,
      activeFocusSession: updatedSession,
    };
  });

  // Reset suspicious streak & re-evaluate current context against new intention
  const cache = await getRuntimeCache();
  cache.suspiciousDomain = null;
  cache.suspiciousStartedAt = null;
  cache.suspiciousSeconds = 0;
  cache.activeInterventionEpisodeId = null;
  if (cache.lastContext && updatedSession) {
    cache.lastMatch = classifyBrowsingIntent({
      intention: trimmed,
      websites: (updatedSession as FocusSession).websites,
      relevantOverrides: (updatedSession as FocusSession).relevantOverrides,
      context: cache.lastContext,
    });
  }
  await saveRuntimeCache(cache);
  return updatedSession;
}

function buildInterventionPayload(params: {
  session: FocusSession;
  context: PageContextSnapshot;
  match: IntentMatchResult;
  suspiciousSeconds: number;
  currentTabId: number;
}): FocusInterventionPayload {
  const { session, context, match, suspiciousSeconds, currentTabId } = params;
  const fallbackWorkspaceUrl =
    session.lastRelevantUrl ??
    (session.websites[0] ? `https://${session.websites[0]}` : null);
  const canSwitchToRelevantTab = Boolean(
    session.lastRelevantTabId !== null && session.lastRelevantTabId !== currentTabId
  );

  return {
    active: true,
    sessionId: session.id,
    intention: session.intention,
    currentDomain: context.domain,
    currentUrl: context.url,
    pageTitle: context.pageTitle || context.domain,
    classification: match.classification,
    explanation: match.explanation,
    suspiciousSeconds,
    interventionMode: session.interventionMode,
    strictBlockActive:
      session.interventionMode === 'strict' &&
      session.strictBlockingEnabled &&
      (match.classification === 'STRONG_DISTRACTION' ||
        match.classification === 'POSSIBLE_DISTRACTION'),
    canSwitchToRelevantTab,
    fallbackWorkspaceUrl,
  };
}

/**
 * Processes a page heartbeat during an active Focus Session:
 * - Classifies current browsing intent
 * - Updates deduplicated activity logs
 * - Tracks sustained distraction & decides whether to intervene
 */
export async function processFocusHeartbeat(params: {
  tabId: number;
  context: PageContextSnapshot;
  isActiveAndFocused: boolean;
  triggerInterventions?: boolean;
  now?: number;
}): Promise<ActiveFocusLiveStatus> {
  const now = params.now ?? Date.now();
  const allowTrigger = params.triggerInterventions ?? true;
  const active = await ensureFocusSessionLifecycle(now);

  if (!active || active.status !== 'active') {
    return buildLiveFocusStatus(active, params.context, null, null, now);
  }

  const match = classifyBrowsingIntent({
    intention: active.intention,
    websites: active.websites,
    relevantOverrides: active.relevantOverrides,
    context: params.context,
  });

  const cache = await getRuntimeCache();
  const sameTab = cache.lastTabId === params.tabId;
  const rawDiff =
    sameTab && cache.lastHeartbeatAt
      ? Math.round((now - cache.lastHeartbeatAt) / 1000)
      : 5;
  const elapsedSec = params.isActiveAndFocused
    ? Math.max(1, Math.min(10, rawDiff))
    : 0;

  let interventionPayload: FocusInterventionPayload | null = null;
  let updatedSession = active;

  // Check if activity is suspicious
  const isSuspicious =
    match.classification === 'POSSIBLE_DISTRACTION' ||
    match.classification === 'STRONG_DISTRACTION';

  const graceUntil = active.graceUntilByDomain[params.context.domain] ?? 0;
  const inGracePeriod = now < graceUntil;

  if (params.isActiveAndFocused) {
    let isNewSuspiciousUrl = false;
    if (isSuspicious && !inGracePeriod) {
      if (cache.suspiciousUrl === params.context.url) {
        cache.suspiciousSeconds += elapsedSec;
      } else {
        isNewSuspiciousUrl = true;
        cache.suspiciousDomain = params.context.domain;
        cache.suspiciousUrl = params.context.url;
        cache.suspiciousStartedAt = now;
        cache.suspiciousSeconds = elapsedSec;
        cache.activeInterventionEpisodeId = null;
      }
    } else {
      cache.suspiciousDomain = null;
      cache.suspiciousUrl = null;
      cache.suspiciousStartedAt = null;
      cache.suspiciousSeconds = 0;
      cache.activeInterventionEpisodeId = null;
    }

    const modeCfg = THRESHOLDS[active.interventionMode];
    const thresholdSec =
      match.classification === 'STRONG_DISTRACTION'
        ? modeCfg.strongSec
        : modeCfg.possibleSec;

    const cooldownPassed =
      !active.lastWarningAt ||
      isNewSuspiciousUrl ||
      now - active.lastWarningAt >= modeCfg.cooldownSec * 1000;

    const shouldTriggerNewEpisode =
      allowTrigger &&
      isSuspicious &&
      !inGracePeriod &&
      cache.suspiciousSeconds >= thresholdSec &&
      (cache.activeInterventionEpisodeId !== null || cooldownPassed);

    const stateAfterLog = await mutateExtensionState((current) => {
      const s = current.activeFocusSession;
      if (!s || s.status !== 'active') return current;

      const logs = [...s.activityLogs];
      const last = logs[logs.length - 1];
      const cleanTitle = params.context.pageTitle || params.context.domain;

      // Deduplicate consecutive matching segments
      if (
        last &&
        last.domain === params.context.domain &&
        last.classification === match.classification &&
        last.pageTitle === cleanTitle
      ) {
        logs[logs.length - 1] = {
          ...last,
          durationSeconds: last.durationSeconds + elapsedSec,
          relevanceScore: match.score,
          explanation: match.explanation,
        };
      } else if (elapsedSec > 0) {
        logs.push({
          id: `log_${now}_${Math.random().toString(36).slice(2, 6)}`,
          domain: params.context.domain,
          url: params.context.url,
          pageTitle: cleanTitle,
          classification: match.classification,
          relevanceScore: match.score,
          explanation: match.explanation,
          startedAt: now,
          durationSeconds: elapsedSec,
        });
      }

      let lastRelevantTabId = s.lastRelevantTabId;
      let lastRelevantUrl = s.lastRelevantUrl;
      if (
        match.classification === 'ON_TASK' ||
        match.classification === 'POTENTIALLY_RELEVANT'
      ) {
        lastRelevantTabId = params.tabId;
        lastRelevantUrl = params.context.url;
      }

      let distractionEvents = s.distractionEvents;
      let lastWarningAt = s.lastWarningAt;

      if (shouldTriggerNewEpisode && cache.activeInterventionEpisodeId === null) {
        const epId = `dist_${now}_${Math.random().toString(36).slice(2, 6)}`;
        cache.activeInterventionEpisodeId = epId;
        lastWarningAt = now;
        distractionEvents = [
          ...distractionEvents,
          {
            id: epId,
            domain: params.context.domain,
            url: params.context.url,
            pageTitle: cleanTitle,
            classification: match.classification,
            explanation: match.explanation,
            triggeredAt: now,
            suspiciousSeconds: cache.suspiciousSeconds,
            actionTaken: 'pending',
          },
        ];
      }

      return {
        ...current,
        activeFocusSession: {
          ...s,
          activityLogs: logs,
          distractionEvents,
          lastWarningAt,
          lastRelevantTabId,
          lastRelevantUrl,
        },
      };
    });

    updatedSession = stateAfterLog.activeFocusSession ?? active;

    if (shouldTriggerNewEpisode && cache.activeInterventionEpisodeId) {
      interventionPayload = buildInterventionPayload({
        session: updatedSession,
        context: params.context,
        match,
        suspiciousSeconds: cache.suspiciousSeconds,
        currentTabId: params.tabId,
      });
    }
  }

  cache.lastTabId = params.tabId;
  cache.lastHeartbeatAt = now;
  cache.lastContext = params.context;
  cache.lastMatch = match;
  await saveRuntimeCache(cache);

  return buildLiveFocusStatus(
    updatedSession,
    params.context,
    match,
    interventionPayload,
    now
  );
}

export async function getLiveFocusStatus(
  fallbackContext?: PageContextSnapshot | null
): Promise<ActiveFocusLiveStatus> {
  const now = Date.now();
  const active = await ensureFocusSessionLifecycle(now);
  const cache = await getRuntimeCache();
  const context = fallbackContext ?? cache.lastContext;

  if (!active) {
    return buildLiveFocusStatus(null, context, null, null, now);
  }

  const match =
    context && active.status === 'active'
      ? classifyBrowsingIntent({
          intention: active.intention,
          websites: active.websites,
          relevantOverrides: active.relevantOverrides,
          context,
        })
      : cache.lastMatch;

  return buildLiveFocusStatus(active, context, match, null, now);
}

function buildLiveFocusStatus(
  session: FocusSession | null,
  context: PageContextSnapshot | null,
  match: IntentMatchResult | null,
  intervention: FocusInterventionPayload | null,
  now: number
): ActiveFocusLiveStatus {
  if (!session) {
    return {
      hasSession: false,
      session: null,
      remainingSeconds: 0,
      elapsedSeconds: 0,
      onTaskSeconds: 0,
      offTaskSeconds: 0,
      currentDomain: context?.domain ?? null,
      currentPageTitle: context?.pageTitle ?? null,
      currentMatch: null,
      intervention: null,
    };
  }

  const summary = summarizeSessionTime(session);
  return {
    hasSession: true,
    session,
    remainingSeconds: getRemainingSeconds(session, now),
    elapsedSeconds: getEffectiveElapsedSeconds(session, now),
    onTaskSeconds: summary.onTaskSeconds,
    offTaskSeconds: summary.offTaskSeconds,
    currentDomain: context?.domain ?? null,
    currentPageTitle: context?.pageTitle ?? null,
    currentMatch: match,
    intervention,
  };
}

export async function handleFocusRecoverToWork(
  currentTabId?: number
): Promise<{ switched: boolean }> {
  const now = Date.now();
  const active = await ensureFocusSessionLifecycle(now);
  if (!active) return { switched: false };

  const cache = await getRuntimeCache();
  const fromDomain = cache.lastContext?.domain ?? 'distraction';

  let switched = false;
  let targetDomain = active.websites[0] ?? 'work';

  if (
    active.lastRelevantTabId !== null &&
    active.lastRelevantTabId !== currentTabId
  ) {
    try {
      const targetTab = await chrome.tabs.get(active.lastRelevantTabId);
      if (targetTab.id !== undefined) {
        await chrome.tabs.update(targetTab.id, { active: true });
        if (targetTab.windowId !== undefined) {
          await chrome.windows.update(targetTab.windowId, { focused: true });
        }
        if (targetTab.url) {
          try {
            targetDomain = new URL(targetTab.url).hostname.replace(/^www\./, '');
          } catch {
            // keep fallback
          }
        }
        switched = true;
      }
    } catch {
      switched = false;
    }
  }

  if (!switched) {
    const workspaceUrl =
      active.lastRelevantUrl ??
      (active.websites[0] ? `https://${active.websites[0]}` : null);
    if (workspaceUrl) {
      await chrome.tabs.create({ url: workspaceUrl }).catch(() => undefined);
      switched = true;
    }
  }

  await mutateExtensionState((current) => {
    const s = current.activeFocusSession;
    if (!s) return current;
    const events = s.distractionEvents.map((ev, idx, arr) =>
      idx === arr.length - 1 && ev.actionTaken === 'pending'
        ? { ...ev, actionTaken: 'recovered' as const }
        : ev
    );
    return {
      ...current,
      activeFocusSession: {
        ...s,
        distractionEvents: events,
        recoveryEvents: [
          ...s.recoveryEvents,
          {
            id: `rec_${now}_${Math.random().toString(36).slice(2, 6)}`,
            fromDomain,
            toDomain: targetDomain,
            recoveredAt: now,
          },
        ],
      },
    };
  });

  cache.suspiciousDomain = null;
  cache.suspiciousUrl = null;
  cache.suspiciousStartedAt = null;
  cache.suspiciousSeconds = 0;
  cache.activeInterventionEpisodeId = null;
  await saveRuntimeCache(cache);

  return { switched };
}

export async function handleFocusGrace5Min(domain: string): Promise<void> {
  const now = Date.now();
  await mutateExtensionState((current) => {
    const s = current.activeFocusSession;
    if (!s) return current;
    const events = s.distractionEvents.map((ev, idx, arr) =>
      idx === arr.length - 1 && ev.actionTaken === 'pending'
        ? { ...ev, actionTaken: 'grace_5m' as const }
        : ev
    );
    return {
      ...current,
      activeFocusSession: {
        ...s,
        overrideCount: s.overrideCount + 1,
        graceUntilByDomain: {
          ...s.graceUntilByDomain,
          [domain]: now + 5 * 60_000,
        },
        distractionEvents: events,
      },
    };
  });

  const cache = await getRuntimeCache();
  cache.suspiciousDomain = null;
  cache.suspiciousUrl = null;
  cache.suspiciousStartedAt = null;
  cache.suspiciousSeconds = 0;
  cache.activeInterventionEpisodeId = null;
  await saveRuntimeCache(cache);
}

export async function handleFocusMarkRelevant(params: {
  domain: string;
  url: string;
  pageTitle: string;
}): Promise<void> {
  const now = Date.now();
  await mutateExtensionState((current) => {
    const s = current.activeFocusSession;
    if (!s) return current;
    const events = s.distractionEvents.map((ev, idx, arr) =>
      idx === arr.length - 1 && ev.actionTaken === 'pending'
        ? { ...ev, actionTaken: 'marked_relevant' as const }
        : ev
    );
    return {
      ...current,
      activeFocusSession: {
        ...s,
        relevantOverrides: [
          ...s.relevantOverrides,
          {
            domain: params.domain,
            urlPrefix: params.url,
            pageTitle: params.pageTitle,
            addedAt: now,
          },
        ],
        distractionEvents: events,
      },
    };
  });

  const cache = await getRuntimeCache();
  cache.suspiciousDomain = null;
  cache.suspiciousUrl = null;
  cache.suspiciousStartedAt = null;
  cache.suspiciousSeconds = 0;
  cache.activeInterventionEpisodeId = null;
  await saveRuntimeCache(cache);
}

export async function handleFocusDismissWarning(): Promise<void> {
  const now = Date.now();
  await mutateExtensionState((current) => {
    const s = current.activeFocusSession;
    if (!s) return current;
    const events = s.distractionEvents.map((ev, idx, arr) =>
      idx === arr.length - 1 && ev.actionTaken === 'pending'
        ? { ...ev, actionTaken: 'dismissed' as const }
        : ev
    );
    return {
      ...current,
      activeFocusSession: {
        ...s,
        lastWarningAt: now,
        distractionEvents: events,
      },
    };
  });

  const cache = await getRuntimeCache();
  cache.suspiciousSeconds = 0;
  cache.activeInterventionEpisodeId = null;
  await saveRuntimeCache(cache);
}
