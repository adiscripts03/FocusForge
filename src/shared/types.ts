export type ScrollSensitivity = 'low' | 'medium' | 'high';

export type SiteCategory = 'video' | 'social' | 'forum' | 'news' | 'other';

export interface TrackedSite {
  id: string;
  rawInput: string;
  domain: string;
  pathPrefix?: string;
  displayName: string;
  category: SiteCategory;
  dailyLimitMinutes: number;
  sessionNudgeMinutes: number;
  scrollSensitivity: ScrollSensitivity;
  enabled: boolean;
  createdAt: number;
}

export interface SiteDailyStats {
  activeSeconds: number;
  scrollPixels: number;
  continuousScrollBursts: number;
  visits: number;
  nudgesShown: number;
  nudgesHonored: number;
  snoozes: number;
  hourlySeconds: number[]; // 24 buckets [0..23]
}

export interface DailyUsageRecord {
  date: string; // YYYY-MM-DD local
  bySiteId: Record<string, SiteDailyStats>;
}

export interface SiteSnoozeState {
  snoozeUntil: number;
  snoozeCountToday: number;
  date: string;
}

export interface UserSettings {
  showAwarenessPill: boolean;
  pauseUntil: number | null;
  onboardingCompleted: boolean;
  proPreviewUnlocked: boolean;
  defaultDailyLimitMinutes: number;
  defaultSessionNudgeMinutes: number;
}

export interface ExtensionState {
  trackedSites: TrackedSite[];
  dailyUsage: Record<string, DailyUsageRecord>;
  snoozes: Record<string, SiteSnoozeState>;
  settings: UserSettings;
}

export interface SitePreset {
  rawInput: string;
  displayName: string;
  domain: string;
  pathPrefix?: string;
  category: SiteCategory;
  dailyLimitMinutes: number;
  sessionNudgeMinutes: number;
  scrollSensitivity: ScrollSensitivity;
}

export type NudgeTier = 'none' | 'awareness' | 'soft_nudge' | 'pause_overlay' | 'escalated';

export interface TabTrackingStatus {
  matched: boolean;
  paused: boolean;
  site: TrackedSite | null;
  todaySeconds: number;
  todayScrollPixels: number;
  sessionSeconds: number;
  snoozedUntil: number | null;
  snoozeCountToday: number;
  nudgeTier: NudgeTier;
}

export interface WeeklySiteBreakdown {
  siteId: string;
  displayName: string;
  domain: string;
  category: SiteCategory;
  totalSeconds: number;
  scrollPixels: number;
  nudgesShown: number;
  nudgesHonored: number;
}

export interface WeeklyReportSummary {
  weekStart: string;
  weekEnd: string;
  totalSeconds: number;
  previousWeekSeconds: number;
  deltaPercent: number | null;
  estimatedMinutesReclaimed: number;
  nudgesShown: number;
  nudgesHonored: number;
  honorRatePercent: number;
  peakHourWindow: string;
  peakHourIndex: number;
  topSite: WeeklySiteBreakdown | null;
  siteBreakdowns: WeeklySiteBreakdown[];
  dailyTotals: Array<{ date: string; label: string; seconds: number }>;
  hourlyTotals: number[]; // 24 hours across the week
  calmDaysCount: number; // days under combined daily budgets
}

export type RuntimeMessage =
  | { type: 'GET_TAB_STATUS'; url?: string }
  | {
      type: 'SCROLL_HEARTBEAT';
      url: string;
      deltaPixels: number;
      burstSeconds: number;
      isBursting: boolean;
    }
  | { type: 'NUDGE_SHOWN'; siteId: string; tier: NudgeTier }
  | { type: 'SNOOZE_SITE'; siteId: string; minutes: number; intent?: string }
  | { type: 'HONOR_NUDGE_CLOSE_TAB'; siteId: string }
  | { type: 'OPEN_DASHBOARD'; tab?: 'sites' | 'report' | 'analytics' }
  | { type: 'PING_TRACKER' };
