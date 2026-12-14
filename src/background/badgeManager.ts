import { formatBadgeTime } from '../shared/analytics';
import type { NudgeTier } from '../shared/types';

const BADGE_COLORS: Record<NudgeTier | 'paused' | 'idle', string> = {
  none: '#4A6156',
  awareness: '#1F5E48',
  soft_nudge: '#C97A16',
  pause_overlay: '#C84B31',
  escalated: '#9E2A1B',
  paused: '#6B7280',
  idle: '#4A6156',
};

export async function updateTabBadge(params: {
  tabId: number;
  matched: boolean;
  paused: boolean;
  todaySeconds: number;
  tier: NudgeTier;
}): Promise<void> {
  const { tabId, matched, paused, todaySeconds, tier } = params;

  try {
    if (!matched) {
      await chrome.action.setBadgeText({ text: '', tabId });
      return;
    }

    if (paused) {
      await chrome.action.setBadgeText({ text: 'OFF', tabId });
      await chrome.action.setBadgeBackgroundColor({
        color: BADGE_COLORS.paused,
        tabId,
      });
      return;
    }

    const text = formatBadgeTime(todaySeconds);
    await chrome.action.setBadgeText({ text, tabId });
    await chrome.action.setBadgeBackgroundColor({
      color: BADGE_COLORS[tier] ?? BADGE_COLORS.awareness,
      tabId,
    });
  } catch {
    // Tab may have closed mid-update
  }
}
