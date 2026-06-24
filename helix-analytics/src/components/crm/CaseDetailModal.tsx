import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import type { ActivityType, User, CrmActivity, ActivityAttachment, CaseResolution } from '../../types';
import { updateCase, createCaseActivity, uploadFile, updateContactActivity, deleteContactActivity, getCaseResolutions } from '../../api/crm';
import DateInput from '../ui/DateInput';
import { getContactActivities } from '../../api/crm';
import { getUsers } from '../../api/auth';
import { useCaseDetail, useTriggerMasters, useCaseJourney } from '../../hooks/useCrm';
import JourneyTimeline from './JourneyTimeline';

// ─── Constants ──────────────────────────────────────────────────────

const STATUS_STYLES: Record<string, string> = {
  open: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
  resolved: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
};

const ACTIVITY_TYPE_OPTIONS: { value: ActivityType; label: string }[] = [
  { value: 'call', label: 'Call' },
  { value: 'email', label: 'Email' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'meeting', label: 'Meeting' },
  { value: 'note', label: 'Note' },
  { value: 'other', label: 'Other' },
];

const ACTIVITY_TYPE_COLORS: Record<string, string> = {
  call: 'bg-green-500',
  email: 'bg-blue-500',
  whatsapp: 'bg-green-600',
  meeting: 'bg-purple-500',
  note: 'bg-neutral-500',
  chat: 'bg-cyan-500',
  demo: 'bg-primary-500',
  other: 'bg-neutral-400',
};

// ─── Props ──────────────────────────────────────────────────────────

interface CaseDetailModalProps {
  open: boolean;
  caseId: number | null;
  contactId: number;
  onClose: () => void;
  onUpdated: () => void;
}

// ─── Component ──────────────────────────────────────────────────────

export default function CaseDetailModal({ open, caseId, contactId, onClose, onUpdated }: CaseDetailModalProps) {
  const navigate = useNavigate();
  const { data: caseData, loading: caseLoading, refetch: refetchCase } = useCaseDetail(caseId);
  const { data: triggerMasters } = useTriggerMasters();
  const { data: journeySteps, refetch: refetchJourney } = useCaseJourney(caseId);

  const [users, setUsers] = useState<User[]>([]);
  const [activities, setActivities] = useState<CrmActivity[]>([]);
  const [activitiesLoading, setActivitiesLoading] = useState(false);

  // New activity form
  const [showActivityForm, setShowActivityForm] = useState(false);
  const [activityType, setActivityType] = useState<ActivityType>('call');
  const [activityDescription, setActivityDescription] = useState('');
  const [activitySubject, setActivitySubject] = useState('');
  const [activityOccurredAt, setActivityOccurredAt] = useState('');
  const [activityAttachments, setActivityAttachments] = useState<ActivityAttachment[]>([]);
  const [activityLoading, setActivityLoading] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  // Edit activity
  const [editingActivityId, setEditingActivityId] = useState<number | null>(null);
  const [editType, setEditType] = useState<ActivityType>('call');
  const [editSubject, setEditSubject] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editAttachments, setEditAttachments] = useState<ActivityAttachment[]>([]);
  const [editOutcome, setEditOutcome] = useState('');
  const [editLoading, setEditLoading] = useState(false);

  // Resolution — two-step: category → sub-category
  const [resolutionCategory, setResolutionCategory] = useState('');
  const [resolutionSub, setResolutionSub] = useState('');
  const [resolveLoading, setResolveLoading] = useState(false);
  const [resolutions, setResolutions] = useState<CaseResolution[]>([]);

  // Inline edits
  const [editAssignedTo, setEditAssignedTo] = useState<string>('');
  const [editNotes, setEditNotes] = useState('');

  const [resolveError, setResolveError] = useState('');

  // Follow-up date
  const [editFollowUpDate, setEditFollowUpDate] = useState('');

  // Outcome for new activity
  const [activityOutcome, setActivityOutcome] = useState('');

  // Compute allowed outcomes from trigger master
  const currentMaster = triggerMasters.find(m => m.id === caseData?.trigger_master_id);
  const allowedOutcomes = currentMaster?.activity_outcomes || [];

  // Fetch resolutions for this trigger master
  useEffect(() => {
    if (caseData?.trigger_master_id) {
      getCaseResolutions(caseData.trigger_master_id).then(r => setResolutions(r.filter(x => x.is_active))).catch(() => {});
    }
  }, [caseData?.trigger_master_id]);

  const resolutionCategories = [...new Set(resolutions.map(r => r.category))];
  const resolutionSubs = resolutions.filter(r => r.category === resolutionCategory);

  useEffect(() => {
    if (open) {
      getUsers().then(setUsers).catch(() => {});
    }
  }, [open]);

  const fetchActivities = useCallback(async () => {
    if (!contactId || !open) return;
    setActivitiesLoading(true);
    try {
      const result = await getContactActivities(contactId, 1, 100);
      const caseActivities = caseId
        ? result.data.filter((a) => a.case_id === caseId)
        : [];
      setActivities(caseActivities);
    } catch {
      // ignore
    } finally {
      setActivitiesLoading(false);
    }
  }, [contactId, caseId, open]);

  useEffect(() => { fetchActivities(); }, [fetchActivities]);

  useEffect(() => {
    if (caseData) {
      setEditAssignedTo(caseData.assigned_to ? String(caseData.assigned_to) : '');
      setEditNotes(caseData.notes || '');
      setEditFollowUpDate(caseData.follow_up_date ? caseData.follow_up_date.slice(0, 10) : '');
    }
  }, [caseData]);

  if (!open || !caseId) return null;

  const isResolved = caseData?.status === 'resolved';

  // ─── Paste handler ────────────────────────────────────────────
  const handlePaste = async (
    e: React.ClipboardEvent<HTMLTextAreaElement>,
    setAttachments: React.Dispatch<React.SetStateAction<ActivityAttachment[]>>
  ) => {
    const items = e.clipboardData.items;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith('image/')) {
        e.preventDefault();
        const file = item.getAsFile();
        if (!file) continue;
        setUploadingImage(true);
        try {
          const result = await uploadFile(file);
          setAttachments(prev => [...prev, result]);
        } catch {
          // silently fail
        } finally {
          setUploadingImage(false);
        }
        break;
      }
    }
  };

  // ─── Handlers ─────────────────────────────────────────────────
  const handleSaveField = async (field: 'assigned_to' | 'notes' | 'follow_up_date', value: unknown) => {
    try {
      await updateCase(caseId, { [field]: value });
      refetchCase();
      onUpdated();
    } catch {
      // revert
    }
  };

  const handleResolve = async () => {
    if (!resolutionSub || !resolutionCategory) return;
    setResolveError('');

    // Client-side enforcement: flagged cases need notes
    if (caseData?.sad_path_flagged && !editNotes.trim()) {
      setResolveError('Flagged cases require an explanation in notes before closing.');
      return;
    }

    setResolveLoading(true);
    try {
      // If flagged and notes were edited, save notes first
      if (caseData?.sad_path_flagged && editNotes.trim()) {
        await updateCase(caseId, { notes: editNotes.trim() });
      }
      await updateCase(caseId, {
        resolution: resolutionSub,
        resolution_category: resolutionCategory,
        status: 'resolved',
        notes: editNotes.trim() || undefined,
      });
      refetchCase();
      onUpdated();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to resolve case';
      // Show server-side validation errors
      if (typeof err === 'object' && err !== null && 'response' in err) {
        const axiosErr = err as { response?: { data?: { error?: string } } };
        setResolveError(axiosErr.response?.data?.error || msg);
      } else {
        setResolveError(msg);
      }
    } finally {
      setResolveLoading(false);
    }
  };

  const handleSubmitActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activityDescription.trim()) return;
    setActivityLoading(true);
    try {
      await createCaseActivity(contactId, caseId, {
        type: activityType,
        subject: activitySubject || undefined,
        description: activityDescription,
        outcome: activityOutcome || undefined,
        occurred_at: activityOccurredAt ? new Date(activityOccurredAt).toISOString() : undefined,
        attachments: activityAttachments.length > 0 ? activityAttachments : undefined,
      });
      setActivityDescription('');
      setActivitySubject('');
      setActivityOutcome('');
      setActivityOccurredAt('');
      setActivityAttachments([]);
      setShowActivityForm(false);
      fetchActivities();
      refetchCase();
      onUpdated();
    } catch {
      // handle error
    } finally {
      setActivityLoading(false);
    }
  };

  const startEdit = (a: CrmActivity) => {
    setEditingActivityId(a.id);
    setEditType(a.type);
    setEditSubject(a.subject || '');
    setEditDescription(a.description || '');
    setEditOutcome(a.outcome || '');
    setEditAttachments(a.attachments || []);
  };

  const handleSaveEdit = async () => {
    if (!editingActivityId) return;
    setEditLoading(true);
    try {
      await updateContactActivity(editingActivityId, {
        type: editType,
        subject: editSubject || null,
        description: editDescription || null,
        outcome: editOutcome || null,
        attachments: editAttachments.length > 0 ? editAttachments : null,
      });
      setEditingActivityId(null);
      fetchActivities();
      onUpdated();
    } catch {
      // handle error
    } finally {
      setEditLoading(false);
    }
  };

  const handleDeleteActivity = async (activityId: number) => {
    if (!confirm('Delete this activity?')) return;
    try {
      await deleteContactActivity(activityId);
      fetchActivities();
      onUpdated();
    } catch {
      // handle error
    }
  };

  const fmtDate = (d: string | null | undefined) => {
    if (!d) return '\u2014';
    return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const fmtDateTime = (d: string | null | undefined) => {
    if (!d) return '\u2014';
    return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  };

  const inputClass = 'w-full px-3 py-2 border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent';
  const selectClass = `${inputClass} select-chevron`;

  // Attachment thumbnails sub-component
  const AttachmentThumbs = ({ attachments, onRemove }: { attachments: ActivityAttachment[]; onRemove?: (i: number) => void }) => {
    if (attachments.length === 0) return null;
    return (
      <div className="flex flex-wrap gap-2 mt-2">
        {attachments.map((att, i) => (
          <div key={i} className="relative group">
            <a href={att.url} target="_blank" rel="noopener noreferrer">
              <img src={att.url} alt={att.original_name} className="w-16 h-16 object-cover rounded-lg border border-neutral-200 dark:border-neutral-600 hover:shadow-md transition-shadow" />
            </a>
            {onRemove && (
              <button
                type="button"
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); onRemove(i); }}
                className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-rose-500 text-white rounded-full text-xs flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
              >
                &times;
              </button>
            )}
          </div>
        ))}
      </div>
    );
  };

  return (
    <>
      <style>{`@keyframes slideInRight { from { transform: translateX(100%); } to { transform: translateX(0); } } @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }`}</style>
      {/* Backdrop */}
      <div className="fixed inset-0 bg-black/40 z-50 animate-[fadeIn_200ms_ease-out]" onClick={onClose} />

      {/* Slide-over panel */}
      <div className="fixed inset-y-0 right-0 z-50 w-full max-w-full md:max-w-[55vw] bg-white dark:bg-neutral-800 shadow-2xl border-l border-neutral-200 dark:border-neutral-700 flex flex-col animate-[slideInRight_250ms_ease-out]">
        {/* ─── Header ───────────────────────────────────────────── */}
        <div className="flex items-center justify-between px-8 py-5 border-b border-neutral-200 dark:border-neutral-700">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 truncate">
              {caseData?.contact_name || 'Unknown'}
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
              {caseData?.contact_email}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {caseData && (
              <>
                <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-neutral-100 text-neutral-700 dark:bg-neutral-700 dark:text-neutral-300">
                  {caseData.trigger_master_name || 'Unknown'}
                </span>
                <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${STATUS_STYLES[caseData.status] || ''}`}>
                  {caseData.status.replace('_', ' ')}
                </span>
              </>
            )}
            <button
              onClick={() => navigate(`/customers/${contactId}`)}
              className="px-3 py-1.5 text-xs font-medium text-neutral-600 dark:text-neutral-300 border border-neutral-300 dark:border-neutral-600 rounded-lg hover:bg-neutral-50 dark:hover:bg-neutral-700"
            >
              View Contact
            </button>
            <button onClick={onClose} className="p-2 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* ─── Body ─────────────────────────────────────────────── */}
        {caseLoading ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="w-8 h-8 border-3 border-primary-400 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : caseData ? (
          <div className="flex-1 overflow-y-auto">
            {/* ─── Sad Path Banner ─────────────────────────────────── */}
            {!!caseData.sad_path_flagged && (
              <div className="mx-6 mt-4 px-4 py-3 rounded-lg bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800 flex items-start gap-3">
                <svg className="w-5 h-5 text-rose-500 flex-shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M3 6a3 3 0 013-3h10a1 1 0 01.8 1.6L14.25 8l2.55 3.4A1 1 0 0116 13H6a1 1 0 00-1 1v3a1 1 0 11-2 0V6z" />
                </svg>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">
                    Sad path detected
                  </p>
                  <p className="text-sm text-rose-600 dark:text-rose-400 mt-0.5">
                    {caseData.sad_path_reason || 'This case has hit a negative outcome.'}
                  </p>
                  <p className="text-xs text-rose-500/70 dark:text-rose-400/60 mt-1">
                    An explanation is required in the notes before this case can be resolved.
                    {caseData.sad_path_flagged_at && (
                      <> &middot; Detected {new Date(caseData.sad_path_flagged_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</>
                    )}
                  </p>
                </div>
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-5 gap-0 md:gap-8 p-8">
              {/* ─── Left: Metadata ──────────────────────────────── */}
              <div className="col-span-2 space-y-6">
                <div>
                  <label className="block text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-1 uppercase tracking-wider">Assigned To</label>
                  <select
                    value={editAssignedTo}
                    onChange={(e) => {
                      setEditAssignedTo(e.target.value);
                      handleSaveField('assigned_to', e.target.value ? Number(e.target.value) : null);
                    }}
                    disabled={isResolved}
                    className={selectClass}
                  >
                    <option value="">Unassigned</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>{u.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-1 uppercase tracking-wider">Follow Up</label>
                  <DateInput
                    value={editFollowUpDate}
                    onChange={(val) => {
                      setEditFollowUpDate(val);
                      handleSaveField('follow_up_date', val || null);
                    }}
                    disabled={isResolved}
                    placeholder="Set follow-up date..."
                  />
                  {editFollowUpDate && (() => {
                    const today = new Date();
                    today.setHours(0, 0, 0, 0);
                    const fup = new Date(editFollowUpDate + 'T00:00:00');
                    const diff = Math.round((fup.getTime() - today.getTime()) / 86400000);
                    let label = '';
                    let color = 'text-neutral-500 dark:text-neutral-400';
                    if (diff < 0) {
                      label = diff === -1 ? 'Overdue by 1 day' : `Overdue by ${Math.abs(diff)} days`;
                      color = 'text-rose-600 dark:text-rose-400';
                    } else if (diff === 0) {
                      label = 'Today';
                      color = 'text-amber-600 dark:text-amber-400';
                    } else if (diff === 1) {
                      label = 'Tomorrow';
                    } else {
                      label = `In ${diff} days`;
                    }
                    return <p className={`text-xs mt-1 ${color}`}>{label}</p>;
                  })()}
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-1 uppercase tracking-wider">Notes</label>
                  <textarea
                    rows={3}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    onBlur={() => {
                      if (editNotes !== (caseData.notes || '')) {
                        handleSaveField('notes', editNotes || null);
                      }
                    }}
                    disabled={isResolved}
                    className={inputClass}
                    placeholder="Case notes..."
                  />
                </div>

                {caseData.trigger_type && (
                  <div className="rounded-lg bg-neutral-50 dark:bg-neutral-700/50 p-3">
                    <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wider mb-1">Triggered by Signal</p>
                    <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">{caseData.trigger_title}</p>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">{caseData.trigger_type.replace(/_/g, ' ')}</p>
                  </div>
                )}

                <div className="space-y-1 text-xs text-neutral-500 dark:text-neutral-400">
                  <p>Opened: {fmtDate(caseData.opened_at)}</p>
                  {caseData.resolved_at && <p>Resolved: {fmtDate(caseData.resolved_at)}</p>}
                  <p>Created by: {caseData.created_by_name || '\u2014'}</p>
                </div>

                {/* ─── Resolution Panel ──────────────────────────── */}
                <div className="border-t border-neutral-200 dark:border-neutral-700 pt-4">
                  {isResolved && caseData.resolution ? (
                    <div className="rounded-lg bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 p-3">
                      <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400 uppercase tracking-wider mb-1">Resolved</p>
                      <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                        {caseData.resolution.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())}
                      </p>
                      <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-1">{fmtDate(caseData.resolved_at)}</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">Resolve Case</p>
                      <div className="flex gap-2">
                        <select
                          value={resolutionCategory}
                          onChange={(e) => { setResolutionCategory(e.target.value); setResolutionSub(''); }}
                          className={`${selectClass} capitalize`}
                        >
                          <option value="">Category...</option>
                          {resolutionCategories.map(c => (
                            <option key={c} value={c}>{c.replace(/_/g, ' ')}</option>
                          ))}
                        </select>
                        <select
                          value={resolutionSub}
                          onChange={(e) => setResolutionSub(e.target.value)}
                          disabled={!resolutionCategory}
                          className={selectClass}
                        >
                          <option value="">Reason...</option>
                          {resolutionSubs.map(r => (
                            <option key={r.sub_category} value={r.sub_category}>{r.label}</option>
                          ))}
                        </select>
                      </div>
                      {resolveError && (
                        <p className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-900/20 px-3 py-2 rounded-lg">
                          {resolveError}
                        </p>
                      )}
                      <button
                        onClick={handleResolve}
                        disabled={!resolutionSub || resolveLoading}
                        className="w-full py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {resolveLoading ? 'Resolving...' : 'Resolve Case'}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* ─── Right: Journey + Activity Log ──────────────── */}
              <div className="col-span-3 mt-6 md:mt-0">
                {/* Journey Timeline (for cases with journey steps) */}
                {journeySteps.length > 0 && caseId && (
                  <JourneyTimeline
                    steps={journeySteps}
                    caseId={caseId}
                    onStepCompleted={() => {
                      refetchJourney();
                      refetchCase();
                      fetchActivities();
                      onUpdated();
                    }}
                  />
                )}
                <div className="flex items-center justify-between mb-4">
                  <h4 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                    Activity Log
                    {activities.length > 0 && (
                      <span className="ml-2 text-xs font-normal text-neutral-500">({activities.length})</span>
                    )}
                  </h4>
                  {!isResolved && (
                    <button
                      onClick={() => setShowActivityForm(!showActivityForm)}
                      className="text-xs px-3 py-1.5 bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 rounded-lg font-medium hover:bg-neutral-800 dark:hover:bg-neutral-200"
                    >
                      + Log Activity
                    </button>
                  )}
                </div>

                {/* ─── New Activity Form ──────────────────────────── */}
                {showActivityForm && (
                  <form onSubmit={handleSubmitActivity} className="mb-4 p-4 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-700/50 space-y-3">
                    <div className={`grid gap-3 ${allowedOutcomes.length > 0 ? 'grid-cols-3' : 'grid-cols-2'}`}>
                      <select
                        value={activityType}
                        onChange={(e) => setActivityType(e.target.value as ActivityType)}
                        className={selectClass}
                      >
                        {ACTIVITY_TYPE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                      {allowedOutcomes.length > 0 && (
                        <select
                          value={activityOutcome}
                          onChange={(e) => setActivityOutcome(e.target.value)}
                          className={selectClass}
                        >
                          <option value="">Outcome...</option>
                          {allowedOutcomes.map((o) => (
                            <option key={o} value={o}>{o}</option>
                          ))}
                        </select>
                      )}
                      <input
                        type="text"
                        value={activitySubject}
                        onChange={(e) => setActivitySubject(e.target.value)}
                        className={inputClass}
                        placeholder="Subject (optional)"
                      />
                    </div>
                    <textarea
                      rows={2}
                      value={activityDescription}
                      onChange={(e) => setActivityDescription(e.target.value)}
                      onPaste={(e) => handlePaste(e, setActivityAttachments)}
                      className={inputClass}
                      placeholder="What happened? (paste screenshots with Ctrl+V)"
                      required
                    />
                    <DateInput
                      value={activityOccurredAt}
                      onChange={(val) => setActivityOccurredAt(val)}
                      placeholder="Activity date..."
                    />
                    {uploadingImage && (
                      <p className="text-xs text-neutral-500">Uploading image...</p>
                    )}
                    <AttachmentThumbs
                      attachments={activityAttachments}
                      onRemove={(i) => setActivityAttachments(prev => prev.filter((_, j) => j !== i))}
                    />
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={activityLoading || !activityDescription.trim()}
                        className="px-4 py-1.5 bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 rounded-lg text-xs font-medium hover:bg-neutral-800 dark:hover:bg-neutral-200 disabled:opacity-50"
                      >
                        {activityLoading ? 'Saving...' : 'Save'}
                      </button>
                      <button
                        type="button"
                        onClick={() => { setShowActivityForm(false); setActivityAttachments([]); }}
                        className="px-4 py-1.5 text-xs text-neutral-600 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}

                {/* ─── Activity Timeline ──────────────────────────── */}
                {activitiesLoading ? (
                  <div className="flex justify-center py-8">
                    <div className="w-6 h-6 border-2 border-primary-400 border-t-transparent rounded-full animate-spin" />
                  </div>
                ) : activities.length === 0 ? (
                  <div className="text-center py-12">
                    <svg className="w-10 h-10 mx-auto text-neutral-300 dark:text-neutral-600 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                    </svg>
                    <p className="text-sm text-neutral-400 dark:text-neutral-500">No activities logged yet</p>
                    {!isResolved && (
                      <button
                        onClick={() => setShowActivityForm(true)}
                        className="mt-2 text-xs text-primary-600 dark:text-primary-400 hover:underline"
                      >
                        Log the first activity
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {activities.map((activity) => (
                      <div key={activity.id} className="flex gap-3 group p-2 -mx-2 rounded-lg hover:bg-neutral-50 dark:hover:bg-neutral-700/30 transition-colors">
                        <div className={`w-2.5 h-2.5 mt-1.5 rounded-full flex-shrink-0 ring-2 ring-white dark:ring-neutral-800 ${ACTIVITY_TYPE_COLORS[activity.type] || 'bg-neutral-400'}`} />
                        <div className="flex-1 min-w-0">
                          {editingActivityId === activity.id ? (
                            /* ─── Inline Edit Form ─── */
                            <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-700/50 space-y-2">
                              <div className={`grid gap-2 ${allowedOutcomes.length > 0 ? 'grid-cols-3' : 'grid-cols-2'}`}>
                                <select value={editType} onChange={(e) => setEditType(e.target.value as ActivityType)} className={selectClass}>
                                  {ACTIVITY_TYPE_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                                  ))}
                                </select>
                                {allowedOutcomes.length > 0 && (
                                  <select value={editOutcome} onChange={(e) => setEditOutcome(e.target.value)} className={selectClass}>
                                    <option value="">Outcome...</option>
                                    {allowedOutcomes.map((o) => (
                                      <option key={o} value={o}>{o}</option>
                                    ))}
                                  </select>
                                )}
                                <input type="text" value={editSubject} onChange={(e) => setEditSubject(e.target.value)} className={inputClass} placeholder="Subject" />
                              </div>
                              <textarea
                                rows={2}
                                value={editDescription}
                                onChange={(e) => setEditDescription(e.target.value)}
                                onPaste={(e) => handlePaste(e, setEditAttachments)}
                                className={inputClass}
                                placeholder="What happened? (paste screenshots with Ctrl+V)"
                              />
                              {uploadingImage && <p className="text-xs text-neutral-500">Uploading image...</p>}
                              <AttachmentThumbs
                                attachments={editAttachments}
                                onRemove={(i) => setEditAttachments(prev => prev.filter((_, j) => j !== i))}
                              />
                              <div className="flex gap-2">
                                <button onClick={handleSaveEdit} disabled={editLoading} className="px-3 py-1 bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 rounded-lg text-xs font-medium disabled:opacity-50">
                                  {editLoading ? 'Saving...' : 'Save'}
                                </button>
                                <button onClick={() => setEditingActivityId(null)} className="px-3 py-1 text-xs text-neutral-600 dark:text-neutral-400">
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            /* ─── Activity Display ─── */
                            <>
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 capitalize">
                                  {activity.type === 'whatsapp' ? 'WhatsApp' : activity.type}
                                </span>
                                {activity.subject && (
                                  <span className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                                    &mdash; {activity.subject}
                                  </span>
                                )}
                                {/* Edit/Delete on hover */}
                                <div className="ml-auto flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                  <button
                                    onClick={() => startEdit(activity)}
                                    className="p-1 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
                                    title="Edit"
                                  >
                                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                                    </svg>
                                  </button>
                                  <button
                                    onClick={() => handleDeleteActivity(activity.id)}
                                    className="p-1 text-neutral-400 hover:text-rose-600 dark:hover:text-rose-400"
                                    title="Delete"
                                  >
                                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                    </svg>
                                  </button>
                                </div>
                              </div>
                              {activity.outcome && (
                                <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium bg-neutral-100 text-neutral-700 dark:bg-neutral-700 dark:text-neutral-300 mt-0.5">
                                  {activity.outcome}
                                </span>
                              )}
                              {activity.description && (
                                <p className="text-sm text-neutral-600 dark:text-neutral-300 mt-0.5 whitespace-pre-wrap">{activity.description}</p>
                              )}
                              {/* Inline attachments */}
                              {activity.attachments && activity.attachments.length > 0 && (
                                <div className="flex flex-wrap gap-2 mt-2">
                                  {activity.attachments.map((att, i) => (
                                    <a key={i} href={att.url} target="_blank" rel="noopener noreferrer">
                                      <img
                                        src={att.url}
                                        alt={att.original_name}
                                        className="max-w-xs max-h-40 rounded-lg border border-neutral-200 dark:border-neutral-600 hover:shadow-md transition-shadow"
                                      />
                                    </a>
                                  ))}
                                </div>
                              )}
                              <p className="text-xs text-neutral-400 dark:text-neutral-500 mt-1">
                                {activity.created_by_name} &middot; {fmtDateTime(activity.occurred_at)}
                              </p>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center">
            <p className="text-sm text-neutral-400">Case not found</p>
          </div>
        )}
      </div>
    </>
  );
}
