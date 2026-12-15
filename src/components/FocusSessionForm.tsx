import { useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Globe,
  Play,
  Plus,
  Shield,
  Sparkles,
  X,
} from 'lucide-react';
import {
  FOCUS_DURATION_PRESETS,
  INTENTION_EXAMPLES,
  normalizeSessionWebsite,
} from '../shared/focusSession';
import type { FocusSession, InterventionMode } from '../shared/types';

interface FocusSessionFormProps {
  compact?: boolean;
  existingSession?: FocusSession | null;
  onStartSession: (params: {
    intention: string;
    websites: string[];
    durationMinutes: number;
    interventionMode: InterventionMode;
    strictBlockingEnabled: boolean;
    replaceExisting?: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  onCancel?: () => void;
}

const MODE_DESCRIPTIONS: Record<
  InterventionMode,
  { label: string; desc: string }
> = {
  gentle: {
    label: 'Gentle',
    desc: 'Occasional calm reminders after longer drift.',
  },
  balanced: {
    label: 'Balanced',
    desc: 'Warns when sustained distraction is detected.',
  },
  strict: {
    label: 'Strict',
    desc: 'Earlier warnings with optional temporary page blocking.',
  },
};

export function FocusSessionForm({
  compact = false,
  existingSession,
  onStartSession,
  onCancel,
}: FocusSessionFormProps) {
  const [intention, setIntention] = useState('');
  const [websiteInput, setWebsiteInput] = useState('');
  const [websites, setWebsites] = useState<string[]>([]);
  const [durationPreset, setDurationPreset] = useState<number | 'custom'>(45);
  const [customMinutes, setCustomMinutes] = useState(35);
  const [interventionMode, setInterventionMode] =
    useState<InterventionMode>('balanced');
  const [strictBlockingEnabled, setStrictBlockingEnabled] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectedDuration =
    durationPreset === 'custom'
      ? Math.max(5, Math.min(240, customMinutes || 25))
      : durationPreset;

  function handleAddWebsite() {
    const raw = websiteInput.trim();
    if (!raw) return;

    // Allow comma-separated entry too
    const parts = raw
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);

    const added: string[] = [];
    for (const part of parts) {
      const normalized = normalizeSessionWebsite(part);
      if (!normalized) {
        setError(
          `Could not parse "${part}". Try a domain like leetcode.com or github.com.`
        );
        return;
      }
      if (!websites.includes(normalized) && !added.includes(normalized)) {
        added.push(normalized);
      }
    }

    setWebsites((prev) => [...prev, ...added]);
    setWebsiteInput('');
    setError(null);
  }

  function handleRemoveWebsite(site: string) {
    setWebsites((prev) => prev.filter((item) => item !== site));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (intention.trim().length < 3) {
      setError('Tell FocusForge what you plan to accomplish first.');
      return;
    }

    if (existingSession && !confirmReplace) {
      setConfirmReplace(true);
      return;
    }

    // Auto-commit typed website if user forgot to press Add
    let finalWebsites = [...websites];
    if (websiteInput.trim()) {
      const normalized = normalizeSessionWebsite(websiteInput.trim());
      if (normalized && !finalWebsites.includes(normalized)) {
        finalWebsites.push(normalized);
      }
    }

    setSubmitting(true);
    try {
      const res = await onStartSession({
        intention: intention.trim(),
        websites: finalWebsites,
        durationMinutes: selectedDuration,
        interventionMode,
        strictBlockingEnabled:
          interventionMode === 'strict' && strictBlockingEnabled,
        replaceExisting: Boolean(existingSession),
      });
      if (!res.ok && res.error) {
        setError(res.error);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className={compact ? 'space-y-3.5' : 'space-y-6'}
    >
      {/* A. Task Intention */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="dg-focus-intention"
            className="text-xs font-semibold text-[#181826]"
          >
            What are you planning to accomplish?
          </label>
          <span className="text-[11px] text-[#76748E]">
            Guides intent matching
          </span>
        </div>

        <textarea
          id="dg-focus-intention"
          rows={compact ? 2 : 3}
          value={intention}
          onChange={(e) => {
            setIntention(e.target.value);
            if (error) setError(null);
          }}
          placeholder="e.g. Understand Dynamic Programming and solve 3 LeetCode problems."
          className="w-full rounded-xl bg-white border border-[#E6E4F0] px-3.5 py-2.5 text-sm text-[#181826] placeholder:text-[#76748E] resize-none leading-relaxed shadow-[0_1px_2px_rgba(24,22,42,0.03)]"
        />

        {!compact && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-[#5A5872] inline-flex items-center gap-1 mr-1">
              <Sparkles className="w-3 h-3 text-[#6D4AFF]" />
              Examples:
            </span>
            {INTENTION_EXAMPLES.slice(0, 3).map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => setIntention(ex)}
                className="text-[11px] px-2.5 py-1 rounded-full bg-[#F3F2F8] hover:bg-[#E8E5F4] text-[#181826] cursor-pointer transition-colors"
              >
                {ex}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* B. Required / Expected Websites */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="dg-focus-website"
            className="text-xs font-semibold text-[#181826] inline-flex items-center gap-1.5"
          >
            <Globe className="w-3.5 h-3.5 text-[#6D4AFF]" />
            Websites for this task
          </label>
          <span className="text-[11px] text-[#76748E]">
            Context helper, not a strict lock
          </span>
        </div>

        <div className="flex gap-2">
          <input
            id="dg-focus-website"
            type="text"
            value={websiteInput}
            onChange={(e) => {
              setWebsiteInput(e.target.value);
              if (error) setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddWebsite();
              }
            }}
            placeholder="leetcode.com, youtube.com, github.com"
            className="flex-1 min-w-0 rounded-xl bg-white border border-[#E6E4F0] px-3 py-2 text-xs text-[#181826] placeholder:text-[#76748E] shadow-[0_1px_2px_rgba(24,22,42,0.03)]"
          />
          <button
            type="button"
            onClick={handleAddWebsite}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#F3F2F8] hover:bg-[#E8E5F4] text-[#181826] text-xs font-semibold cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
        </div>

        {websites.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {websites.map((site) => (
              <span
                key={site}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-[#E6E4F0] text-xs font-medium text-[#181826] shadow-[0_1px_2px_rgba(24,22,42,0.03)]"
              >
                {site}
                <button
                  type="button"
                  onClick={() => handleRemoveWebsite(site)}
                  aria-label={`Remove ${site}`}
                  className="text-[#76748E] hover:text-[#C83E4D] cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        ) : (
          <p className="text-[11px] text-[#76748E]">
            Optional: add sites you plan to use. Useful outside sites (like Stack Overflow or docs) are never blocked.
          </p>
        )}
      </div>

      {/* C. Session Duration */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-[#181826] inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[#6D4AFF]" />
            Session duration
          </span>
          <span className="text-xs font-semibold text-[#6D4AFF] tabular-nums">
            {selectedDuration} minutes
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {FOCUS_DURATION_PRESETS.map((mins) => (
            <button
              key={mins}
              type="button"
              onClick={() => setDurationPreset(mins)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold tabular-nums border cursor-pointer transition-colors ${
                durationPreset === mins
                  ? 'bg-[#6D4AFF] border-[#6D4AFF] text-white shadow-[0_2px_8px_rgba(109,74,255,0.22)]'
                  : 'bg-white border-[#E6E4F0] text-[#181826] hover:bg-[#F3F2F8]'
              }`}
            >
              {mins}m
            </button>
          ))}
          <button
            type="button"
            onClick={() => setDurationPreset('custom')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
              durationPreset === 'custom'
                ? 'bg-[#6D4AFF] border-[#6D4AFF] text-white shadow-[0_2px_8px_rgba(109,74,255,0.22)]'
                : 'bg-white border-[#E6E4F0] text-[#181826] hover:bg-[#F3F2F8]'
            }`}
          >
            Custom
          </button>
          {durationPreset === 'custom' && (
            <input
              type="number"
              min={5}
              max={240}
              value={customMinutes}
              onChange={(e) => setCustomMinutes(Number(e.target.value) || 5)}
              aria-label="Custom session minutes"
              className="w-20 rounded-lg bg-white border border-[#E6E4F0] px-2.5 py-1 text-xs font-semibold tabular-nums"
            />
          )}
        </div>
      </div>

      {/* D. Intervention Preference */}
      <div className="space-y-2">
        <span className="text-xs font-semibold text-[#181826] inline-flex items-center gap-1.5">
          <Shield className="w-3.5 h-3.5 text-[#6D4AFF]" />
          Intervention preference
        </span>

        <div className="grid grid-cols-3 gap-2">
          {(['gentle', 'balanced', 'strict'] as InterventionMode[]).map(
            (mode) => {
              const active = interventionMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setInterventionMode(mode)}
                  className={`text-left p-2.5 rounded-xl border cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#F2EEFF] border-[#C4B5FD] text-[#181826]'
                      : 'bg-white border-[#E6E4F0] text-[#5A5872] hover:bg-[#F3F2F8]'
                  }`}
                >
                  <div className="text-xs font-semibold text-[#181826]">
                    {MODE_DESCRIPTIONS[mode].label}
                  </div>
                  {!compact && (
                    <div className="text-[11px] text-[#5A5872] mt-0.5 leading-snug">
                      {MODE_DESCRIPTIONS[mode].desc}
                    </div>
                  )}
                </button>
              );
            }
          )}
        </div>

        {compact && (
          <p className="text-[11px] text-[#5A5872]">
            {MODE_DESCRIPTIONS[interventionMode].desc}
          </p>
        )}

        {interventionMode === 'strict' && (
          <label className="flex items-start gap-2 p-2.5 rounded-xl bg-[#FFF7EB] border border-[#F1D5A8] text-xs text-[#7B4608] cursor-pointer">
            <input
              type="checkbox"
              checked={strictBlockingEnabled}
              onChange={(e) => setStrictBlockingEnabled(e.target.checked)}
              className="mt-0.5 accent-[#6D4AFF]"
            />
            <span>
              Confirm temporary blocking on strong distractions until I return to work or override.
            </span>
          </label>
        )}
      </div>

      {error && (
        <div className="text-xs px-3 py-2 rounded-xl bg-[#FDF1F2] border border-[#F1C2C7] text-[#A32937]">
          {error}
        </div>
      )}

      {confirmReplace && existingSession && (
        <div className="p-3 rounded-xl bg-[#FFF7EB] border border-[#F1D5A8] text-xs text-[#7B4608] space-y-2">
          <div className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="w-3.5 h-3.5" />
            A focus session is already active
          </div>
          <p>
            Starting a new session will save and close “{existingSession.intention}”.
          </p>
        </div>
      )}

      <div className="flex items-center gap-2 pt-1">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-2.5 rounded-xl bg-white border border-[#E6E4F0] hover:bg-[#F3F2F8] text-xs font-semibold text-[#181826] cursor-pointer"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#6D4AFF] hover:bg-[#5B38E8] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer transition-colors shadow-[0_4px_14px_rgba(109,74,255,0.25)]"
        >
          <Play className="w-4 h-4" />
          {confirmReplace ? 'Replace & Start Focus Session' : 'Start Focus Session'}
        </button>
      </div>
    </form>
  );
}
