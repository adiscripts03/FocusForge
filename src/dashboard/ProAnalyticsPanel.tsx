import { Download, Lock, Sparkles, Unlock } from 'lucide-react';
import { formatDuration } from '../shared/analytics';
import type { ExtensionState, WeeklyReportSummary } from '../shared/types';

interface ProAnalyticsPanelProps {
  state: ExtensionState;
  report: WeeklyReportSummary;
  onToggleProPreview: () => void;
}

export function ProAnalyticsPanel({
  state,
  report,
  onToggleProPreview,
}: ProAnalyticsPanelProps) {
  const unlocked = state.settings.proPreviewUnlocked;
  const maxHourSec = Math.max(60, ...report.hourlyTotals);

  function exportCsv() {
    const rows = [
      ['Date', 'Site', 'Domain', 'ActiveSeconds', 'ScrollPixels', 'NudgesShown', 'NudgesHonored', 'Snoozes'],
    ];
    const siteMap = new Map(state.trackedSites.map((s) => [s.id, s]));
    for (const [date, rec] of Object.entries(state.dailyUsage).sort()) {
      for (const [siteId, stats] of Object.entries(rec.bySiteId)) {
        const meta = siteMap.get(siteId);
        rows.push([
          date,
          meta?.displayName ?? siteId,
          meta?.domain ?? '',
          String(stats.activeSeconds),
          String(stats.scrollPixels),
          String(stats.nudgesShown),
          String(stats.nudgesHonored),
          String(stats.snoozes),
        ]);
      }
    }
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `doomscroll-guardian-analytics.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  // Compute morning / afternoon / evening / late-night buckets
  const periods = [
    { label: 'Morning (6a–12p)', hours: [6, 7, 8, 9, 10, 11] },
    { label: 'Afternoon (12p–6p)', hours: [12, 13, 14, 15, 16, 17] },
    { label: 'Evening (6p–11p)', hours: [18, 19, 20, 21, 22] },
    { label: 'Late Night (11p–6a)', hours: [23, 0, 1, 2, 3, 4, 5] },
  ].map((p) => ({
    label: p.label,
    seconds: p.hours.reduce((acc, h) => acc + (report.hourlyTotals[h] ?? 0), 0),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#14261E]">
            Advanced Focus Analytics
          </h2>
          <p className="text-sm text-[#4A6156] mt-0.5">
            Circadian distraction heatmaps, time-of-day vulnerability windows, and full CSV exports.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {unlocked && (
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-[#E4DFD3] hover:bg-[#EFECE3] text-xs font-semibold text-[#14261E] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          )}
          <button
            type="button"
            onClick={onToggleProPreview}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              unlocked
                ? 'bg-[#EFECE3] text-[#14261E] hover:bg-[#E4DFD3]'
                : 'bg-[#14261E] text-[#F7F5F0] hover:bg-[#1F3A2E]'
            }`}
          >
            {unlocked ? (
              <>
                <Unlock className="w-3.5 h-3.5 text-[#1F5E48]" />
                Pro Preview Active
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5 text-[#E59A2B]" />
                Preview Pro Analytics
              </>
            )}
          </button>
        </div>
      </div>

      {/* Monetization Plan Callout */}
      {!unlocked && (
        <div className="rounded-2xl bg-[#14261E] text-[#F7F5F0] p-6 flex flex-wrap items-center justify-between gap-6">
          <div className="max-w-xl space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F5B952]">
              <Lock className="w-3.5 h-3.5" />
              Guardian Pro · $4/mo ($2/mo with student .edu email)
            </div>
            <h3 className="text-lg font-semibold">
              Spot when your focus breaks before the scroll starts
            </h3>
            <p className="text-sm text-[#CBD6CF] leading-relaxed">
              Unlock 24-hour circadian distraction heatmaps, schedule-aware strictness (Work vs. Evening), multi-month focus trends, and raw CSV data export.
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleProPreview}
            className="px-4 py-2.5 rounded-xl bg-[#F7F5F0] text-[#14261E] hover:bg-[#EAE5D9] text-sm font-semibold cursor-pointer"
          >
            Try Interactive Pro Preview
          </button>
        </div>
      )}

      {/* 24-hour Circadian Heatmap */}
      <div
        className={`rounded-2xl bg-white border border-[#E4DFD3] p-6 space-y-5 transition-opacity ${
          unlocked ? 'opacity-100' : 'opacity-65'
        }`}
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-[#14261E]">
              24-Hour Circadian Distraction Heatmap
            </h3>
            <p className="text-xs text-[#4A6156] mt-0.5">
              Aggregated across the past 7 days by hour of day
            </p>
          </div>
          <span className="text-xs font-semibold text-[#4A6156] tabular-nums">
            Peak: {report.peakHourWindow}
          </span>
        </div>

        <div className="grid grid-cols-12 sm:grid-cols-24 gap-1.5 items-end">
          {report.hourlyTotals.map((sec, hour) => {
            const intensity = sec > 0 ? Math.max(0.2, sec / maxHourSec) : 0;
            const bg =
              intensity === 0
                ? 'bg-[#EFECE3]'
                : intensity > 0.7
                  ? 'bg-[#C84B31]'
                  : intensity > 0.35
                    ? 'bg-[#C97A16]'
                    : 'bg-[#1F5E48]';

            return (
              <div key={hour} className="flex flex-col items-center gap-1.5">
                <div
                  className={`w-full h-14 rounded-md ${bg} transition-all`}
                  style={{ opacity: intensity === 0 ? 1 : 0.35 + intensity * 0.65 }}
                  title={`${hour}:00 — ${formatDuration(sec)}`}
                />
                <span className="text-[10px] text-[#687D72] tabular-nums">
                  {hour % 3 === 0 ? `${hour}` : ''}
                </span>
              </div>
            );
          })}
        </div>

        {/* Time-of-day blocks */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2 border-t border-[#EFECE3]">
          {periods.map((p) => (
            <div key={p.label} className="p-3 rounded-xl bg-[#F7F5F0]">
              <div className="text-xs text-[#4A6156]">{p.label}</div>
              <div className="text-lg font-semibold text-[#14261E] mt-1 tabular-nums">
                {unlocked ? formatDuration(p.seconds) : 'Pro'}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
