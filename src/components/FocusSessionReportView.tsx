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
      <section className="rounded-2xl bg-[#F2EEFF] border border-[#DCD3FF] p-5 space-y-3">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-[11px] font-semibold tracking-wider uppercase text-[#6D4AFF]">
              Focus Session {session.status === 'abandoned' ? 'Ended' : 'Complete'}
            </div>
            <h3 className="text-lg font-bold tracking-tight mt-1 leading-snug text-[#181826]">
              {session.intention}
            </h3>
            <p className="text-xs text-[#5A5872] mt-1 tabular-nums">
              Planned {session.durationMinutes}m · Elapsed {formatDuration(elapsedSec)}
            </p>
          </div>

          <div className="text-right shrink-0 tabular-nums">
            <div className="text-[11px] text-[#5A5872]">Focus score</div>
            <div className="text-3xl font-bold text-[#6D4AFF] leading-none mt-1">
              {score}
              <span className="text-sm text-[#5A5872] font-medium">/100</span>
            </div>
          </div>
        </div>

        {/* Visual Browsing Breakdown Bar */}
        <div className="space-y-1.5 pt-1">
          <div className="flex justify-between text-[11px] text-[#5A5872] tabular-nums">
            <span>On-task: {formatDuration(summary.onTaskSeconds)}</span>
            <span>Off-task: {formatDuration(summary.offTaskSeconds)}</span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-white border border-[#DCD3FF] overflow-hidden flex">
            <div
              className="h-full bg-[#6D4AFF]"
              style={{ width: `${onTaskPct}%` }}
            />
            <div
              className="h-full bg-[#C83E4D]"
              style={{ width: `${100 - onTaskPct}%` }}
            />
          </div>
        </div>
      </section>

      {/* Key Counters */}
      <section className="grid grid-cols-3 gap-2.5 tabular-nums">
        <div className="rounded-xl bg-white border border-[#E6E4F0] p-3 shadow-[0_1px_3px_rgba(24,22,42,0.03)]">
          <div className="text-[11px] text-[#5A5872] flex items-center gap-1">
            <ShieldAlert className="w-3 h-3 text-[#B86B11]" />
            Warnings
          </div>
          <div className="text-lg font-bold text-[#181826] mt-0.5">
            {session.distractionEvents.length}
          </div>
        </div>
        <div className="rounded-xl bg-white border border-[#E6E4F0] p-3 shadow-[0_1px_3px_rgba(24,22,42,0.03)]">
          <div className="text-[11px] text-[#5A5872] flex items-center gap-1">
            <Clock className="w-3 h-3 text-[#76748E]" />
            Overrides
          </div>
          <div className="text-lg font-bold text-[#181826] mt-0.5">
            {session.overrideCount}
          </div>
        </div>
        <div className="rounded-xl bg-white border border-[#E6E4F0] p-3 shadow-[0_1px_3px_rgba(24,22,42,0.03)]">
          <div className="text-[11px] text-[#5A5872] flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 text-[#6D4AFF]" />
            Recoveries
          </div>
          <div className="text-lg font-bold text-[#6D4AFF] mt-0.5">
            {session.recoveryEvents.length}
          </div>
        </div>
      </section>

      {/* Websites Visited */}
      <section className="rounded-xl bg-white border border-[#E6E4F0] p-4 space-y-2.5 shadow-[0_1px_3px_rgba(24,22,42,0.03)]">
        <div className="flex items-center justify-between text-xs font-semibold text-[#181826]">
          <span className="inline-flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-[#6D4AFF]" />
            Websites visited
          </span>
          <span className="text-[#76748E] font-normal">Observed time</span>
        </div>

        {summary.byDomain.length === 0 ? (
          <p className="text-xs text-[#5A5872]">
            No active browser tab time was recorded during this session.
          </p>
        ) : (
          <div className="divide-y divide-[#F3F2F8]">
            {summary.byDomain.slice(0, compact ? 4 : 8).map((item) => (
              <div
                key={item.domain}
                className="py-2 flex items-center justify-between text-xs"
              >
                <span className="font-medium text-[#181826] truncate pr-3">
                  {item.domain}
                </span>
                <span className="tabular-nums text-[#5A5872] shrink-0">
                  {formatDuration(item.seconds)}
                  {item.offTaskSeconds > 0 && (
                    <span className="text-[#C83E4D] ml-1.5">
                      ({formatDuration(item.offTaskSeconds)} off-task)
                    </span>
                  )}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Distraction Timeline */}
      {session.distractionEvents.length > 0 && !compact && (
        <section className="rounded-xl bg-white border border-[#E6E4F0] p-4 space-y-2.5 shadow-[0_1px_3px_rgba(24,22,42,0.03)]">
          <h4 className="text-xs font-semibold text-[#181826]">
            Distraction &amp; Recovery Timeline
          </h4>
          <div className="divide-y divide-[#F3F2F8]">
            {session.distractionEvents.map((ev) => (
              <div
                key={ev.id}
                className="py-2.5 flex items-start justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-medium text-[#181826] truncate">
                    {ev.domain} — {ev.pageTitle}
                  </div>
                  <div className="text-[#5A5872] mt-0.5">{ev.explanation}</div>
                </div>
                <span className="shrink-0 px-2 py-0.5 rounded-full bg-[#F3F2F8] text-[#181826] font-medium">
                  {ACTION_LABELS[ev.actionTaken] ?? ev.actionTaken}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Score Methodology Disclosure */}
      <p className="text-[11px] text-[#76748E] leading-relaxed">
        Estimate based on observed browser activity (on-task vs. off-task ratio, successful recoveries, and overrides). Neutral/unknown pages do not penalize your score, and browsing time does not prove mental focus.
      </p>

      {(onStartAnother || onOpenFullHistory) && (
        <div className="flex gap-2">
          {onStartAnother && (
            <button
              type="button"
              onClick={onStartAnother}
              className="flex-1 px-3.5 py-2 rounded-xl bg-[#6D4AFF] hover:bg-[#5B38E8] text-white text-xs font-semibold cursor-pointer"
            >
              Start another session
            </button>
          )}
          {onOpenFullHistory && (
            <button
              type="button"
              onClick={onOpenFullHistory}
              className="px-3.5 py-2 rounded-xl bg-white border border-[#E6E4F0] hover:bg-[#F3F2F8] text-xs font-semibold text-[#181826] cursor-pointer"
            >
              Full history
            </button>
          )}
        </div>
      )}
    </div>
  );
}
