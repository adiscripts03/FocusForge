import { CheckCircle2, Clock, ShieldAlert, TrendingUp } from 'lucide-react';
import { formatDuration } from '../shared/analytics';
import {
  computeFocusScore,
  getEffectiveElapsedSeconds,
  summarizeSessionTime,
} from '../shared/focusSession';
import type { FocusSession } from '../shared/types';

interface FocusSessionReportViewProps {
  session: FocusSession;
  compact?: boolean;
  onStartAnother?: () => void;
  onOpenFullHistory?: () => void;
}

const ACTION_LABELS: Record<string, string> = {
  recovered: 'Returned to work',
  grace_5m: '5m grace override',
  marked_relevant: 'Marked relevant',
  changed_intention: 'Updated intention',
  dismissed: 'Dismissed',
  pending: 'Noted',
};

export function FocusSessionReportView({
  session,
  compact = false,
  onStartAnother,
  onOpenFullHistory,
}: FocusSessionReportViewProps) {
  const summary = summarizeSessionTime(session);
  const score = session.focusScore ?? computeFocusScore(session);
  const elapsedSec = getEffectiveElapsedSeconds(
    session,
    session.endedAt ?? session.plannedEndAt
  );

  const totalRated = summary.onTaskSeconds + summary.offTaskSeconds;
  const onTaskPct =
    totalRated > 0
      ? Math.round((summary.onTaskSeconds / totalRated) * 100)
      : 100;

  return (
    <div className={compact ? 'space-y-3.5' : 'space-y-6'}>
      {/* Banner */}
      <section className="rounded-2xl bg-[#14261E] text-[#F7F5F0] p-5 space-y-3">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-[11px] font-semibold tracking-wider uppercase text-[#34D399]">
              Focus Session {session.status === 'abandoned' ? 'Ended' : 'Complete'}
            </div>
            <h3 className="text-lg font-bold tracking-tight mt-1 leading-snug">
              {session.intention}
            </h3>
            <p className="text-xs text-[#B7C4BC] mt-1 tabular-nums">
              Planned {session.durationMinutes}m · Elapsed {formatDuration(elapsedSec)}
            </p>
          </div>

          <div className="text-right shrink-0 tabular-nums">
            <div className="text-[11px] text-[#B7C4BC]">Focus score</div>
            <div className="text-3xl font-bold text-[#F5B952] leading-none mt-1">
              {score}
              <span className="text-sm text-[#B7C4BC] font-medium">/100</span>
            </div>
          </div>
        </div>

        {/* Visual Browsing Breakdown Bar */}
        <div className="space-y-1.5 pt-1">
          <div className="flex justify-between text-[11px] text-[#CBD6CF] tabular-nums">
            <span>On-task: {formatDuration(summary.onTaskSeconds)}</span>
            <span>Off-task: {formatDuration(summary.offTaskSeconds)}</span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-white/15 overflow-hidden flex">
            <div
              className="h-full bg-[#34D399]"
              style={{ width: `${onTaskPct}%` }}
            />
            <div
              className="h-full bg-[#C84B31]"
              style={{ width: `${100 - onTaskPct}%` }}
            />
          </div>
        </div>
      </section>

      {/* Key Counters */}
      <section className="grid grid-cols-3 gap-2.5 tabular-nums">
        <div className="rounded-xl bg-white border border-[#E4DFD3] p-3">
          <div className="text-[11px] text-[#4A6156] flex items-center gap-1">
            <ShieldAlert className="w-3 h-3 text-[#C97A16]" />
            Warnings
          </div>
          <div className="text-lg font-bold text-[#14261E] mt-0.5">
            {session.distractionEvents.length}
          </div>
        </div>
        <div className="rounded-xl bg-white border border-[#E4DFD3] p-3">
          <div className="text-[11px] text-[#4A6156] flex items-center gap-1">
            <Clock className="w-3 h-3 text-[#687D72]" />
            Overrides
          </div>
          <div className="text-lg font-bold text-[#14261E] mt-0.5">
            {session.overrideCount}
          </div>
        </div>
        <div className="rounded-xl bg-white border border-[#E4DFD3] p-3">
          <div className="text-[11px] text-[#4A6156] flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 text-[#1F5E48]" />
            Recoveries
          </div>
          <div className="text-lg font-bold text-[#1F5E48] mt-0.5">
            {session.recoveryEvents.length}
          </div>
        </div>
      </section>

      {/* Websites Visited */}
      <section className="rounded-xl bg-white border border-[#E4DFD3] p-4 space-y-2.5">
        <div className="flex items-center justify-between text-xs font-semibold text-[#14261E]">
          <span className="inline-flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-[#1F5E48]" />
            Websites visited
          </span>
          <span className="text-[#687D72] font-normal">Observed time</span>
        </div>

        {summary.byDomain.length === 0 ? (
          <p className="text-xs text-[#4A6156]">
            No active browser tab time was recorded during this session.
          </p>
        ) : (
          <div className="divide-y divide-[#EFECE3]">
            {summary.byDomain.slice(0, compact ? 4 : 8).map((item) => (
              <div
                key={item.domain}
                className="py-2 flex items-center justify-between text-xs"
              >
                <span className="font-medium text-[#14261E] truncate pr-3">
                  {item.domain}
                </span>
                <span className="tabular-nums text-[#4A6156] shrink-0">
                  {formatDuration(item.seconds)}
                  {item.offTaskSeconds > 0 && (
                    <span className="text-[#C84B31] ml-1.5">
                      ({formatDuration(item.offTaskSeconds)} off-task)
                    </span>
                  )}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Distraction Timeline (full view or if events exist) */}
      {session.distractionEvents.length > 0 && !compact && (
        <section className="rounded-xl bg-white border border-[#E4DFD3] p-4 space-y-2.5">
          <h4 className="text-xs font-semibold text-[#14261E]">
            Distraction &amp; Recovery Timeline
          </h4>
          <div className="divide-y divide-[#EFECE3]">
            {session.distractionEvents.map((ev) => (
              <div
                key={ev.id}
                className="py-2.5 flex items-start justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-medium text-[#14261E] truncate">
                    {ev.domain} — {ev.pageTitle}
                  </div>
                  <div className="text-[#4A6156] mt-0.5">{ev.explanation}</div>
                </div>
                <span className="shrink-0 px-2 py-0.5 rounded-full bg-[#EFECE3] text-[#14261E] font-medium">
                  {ACTION_LABELS[ev.actionTaken] ?? ev.actionTaken}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Score Methodology Disclosure */}
      <p className="text-[11px] text-[#687D72] leading-relaxed">
        Estimate based on observed browser activity (on-task vs. off-task ratio, successful recoveries, and overrides). Neutral/unknown pages do not penalize your score, and browsing time does not prove mental focus.
      </p>

      {(onStartAnother || onOpenFullHistory) && (
        <div className="flex gap-2">
          {onStartAnother && (
            <button
              type="button"
              onClick={onStartAnother}
              className="flex-1 px-3.5 py-2 rounded-xl bg-[#1F5E48] hover:bg-[#174937] text-white text-xs font-semibold cursor-pointer"
            >
              Start another session
            </button>
          )}
          {onOpenFullHistory && (
            <button
              type="button"
              onClick={onOpenFullHistory}
              className="px-3.5 py-2 rounded-xl bg-white border border-[#E4DFD3] hover:bg-[#EFECE3] text-xs font-semibold text-[#14261E] cursor-pointer"
            >
              Full history
            </button>
          )}
        </div>
      )}
    </div>
  );
}
