import { useState } from 'react';
import { History, Lock, Trash2 } from 'lucide-react';
import { ActiveFocusDashboard } from '../components/ActiveFocusDashboard';
import { FocusSessionForm } from '../components/FocusSessionForm';
import { FocusSessionReportView } from '../components/FocusSessionReportView';
import { formatDuration } from '../shared/analytics';
import { getEffectiveElapsedSeconds } from '../shared/focusSession';
import type {
  ActiveFocusLiveStatus,
  FocusSession,
  InterventionMode,
  RuntimeMessage,
} from '../shared/types';

interface IntentModePanelProps {
  liveStatus: ActiveFocusLiveStatus | null;
  history: FocusSession[];
  onRefresh: () => Promise<void>;
}

export function IntentModePanel({
  liveStatus,
  history,
  onRefresh,
}: IntentModePanelProps) {
  const [selectedReport, setSelectedReport] = useState<FocusSession | null>(
    null
  );
  const [confirmClear, setConfirmClear] = useState(false);

  async function handleStartSession(params: {
    intention: string;
    websites: string[];
    durationMinutes: number;
    interventionMode: InterventionMode;
    strictBlockingEnabled: boolean;
    replaceExisting?: boolean;
  }) {
    const res = (await chrome.runtime
      .sendMessage({
        type: 'START_FOCUS_SESSION',
        ...params,
      } satisfies RuntimeMessage)
      .catch(() => ({ ok: false, error: 'Could not start session.' }))) as {
      ok: boolean;
      error?: string;
    };
    if (res.ok) {
      setSelectedReport(null);
      await onRefresh();
    }
    return res;
  }

  async function handleEndSession() {
    const res = (await chrome.runtime
      .sendMessage({ type: 'END_FOCUS_SESSION' } satisfies RuntimeMessage)
      .catch(() => null)) as { ok: boolean; session?: FocusSession | null } | null;
    if (res?.session) {
      setSelectedReport(res.session);
    }
    await onRefresh();
  }

  async function handleClearHistory() {
    await chrome.runtime.sendMessage({
      type: 'FOCUS_CLEAR_HISTORY',
    } satisfies RuntimeMessage);
    setSelectedReport(null);
    setConfirmClear(false);
    await onRefresh();
  }

  const displayedReport = selectedReport ?? history[0] ?? null;

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Session Creator or Active Session Dashboard */}
        <section className="lg:col-span-6 rounded-2xl bg-white border border-[#E6E4F0] shadow-[0_4px_16px_rgba(24,22,42,0.05)] p-6 space-y-5">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-[#181826]">
              {liveStatus?.hasSession
                ? 'Active Focus Session'
                : 'Start a Focus Session'}
            </h2>
            <p className="text-xs text-[#5A5872] mt-0.5">
              Commit to a clear intention. FocusForge gently brings you back only when browsing drifts off-task.
            </p>
          </div>

          {liveStatus?.hasSession && liveStatus.session ? (
            <ActiveFocusDashboard
              liveStatus={liveStatus}
              onPause={async () => {
                await chrome.runtime.sendMessage({
                  type: 'PAUSE_FOCUS_SESSION',
                } satisfies RuntimeMessage);
                await onRefresh();
              }}
              onResume={async () => {
                await chrome.runtime.sendMessage({
                  type: 'RESUME_FOCUS_SESSION',
                } satisfies RuntimeMessage);
                await onRefresh();
              }}
              onEnd={handleEndSession}
              onUpdateIntention={async (intention) => {
                await chrome.runtime.sendMessage({
                  type: 'UPDATE_FOCUS_INTENTION',
                  intention,
                } satisfies RuntimeMessage);
                await onRefresh();
              }}
            />
          ) : (
            <FocusSessionForm onStartSession={handleStartSession} />
          )}

          {/* Local Privacy Transparency */}
          <div className="pt-3 border-t border-[#F3F2F8] flex items-start gap-2.5 text-xs text-[#5A5872] leading-relaxed">
            <Lock className="w-4 h-4 text-[#6D4AFF] shrink-0 mt-0.5" />
            <span>
              <strong className="text-[#181826]">Local-first privacy:</strong>{' '}
              Intent matching inspects only page URLs, titles, and public headings locally in Chrome. Passwords, form inputs, keystrokes, screenshots, and private messages are never read or transmitted.
            </span>
          </div>
        </section>

        {/* Right: Latest / Selected Session Focus Report */}
        <section className="lg:col-span-6 space-y-4">
          {displayedReport ? (
            <div className="rounded-2xl bg-white border border-[#E6E4F0] shadow-[0_4px_16px_rgba(24,22,42,0.05)] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-[#181826]">
                  Session Focus Report
                </h3>
                <span className="text-xs text-[#76748E] tabular-nums">
                  {new Date(displayedReport.startedAt).toLocaleString([], {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
              <FocusSessionReportView session={displayedReport} />
            </div>
          ) : (
            <div className="rounded-2xl bg-white border border-[#E6E4F0] shadow-[0_4px_16px_rgba(24,22,42,0.05)] p-8 text-center space-y-2">
              <History className="w-6 h-6 text-[#6D4AFF] mx-auto" />
              <h3 className="text-sm font-semibold text-[#181826]">
                No completed focus sessions yet
              </h3>
              <p className="text-xs text-[#5A5872] max-w-sm mx-auto leading-relaxed">
                Start your first Intent Mode session on the left. Once finished, your browsing breakdown, recoveries, and Focus Score estimate appear here.
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Saved Session History */}
      <section className="rounded-2xl bg-white border border-[#E6E4F0] shadow-[0_4px_16px_rgba(24,22,42,0.05)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E6E4F0] flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-[#181826]">
              Saved Session History ({history.length})
            </h3>
            <p className="text-xs text-[#5A5872]">
              Stored locally in your browser. Click any session to inspect its full report.
            </p>
          </div>

          {history.length > 0 && (
            <div className="flex items-center gap-2">
              {confirmClear ? (
                <>
                  <button
                    type="button"
                    onClick={handleClearHistory}
                    className="px-3 py-1.5 rounded-lg bg-[#C83E4D] hover:bg-[#A32937] text-white text-xs font-semibold cursor-pointer"
                  >
                    Confirm delete all
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="px-3 py-1.5 rounded-lg bg-[#F3F2F8] text-[#181826] text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#E6E4F0] hover:bg-[#FDF1F2] hover:text-[#C83E4D] text-xs font-semibold text-[#5A5872] cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete session history
                </button>
              )}
            </div>
          )}
        </div>

        {history.length === 0 ? (
          <div className="p-6 text-xs text-[#5A5872] text-center">
            Your completed session history is empty.
          </div>
        ) : (
          <div className="divide-y divide-[#F3F2F8]">
            {history.map((item) => {
              const isSelected = displayedReport?.id === item.id;
              const elapsed = getEffectiveElapsedSeconds(
                item,
                item.endedAt ?? item.plannedEndAt
              );
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedReport(item)}
                  className={`w-full text-left px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 cursor-pointer transition-colors ${
                    isSelected ? 'bg-[#F2EEFF]' : 'hover:bg-[#FAFAFC]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-[#181826] truncate">
                      {item.intention}
                    </div>
                    <div className="text-xs text-[#5A5872] mt-0.5 tabular-nums">
                      {new Date(item.startedAt).toLocaleDateString()} ·{' '}
                      {formatDuration(elapsed)} · {item.distractionEvents.length}{' '}
                      warnings · {item.recoveryEvents.length} recoveries
                    </div>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-white border border-[#E6E4F0] text-xs font-bold text-[#6D4AFF]">
                      {item.focusScore ?? 100}/100
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
