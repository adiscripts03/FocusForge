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
    bg: 'bg-[#EEF6F2]',
    text: 'text-[#174937]',
    border: 'border-[#B7D7C8]',
  },
  POTENTIALLY_RELEVANT: {
    label: 'Potentially Relevant',
    bg: 'bg-[#EEF6F2]',
    text: 'text-[#1F5E48]',
    border: 'border-[#CBE2D6]',
  },
  POSSIBLE_DISTRACTION: {
    label: 'Possible Distraction',
    bg: 'bg-[#FFF6EB]',
    text: 'text-[#8F5207]',
    border: 'border-[#E9C99B]',
  },
  STRONG_DISTRACTION: {
    label: 'Likely Distracting',
    bg: 'bg-[#FDF2F0]',
    text: 'text-[#9E2A1B]',
    border: 'border-[#EAB8AE]',
  },
  UNKNOWN: {
    label: 'Neutral / Unknown',
    bg: 'bg-[#EFECE3]',
    text: 'text-[#4A6156]',
    border: 'border-[#E4DFD3]',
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
      <section className="rounded-2xl bg-[#14261E] text-[#F7F5F0] p-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-[11px] font-semibold text-[#B7C4BC]">
              <span
                className={`w-2 h-2 rounded-full ${
                  isPaused ? 'bg-[#E59A2B]' : 'bg-[#34D399]'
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
                  className="flex-1 min-w-0 rounded-lg bg-white/10 border border-white/25 px-2.5 py-1.5 text-xs text-white"
                  autoFocus
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="px-2.5 py-1.5 rounded-lg bg-[#F7F5F0] text-[#14261E] text-xs font-semibold cursor-pointer"
                >
                  Save
                </button>
              </form>
            ) : (
              <div className="mt-1 flex items-start gap-1.5">
                <p className="text-sm font-semibold leading-snug line-clamp-2 flex-1">
                  {session.intention}
                </p>
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  title="Edit intention"
                  className="text-[#B7C4BC] hover:text-white p-1 rounded cursor-pointer shrink-0"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="text-right shrink-0 tabular-nums">
            <div className="text-2xl font-bold leading-none">
              {formatCountdown(remainingSeconds)}
            </div>
            <div className="text-[11px] text-[#B7C4BC] mt-1">
              {formatDuration(elapsedSeconds)} elapsed
            </div>
          </div>
        </div>

        <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
          <div
            className="h-full rounded-full bg-[#34D399] transition-all duration-500"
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
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#F7F5F0] hover:bg-[#EAE5D9] text-[#14261E] text-xs font-semibold cursor-pointer"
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
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-[#F7F5F0] text-xs font-semibold cursor-pointer"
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
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C84B31] hover:bg-[#AD3E26] text-white text-xs font-semibold cursor-pointer"
          >
            <Square className="w-3 h-3 fill-current" />
            End &amp; Report
          </button>
        </div>
      </section>

      {/* Current Tab Classification */}
      <section className="rounded-xl bg-white border border-[#E4DFD3] p-3.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[#4A6156] inline-flex items-center gap-1.5 truncate">
            <Compass className="w-3.5 h-3.5 shrink-0 text-[#1F5E48]" />
            {liveStatus.currentDomain ?? 'Current tab'}
          </span>
          <span
            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${clsStyle.bg} ${clsStyle.text} ${clsStyle.border}`}
          >
            {clsStyle.label}
          </span>
        </div>

        <p className="text-xs text-[#4A6156] leading-relaxed">
          {liveStatus.currentMatch?.explanation ??
            'Monitoring active browser tabs locally against your stated intention.'}
        </p>
      </section>

      {/* Live Metrics Grid */}
      <section className="grid grid-cols-2 gap-2.5 tabular-nums">
        <div className="rounded-xl bg-white border border-[#E4DFD3] p-3">
          <div className="text-[11px] text-[#4A6156]">On-task time</div>
          <div className="text-base font-bold text-[#1F5E48] mt-0.5">
            {formatDuration(liveStatus.onTaskSeconds)}
          </div>
        </div>
        <div className="rounded-xl bg-white border border-[#E4DFD3] p-3">
          <div className="text-[11px] text-[#4A6156]">Off-task time</div>
          <div className="text-base font-bold text-[#C84B31] mt-0.5">
            {formatDuration(liveStatus.offTaskSeconds)}
          </div>
        </div>
        <div className="rounded-xl bg-white border border-[#E4DFD3] p-3 flex items-center justify-between">
          <div>
            <div className="text-[11px] text-[#4A6156]">Distractions</div>
            <div className="text-base font-bold text-[#14261E] mt-0.5">
              {session.distractionEvents.length}
            </div>
          </div>
          <ShieldAlert className="w-4 h-4 text-[#C97A16]" />
        </div>
        <div className="rounded-xl bg-white border border-[#E4DFD3] p-3 flex items-center justify-between">
          <div>
            <div className="text-[11px] text-[#4A6156]">Recoveries</div>
            <div className="text-base font-bold text-[#14261E] mt-0.5">
              {session.recoveryEvents.length}
            </div>
          </div>
          <CheckCircle2 className="w-4 h-4 text-[#1F5E48]" />
        </div>
      </section>
    </div>
  );
}
