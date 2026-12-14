import { describe, expect, it } from 'vitest';
import {
  completeFocusSession,
  computeFocusScore,
  createFocusSession,
  getEffectiveElapsedSeconds,
  getRemainingSeconds,
  normalizeSessionWebsite,
  pauseFocusSession,
  resumeFocusSession,
  summarizeSessionTime,
} from '../src/shared/focusSession';

describe('createFocusSession & normalization', () => {
  it('validates intention and normalizes user websites', () => {
    expect(
      createFocusSession({
        intention: '  ',
        websites: ['leetcode.com'],
        durationMinutes: 25,
        interventionMode: 'balanced',
      }).session
    ).toBeNull();

    expect(normalizeSessionWebsite('https://www.leetcode.com/problemset/')).toBe(
      'leetcode.com/problemset'
    );
    expect(normalizeSessionWebsite('github')).toBe('github.com');

    const { session } = createFocusSession({
      intention: 'Prepare for my Operating Systems examination',
      websites: ['https://github.com', 'osdev.org', 'github.com'],
      durationMinutes: 45,
      interventionMode: 'balanced',
      now: 1_000_000,
    });
    expect(session).not.toBeNull();
    expect(session!.websites).toEqual(['github.com', 'osdev.org']);
    expect(session!.plannedEndAt).toBe(1_000_000 + 45 * 60_000);
  });
});

describe('pause, resume, and timestamp-accurate timers', () => {
  it('preserves remaining time accurately across pauses and SW restarts', () => {
    const start = 10_000_000;
    const { session } = createFocusSession({
      intention: 'Debug my MERN application',
      websites: ['github.com'],
      durationMinutes: 30,
      interventionMode: 'balanced',
      now: start,
    });

    // After 10 minutes active
    const t10 = start + 10 * 60_000;
    expect(getEffectiveElapsedSeconds(session!, t10)).toBe(600);
    expect(getRemainingSeconds(session!, t10)).toBe(1200);

    // Pause for 5 minutes
    const paused = pauseFocusSession(session!, t10);
    const t15 = t10 + 5 * 60_000;
    expect(getRemainingSeconds(paused, t15)).toBe(1200);

    // Resume at t15 -> plannedEndAt shifts by +5m
    const resumed = resumeFocusSession(paused, t15);
    expect(resumed.totalPausedDuration).toBe(5 * 60_000);
    expect(getRemainingSeconds(resumed, t15)).toBe(1200);
    expect(getEffectiveElapsedSeconds(resumed, t15)).toBe(600);

    // Simulate browser restart 10 minutes later (t25)
    const t25 = t15 + 10 * 60_000;
    expect(getEffectiveElapsedSeconds(resumed, t25)).toBe(1200);
    expect(getRemainingSeconds(resumed, t25)).toBe(600);
  });
});

describe('focus score and reporting summary', () => {
  it('calculates browsing summary and transparent focus score', () => {
    const start = 5_000_000;
    const { session } = createFocusSession({
      intention: 'Research GSoC organizations',
      websites: ['summerofcode.withgoogle.com', 'github.com'],
      durationMinutes: 60,
      interventionMode: 'balanced',
      now: start,
    });

    const populated = {
      ...session!,
      activityLogs: [
        {
          id: 'l1',
          domain: 'github.com',
          url: 'https://github.com/org/repo',
          pageTitle: 'GSoC Org Repo',
          classification: 'ON_TASK' as const,
          relevanceScore: 90,
          explanation: 'Matches session websites.',
          startedAt: start,
          durationSeconds: 2400,
        },
        {
          id: 'l2',
          domain: 'instagram.com',
          url: 'https://instagram.com/reels',
          pageTitle: 'Reels',
          classification: 'STRONG_DISTRACTION' as const,
          relevanceScore: 12,
          explanation: 'Off-task feed.',
          startedAt: start + 2400_000,
          durationSeconds: 300,
        },
        {
          id: 'l3',
          domain: 'localhost',
          url: 'http://localhost:3000',
          pageTitle: 'Local App',
          classification: 'UNKNOWN' as const,
          relevanceScore: 50,
          explanation: 'Neutral.',
          startedAt: start + 2700_000,
          durationSeconds: 300,
        },
      ],
      recoveryEvents: [
        {
          id: 'r1',
          fromDomain: 'instagram.com',
          toDomain: 'github.com',
          recoveredAt: start + 2700_000,
        },
      ],
    };

    const summary = summarizeSessionTime(populated);
    expect(summary.onTaskSeconds).toBe(2400);
    expect(summary.offTaskSeconds).toBe(300);
    expect(summary.neutralSeconds).toBe(300);
    expect(summary.byDomain[0].domain).toBe('github.com');

    const completed = completeFocusSession(populated, 'completed', start + 3000_000);
    expect(completed.focusScore).toBe(computeFocusScore(populated));
    expect(completed.focusScore!).toBeGreaterThan(80);
    expect(completed.focusScore!).toBeLessThanOrEqual(100);
  });
});
