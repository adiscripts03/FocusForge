import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Edit3,
  Pause,
  Play,
  ShieldAlert,
  Square,
} from 'lucide-react';
import { formatDuration } from '../shared/analytics';
import {
  getEffectiveElapsedSeconds,
  getRemainingSeconds,
} from '../shared/focusSession';
import type {
  ActiveFocusLiveStatus,
  IntentClassification,
} from '../shared/types';

interface ActiveFocusDashboardProps {
  liveStatus: ActiveFocusLiveStatus;
  compact?: boolean;
  onPause: () => Promise<void>;
  onResume: () => Promise<void>;
  onEnd: () => Promise<void>;
  onUpdateIntention: (newIntention: string) => Promise<void>;
}

const CLASSIFICATION_STYLES: Record<
  IntentClassification,
  { label: string; bg: string; text: string; border: string }
> = {
  ON_TASK: {
    label: 'On Task',
    bg: 'bg-[#ECF8F3]',
    text: 'text-[#1E7E5A]',
    border: 'border-[#BEE5D4]',
  },
  POTENTIALLY_RELEVANT: {
    label: 'Potentially Relevant',
    bg: 'bg-[#F2EEFF]',
    text: 'text-[#4C2EC4]',
    border: 'border-[#DCD3FF]',
  },
  POSSIBLE_DISTRACTION: {
    label: 'Possible Distraction',
    bg: 'bg-[#FFF7EB]',
    text: 'text-[#9C570A]',
    border: 'border-[#F1D5A8]',
  },
  STRONG_DISTRACTION: {
    label: 'Likely Distracting',
    bg: 'bg-[#FDF1F2]',
    text: 'text-[#A32937]',
    border: 'border-[#F1C2C7]',
  },
  UNKNOWN: {
    label: 'Neutral / Unknown',
    bg: 'bg-[#F3F2F8]',
    text: 'text-[#5A5872]',
    border: 'border-[#E6E4F0]',
  },
};

function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, totalSeconds);
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function ActiveFocusDashboard({
  liveStatus,
  compact = false,
  onPause,
  onResume,
  onEnd,
  onUpdateIntention,
}: ActiveFocusDashboardProps) {
  const session = liveStatus.session;
  const [now, setNow] = useState(() => Date.now());
  const [editing, setEditing] = useState(false);
  const [draftIntention, setDraftIntention] = useState(session?.intention ?? '');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setDraftIntention(session?.intention ?? '');
  }, [session?.intention]);

  // Smooth 1s UI ticker computed strictly from persisted timestamps
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  if (!session) return null;

  const remainingSeconds = getRemainingSeconds(session, now);
  const elapsedSeconds = getEffectiveElapsedSeconds(session, now);
  const totalSeconds = Math.max(60, session.durationMinutes * 60);
  const progressPct = Math.min(100, Math.round((elapsedSeconds / totalSeconds) * 100));
  const isPaused = session.status === 'paused';

  const cls: IntentClassification =
    liveStatus.currentMatch?.classification ?? 'UNKNOWN';
  const clsStyle = CLASSIFICATION_STYLES[cls];

  async function handleSaveIntention(e: React.FormEvent) {
    e.preventDefault();
    if (draftIntention.trim().length < 3) return;
    setBusy(true);
    try {
      await onUpdateIntention(draftIntention.trim());
      setEditing(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={compact ? 'space-y-3' : 'space-y-5'}>
      {/* Session Header & Timer Card */}
      <section className="rounded-2xl bg-white border border-[#E6E4F0] shadow-[0_4px_16px_rgba(24,22,42,0.05)] p-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-[11px] font-semibold text-[#5A5872]">
              <span
                className={`w-2 h-2 rounded-full ${
                  isPaused ? 'bg-[#B86B11]' : 'bg-[#6D4AFF]'
                }`}
              />
              <span>
                {isPaused ? 'Session paused' : 'Focus session active'} ·{' '}
                {session.interventionMode}
              </span>
            </div>

            {editing ? (
              <form onSubmit={handleSaveIntention} className="mt-2 flex gap-1.5">
                <input
                  type="text"
                  value={draftIntention}
                  onChange={(e) => setDraftIntention(e.target.value)}
                  className="flex-1 min-w-0 rounded-lg bg-[#FAFAFC] border border-[#C4B5FD] px-2.5 py-1.5 text-xs text-[#181826]"
                  autoFocus
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="px-2.5 py-1.5 rounded-lg bg-[#6D4AFF] text-white text-xs font-semibold cursor-pointer"
                >
                  Save
                </button>
              </form>
            ) : (
              <div className="mt-1 flex items-start gap-1.5">
                <p className="text-sm font-semibold leading-snug text-[#181826] line-clamp-2 flex-1">
                  {session.intention}
                </p>
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  title="Edit intention"
                  className="text-[#76748E] hover:text-[#181826] p-1 rounded cursor-pointer shrink-0"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="text-right shrink-0 tabular-nums">
            <div className="text-2xl font-bold leading-none text-[#181826]">
              {formatCountdown(remainingSeconds)}
            </div>
            <div className="text-[11px] text-[#76748E] mt-1">
              {formatDuration(elapsedSeconds)} elapsed
            </div>
          </div>
        </div>

        <div className="h-1.5 w-full rounded-full bg-[#F3F2F8] overflow-hidden">
          <div
            className="h-full rounded-full bg-[#6D4AFF] transition-all duration-500"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="flex items-center gap-2 pt-0.5">
          {isPaused ? (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onResume();
                } finally {
                  setBusy(false);
                }
              }}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#6D4AFF] hover:bg-[#5B38E8] text-white text-xs font-semibold cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              Resume session
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onPause();
                } finally {
                  setBusy(false);
                }
              }}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#F3F2F8] hover:bg-[#E8E5F4] text-[#181826] text-xs font-semibold cursor-pointer"
            >
              <Pause className="w-3.5 h-3.5" />
              Pause
            </button>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onEnd();
              } finally {
                setBusy(false);
              }
            }}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FDF1F2] hover:bg-[#F9DDE0] border border-[#F1C2C7] text-[#A32937] text-xs font-semibold cursor-pointer"
          >
            <Square className="w-3 h-3 fill-current" />
            End &amp; Report
          </button>
        </div>
      </section>

      {/* Current Tab Classification */}
      <section className="rounded-xl bg-white border border-[#E6E4F0] shadow-[0_1px_4px_rgba(24,22,42,0.03)] p-3.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[#5A5872] inline-flex items-center gap-1.5 truncate">
            <Compass className="w-3.5 h-3.5 shrink-0 text-[#6D4AFF]" />
            {liveStatus.currentDomain ?? 'Current tab'}
          </span>
          <span
            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${clsStyle.bg} ${clsStyle.text} ${clsStyle.border}`}
          >
            {clsStyle.label}
          </span>
        </div>

        <p className="text-xs text-[#5A5872] leading-relaxed">
          {liveStatus.currentMatch?.explanation ??
            'Monitoring active browser tabs locally against your stated intention.'}
        </p>
      </section>

      {/* Live Metrics Grid */}
      <section className="grid grid-cols-2 gap-2.5 tabular-nums">
        <div className="rounded-xl bg-white border border-[#E6E4F0] p-3 shadow-[0_1px_3px_rgba(24,22,42,0.03)]">
          <div className="text-[11px] text-[#5A5872]">On-task time</div>
          <div className="text-base font-bold text-[#1E7E5A] mt-0.5">
            {formatDuration(liveStatus.onTaskSeconds)}
          </div>
        </div>
        <div className="rounded-xl bg-white border border-[#E6E4F0] p-3 shadow-[0_1px_3px_rgba(24,22,42,0.03)]">
          <div className="text-[11px] text-[#5A5872]">Off-task time</div>
          <div className="text-base font-bold text-[#C83E4D] mt-0.5">
            {formatDuration(liveStatus.offTaskSeconds)}
          </div>
        </div>
        <div className="rounded-xl bg-white border border-[#E6E4F0] p-3 shadow-[0_1px_3px_rgba(24,22,42,0.03)] flex items-center justify-between">
          <div>
            <div className="text-[11px] text-[#5A5872]">Distractions</div>
            <div className="text-base font-bold text-[#181826] mt-0.5">
              {session.distractionEvents.length}
            </div>
          </div>
          <ShieldAlert className="w-4 h-4 text-[#B86B11]" />
        </div>
        <div className="rounded-xl bg-white border border-[#E6E4F0] p-3 shadow-[0_1px_3px_rgba(24,22,42,0.03)] flex items-center justify-between">
          <div>
            <div className="text-[11px] text-[#5A5872]">Recoveries</div>
            <div className="text-base font-bold text-[#181826] mt-0.5">
              {session.recoveryEvents.length}
            </div>
          </div>
          <CheckCircle2 className="w-4 h-4 text-[#6D4AFF]" />
        </div>
      </section>
    </div>
  );
}
