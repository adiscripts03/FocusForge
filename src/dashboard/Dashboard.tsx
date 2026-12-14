import { useEffect, useState } from 'react';
import {
  BarChart3,
  Check,
  Compass,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  computeWeeklyReport,
  formatDuration,
  getLocalDateKey,
} from '../shared/analytics';
import {
  addTrackedSiteFromInput,
  loadExtensionState,
  removeTrackedSite,
  updateTrackedSite,
  updateUserSettings,
} from '../shared/storage';
import type {
  ActiveFocusLiveStatus,
  ExtensionState,
  RuntimeMessage,
  ScrollSensitivity,
  TrackedSite,
} from '../shared/types';
import { SITE_PRESETS } from '../shared/urlMatcher';
import { IntentModePanel } from './IntentModePanel';
import { ProAnalyticsPanel } from './ProAnalyticsPanel';
import { WeeklyReportCard } from './WeeklyReportCard';

type ActiveTab = 'intent' | 'sites' | 'report' | 'analytics';

function resolveInitialTab(): ActiveTab {
  const hash = window.location.hash.replace('#', '');
  if (hash === 'intent' || hash === 'report' || hash === 'analytics') return hash;
  return 'sites';
}

export function Dashboard() {
  const [state, setState] = useState<ExtensionState | null>(null);
  const [liveFocusStatus, setLiveFocusStatus] =
    useState<ActiveFocusLiveStatus | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>(resolveInitialTab);
  const [isOnboardingUrl] = useState(
    () => new URLSearchParams(window.location.search).get('onboarding') === '1'
  );

  // Add site form state
  const [siteInput, setSiteInput] = useState('');
  const [dailyLimit, setDailyLimit] = useState(20);
  const [sessionNudge, setSessionNudge] = useState(7);
  const [sensitivity, setSensitivity] = useState<ScrollSensitivity>('medium');
  const [formMsg, setFormMsg] = useState<{ type: 'error' | 'ok'; text: string } | null>(
    null
  );

  async function reload() {
    const [loaded, focus] = await Promise.all([
      loadExtensionState(),
      chrome.runtime
        .sendMessage({ type: 'GET_FOCUS_STATUS' } satisfies RuntimeMessage)
        .catch(() => null) as Promise<ActiveFocusLiveStatus | null>,
    ]);
    setState(loaded);
    setLiveFocusStatus(focus);
  }

  useEffect(() => {
    reload();
    const onHash = () => setActiveTab(resolveInitialTab());
    const onStorage = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string
    ) => {
      if (area === 'local' && changes['doomscroll_guardian_state_v1']) {
        reload();
      }
    };
    window.addEventListener('hashchange', onHash);
    chrome.storage.onChanged.addListener(onStorage);
    return () => {
      window.removeEventListener('hashchange', onHash);
      chrome.storage.onChanged.removeListener(onStorage);
    };
  }, []);

  async function handleAddSite(rawOverride?: string, presetLimits?: {
    dailyLimitMinutes: number;
    sessionNudgeMinutes: number;
    scrollSensitivity: ScrollSensitivity;
  }) {
    const raw = (rawOverride ?? siteInput).trim();
    if (!raw) return;

    const result = await addTrackedSiteFromInput({
      rawInput: raw,
      dailyLimitMinutes: presetLimits?.dailyLimitMinutes ?? dailyLimit,
      sessionNudgeMinutes: presetLimits?.sessionNudgeMinutes ?? sessionNudge,
      scrollSensitivity: presetLimits?.scrollSensitivity ?? sensitivity,
    });

    if (result.error) {
      setFormMsg({ type: 'error', text: result.error });
      return;
    }

    if (!rawOverride) setSiteInput('');
    setFormMsg({
      type: 'ok',
      text: `Added ${result.added?.displayName} (${result.added?.domain}${
        result.added?.pathPrefix ?? ''
      }). Opening it will now show live awareness and gentle nudges.`,
    });
    setState(result.state);
  }

  async function handleSiteUpdate(siteId: string, patch: Partial<TrackedSite>) {
    const next = await updateTrackedSite(siteId, patch);
    setState(next);
  }

  async function handleSiteRemove(siteId: string) {
    const next = await removeTrackedSite(siteId);
    setState(next);
  }

  async function completeOnboarding() {
    const next = await updateUserSettings({ onboardingCompleted: true });
    setState(next);
  }

  if (!state) {
    return (
      <div className="min-h-screen bg-[#F7F5F0] p-10 text-sm text-[#4A6156]">
        Loading Doomscroll Guardian…
      </div>
    );
  }

  const todayKey = getLocalDateKey();
  const todayMap = state.dailyUsage[todayKey]?.bySiteId ?? {};
  const weeklyReport = computeWeeklyReport(state.dailyUsage, state.trackedSites);
  const showWelcome = isOnboardingUrl || !state.settings.onboardingCompleted;

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#14261E]">
      {/* Top Bar */}
      <header className="bg-white border-b border-[#E4DFD3]">
        <div className="max-w-5xl mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#14261E] text-[#F7F5F0] flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight leading-tight">
                Doomscroll Guardian
              </h1>
              <p className="text-xs text-[#4A6156]">
                Gentle interventions instead of hard blocks
              </p>
            </div>
          </div>

          <nav className="flex flex-wrap items-center gap-1.5 bg-[#F7F5F0] p-1 rounded-xl border border-[#E4DFD3]">
            <button
              type="button"
              onClick={() => {
                window.location.hash = 'intent';
                setActiveTab('intent');
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                activeTab === 'intent'
                  ? 'bg-white text-[#14261E] shadow-xs'
                  : 'text-[#4A6156] hover:text-[#14261E]'
              }`}
            >
              <Compass className="w-3.5 h-3.5 text-[#1F5E48]" />
              Intent Mode
            </button>
            <button
              type="button"
              onClick={() => {
                window.location.hash = 'sites';
                setActiveTab('sites');
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                activeTab === 'sites'
                  ? 'bg-white text-[#14261E] shadow-xs'
                  : 'text-[#4A6156] hover:text-[#14261E]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Tracked Sites
            </button>
            <button
              type="button"
              onClick={() => {
                window.location.hash = 'report';
                setActiveTab('report');
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                activeTab === 'report'
                  ? 'bg-white text-[#14261E] shadow-xs'
                  : 'text-[#4A6156] hover:text-[#14261E]'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              Weekly Report
            </button>
            <button
              type="button"
              onClick={() => {
                window.location.hash = 'analytics';
                setActiveTab('analytics');
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                activeTab === 'analytics'
                  ? 'bg-white text-[#14261E] shadow-xs'
                  : 'text-[#4A6156] hover:text-[#14261E]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[#C97A16]" />
              Focus Analytics
            </button>
          </nav>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-8 space-y-8">
        {/* Onboarding Banner */}
        {showWelcome && activeTab === 'sites' && (
          <section className="rounded-2xl bg-[#14261E] text-[#F7F5F0] p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-2xl space-y-1.5">
                <h2 className="text-xl font-semibold tracking-tight">
                  Which sites pull you into autopilot scrolling?
                </h2>
                <p className="text-sm text-[#CBD6CF] leading-relaxed">
                  Type any site name or URL below (for example <code className="px-1.5 py-0.5 rounded bg-white/10">youtube</code>, <code className="px-1.5 py-0.5 rounded bg-white/10">reddit.com</code>, or <code className="px-1.5 py-0.5 rounded bg-white/10">x.com</code>). Whenever you open a tracked site, Guardian actively reminds you and gently intervenes if you scroll past your intention.
                </p>
              </div>
              <button
                type="button"
                onClick={completeOnboarding}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F7F5F0] text-[#14261E] hover:bg-[#EAE5D9] text-xs font-semibold cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                Done with setup
              </button>
            </div>
          </section>
        )}

        {activeTab === 'sites' && (
          <div className="space-y-7">
            {/* Add Site by URL or Name */}
            <section className="rounded-2xl bg-white border border-[#E4DFD3] p-6 space-y-4">
              <div>
                <h2 className="text-base font-semibold">Add a site to monitor</h2>
                <p className="text-xs text-[#4A6156] mt-0.5">
                  Enter a site name, domain, or specific path like youtube.com/shorts
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAddSite();
                }}
                className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
              >
                <div className="md:col-span-5">
                  <label className="block text-xs font-medium text-[#4A6156] mb-1">
                    Site name or URL
                  </label>
                  <input
                    type="text"
                    value={siteInput}
                    onChange={(e) => {
                      setSiteInput(e.target.value);
                      if (formMsg) setFormMsg(null);
                    }}
                    placeholder="e.g. reddit, youtube.com, x.com/explore"
                    className="w-full rounded-xl bg-[#F7F5F0] border border-[#E4DFD3] px-3.5 py-2.5 text-sm text-[#14261E] placeholder:text-[#687D72]"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-[#4A6156] mb-1">
                    Daily limit (m)
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={240}
                    value={dailyLimit}
                    onChange={(e) => setDailyLimit(Number(e.target.value) || 15)}
                    className="w-full rounded-xl bg-[#F7F5F0] border border-[#E4DFD3] px-3 py-2.5 text-sm tabular-nums"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-[#4A6156] mb-1">
                    Session nudge (m)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={sessionNudge}
                    onChange={(e) => setSessionNudge(Number(e.target.value) || 5)}
                    className="w-full rounded-xl bg-[#F7F5F0] border border-[#E4DFD3] px-3 py-2.5 text-sm tabular-nums"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-[#4A6156] mb-1">
                    Scroll sensitivity
                  </label>
                  <select
                    value={sensitivity}
                    onChange={(e) =>
                      setSensitivity(e.target.value as ScrollSensitivity)
                    }
                    className="w-full rounded-xl bg-[#F7F5F0] border border-[#E4DFD3] px-3 py-2.5 text-sm"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>

                <div className="md:col-span-1">
                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-1 px-3 py-2.5 rounded-xl bg-[#1F5E48] hover:bg-[#174937] text-white text-sm font-semibold cursor-pointer transition-colors"
                    title="Add tracked site"
                  >
                    <Plus className="w-4 h-4" />
                    Add
                  </button>
                </div>
              </form>

              {formMsg && (
                <div
                  className={`text-xs px-3.5 py-2.5 rounded-xl border ${
                    formMsg.type === 'error'
                      ? 'bg-[#FDF2F0] border-[#EAB8AE] text-[#9E2A1B]'
                      : 'bg-[#EEF6F2] border-[#B7D7C8] text-[#174937]'
                  }`}
                >
                  {formMsg.text}
                </div>
              )}

              {/* Quick Presets */}
              <div className="pt-2 flex flex-wrap items-center gap-2">
                <span className="text-xs text-[#4A6156] mr-1">Quick add:</span>
                {SITE_PRESETS.map((preset) => {
                  const alreadyAdded = state.trackedSites.some(
                    (s) =>
                      s.domain === preset.domain &&
                      (s.pathPrefix ?? '') === (preset.pathPrefix ?? '')
                  );
                  return (
                    <button
                      key={`${preset.domain}${preset.pathPrefix ?? ''}`}
                      type="button"
                      disabled={alreadyAdded}
                      onClick={() =>
                        handleAddSite(preset.rawInput, {
                          dailyLimitMinutes: preset.dailyLimitMinutes,
                          sessionNudgeMinutes: preset.sessionNudgeMinutes,
                          scrollSensitivity: preset.scrollSensitivity,
                        })
                      }
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                        alreadyAdded
                          ? 'bg-[#EFECE3] border-[#E4DFD3] text-[#687D72] cursor-default'
                          : 'bg-white border-[#E4DFD3] text-[#14261E] hover:bg-[#EFECE3] cursor-pointer'
                      }`}
                    >
                      {alreadyAdded ? (
                        <Check className="w-3 h-3 text-[#1F5E48]" />
                      ) : (
                        <Plus className="w-3 h-3" />
                      )}
                      {preset.displayName}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Tracked Sites List */}
            <section className="rounded-2xl bg-white border border-[#E4DFD3] overflow-hidden">
              <div className="px-6 py-4 border-b border-[#E4DFD3] flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold">
                    Watched Sites ({state.trackedSites.length})
                  </h2>
                  <p className="text-xs text-[#4A6156]">
                    Opening any enabled site starts active awareness and scroll detection
                  </p>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#14261E] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={state.settings.showAwarenessPill}
                    onChange={async (e) => {
                      const next = await updateUserSettings({
                        showAwarenessPill: e.target.checked,
                      });
                      setState(next);
                    }}
                    className="accent-[#1F5E48] w-4 h-4 rounded"
                  />
                  Show floating reminder pill on tracked sites
                </label>
              </div>

              {state.trackedSites.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#4A6156]">
                  No sites watched yet. Add a URL or click a preset above to get started.
                </div>
              ) : (
                <div className="divide-y divide-[#EFECE3]">
                  {state.trackedSites.map((site) => {
                    const stats = todayMap[site.id];
                    const todaySec = stats?.activeSeconds ?? 0;
                    const screens = Math.round((stats?.scrollPixels ?? 0) / 900);

                    return (
                      <div
                        key={site.id}
                        className="px-6 py-4 flex flex-wrap items-center justify-between gap-4"
                      >
                        <div className="flex items-center gap-3 min-w-[220px]">
                          <input
                            type="checkbox"
                            checked={site.enabled}
                            onChange={(e) =>
                              handleSiteUpdate(site.id, {
                                enabled: e.target.checked,
                              })
                            }
                            aria-label={`Enable tracking for ${site.displayName}`}
                            className="accent-[#1F5E48] w-4 h-4 cursor-pointer"
                          />
                          <div>
                            <div className="text-sm font-semibold flex items-center gap-2">
                              <span>{site.displayName}</span>
                              <span className="text-xs font-normal text-[#687D72]">
                                {site.domain}
                                {site.pathPrefix ?? ''}
                              </span>
                            </div>
                            <div className="text-xs text-[#4A6156] tabular-nums mt-0.5">
                              Today: {formatDuration(todaySec)} · ~{screens} screens scrolled
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-xs">
                          <label className="flex items-center gap-1.5 text-[#4A6156]">
                            Daily
                            <input
                              type="number"
                              min={2}
                              max={240}
                              value={site.dailyLimitMinutes}
                              onChange={(e) =>
                                handleSiteUpdate(site.id, {
                                  dailyLimitMinutes: Math.max(
                                    2,
                                    Number(e.target.value) || 2
                                  ),
                                })
                              }
                              className="w-16 rounded-lg bg-[#F7F5F0] border border-[#E4DFD3] px-2 py-1 text-[#14261E] tabular-nums"
                            />
                            m
                          </label>

                          <label className="flex items-center gap-1.5 text-[#4A6156]">
                            Session
                            <input
                              type="number"
                              min={1}
                              max={120}
                              value={site.sessionNudgeMinutes}
                              onChange={(e) =>
                                handleSiteUpdate(site.id, {
                                  sessionNudgeMinutes: Math.max(
                                    1,
                                    Number(e.target.value) || 1
                                  ),
                                })
                              }
                              className="w-16 rounded-lg bg-[#F7F5F0] border border-[#E4DFD3] px-2 py-1 text-[#14261E] tabular-nums"
                            />
                            m
                          </label>

                          <select
                            value={site.scrollSensitivity}
                            onChange={(e) =>
                              handleSiteUpdate(site.id, {
                                scrollSensitivity: e.target
                                  .value as ScrollSensitivity,
                              })
                            }
                            aria-label={`Scroll sensitivity for ${site.displayName}`}
                            className="rounded-lg bg-[#F7F5F0] border border-[#E4DFD3] px-2.5 py-1 text-[#14261E]"
                          >
                            <option value="low">Low sensitivity</option>
                            <option value="medium">Medium sensitivity</option>
                            <option value="high">High sensitivity</option>
                          </select>

                          <button
                            type="button"
                            onClick={() => handleSiteRemove(site.id)}
                            className="p-1.5 rounded-lg text-[#687D72] hover:text-[#C84B31] hover:bg-[#FDF2F0] cursor-pointer transition-colors"
                            title={`Remove ${site.displayName}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {activeTab === 'intent' && (
          <IntentModePanel
            liveStatus={liveFocusStatus}
            history={state.focusSessionHistory}
            onRefresh={reload}
          />
        )}

        {activeTab === 'report' && <WeeklyReportCard report={weeklyReport} />}

        {activeTab === 'analytics' && (
          <ProAnalyticsPanel
            state={state}
            report={weeklyReport}
            onToggleProPreview={async () => {
              const next = await updateUserSettings({
                proPreviewUnlocked: !state.settings.proPreviewUnlocked,
              });
              setState(next);
            }}
          />
        )}
      </main>
    </div>
  );
}
