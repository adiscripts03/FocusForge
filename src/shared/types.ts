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
  activeFocusSession: FocusSession | null;
  focusSessionHistory: FocusSession[];
}

export type IntentClassification =
  | 'ON_TASK'
  | 'POTENTIALLY_RELEVANT'
  | 'POSSIBLE_DISTRACTION'
  | 'STRONG_DISTRACTION'
  | 'UNKNOWN';

export type InterventionMode = 'gentle' | 'balanced' | 'strict';
export type ConfidenceLevel = 'low' | 'medium' | 'high';
export type FocusSessionStatus = 'active' | 'paused' | 'completed' | 'abandoned';

export interface PageContextSnapshot {
  url: string;
  domain: string;
  pageTitle: string;
  siteSection?: string;
  videoTitle?: string;
  videoDescription?: string;
  repoName?: string;
  issueOrPrTitle?: string;
  subreddit?: string;
  postTitle?: string;
  headings: string[];
  metaDescription?: string;
}

export interface IntentMatchResult {
  score: number; // 0..100
  classification: IntentClassification;
  explanation: string;
  confidence: ConfidenceLevel;
  matchedKeywords: string[];
}

export interface FocusActivityLog {
  id: string;
  domain: string;
  url: string;
  pageTitle: string;
  classification: IntentClassification;
  relevanceScore: number;
  explanation: string;
  startedAt: number;
  durationSeconds: number;
}

export interface DistractionEvent {
  id: string;
  domain: string;
  url: string;
  pageTitle: string;
  classification: IntentClassification;
  explanation: string;
  triggeredAt: number;
  suspiciousSeconds: number;
  actionTaken: 'pending' | 'recovered' | 'grace_5m' | 'marked_relevant' | 'changed_intention' | 'dismissed';
}

export interface RecoveryEvent {
  id: string;
  fromDomain: string;
  toDomain: string;
  recoveredAt: number;
}

export interface FocusRelevantOverride {
  domain: string;
  urlPrefix?: string;
  pageTitle?: string;
  addedAt: number;
}

export interface FocusSession {
  id: string;
  intention: string;
  websites: string[]; // normalized domains or domain/path
  durationMinutes: number;
  startedAt: number;
  plannedEndAt: number;
  endedAt: number | null;
  status: FocusSessionStatus;
  interventionMode: InterventionMode;
  strictBlockingEnabled: boolean;
  pausedAt: number | null;
  totalPausedDuration: number;
  activityLogs: FocusActivityLog[];
  distractionEvents: DistractionEvent[];
  recoveryEvents: RecoveryEvent[];
  relevantOverrides: FocusRelevantOverride[];
  overrideCount: number;
  graceUntilByDomain: Record<string, number>;
  lastWarningAt: number | null;
  lastRelevantTabId: number | null;
  lastRelevantUrl: string | null;
  focusScore: number | null;
}

export interface FocusInterventionPayload {
  active: boolean;
  sessionId: string;
  intention: string;
  currentDomain: string;
  currentUrl: string;
  pageTitle: string;
  classification: IntentClassification;
  explanation: string;
  suspiciousSeconds: number;
  interventionMode: InterventionMode;
  strictBlockActive: boolean;
  canSwitchToRelevantTab: boolean;
  fallbackWorkspaceUrl: string | null;
}

export interface ActiveFocusLiveStatus {
  hasSession: boolean;
  session: FocusSession | null;
  remainingSeconds: number;
  elapsedSeconds: number;
  onTaskSeconds: number;
  offTaskSeconds: number;
  currentDomain: string | null;
  currentPageTitle: string | null;
  currentMatch: IntentMatchResult | null;
  intervention: FocusInterventionPayload | null;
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
  | { type: 'OPEN_DASHBOARD'; tab?: 'sites' | 'report' | 'analytics' | 'intent' }
  | { type: 'PING_TRACKER' }
  | {
      type: 'START_FOCUS_SESSION';
      intention: string;
      websites: string[];
      durationMinutes: number;
      interventionMode: InterventionMode;
      strictBlockingEnabled: boolean;
      replaceExisting?: boolean;
    }
  | { type: 'PAUSE_FOCUS_SESSION' }
  | { type: 'RESUME_FOCUS_SESSION' }
  | { type: 'END_FOCUS_SESSION'; abandon?: boolean }
  | { type: 'UPDATE_FOCUS_INTENTION'; intention: string }
  | { type: 'GET_FOCUS_STATUS'; url?: string }
  | {
      type: 'FOCUS_HEARTBEAT';
      context: PageContextSnapshot;
      isTabActiveAndFocused?: boolean;
    }
  | { type: 'FOCUS_RECOVER_TO_WORK' }
  | { type: 'FOCUS_GRACE_5_MIN'; domain: string }
  | { type: 'FOCUS_MARK_RELEVANT'; domain: string; url: string; pageTitle: string }
  | { type: 'FOCUS_DISMISS_WARNING' }
  | { type: 'FOCUS_CLEAR_HISTORY' };
