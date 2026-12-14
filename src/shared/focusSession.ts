import type {
  FocusSession,
  FocusSessionStatus,
  InterventionMode,
} from './types';
import { normalizeSiteInput } from './urlMatcher';

export const FOCUS_DURATION_PRESETS = [25, 45, 60, 90] as const;

export const INTENTION_EXAMPLES = [
  'Understand Dynamic Programming and solve 3 LeetCode problems',
  'Learn React and build a small project',
  'Research GSoC organizations',
  'Prepare for my Operating Systems examination',
  'Debug my MERN application',
];

export function normalizeSessionWebsite(raw: string): string | null {
  const normalized = normalizeSiteInput(raw);
  if (!normalized) return null;
  return normalized.pathPrefix
    ? `${normalized.domain}${normalized.pathPrefix}`
    : normalized.domain;
}

export function createFocusSession(params: {
  intention: string;
  websites: string[];
  durationMinutes: number;
  interventionMode: InterventionMode;
  strictBlockingEnabled?: boolean;
  now?: number;
}): { session: FocusSession | null; error?: string } {
  const trimmedIntention = params.intention.trim();
  if (trimmedIntention.length < 3) {
    return {
      session: null,
      error: 'Please enter what you plan to accomplish (at least 3 characters).',
    };
  }

  const durationMinutes = Math.max(
    1,
    Math.min(240, Math.round(params.durationMinutes || 25))
  );
  const now = params.now ?? Date.now();
  const normalizedWebsites = Array.from(
    new Set(
      params.websites
        .map((w) => normalizeSessionWebsite(w))
        .filter((w): w is string => Boolean(w))
    )
  );

  const session: FocusSession = {
    id: `focus_${now}_${Math.random().toString(36).slice(2, 7)}`,
    intention: trimmedIntention,
    websites: normalizedWebsites,
    durationMinutes,
    startedAt: now,
    plannedEndAt: now + durationMinutes * 60_000,
    endedAt: null,
    status: 'active',
    interventionMode: params.interventionMode ?? 'balanced',
    strictBlockingEnabled:
      params.interventionMode === 'strict' && Boolean(params.strictBlockingEnabled),
    pausedAt: null,
    totalPausedDuration: 0,
    activityLogs: [],
    distractionEvents: [],
    recoveryEvents: [],
    relevantOverrides: [],
    overrideCount: 0,
    graceUntilByDomain: {},
    lastWarningAt: null,
    lastRelevantTabId: null,
    lastRelevantUrl: null,
    focusScore: null,
  };

  return { session };
}

export function getEffectiveElapsedSeconds(
  session: FocusSession,
  now = Date.now()
): number {
  const ref =
    session.status === 'paused' && session.pausedAt
      ? session.pausedAt
      : session.endedAt ?? Math.min(now, session.plannedEndAt);
  const ms = Math.max(0, ref - session.startedAt - session.totalPausedDuration);
  return Math.round(ms / 1000);
}

export function getRemainingSeconds(
  session: FocusSession,
  now = Date.now()
): number {
  if (session.status === 'completed' || session.status === 'abandoned') return 0;
  const ref = session.status === 'paused' && session.pausedAt ? session.pausedAt : now;
  const ms = Math.max(0, session.plannedEndAt - ref);
  return Math.round(ms / 1000);
}

export function pauseFocusSession(
  session: FocusSession,
  now = Date.now()
): FocusSession {
  if (session.status !== 'active') return session;
  return {
    ...session,
    status: 'paused',
    pausedAt: now,
  };
}

export function resumeFocusSession(
  session: FocusSession,
  now = Date.now()
): FocusSession {
  if (session.status !== 'paused') return session;
  const pauseDelta = session.pausedAt ? Math.max(0, now - session.pausedAt) : 0;
  return {
    ...session,
    status: 'active',
    pausedAt: null,
    totalPausedDuration: session.totalPausedDuration + pauseDelta,
    plannedEndAt: session.plannedEndAt + pauseDelta,
  };
}

export function summarizeSessionTime(session: FocusSession): {
  onTaskSeconds: number;
  offTaskSeconds: number;
  neutralSeconds: number;
  totalObservedSeconds: number;
  byDomain: Array<{
    domain: string;
    seconds: number;
    onTaskSeconds: number;
    offTaskSeconds: number;
  }>;
} {
  let onTaskSeconds = 0;
  let offTaskSeconds = 0;
  let neutralSeconds = 0;
  const domainMap = new Map<
    string,
    { domain: string; seconds: number; onTaskSeconds: number; offTaskSeconds: number }
  >();

  for (const log of session.activityLogs) {
    const entry = domainMap.get(log.domain) ?? {
      domain: log.domain,
      seconds: 0,
      onTaskSeconds: 0,
      offTaskSeconds: 0,
    };
    entry.seconds += log.durationSeconds;

    if (
      log.classification === 'ON_TASK' ||
      log.classification === 'POTENTIALLY_RELEVANT'
    ) {
      onTaskSeconds += log.durationSeconds;
      entry.onTaskSeconds += log.durationSeconds;
    } else if (
      log.classification === 'POSSIBLE_DISTRACTION' ||
      log.classification === 'STRONG_DISTRACTION'
    ) {
      offTaskSeconds += log.durationSeconds;
      entry.offTaskSeconds += log.durationSeconds;
    } else {
      neutralSeconds += log.durationSeconds;
    }
    domainMap.set(log.domain, entry);
  }

  const byDomain = Array.from(domainMap.values()).sort((a, b) => b.seconds - a.seconds);
  return {
    onTaskSeconds,
    offTaskSeconds,
    neutralSeconds,
    totalObservedSeconds: onTaskSeconds + offTaskSeconds + neutralSeconds,
    byDomain,
  };
}

/**
 * Transparent, documented Focus Score estimate (0-100):
 * - Evaluates observed ON_TASK / POTENTIALLY_RELEVANT vs POSSIBLE / STRONG_DISTRACTION time.
 *   (UNKNOWN sites are treated neutrally and do not penalize the user.)
 * - Weighted ratio contributes up to 90 points; baseline presence adds 10 points.
 * - Successful recoveries add +3 each (up to +10).
 * - Unrecovered distraction events subtract 4 each; extra 5-min overrides subtract 3 each.
 */
export function computeFocusScore(session: FocusSession): number {
  let weightedOnTask = 0;
  let weightedOffTask = 0;

  for (const log of session.activityLogs) {
    if (log.classification === 'ON_TASK') {
      weightedOnTask += log.durationSeconds;
    } else if (log.classification === 'POTENTIALLY_RELEVANT') {
      weightedOnTask += log.durationSeconds * 0.85;
    } else if (log.classification === 'POSSIBLE_DISTRACTION') {
      weightedOffTask += log.durationSeconds * 0.65;
    } else if (log.classification === 'STRONG_DISTRACTION') {
      weightedOffTask += log.durationSeconds;
    }
  }

  const totalRated = weightedOnTask + weightedOffTask;
  const ratio = totalRated > 0 ? weightedOnTask / totalRated : 1;
  const base = Math.round(ratio * 90) + 10;

  const recoveryBonus = Math.min(10, session.recoveryEvents.length * 3);
  const unrecoveredDistractions = session.distractionEvents.filter(
    (d) => d.actionTaken !== 'recovered' && d.actionTaken !== 'marked_relevant'
  ).length;
  const distractionPenalty = unrecoveredDistractions * 4;
  const overridePenalty = Math.max(0, session.overrideCount - 1) * 3;

  return Math.max(
    0,
    Math.min(100, base + recoveryBonus - distractionPenalty - overridePenalty)
  );
}

export function completeFocusSession(
  session: FocusSession,
  status: Extract<FocusSessionStatus, 'completed' | 'abandoned'> = 'completed',
  now = Date.now()
): FocusSession {
  const pausedDelta =
    session.status === 'paused' && session.pausedAt
      ? Math.max(0, now - session.pausedAt)
      : 0;
  const finalized: FocusSession = {
    ...session,
    status,
    pausedAt: null,
    totalPausedDuration: session.totalPausedDuration + pausedDelta,
    endedAt: now,
  };
  return {
    ...finalized,
    focusScore: computeFocusScore(finalized),
  };
}
