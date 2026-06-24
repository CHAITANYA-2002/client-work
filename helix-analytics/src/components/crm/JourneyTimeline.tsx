import { useState, useMemo } from 'react';
import type { CaseJourneyStep, ActivityType } from '../../types';
import { completeJourneyStep } from '../../api/crm';
import EngagementScore from './EngagementScore';

// ─── Constants ──────────────────────────────────────────────────────

const STEP_STATUS_STYLES = {
  completed: {
    circle: 'bg-emerald-500 text-white border-emerald-500',
    line: 'bg-emerald-400',
    label: 'text-emerald-700 dark:text-emerald-400',
  },
  unlocked: {
    circle: 'bg-amber-400 text-white border-amber-400 ring-4 ring-amber-100 dark:ring-amber-900/40',
    line: 'bg-neutral-200 dark:bg-neutral-700',
    label: 'text-amber-700 dark:text-amber-400',
  },
  locked: {
    circle: 'bg-neutral-200 dark:bg-neutral-700 text-neutral-400 dark:text-neutral-500 border-neutral-300 dark:border-neutral-600',
    line: 'bg-neutral-200 dark:bg-neutral-700',
    label: 'text-neutral-400 dark:text-neutral-500',
  },
  skipped: {
    circle: 'bg-neutral-100 dark:bg-neutral-800 text-neutral-300 dark:text-neutral-600 border-dashed border-neutral-300 dark:border-neutral-600',
    line: 'bg-neutral-200 dark:bg-neutral-700',
    label: 'text-neutral-400 dark:text-neutral-500 line-through',
  },
};

const ACTIVITY_TYPE_OPTIONS: { value: ActivityType; label: string }[] = [
  { value: 'call', label: 'Call' },
  { value: 'email', label: 'Email' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'meeting', label: 'Meeting' },
  { value: 'note', label: 'Note' },
  { value: 'other', label: 'Other' },
];

const ENGAGEMENT_LABELS = ['', 'Cold', 'Low', 'Moderate', 'Engaged', 'Champion'];

// ─── Helpers ────────────────────────────────────────────────────────

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function daysFromNow(dateStr: string): string {
  const target = new Date(dateStr);
  target.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  if (diff > 0) return `In ${diff}d`;
  return `${Math.abs(diff)}d ago`;
}

// ─── Props ──────────────────────────────────────────────────────────

interface JourneyTimelineProps {
  steps: CaseJourneyStep[];
  caseId: number;
  onStepCompleted: () => void;
}

// ─── Component ──────────────────────────────────────────────────────

export default function JourneyTimeline({ steps, caseId, onStepCompleted }: JourneyTimelineProps) {
  const [expandedStepId, setExpandedStepId] = useState<number | null>(null);
  const [engagementScore, setEngagementScore] = useState<number>(0);
  const [activityType, setActivityType] = useState<ActivityType>('call');
  const [activityDescription, setActivityDescription] = useState('');
  const [selectedOutcome, setSelectedOutcome] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Auto-expand the first unlocked step
  const firstUnlockedId = useMemo(() => {
    const unlocked = steps.find(s => s.status === 'unlocked');
    return unlocked?.id ?? null;
  }, [steps]);

  const activeExpandedId = expandedStepId ?? firstUnlockedId;

  if (steps.length === 0) return null;

  const completedCount = steps.filter(s => s.status === 'completed').length;
  const progressPct = Math.round((completedCount / steps.length) * 100);

  const resetForm = () => {
    setEngagementScore(0);
    setActivityType('call');
    setActivityDescription('');
    setSelectedOutcome('');
    setNote('');
    setError('');
  };

  const handleToggle = (stepId: number) => {
    if (activeExpandedId === stepId) {
      setExpandedStepId(null);
    } else {
      setExpandedStepId(stepId);
      resetForm();
    }
  };

  const handleSubmit = async (stepId: number) => {
    if (!engagementScore || !activityDescription.trim()) return;
    setSubmitting(true);
    setError('');
    try {
      await completeJourneyStep(caseId, stepId, {
        engagement_score: engagementScore,
        activity_type: activityType,
        activity_description: activityDescription.trim(),
        outcome: selectedOutcome || undefined,
        note: note.trim() || undefined,
      });
      resetForm();
      setExpandedStepId(null);
      onStepCompleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to complete step');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mb-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
          Trial Journey
        </h4>
        <div className="flex items-center gap-2">
          <div className="w-24 h-1.5 rounded-full bg-neutral-200 dark:bg-neutral-700 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <span className="text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
            {completedCount}/{steps.length}
          </span>
        </div>
      </div>

      {/* Steps */}
      <div className="space-y-0">
        {steps.map((step, idx) => {
          const styles = STEP_STATUS_STYLES[step.status];
          const isExpanded = activeExpandedId === step.id;
          const isLast = idx === steps.length - 1;
          const isClickable = step.status === 'unlocked' || step.status === 'completed';

          return (
            <div key={step.id} className="relative flex gap-3">
              {/* Vertical connector line */}
              {!isLast && (
                <div
                  className={`absolute left-[13px] top-[28px] w-0.5 ${styles.line}`}
                  style={{ height: 'calc(100% - 12px)' }}
                />
              )}

              {/* Step circle */}
              <div className="relative z-10 flex-shrink-0 mt-0.5">
                <button
                  type="button"
                  onClick={() => isClickable && handleToggle(step.id)}
                  disabled={!isClickable}
                  className={`w-7 h-7 rounded-full border-2 flex items-center justify-center text-xs font-bold transition-all ${styles.circle} ${isClickable ? 'cursor-pointer hover:scale-110' : 'cursor-default'}`}
                >
                  {step.status === 'completed' ? (
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                    </svg>
                  ) : step.status === 'skipped' ? (
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 5l7 7-7 7M5 5l7 7-7 7" />
                    </svg>
                  ) : (
                    step.step_order
                  )}
                </button>
              </div>

              {/* Step content */}
              <div className={`flex-1 pb-4 ${isLast ? 'pb-0' : ''}`}>
                {/* Step header row */}
                <div
                  className={`flex items-center justify-between ${isClickable ? 'cursor-pointer' : ''}`}
                  onClick={() => isClickable && handleToggle(step.id)}
                >
                  <div className="flex items-center gap-2">
                    <span className={`text-sm font-medium ${step.status === 'locked' || step.status === 'skipped' ? 'text-neutral-400 dark:text-neutral-500' : 'text-neutral-900 dark:text-neutral-100'}`}>
                      {step.title}
                    </span>
                    {step.status === 'unlocked' && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300 animate-pulse">
                        CURRENT
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {step.engagement_score_at_completion && (
                      <EngagementScore score={step.engagement_score_at_completion} readonly size="sm" />
                    )}
                    <span className={`text-xs ${styles.label} tabular-nums`}>
                      {formatDate(step.target_date)}
                    </span>
                  </div>
                </div>

                {/* Completed summary (collapsed) */}
                {step.status === 'completed' && !isExpanded && (
                  <div className="mt-1 text-xs text-neutral-500 dark:text-neutral-400 flex items-center gap-2 flex-wrap">
                    {step.activity_outcome && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-400 font-medium">
                        {step.activity_outcome}
                      </span>
                    )}
                    {step.activity_description && (
                      <span className="truncate max-w-[200px]">{step.activity_description}</span>
                    )}
                    {step.completed_by_name && (
                      <span className="text-neutral-400 dark:text-neutral-500">by {step.completed_by_name}</span>
                    )}
                  </div>
                )}

                {/* Locked future step — show relative date */}
                {step.status === 'locked' && (
                  <p className="mt-0.5 text-xs text-neutral-400 dark:text-neutral-500">
                    {daysFromNow(step.target_date)}
                  </p>
                )}

                {/* Expanded: completed step detail */}
                {step.status === 'completed' && isExpanded && (
                  <div className="mt-2 p-3 rounded-lg bg-emerald-50/50 dark:bg-emerald-900/10 border border-emerald-100 dark:border-emerald-900/20 space-y-2">
                    {step.description && (
                      <p className="text-xs text-neutral-600 dark:text-neutral-400">{step.description}</p>
                    )}
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                      <span className="text-neutral-500 dark:text-neutral-400">
                        <span className="font-medium text-neutral-700 dark:text-neutral-300">Score:</span>{' '}
                        {ENGAGEMENT_LABELS[step.engagement_score_at_completion ?? 0] || step.engagement_score_at_completion}
                      </span>
                      {step.activity_type && (
                        <span className="text-neutral-500 dark:text-neutral-400">
                          <span className="font-medium text-neutral-700 dark:text-neutral-300">Via:</span>{' '}
                          {step.activity_type}
                        </span>
                      )}
                      {step.activity_outcome && (
                        <span className="text-neutral-500 dark:text-neutral-400">
                          <span className="font-medium text-neutral-700 dark:text-neutral-300">Outcome:</span>{' '}
                          {step.activity_outcome}
                        </span>
                      )}
                      {step.completed_by_name && (
                        <span className="text-neutral-500 dark:text-neutral-400">
                          <span className="font-medium text-neutral-700 dark:text-neutral-300">By:</span>{' '}
                          {step.completed_by_name}
                        </span>
                      )}
                      {step.completed_at && (
                        <span className="text-neutral-500 dark:text-neutral-400">
                          <span className="font-medium text-neutral-700 dark:text-neutral-300">On:</span>{' '}
                          {new Date(step.completed_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                        </span>
                      )}
                    </div>
                    {step.activity_description && (
                      <p className="text-xs text-neutral-600 dark:text-neutral-300 mt-1">{step.activity_description}</p>
                    )}
                    {step.note && (
                      <p className="text-xs text-neutral-500 dark:text-neutral-400 italic mt-1">Note: {step.note}</p>
                    )}
                  </div>
                )}

                {/* Expanded: unlocked step action card */}
                {step.status === 'unlocked' && isExpanded && (
                  <div className="mt-2 p-3 rounded-lg bg-amber-50/50 dark:bg-amber-900/10 border border-amber-100 dark:border-amber-900/20 space-y-3">
                    {/* Description */}
                    {step.description && (
                      <p className="text-xs text-neutral-600 dark:text-neutral-400">{step.description}</p>
                    )}

                    {/* Engagement criteria guide */}
                    {step.engagement_criteria && Object.keys(step.engagement_criteria).length > 0 && (
                      <div className="space-y-1">
                        <p className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">
                          Engagement Guide
                        </p>
                        <div className="grid grid-cols-1 gap-0.5">
                          {Object.entries(step.engagement_criteria).map(([score, desc]) => (
                            <div
                              key={score}
                              className={`flex items-start gap-2 text-xs py-0.5 px-1.5 rounded transition-colors ${
                                engagementScore === Number(score)
                                  ? 'bg-primary-100 dark:bg-primary-900/30 text-primary-800 dark:text-primary-200'
                                  : 'text-neutral-500 dark:text-neutral-400'
                              }`}
                            >
                              <span className="font-bold w-3 flex-shrink-0 text-right">{score}</span>
                              <span>{desc}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Engagement score picker */}
                    <div>
                      <label className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider block mb-1">
                        Engagement Score *
                      </label>
                      <EngagementScore
                        score={engagementScore || null}
                        onChange={(s) => setEngagementScore(s)}
                        size="md"
                      />
                    </div>

                    {/* Activity type + outcome row */}
                    <div className={`grid gap-2 ${step.suggested_outcomes && step.suggested_outcomes.length > 0 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                      <div>
                        <label className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider block mb-1">
                          Activity Type *
                        </label>
                        <select
                          value={activityType}
                          onChange={(e) => setActivityType(e.target.value as ActivityType)}
                          className="w-full text-xs rounded-lg border border-neutral-200 dark:border-neutral-600 bg-white dark:bg-neutral-800 px-2.5 py-2 text-neutral-900 dark:text-neutral-100 focus:ring-1 focus:ring-primary-400"
                        >
                          {ACTIVITY_TYPE_OPTIONS.map(opt => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                          ))}
                        </select>
                      </div>
                      {step.suggested_outcomes && step.suggested_outcomes.length > 0 && (
                        <div>
                          <label className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider block mb-1">
                            Outcome
                          </label>
                          <select
                            value={selectedOutcome}
                            onChange={(e) => setSelectedOutcome(e.target.value)}
                            className="w-full text-xs rounded-lg border border-neutral-200 dark:border-neutral-600 bg-white dark:bg-neutral-800 px-2.5 py-2 text-neutral-900 dark:text-neutral-100 focus:ring-1 focus:ring-primary-400"
                          >
                            <option value="">Select outcome...</option>
                            {step.suggested_outcomes.map(o => (
                              <option key={o} value={o}>{o}</option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>

                    {/* Description */}
                    <div>
                      <label className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider block mb-1">
                        Description *
                      </label>
                      <textarea
                        value={activityDescription}
                        onChange={(e) => setActivityDescription(e.target.value)}
                        placeholder="Brief summary of the interaction..."
                        rows={2}
                        className="w-full text-xs rounded-lg border border-neutral-200 dark:border-neutral-600 bg-white dark:bg-neutral-800 px-2.5 py-2 text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:ring-1 focus:ring-primary-400 resize-none"
                      />
                    </div>

                    {/* Note (optional) */}
                    <div>
                      <label className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider block mb-1">
                        Note <span className="font-normal">(optional)</span>
                      </label>
                      <input
                        type="text"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="Internal note..."
                        className="w-full text-xs rounded-lg border border-neutral-200 dark:border-neutral-600 bg-white dark:bg-neutral-800 px-2.5 py-2 text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:ring-1 focus:ring-primary-400"
                      />
                    </div>

                    {error && (
                      <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>
                    )}

                    {/* Submit */}
                    <button
                      type="button"
                      onClick={() => handleSubmit(step.id)}
                      disabled={submitting || !engagementScore || !activityDescription.trim()}
                      className="w-full py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-semibold disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      {submitting ? (
                        <span className="flex items-center justify-center gap-2">
                          <svg className="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                          </svg>
                          Completing...
                        </span>
                      ) : (
                        `Complete Step ${step.step_order}`
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
