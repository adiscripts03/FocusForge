import { useState } from 'react';
import { Copy, Download, Eye, EyeOff, Share2, Sparkles } from 'lucide-react';
import { formatDuration } from '../shared/analytics';
import type { SiteCategory, WeeklyReportSummary } from '../shared/types';

interface WeeklyReportCardProps {
  report: WeeklyReportSummary;
}

const CATEGORY_LABELS: Record<SiteCategory, string> = {
  video: 'Video Feeds',
  social: 'Social Feeds',
  forum: 'Discussion Forums',
  news: 'News & Articles',
  other: 'Distraction Sites',
};

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function renderReportCanvas(
  report: WeeklyReportSummary,
  privacyMode: boolean
): HTMLCanvasElement {
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Light Minimal off-white canvas with soft lavender card
  ctx.fillStyle = '#FAFAFC';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#FFFFFF';
  roundRect(ctx, 64, 64, width - 128, height - 128, 36);
  ctx.fill();

  ctx.strokeStyle = '#E6E4F0';
  ctx.lineWidth = 3;
  roundRect(ctx, 64, 64, width - 128, height - 128, 36);
  ctx.stroke();

  // Brand Title
  ctx.fillStyle = '#6D4AFF';
  ctx.font = '700 26px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('FOCUSFORGE', 124, 152);

  ctx.fillStyle = '#181826';
  ctx.font = '700 58px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('Weekly Focus Receipt', 124, 224);

  ctx.fillStyle = '#5A5872';
  ctx.font = '500 26px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(`${report.weekStart}  to  ${report.weekEnd}`, 124, 272);

  // Divider
  ctx.strokeStyle = '#E6E4F0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(124, 316);
  ctx.lineTo(width - 124, 316);
  ctx.stroke();

  // Primary Highlight Row
  const statBoxes = [
    {
      label: 'Tracked scrolling',
      value: formatDuration(report.totalSeconds),
      sub:
        report.deltaPercent !== null
          ? `${report.deltaPercent > 0 ? '+' : ''}${report.deltaPercent}% vs last week`
          : 'First tracked week',
    },
    {
      label: 'Est. time reclaimed',
      value: `${report.estimatedMinutesReclaimed}m`,
      sub: `${report.nudgesHonored} of ${report.nudgesShown} nudges honored`,
    },
    {
      label: 'Peak scroll window',
      value: report.peakHourWindow,
      sub: `${report.calmDaysCount} / 7 calm budget days`,
    },
  ];

  const boxW = 264;
  statBoxes.forEach((box, idx) => {
    const bx = 124 + idx * (boxW + 20);
    const by = 356;
    ctx.fillStyle = '#F3F2F8';
    roundRect(ctx, bx, by, boxW, 188, 22);
    ctx.fill();

    ctx.fillStyle = '#5A5872';
    ctx.font = '500 22px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(box.label, bx + 24, by + 48);

    ctx.fillStyle = '#181826';
    ctx.font = '700 40px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(box.value, bx + 24, by + 108);

    ctx.fillStyle = '#6D4AFF';
    ctx.font = '500 20px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(box.sub, bx + 24, by + 152);
  });

  // 7-day bar chart
  ctx.fillStyle = '#181826';
  ctx.font = '600 28px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('Daily Attention Rhythm', 124, 624);

  const maxDaySec = Math.max(60, ...report.dailyTotals.map((d) => d.seconds));
  const chartBaseY = 850;
  const maxBarH = 175;
  report.dailyTotals.forEach((day, idx) => {
    const colX = 136 + idx * 116;
    const barH = Math.max(10, Math.round((day.seconds / maxDaySec) * maxBarH));
    ctx.fillStyle = day.seconds > 0 ? '#6D4AFF' : '#E6E4F0';
    roundRect(ctx, colX, chartBaseY - barH, 64, barH, 12);
    ctx.fill();

    ctx.fillStyle = '#5A5872';
    ctx.font = '500 22px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(day.label, colX + 10, chartBaseY + 38);
  });

  // Top tracked breakdown
  ctx.fillStyle = '#181826';
  ctx.font = '600 28px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(
    privacyMode ? 'Top Categories (Privacy Masked)' : 'Top Tracked Sites',
    124,
    968
  );

  const rows = report.siteBreakdowns.slice(0, 3);
  if (rows.length === 0) {
    ctx.fillStyle = '#76748E';
    ctx.font = '400 24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText('No tracked distraction time recorded this week yet.', 124, 1028);
  } else {
    rows.forEach((site, idx) => {
      const ry = 1004 + idx * 68;
      ctx.fillStyle = '#F3F2F8';
      roundRect(ctx, 124, ry, width - 248, 54, 14);
      ctx.fill();

      const label = privacyMode
        ? CATEGORY_LABELS[site.category]
        : `${site.displayName} (${site.domain})`;
      ctx.fillStyle = '#181826';
      ctx.font = '600 24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(label, 148, ry + 35);

      ctx.fillStyle = '#6D4AFF';
      ctx.font = '600 24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      const valText = formatDuration(site.totalSeconds);
      const metrics = ctx.measureText(valText);
      ctx.fillText(valText, width - 148 - metrics.width, ry + 35);
    });
  }

  // Footer
  ctx.fillStyle = '#76748E';
  ctx.font = '500 22px "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(
    'Gentle nudges over hard blocks · FocusForge',
    124,
    1246
  );

  return canvas;
}

export function WeeklyReportCard({ report }: WeeklyReportCardProps) {
  const [privacyMode, setPrivacyMode] = useState(false);
  const [copyStatus, setCopyStatus] = useState<string | null>(null);

  const maxDaySeconds = Math.max(60, ...report.dailyTotals.map((d) => d.seconds));

  function handleDownloadPng() {
    const canvas = renderReportCanvas(report, privacyMode);
    const link = document.createElement('a');
    link.download = `focusforge-report-${report.weekEnd}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  async function handleCopyImage() {
    const canvas = renderReportCanvas(report, privacyMode);
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png')
      );
      if (!blob) throw new Error('Failed to encode image');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopyStatus('Copied report card image to clipboard');
      setTimeout(() => setCopyStatus(null), 3000);
    } catch {
      setCopyStatus('Clipboard blocked — use Download PNG instead');
      setTimeout(() => setCopyStatus(null), 3500);
    }
  }

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#181826]">
            Weekly Distraction Report
          </h2>
          <p className="text-sm text-[#5A5872] mt-0.5 tabular-nums">
            {report.weekStart} to {report.weekEnd} · Ready to share with study groups or teammates
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setPrivacyMode((p) => !p)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#E6E4F0] hover:bg-[#F3F2F8] text-xs font-semibold text-[#181826] cursor-pointer transition-colors"
          >
            {privacyMode ? (
              <EyeOff className="w-3.5 h-3.5 text-[#6D4AFF]" />
            ) : (
              <Eye className="w-3.5 h-3.5 text-[#5A5872]" />
            )}
            {privacyMode ? 'Privacy Mask: On' : 'Mask Site Names'}
          </button>

          <button
            type="button"
            onClick={handleCopyImage}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-[#E6E4F0] hover:bg-[#F3F2F8] text-xs font-semibold text-[#181826] cursor-pointer transition-colors"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy Card
          </button>

          <button
            type="button"
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#6D4AFF] hover:bg-[#5B38E8] text-white text-xs font-semibold cursor-pointer transition-colors shadow-[0_2px_8px_rgba(109,74,255,0.22)]"
          >
            <Download className="w-3.5 h-3.5" />
            Download PNG
          </button>
        </div>
      </div>

      {copyStatus && (
        <div className="text-xs px-3.5 py-2 rounded-lg bg-[#F2EEFF] border border-[#DCD3FF] text-[#4C2EC4]">
          {copyStatus}
        </div>
      )}

      {/* Split Layout: Live Shareable Card Preview + Weekly Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Shareable Card Visual */}
        <div className="lg:col-span-7 rounded-2xl bg-white text-[#181826] p-7 border border-[#E6E4F0] shadow-[0_8px_28px_rgba(24,22,42,0.06)]">
          <div className="flex items-start justify-between gap-4 pb-5 border-b border-[#E6E4F0]">
            <div>
              <div className="flex items-center gap-2 text-[#6D4AFF] text-xs font-semibold tracking-wider uppercase">
                <Share2 className="w-3.5 h-3.5" />
                Weekly Focus Receipt
              </div>
              <h3 className="text-2xl font-bold tracking-tight mt-1">
                {formatDuration(report.totalSeconds)} tracked
              </h3>
              <p className="text-xs text-[#5A5872] mt-1 tabular-nums">
                {report.deltaPercent !== null
                  ? `${report.deltaPercent > 0 ? '+' : ''}${report.deltaPercent}% compared to previous 7 days`
                  : 'Baseline week recorded'}
              </p>
            </div>
            <div className="text-right tabular-nums">
              <div className="text-xs text-[#5A5872]">Est. reclaimed</div>
              <div className="text-2xl font-bold text-[#6D4AFF]">
                {report.estimatedMinutesReclaimed}m
              </div>
              <div className="text-[11px] text-[#5A5872]">
                {report.nudgesHonored}/{report.nudgesShown} nudges honored
              </div>
            </div>
          </div>

          {/* 7-day Rhythm */}
          <div className="py-6 border-b border-[#E6E4F0]">
            <div className="flex items-center justify-between text-xs text-[#5A5872] mb-4">
              <span>Daily scrolling rhythm</span>
              <span className="tabular-nums">Peak window: {report.peakHourWindow}</span>
            </div>
            <div className="grid grid-cols-7 gap-3 items-end h-32">
              {report.dailyTotals.map((day) => {
                const pct = Math.max(
                  6,
                  Math.round((day.seconds / maxDaySeconds) * 100)
                );
                return (
                  <div
                    key={day.date}
                    className="flex flex-col items-center gap-2 h-full justify-end"
                  >
                    <span className="text-[11px] text-[#5A5872] tabular-nums">
                      {day.seconds > 0 ? formatDuration(day.seconds) : '—'}
                    </span>
                    <div className="w-full max-w-[36px] bg-[#F3F2F8] rounded-lg h-20 flex items-end overflow-hidden">
                      <div
                        className={`w-full rounded-lg transition-all ${
                          day.seconds > 0 ? 'bg-[#6D4AFF]' : 'bg-[#E6E4F0]'
                        }`}
                        style={{ height: `${pct}%` }}
                      />
                    </div>
                    <span className="text-xs text-[#5A5872]">{day.label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Top Distraction Traps */}
          <div className="pt-5 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-[#5A5872]">
              <span>
                {privacyMode ? 'Top categories (masked)' : 'Top tracked sites'}
              </span>
              <span className="tabular-nums">{report.calmDaysCount}/7 calm days</span>
            </div>

            {report.siteBreakdowns.length === 0 ? (
              <p className="text-sm text-[#5A5872] py-3">
                Browse any tracked site to populate your weekly receipt.
              </p>
            ) : (
              report.siteBreakdowns.slice(0, 4).map((site) => (
                <div
                  key={site.siteId}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#FAFAFC] border border-[#E6E4F0] text-sm"
                >
                  <div>
                    <span className="font-semibold text-[#181826]">
                      {privacyMode
                        ? CATEGORY_LABELS[site.category]
                        : site.displayName}
                    </span>
                    {!privacyMode && (
                      <span className="text-xs text-[#76748E] ml-2">
                        {site.domain}
                      </span>
                    )}
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="font-semibold text-[#6D4AFF]">
                      {formatDuration(site.totalSeconds)}
                    </span>
                    <span className="text-xs text-[#76748E] ml-2">
                      · ~{Math.round(site.scrollPixels / 900)} screens
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Companion Insights */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl bg-white border border-[#E6E4F0] shadow-[0_4px_16px_rgba(24,22,42,0.05)] p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#181826]">
              <Sparkles className="w-4 h-4 text-[#6D4AFF]" />
              How your weekly report works
            </div>
            <p className="text-sm text-[#5A5872] leading-relaxed">
              Every Sunday evening, FocusForge summarizes your active scrolling time, peak late-night traps, and moments you chose to close a tab after a gentle nudge.
            </p>
            <ul className="text-sm text-[#5A5872] space-y-2 pt-1 list-disc pl-5">
              <li>
                <strong className="text-[#181826]">Honor rate:</strong>{' '}
                <span className="tabular-nums">{report.honorRatePercent}%</span> of nudges led to wrapping up the tab.
              </li>
              <li>
                <strong className="text-[#181826]">Top trigger:</strong>{' '}
                {report.topSite
                  ? `${report.topSite.displayName} (${formatDuration(report.topSite.totalSeconds)})`
                  : 'None recorded yet'}
              </li>
              <li>
                <strong className="text-[#181826]">Share safely:</strong> Toggle{' '}
                <em>Mask Site Names</em> before copying to post in accountability channels.
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
