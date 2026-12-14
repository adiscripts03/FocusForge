import { useEffect, useState } from 'react';
import {
  BarChart3,
  Clock,
  Compass,
  ExternalLink,
  Pause,
  Play,
  Plus,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { ActiveFocusDashboard } from '../components/ActiveFocusDashboard';
import { FocusSessionForm } from '../components/FocusSessionForm';
import { FocusSessionReportView } from '../components/FocusSessionReportView';
import { formatDuration, getLocalDateKey } from '../shared/analytics';
import {
  addTrackedSiteFromInput,
  loadExtensionState,
  updateUserSettings,
} from '../shared/storage';
import type {
  ActiveFocusLiveStatus,
  ExtensionState,
  FocusSession,
  InterventionMode,
  RuntimeMessage,
  TabTrackingStatus,
} from '../shared/types';
import { isTrackableWebUrl } from '../shared/urlMatcher';

type PopupMode = 'intent' | 'limits';

export function Popup() {
  const [state, setState] = useState<ExtensionState | null>(null);
  const [tabStatus, setTabStatus] = useState<TabTrackingStatus | null>(null);
  const [focusStatus, setFocusStatus] = useState<ActiveFocusLiveStatus | null>(null);
  const [completedSession, setCompletedSession] = useState<FocusSession | null>(null);
  const [popupMode, setPopupMode] = useState<PopupMode>('intent');
  const [activeTabUrl, setActiveTabUrl] = useState<string | undefined>(undefined);
  const [quickInput, setQuickInput] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'error' | 'ok'; text: string } | null>(
    null
  );

  async function refreshAll() {
    const [extState, tabs] = await Promise.all([
      loadExtensionState(),
      chrome.tabs.query({ active: true, lastFocusedWindow: true }),
    ]);
    const currentTab = tabs[0];
    setActiveTabUrl(currentTab?.url);
    setState(extState);

    const [status, liveFocus] = await Promise.all([
      chrome.runtime
        .sendMessage({
          type: 'GET_TAB_STATUS',
          url: currentTab?.url,
        } satisfies RuntimeMessage)
        .catch(() => null) as Promise<TabTrackingStatus | null>,
      chrome.runtime
        .sendMessage({
          type: 'GET_FOCUS_STATUS',
          url: currentTab?.url,
        } satisfies RuntimeMessage)
        .catch(() => null) as Promise<ActiveFocusLiveStatus | null>,
    ]);

    setTabStatus(status);
    setFocusStatus(liveFocus);
  }

  useEffect(() => {
    refreshAll();
    const onStorageChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string
    ) => {
      if (area === 'local' && changes['doomscroll_guardian_state_v1']) {
        refreshAll();
      }
    };
    chrome.storage.onChanged.addListener(onStorageChange);
    return () => chrome.storage.onChanged.removeListener(onStorageChange);
  }, []);

  async function handleStartFocusSession(params: {
    intention: string;
    websites: string[];
    durationMinutes: number;
    interventionMode: InterventionMode;
    strictBlockingEnabled: boolean;
    replaceExisting?: boolean;
  }): Promise<{ ok: boolean; error?: string }> {
    const res = (await chrome.runtime
      .sendMessage({
        type: 'START_FOCUS_SESSION',
        ...params,
      } satisfies RuntimeMessage)
      .catch(() => ({ ok: false, error: 'Could not reach background service.' }))) as {
      ok: boolean;
      error?: string;
    };
    if (res.ok) {
      setCompletedSession(null);
      await refreshAll();
    }
    return res;
  }

  async function handleEndFocusSession() {
    const res = (await chrome.runtime
      .sendMessage({ type: 'END_FOCUS_SESSION' } satisfies RuntimeMessage)
      .catch(() => null)) as { ok: boolean; session?: FocusSession | null } | null;
    if (res?.session) {
      setCompletedSession(res.session);
    }
    await refreshAll();
  }

  async function handleQuickAdd(inputOverride?: string) {
    const raw = (inputOverride ?? quickInput).trim();
    if (!raw) return;

    const result = await addTrackedSiteFromInput({ rawInput: raw });
    if (result.error) {
      setFeedback({ type: 'error', text: result.error });
      return;
    }

    setQuickInput('');
    setFeedback({
      type: 'ok',
      text: `Tracking ${result.added?.displayName} (${result.added?.dailyLimitMinutes}m/day)`,
    });
    await refreshAll();
  }

  async function handleTogglePause() {
    if (!state) return;
    const now = Date.now();
    const isPaused = Boolean(state.settings.pauseUntil && now < state.settings.pauseUntil);
    await updateUserSettings({
      pauseUntil: isPaused ? null : now + 20 * 60_000,
    });
    await refreshAll();
  }

  function openDashboard(tab?: 'sites' | 'report' | 'analytics' | 'intent') {
    chrome.runtime.sendMessage({
      type: 'OPEN_DASHBOARD',
      tab,
    } satisfies RuntimeMessage);
    window.close();
  }

  if (!state) {
    return (
      <div className="p-5 text-sm text-[#4A6156]">Loading Doomscroll Guardian…</div>
    );
  }

  const now = Date.now();
  const isPaused = Boolean(state.settings.pauseUntil && now < state.settings.pauseUntil);
  const pauseMinsLeft = isPaused
    ? Math.max(1, Math.ceil((state.settings.pauseUntil! - now) / 60_000))
    : 0;

  const todayKey = getLocalDateKey();
  const todayMap = state.dailyUsage[todayKey]?.bySiteId ?? {};
  const totalTodaySeconds = Object.values(todayMap).reduce(
    (sum, item) => sum + item.activeSeconds,
    0
  );

  const canQuickTrackCurrent =
    isTrackableWebUrl(activeTabUrl) && tabStatus && !tabStatus.matched;

  let currentHostname = '';
  if (isTrackableWebUrl(activeTabUrl)) {
    try {
      currentHostname = new URL(activeTabUrl).hostname.replace(/^www\./, '');
    } catch {
      currentHostname = '';
    }
  }

  const matchedSite = tabStatus?.site ?? null;
  const matchedProgress = matchedSite
    ? Math.min(100, Math.round((tabStatus!.todaySeconds / (matchedSite.dailyLimitMinutes * 60)) * 100))
    : 0;

  return (
    <div className="bg-[#F7F5F0] text-[#14261E] p-4 flex flex-col gap-3.5">
      {/* Header */}
      <header className="flex items-center justify-between pb-2.5 border-b border-[#E4DFD3]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#14261E] text-[#F7F5F0] flex items-center justify-center">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-[15px] font-semibold leading-tight tracking-tight">
              Doomscroll Guardian
            </h1>
            <p className="text-[12px] text-[#4A6156] tabular-nums">
              {focusStatus?.hasSession
                ? 'Focus session active'
                : `${formatDuration(totalTodaySeconds)} tracked today`}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleTogglePause}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
            isPaused
              ? 'bg-[#FFF3E0] border-[#E5B87A] text-[#8F5207]'
              : 'bg-white border-[#E4DFD3] text-[#14261E] hover:bg-[#EFECE3]'
          }`}
          title={isPaused ? 'Resume Guardian monitoring' : 'Pause nudges for 20 minutes'}
        >
          {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
          {isPaused ? `Resume (${pauseMinsLeft}m)` : 'Pause 20m'}
        </button>
      </header>

      {/* Mode Switcher */}
      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#EFECE3] border border-[#E4DFD3]">
        <button
          type="button"
          onClick={() => setPopupMode('intent')}
          className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
            popupMode === 'intent'
              ? 'bg-white text-[#14261E] shadow-xs'
              : 'text-[#4A6156] hover:text-[#14261E]'
          }`}
        >
          <Compass className="w-3.5 h-3.5 text-[#1F5E48]" />
          Intent Mode
        </button>
        <button
          type="button"
          onClick={() => setPopupMode('limits')}
          className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
            popupMode === 'limits'
              ? 'bg-white text-[#14261E] shadow-xs'
              : 'text-[#4A6156] hover:text-[#14261E]'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#1F5E48]" />
          Site Limits
        </button>
      </div>

      {popupMode === 'intent' ? (
        <div className="space-y-3">
          {completedSession ? (
            <FocusSessionReportView
              session={completedSession}
              compact
              onStartAnother={() => setCompletedSession(null)}
              onOpenFullHistory={() => openDashboard('intent')}
            />
          ) : focusStatus?.hasSession && focusStatus.session ? (
            <ActiveFocusDashboard
              liveStatus={focusStatus}
              compact
              onPause={async () => {
                await chrome.runtime.sendMessage({
                  type: 'PAUSE_FOCUS_SESSION',
                } satisfies RuntimeMessage);
                await refreshAll();
              }}
              onResume={async () => {
                await chrome.runtime.sendMessage({
                  type: 'RESUME_FOCUS_SESSION',
                } satisfies RuntimeMessage);
                await refreshAll();
              }}
              onEnd={handleEndFocusSession}
              onUpdateIntention={async (intention) => {
                await chrome.runtime.sendMessage({
                  type: 'UPDATE_FOCUS_INTENTION',
                  intention,
                } satisfies RuntimeMessage);
                await refreshAll();
              }}
            />
          ) : (
            <FocusSessionForm
              compact
              onStartSession={handleStartFocusSession}
            />
          )}
        </div>
      ) : (
        <>

      {/* Active Tab Status */}
      <section className="rounded-xl bg-white border border-[#E4DFD3] p-3.5">
        {matchedSite && tabStatus ? (
          <div className="space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldAlert
                  className={`w-4 h-4 shrink-0 ${
                    matchedProgress >= 90
                      ? 'text-[#C84B31]'
                      : matchedProgress >= 65
                        ? 'text-[#C97A16]'
                        : 'text-[#1F5E48]'
                  }`}
                />
                <div>
                  <div className="text-sm font-semibold leading-snug">
                    {matchedSite.displayName} is actively watched
                  </div>
                  <div className="text-xs text-[#4A6156] tabular-nums">
                    {tabStatus.paused
                      ? 'Monitoring paused temporarily'
                      : `Today: ${formatDuration(tabStatus.todaySeconds)} of ${matchedSite.dailyLimitMinutes}m limit`}
                  </div>
                </div>
              </div>
              <span className="text-xs font-semibold tabular-nums px-2 py-0.5 rounded-md bg-[#EFECE3] text-[#14261E]">
                {matchedProgress}%
              </span>
            </div>

            <div className="h-2 w-full rounded-full bg-[#EFECE3] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  matchedProgress >= 100
                    ? 'bg-[#C84B31]'
                    : matchedProgress >= 65
                      ? 'bg-[#C97A16]'
                      : 'bg-[#1F5E48]'
                }`}
                style={{ width: `${matchedProgress}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-xs text-[#4A6156] tabular-nums pt-0.5">
              <span>Session: {formatDuration(tabStatus.sessionSeconds)}</span>
              <span>
                Scroll: ~{Math.max(0, Math.round(tabStatus.todayScrollPixels / 900))} screens
              </span>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold">
                {currentHostname ? `${currentHostname} is untracked` : 'Calm focus tab'}
              </div>
              <p className="text-xs text-[#4A6156] mt-0.5">
                {canQuickTrackCurrent
                  ? 'Add this site to warn you before doomscrolling starts.'
                  : 'Open any website or add a URL below to monitor.'}
              </p>
            </div>
            {canQuickTrackCurrent && currentHostname && (
              <button
                type="button"
                onClick={() => handleQuickAdd(currentHostname)}
                className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#1F5E48] hover:bg-[#174937] text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Track site
              </button>
            )}
          </div>
        )}
      </section>

      {/* Quick Add Site by Name or URL */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleQuickAdd();
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={quickInput}
          onChange={(e) => {
            setQuickInput(e.target.value);
            if (feedback) setFeedback(null);
          }}
          placeholder="Add site name or URL (e.g. reddit, x.com)"
          aria-label="Site name or URL to track"
          className="flex-1 min-w-0 rounded-lg bg-white border border-[#E4DFD3] px-3 py-2 text-xs text-[#14261E] placeholder:text-[#687D72]"
        />
        <button
          type="submit"
          className="px-3 py-2 rounded-lg bg-[#14261E] hover:bg-[#1F3A2E] text-[#F7F5F0] text-xs font-semibold cursor-pointer transition-colors"
        >
          Add
        </button>
      </form>

      {feedback && (
        <div
          className={`text-xs px-3 py-2 rounded-lg border ${
            feedback.type === 'error'
              ? 'bg-[#FDF2F0] border-[#EAB8AE] text-[#9E2A1B]'
              : 'bg-[#EEF6F2] border-[#B7D7C8] text-[#174937]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Tracked Sites Snapshot */}
      <section className="space-y-1.5">
        <div className="flex items-center justify-between text-xs font-medium text-[#4A6156]">
          <span>Tracked sites ({state.trackedSites.filter((s) => s.enabled).length} active)</span>
          <button
            type="button"
            onClick={() => openDashboard('sites')}
            className="inline-flex items-center gap-1 text-[#1F5E48] hover:underline cursor-pointer"
          >
            Edit limits <SlidersHorizontal className="w-3 h-3" />
          </button>
        </div>

        <div className="rounded-xl bg-white border border-[#E4DFD3] divide-y divide-[#EFECE3] max-h-[146px] overflow-y-auto">
          {state.trackedSites.length === 0 ? (
            <div className="p-3.5 text-xs text-[#4A6156] text-center">
              No sites tracked yet. Add a URL or site name above.
            </div>
          ) : (
            state.trackedSites.slice(0, 5).map((site) => {
              const sec = todayMap[site.id]?.activeSeconds ?? 0;
              return (
                <div
                  key={site.id}
                  className="px-3 py-2 flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        site.enabled ? 'bg-[#1F5E48]' : 'bg-[#C4BEB0]'
                      }`}
                    />
                    <span className="font-medium truncate">{site.displayName}</span>
                    {site.pathPrefix && (
                      <span className="text-[11px] text-[#687D72] truncate">
                        {site.pathPrefix}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-[#4A6156] tabular-nums shrink-0">
                    <Clock className="w-3 h-3 text-[#687D72]" />
                    <span>
                      {formatDuration(sec)} / {site.dailyLimitMinutes}m
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
        </>
      )}

      {/* Footer Actions */}
      <footer className="grid grid-cols-2 gap-2 pt-1">
        <button
          type="button"
          onClick={() => openDashboard('report')}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#E4DFD3] hover:bg-[#EFECE3] text-xs font-semibold text-[#14261E] cursor-pointer transition-colors"
        >
          <BarChart3 className="w-3.5 h-3.5 text-[#1F5E48]" />
          Weekly Report
        </button>
        <button
          type="button"
          onClick={() => openDashboard(popupMode === 'intent' ? 'intent' : 'sites')}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#1F5E48] hover:bg-[#174937] text-xs font-semibold text-white cursor-pointer transition-colors"
        >
          Open Dashboard
          <ExternalLink className="w-3.5 h-3.5" />
        </button>
      </footer>
    </div>
  );
}
