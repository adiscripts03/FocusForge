import { createEmptySiteStats, getLocalDateKey } from './analytics';
import type {
  DailyUsageRecord,
  ExtensionState,
  FocusSession,
  SiteSnoozeState,
  TrackedSite,
  UserSettings,
} from './types';
import { normalizeSiteInput, SITE_PRESETS } from './urlMatcher';

const STORAGE_KEY = 'doomscroll_guardian_state_v1';
const MAX_STORED_DAYS = 45;

export const DEFAULT_SETTINGS: UserSettings = {
  showAwarenessPill: true,
  pauseUntil: null,
  onboardingCompleted: false,
  proPreviewUnlocked: false,
  defaultDailyLimitMinutes: 20,
  defaultSessionNudgeMinutes: 7,
};

export function createInitialState(): ExtensionState {
  // Pre-seed 3 popular starter sites enabled=false or let onboarding pick?
  // Better: empty or pre-seeded? We keep trackedSites empty until onboarding,
  // OR include YouTube & Reddit disabled? Actually, seeding YouTube & Reddit enabled by default
  // means if a user loads the extension and immediately visits YouTube, it works right away,
  // AND onboarding lets them customize or add any site name/URL immediately!
  const now = Date.now();
  const starterPresets = SITE_PRESETS.slice(0, 3); // YouTube, YouTube Shorts, Reddit
  const trackedSites: TrackedSite[] = starterPresets.map((preset, idx) => ({
    id: `site_${preset.domain.replace(/\./g, '_')}_${idx}`,
    rawInput: preset.rawInput,
    domain: preset.domain,
    ...(preset.pathPrefix ? { pathPrefix: preset.pathPrefix } : {}),
    displayName: preset.displayName,
    category: preset.category,
    dailyLimitMinutes: preset.dailyLimitMinutes,
    sessionNudgeMinutes: preset.sessionNudgeMinutes,
    scrollSensitivity: preset.scrollSensitivity,
    enabled: true,
    createdAt: now,
  }));

  return {
    trackedSites,
    dailyUsage: {},
    snoozes: {},
    settings: { ...DEFAULT_SETTINGS },
    activeFocusSession: null,
    focusSessionHistory: [],
  };
}

export async function loadExtensionState(): Promise<ExtensionState> {
  const result = await chrome.storage.local.get(STORAGE_KEY);
  const raw = result[STORAGE_KEY] as Partial<ExtensionState> | undefined;
  if (!raw) {
    const initial = createInitialState();
    await saveExtensionState(initial);
    return initial;
  }

  return {
    trackedSites: Array.isArray(raw.trackedSites) ? raw.trackedSites : [],
    dailyUsage: raw.dailyUsage ?? {},
    snoozes: raw.snoozes ?? {},
    settings: { ...DEFAULT_SETTINGS, ...(raw.settings ?? {}) },
    activeFocusSession: raw.activeFocusSession ?? null,
    focusSessionHistory: Array.isArray(raw.focusSessionHistory)
      ? raw.focusSessionHistory
      : [],
  };
}

export async function saveExtensionState(state: ExtensionState): Promise<void> {
  const prunedUsage = pruneOldUsage(state.dailyUsage);
  await chrome.storage.local.set({
    [STORAGE_KEY]: {
      ...state,
      dailyUsage: prunedUsage,
    },
  });
}

function pruneOldUsage(
  dailyUsage: Record<string, DailyUsageRecord>
): Record<string, DailyUsageRecord> {
  const keys = Object.keys(dailyUsage).sort();
  if (keys.length <= MAX_STORED_DAYS) return dailyUsage;
  const keepKeys = new Set(keys.slice(-MAX_STORED_DAYS));
  const next: Record<string, DailyUsageRecord> = {};
  for (const key of keepKeys) {
    next[key] = dailyUsage[key];
  }
  return next;
}

export async function mutateExtensionState(
  updater: (current: ExtensionState) => ExtensionState | Promise<ExtensionState>
): Promise<ExtensionState> {
  const current = await loadExtensionState();
  const next = await updater(current);
  await saveExtensionState(next);
  return next;
}

export async function addTrackedSiteFromInput(params: {
  rawInput: string;
  dailyLimitMinutes?: number;
  sessionNudgeMinutes?: number;
  scrollSensitivity?: TrackedSite['scrollSensitivity'];
}): Promise<{ state: ExtensionState; added: TrackedSite | null; error?: string }> {
  const normalized = normalizeSiteInput(params.rawInput);
  if (!normalized) {
    return {
      state: await loadExtensionState(),
      added: null,
      error: 'Enter a valid site name or URL (for example: reddit, youtube.com, or x.com).',
    };
  }

  let addedSite: TrackedSite | null = null;
  const state = await mutateExtensionState((current) => {
    const duplicate = current.trackedSites.find(
      (s) =>
        s.domain === normalized.domain &&
        (s.pathPrefix ?? '') === (normalized.pathPrefix ?? '')
    );
    if (duplicate) {
      addedSite = duplicate;
      return {
        ...current,
        trackedSites: current.trackedSites.map((s) =>
          s.id === duplicate.id ? { ...s, enabled: true } : s
        ),
      };
    }

    const newSite: TrackedSite = {
      id: `site_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      rawInput: params.rawInput.trim(),
      domain: normalized.domain,
      ...(normalized.pathPrefix ? { pathPrefix: normalized.pathPrefix } : {}),
      displayName: normalized.displayName,
      category: normalized.category,
      dailyLimitMinutes:
        params.dailyLimitMinutes ?? current.settings.defaultDailyLimitMinutes,
      sessionNudgeMinutes:
        params.sessionNudgeMinutes ?? current.settings.defaultSessionNudgeMinutes,
      scrollSensitivity: params.scrollSensitivity ?? 'medium',
      enabled: true,
      createdAt: Date.now(),
    };

    addedSite = newSite;
    return {
      ...current,
      trackedSites: [newSite, ...current.trackedSites],
    };
  });

  return { state, added: addedSite };
}

export async function updateTrackedSite(
  siteId: string,
  patch: Partial<TrackedSite>
): Promise<ExtensionState> {
  return mutateExtensionState((current) => ({
    ...current,
    trackedSites: current.trackedSites.map((s) =>
      s.id === siteId ? { ...s, ...patch } : s
    ),
  }));
}

export async function removeTrackedSite(siteId: string): Promise<ExtensionState> {
  return mutateExtensionState((current) => ({
    ...current,
    trackedSites: current.trackedSites.filter((s) => s.id !== siteId),
  }));
}

export async function updateUserSettings(
  patch: Partial<UserSettings>
): Promise<ExtensionState> {
  return mutateExtensionState((current) => ({
    ...current,
    settings: { ...current.settings, ...patch },
  }));
}

export function getOrCreateDailyStats(
  dailyUsage: Record<string, DailyUsageRecord>,
  siteId: string,
  dateKey = getLocalDateKey()
): { record: DailyUsageRecord; stats: ReturnType<typeof createEmptySiteStats> } {
  const existingRecord = dailyUsage[dateKey] ?? { date: dateKey, bySiteId: {} };
  const existingStats = existingRecord.bySiteId[siteId] ?? createEmptySiteStats();
  return {
    record: {
      date: dateKey,
      bySiteId: {
        ...existingRecord.bySiteId,
        [siteId]: {
          ...existingStats,
          hourlySeconds: [...existingStats.hourlySeconds],
        },
      },
    },
    stats: {
      ...existingStats,
      hourlySeconds: [...existingStats.hourlySeconds],
    },
  };
}

export function getActiveSnooze(
  snoozes: Record<string, SiteSnoozeState>,
  siteId: string,
  now = Date.now()
): { snoozedUntil: number | null; snoozeCountToday: number } {
  const today = getLocalDateKey(new Date(now));
  const entry = snoozes[siteId];
  if (!entry || entry.date !== today) {
    return { snoozedUntil: null, snoozeCountToday: 0 };
  }
  return {
    snoozedUntil: entry.snoozeUntil > now ? entry.snoozeUntil : null,
    snoozeCountToday: entry.snoozeCountToday,
  };
}

const MAX_SESSION_HISTORY = 50;

export async function setActiveFocusSession(
  session: FocusSession | null
): Promise<ExtensionState> {
  return mutateExtensionState((current) => ({
    ...current,
    activeFocusSession: session,
  }));
}

export async function archiveFocusSession(
  completedSession: FocusSession
): Promise<ExtensionState> {
  return mutateExtensionState((current) => ({
    ...current,
    activeFocusSession: null,
    focusSessionHistory: [
      completedSession,
      ...current.focusSessionHistory.filter((s) => s.id !== completedSession.id),
    ].slice(0, MAX_SESSION_HISTORY),
  }));
}

export async function clearFocusSessionHistory(): Promise<ExtensionState> {
  return mutateExtensionState((current) => ({
    ...current,
    focusSessionHistory: [],
  }));
}
