import { describe, expect, it } from 'vitest';
import {
  assessDoomscrollState,
  computeWeeklyReport,
  createEmptySiteStats,
  getLocalDateKey,
} from '../src/shared/analytics';
import type { DailyUsageRecord, TrackedSite } from '../src/shared/types';

describe('assessDoomscrollState', () => {
  it('stays in awareness tier early in a calm session', () => {
    const res = assessDoomscrollState({
      todaySeconds: 60,
      sessionSeconds: 60,
      scrollBurstSeconds: 0,
      scrollPixelsInBurst: 200,
      dailyLimitMinutes: 20,
      sessionNudgeMinutes: 10,
      scrollSensitivity: 'medium',
      snoozedUntil: null,
      snoozeCountToday: 0,
    });
    expect(res.tier).toBe('awareness');
  });

  it('triggers soft_nudge on fast continuous scrolling bursts', () => {
    const res = assessDoomscrollState({
      todaySeconds: 150,
      sessionSeconds: 150,
      scrollBurstSeconds: 110,
      scrollPixelsInBurst: 4000,
      dailyLimitMinutes: 20,
      sessionNudgeMinutes: 10,
      scrollSensitivity: 'high',
      snoozedUntil: null,
      snoozeCountToday: 0,
    });
    expect(res.tier).toBe('soft_nudge');
  });

  it('triggers pause_overlay when daily limit is reached and escalated after 2+ snoozes', () => {
    const first = assessDoomscrollState({
      todaySeconds: 1200,
      sessionSeconds: 300,
      scrollBurstSeconds: 30,
      scrollPixelsInBurst: 1000,
      dailyLimitMinutes: 20,
      sessionNudgeMinutes: 10,
      scrollSensitivity: 'medium',
      snoozedUntil: null,
      snoozeCountToday: 0,
    });
    expect(first.tier).toBe('pause_overlay');

    const escalated = assessDoomscrollState({
      todaySeconds: 1500,
      sessionSeconds: 300,
      scrollBurstSeconds: 30,
      scrollPixelsInBurst: 1000,
      dailyLimitMinutes: 20,
      sessionNudgeMinutes: 10,
      scrollSensitivity: 'medium',
      snoozedUntil: null,
      snoozeCountToday: 2,
    });
    expect(escalated.tier).toBe('escalated');
  });

  it('respects an active snooze window', () => {
    const now = 1_000_000;
    const res = assessDoomscrollState({
      todaySeconds: 1400,
      sessionSeconds: 500,
      scrollBurstSeconds: 120,
      scrollPixelsInBurst: 5000,
      dailyLimitMinutes: 20,
      sessionNudgeMinutes: 10,
      scrollSensitivity: 'high',
      snoozedUntil: now + 180_000,
      snoozeCountToday: 1,
      now,
    });
    expect(res.tier).toBe('awareness');
  });
});

describe('computeWeeklyReport', () => {
  it('aggregates 7-day totals, delta, peak hour, and honored nudges', () => {
    const refDate = new Date(2026, 11, 14, 15, 0, 0);
    const todayKey = getLocalDateKey(refDate);
    const prevDate = new Date(refDate);
    prevDate.setDate(refDate.getDate() - 8);
    const prevKey = getLocalDateKey(prevDate);

    const sites: TrackedSite[] = [
      {
        id: 'reddit',
        rawInput: 'reddit',
        domain: 'reddit.com',
        displayName: 'Reddit',
        category: 'forum',
        dailyLimitMinutes: 20,
        sessionNudgeMinutes: 7,
        scrollSensitivity: 'high',
        enabled: true,
        createdAt: 1,
      },
    ];

    const todayStats = createEmptySiteStats();
    todayStats.activeSeconds = 900;
    todayStats.scrollPixels = 18000;
    todayStats.nudgesShown = 3;
    todayStats.nudgesHonored = 2;
    todayStats.hourlySeconds[22] = 900;

    const prevStats = createEmptySiteStats();
    prevStats.activeSeconds = 1800;

    const usage: Record<string, DailyUsageRecord> = {
      [todayKey]: { date: todayKey, bySiteId: { reddit: todayStats } },
      [prevKey]: { date: prevKey, bySiteId: { reddit: prevStats } },
    };

    const report = computeWeeklyReport(usage, sites, refDate);
    expect(report.totalSeconds).toBe(900);
    expect(report.previousWeekSeconds).toBe(1800);
    expect(report.deltaPercent).toBe(-50);
    expect(report.estimatedMinutesReclaimed).toBe(24);
    expect(report.honorRatePercent).toBe(67);
    expect(report.peakHourWindow).toBe('10 PM – 11 PM');
    expect(report.topSite?.displayName).toBe('Reddit');
  });
});
