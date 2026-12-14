import type {
  DailyUsageRecord,
  NudgeTier,
  ScrollSensitivity,
  SiteDailyStats,
  TrackedSite,
  WeeklyReportSummary,
  WeeklySiteBreakdown,
} from './types';

export function getLocalDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDateKeysEndingAt(days: number, endDate = new Date()): string[] {
  const keys: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(endDate);
    d.setDate(endDate.getDate() - i);
    keys.push(getLocalDateKey(d));
  }
  return keys;
}

export function createEmptySiteStats(): SiteDailyStats {
  return {
    activeSeconds: 0,
    scrollPixels: 0,
    continuousScrollBursts: 0,
    visits: 0,
    nudgesShown: 0,
    nudgesHonored: 0,
    snoozes: 0,
    hourlySeconds: Array.from({ length: 24 }, () => 0),
  };
}

export function formatDuration(totalSeconds: number): string {
  const sec = Math.max(0, Math.round(totalSeconds));
  if (sec < 60) return `${sec}s`;
  const mins = Math.floor(sec / 60);
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins === 0 ? `${hours}h` : `${hours}h ${remMins}m`;
}

export function formatBadgeTime(totalSeconds: number): string {
  const mins = Math.floor(Math.max(0, totalSeconds) / 60);
  if (mins < 1) return '<1m';
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  return `${hours}h`;
}

const SENSITIVITY_MULTIPLIER: Record<ScrollSensitivity, number> = {
  low: 0.75,
  medium: 1.0,
  high: 1.35,
};

export interface DoomscrollAssessment {
  tier: NudgeTier;
  reason: string;
  progressRatio: number;
}

/**
 * Evaluates current site session + daily budget + scroll intensity to decide
 * whether to stay calm or introduce a gentle intervention.
 */
export function assessDoomscrollState(params: {
  todaySeconds: number;
  sessionSeconds: number;
  scrollBurstSeconds: number;
  scrollPixelsInBurst: number;
  dailyLimitMinutes: number;
  sessionNudgeMinutes: number;
  scrollSensitivity: ScrollSensitivity;
  snoozedUntil: number | null;
  snoozeCountToday: number;
  now?: number;
}): DoomscrollAssessment {
  const now = params.now ?? Date.now();
  const dailyLimitSec = Math.max(60, params.dailyLimitMinutes * 60);
  const sessionLimitSec = Math.max(60, params.sessionNudgeMinutes * 60);
  const sensitivity = SENSITIVITY_MULTIPLIER[params.scrollSensitivity];

  // Effective session load boosts time when the user is rapidly feed-scrolling
  const scrollLoadSeconds =
    params.scrollBurstSeconds * 0.65 * sensitivity +
    Math.min(180, (params.scrollPixelsInBurst / 2400) * 30 * sensitivity);
  const effectiveSessionSec = params.sessionSeconds + scrollLoadSeconds;

  const dailyRatio = params.todaySeconds / dailyLimitSec;
  const sessionRatio = effectiveSessionSec / sessionLimitSec;
  const progressRatio = Math.max(dailyRatio, sessionRatio);

  if (params.snoozedUntil && now < params.snoozedUntil) {
    return {
      tier: 'awareness',
      reason: 'Snooze active — gentle monitoring continues.',
      progressRatio,
    };
  }

  if (dailyRatio >= 1.0 || sessionRatio >= 1.0) {
    if (params.snoozeCountToday >= 2) {
      return {
        tier: 'escalated',
        reason: `Repeated snoozes today (${formatDuration(params.todaySeconds)} spent).`,
        progressRatio,
      };
    }
    const reason =
      dailyRatio >= 1.0
        ? `Reached your ${params.dailyLimitMinutes}m daily intention.`
        : params.scrollPixelsInBurst > 3500
          ? `Rapid scrolling detected for ${formatDuration(params.sessionSeconds)}.`
          : `Continuous session reached ${formatDuration(params.sessionSeconds)}.`;
    return {
      tier: 'pause_overlay',
      reason,
      progressRatio,
    };
  }

  if (progressRatio >= 0.65 || (params.scrollBurstSeconds >= 90 && params.scrollPixelsInBurst >= 3000)) {
    return {
      tier: 'soft_nudge',
      reason:
        params.scrollPixelsInBurst >= 3000
          ? 'Fast feed scrolling detected — still looking for something specific?'
          : `${Math.round(progressRatio * 100)}% of your mindful limit reached.`,
      progressRatio,
    };
  }

  return {
    tier: 'awareness',
    reason: 'Tracked site active',
    progressRatio,
  };
}

function formatHourRange(hour: number): string {
  const fmt = (h: number) => {
    const normalized = ((h % 24) + 24) % 24;
    const period = normalized >= 12 ? 'PM' : 'AM';
    const hour12 = normalized % 12 === 0 ? 12 : normalized % 12;
    return `${hour12} ${period}`;
  };
  return `${fmt(hour)} – ${fmt(hour + 1)}`;
}

export function computeWeeklyReport(
  dailyUsage: Record<string, DailyUsageRecord>,
  sites: TrackedSite[],
  referenceDate = new Date()
): WeeklyReportSummary {
  const currentKeys = getDateKeysEndingAt(7, referenceDate);
  const prevEnd = new Date(referenceDate);
  prevEnd.setDate(referenceDate.getDate() - 7);
  const previousKeys = getDateKeysEndingAt(7, prevEnd);

  const siteMap = new Map<string, TrackedSite>(sites.map((s) => [s.id, s]));
  const totalsBySite = new Map<string, WeeklySiteBreakdown>();
  const hourlyTotals = Array.from({ length: 24 }, () => 0);

  let totalSeconds = 0;
  let nudgesShown = 0;
  let nudgesHonored = 0;
  let calmDaysCount = 0;

  const totalDailyBudgetSeconds = sites
    .filter((s) => s.enabled)
    .reduce((acc, s) => acc + s.dailyLimitMinutes * 60, 0);

  const dailyTotals = currentKeys.map((dateKey) => {
    const record = dailyUsage[dateKey];
    let daySeconds = 0;
    if (record) {
      for (const [siteId, stats] of Object.entries(record.bySiteId)) {
        daySeconds += stats.activeSeconds;
        totalSeconds += stats.activeSeconds;
        nudgesShown += stats.nudgesShown;
        nudgesHonored += stats.nudgesHonored;

        stats.hourlySeconds.forEach((sec, hourIdx) => {
          if (hourIdx >= 0 && hourIdx < 24) {
            hourlyTotals[hourIdx] += sec;
          }
        });

        const siteMeta = siteMap.get(siteId);
        const existing = totalsBySite.get(siteId) ?? {
          siteId,
          displayName: siteMeta?.displayName ?? siteId,
          domain: siteMeta?.domain ?? siteId,
          category: siteMeta?.category ?? 'other',
          totalSeconds: 0,
          scrollPixels: 0,
          nudgesShown: 0,
          nudgesHonored: 0,
        };
        existing.totalSeconds += stats.activeSeconds;
        existing.scrollPixels += stats.scrollPixels;
        existing.nudgesShown += stats.nudgesShown;
        existing.nudgesHonored += stats.nudgesHonored;
        totalsBySite.set(siteId, existing);
      }
    }

    if (totalDailyBudgetSeconds > 0 && daySeconds <= totalDailyBudgetSeconds) {
      calmDaysCount += 1;
    }

    const [y, m, d] = dateKey.split('-').map(Number);
    const label = new Date(y, m - 1, d).toLocaleDateString('en-US', {
      weekday: 'short',
    });

    return { date: dateKey, label, seconds: daySeconds };
  });

  let previousWeekSeconds = 0;
  for (const prevKey of previousKeys) {
    const rec = dailyUsage[prevKey];
    if (!rec) continue;
    for (const stats of Object.values(rec.bySiteId)) {
      previousWeekSeconds += stats.activeSeconds;
    }
  }

  const deltaPercent =
    previousWeekSeconds > 60
      ? Math.round(((totalSeconds - previousWeekSeconds) / previousWeekSeconds) * 100)
      : null;

  const siteBreakdowns = Array.from(totalsBySite.values()).sort(
    (a, b) => b.totalSeconds - a.totalSeconds
  );

  let peakHourIndex = 0;
  let peakHourValue = 0;
  hourlyTotals.forEach((sec, idx) => {
    if (sec > peakHourValue) {
      peakHourValue = sec;
      peakHourIndex = idx;
    }
  });

  const honorRatePercent =
    nudgesShown > 0 ? Math.round((nudgesHonored / nudgesShown) * 100) : 0;

  // Each honored nudge typically prevents ~12 minutes of passive continuation
  const estimatedMinutesReclaimed = nudgesHonored * 12;

  return {
    weekStart: currentKeys[0],
    weekEnd: currentKeys[currentKeys.length - 1],
    totalSeconds,
    previousWeekSeconds,
    deltaPercent,
    estimatedMinutesReclaimed,
    nudgesShown,
    nudgesHonored,
    honorRatePercent,
    peakHourWindow: peakHourValue > 0 ? formatHourRange(peakHourIndex) : 'No peaks yet',
    peakHourIndex,
    topSite: siteBreakdowns[0] ?? null,
    siteBreakdowns,
    dailyTotals,
    hourlyTotals,
    calmDaysCount,
  };
}
