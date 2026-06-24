import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useTrialDetail } from '../hooks/useDashboardMetrics';
import { useCaseDetail, useTriggerMasters } from '../hooks/useCrm';
import { updateCase, createCaseActivity, getContactActivities, uploadFile, updateContactActivity, deleteContactActivity, getCaseResolutions } from '../api/crm';
import { getUsers } from '../api/auth';
import type { ActivationTrack, TrialOutcome, TrialApiUsage, CrmActivity, ActivityType, ActivityAttachment, CaseResolution, User } from '../types';

// ─── Constants ──────────────────────────────────────────────────────

const ACTIVATION_BADGE: Record<ActivationTrack, { label: string; cls: string }> = {
  hot: { label: 'Hot Lead', cls: 'bg-violet-100 text-violet-700' },
  active: { label: 'Activated', cls: 'bg-emerald-100 text-emerald-700' },
  low: { label: 'Low Use', cls: 'bg-amber-100 text-amber-700' },
  none: { label: 'Not Activated', cls: 'bg-rose-100 text-rose-700' },
};

const TRIAL_STATUS_BADGE: Record<TrialOutcome, { label: string; cls: string }> = {
  trialing: { label: 'Trialing', cls: 'bg-blue-100 text-blue-700' },
  converted: { label: 'Converted', cls: 'bg-emerald-100 text-emerald-700' },
  churned: { label: 'Churned', cls: 'bg-rose-100 text-rose-700' },
  past_due: { label: 'Past Due', cls: 'bg-orange-100 text-orange-700' },
};

const ACTIVITY_TYPES: { value: ActivityType; label: string }[] = [
  { value: 'call', label: 'Call' },
  { value: 'email', label: 'Email' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'meeting', label: 'Meeting' },
  { value: 'note', label: 'Note' },
  { value: 'other', label: 'Other' },
];

const ACTIVITY_DOT: Record<string, string> = {
  call: 'bg-green-500', email: 'bg-blue-500', whatsapp: 'bg-green-600',
  meeting: 'bg-purple-500', note: 'bg-neutral-500', other: 'bg-neutral-400',
  chat: 'bg-cyan-500', demo: 'bg-primary-500',
};

function formatDate(d: string | null): string {
  if (!d) return '-';
  return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatDateTime(d: string | null): string {
  if (!d) return '-';
  return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function formatAmount(cents: number, currency: string | null): string {
  const sym = (currency || 'usd').toLowerCase() === 'inr' ? '₹' : '$';
  return `${sym}${(cents / 100).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

// ─── Component ──────────────────────────────────────────────────────

export default function TrialDetail() {
  const { subscriptionId } = useParams<{ subscriptionId: string }>();
  const navigate = useNavigate();
  const { data, loading, error, refetch } = useTrialDetail(subscriptionId);
  const { data: caseData, refetch: refetchCase } = useCaseDetail(data?.case_id ?? null);
  const { data: triggerMasters } = useTriggerMasters();

  const [users, setUsers] = useState<User[]>([]);
  const [activities, setActivities] = useState<CrmActivity[]>([]);

  // Case fields
  const [assignedTo, setAssignedTo] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [notes, setNotes] = useState('');

  // Activity form
  const [actType, setActType] = useState<ActivityType>('call');
  const [actOutcome, setActOutcome] = useState('');
  const [actSubject, setActSubject] = useState('');
  const [actDescription, setActDescription] = useState('');
  const [actOccurredAt, setActOccurredAt] = useState('');
  const [actAttachments, setActAttachments] = useState<ActivityAttachment[]>([]);
  const [actLoading, setActLoading] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  // Edit activity
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editType, setEditType] = useState<ActivityType>('call');
  const [editSubject, setEditSubject] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editOutcome, setEditOutcome] = useState('');
  const [editAttachments, setEditAttachments] = useState<ActivityAttachment[]>([]);
  const [editLoading, setEditLoading] = useState(false);

  // Resolution
  const [resolutionCategory, setResolutionCategory] = useState('');
  const [resolutionSub, setResolutionSub] = useState('');
  const [resolveLoading, setResolveLoading] = useState(false);
  const [resolutions, setResolutions] = useState<CaseResolution[]>([]);

  const currentMaster = triggerMasters.find(m => m.id === data?.trigger_master_id);
  const allowedOutcomes = currentMaster?.activity_outcomes || [];

  // Fetch resolutions for this trigger master
  useEffect(() => {
    if (data?.trigger_master_id) {
      getCaseResolutions(data.trigger_master_id).then(r => setResolutions(r.filter(x => x.is_active))).catch(() => {});
    }
  }, [data?.trigger_master_id]);

  const resolutionCategories = [...new Set(resolutions.map(r => r.category))];
  const resolutionSubs = resolutions.filter(r => r.category === resolutionCategory);

  useEffect(() => { getUsers().then(setUsers).catch(() => {}); }, []);

  useEffect(() => {
    if (caseData) {
      setAssignedTo(caseData.assigned_to ? String(caseData.assigned_to) : '');
      setFollowUpDate(caseData.follow_up_date ? caseData.follow_up_date.slice(0, 10) : '');
      setNotes(caseData.notes || '');
    }
  }, [caseData]);

  const fetchActivities = useCallback(async () => {
    if (!data?.contact_id || !data?.case_id) return;
    try {
      const result = await getContactActivities(data.contact_id, 1, 100);
      setActivities(result.data.filter(a => a.case_id === data.case_id));
    } catch { /* ignore */ }
  }, [data?.contact_id, data?.case_id]);

  useEffect(() => { fetchActivities(); }, [fetchActivities]);

  const handleSaveField = async (field: string, value: unknown) => {
    if (!data?.case_id) return;
    try {
      await updateCase(data.case_id, { [field]: value });
      refetchCase();
    } catch { /* ignore */ }
  };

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
        } catch { /* ignore */ } finally {
          setUploadingImage(false);
        }
        break;
      }
    }
  };

  const handleSubmitActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actDescription.trim() || !data?.contact_id || !data?.case_id) return;
    setActLoading(true);
    try {
      await createCaseActivity(data.contact_id, data.case_id, {
        type: actType,
        subject: actSubject || undefined,
        description: actDescription,
        outcome: actOutcome || undefined,
        occurred_at: actOccurredAt ? new Date(actOccurredAt).toISOString() : undefined,
        attachments: actAttachments.length > 0 ? actAttachments : undefined,
      });
      setActDescription('');
      setActSubject('');
      setActOutcome('');
      setActOccurredAt('');
      setActAttachments([]);
      fetchActivities();
      refetchCase();
    } catch { /* ignore */ } finally {
      setActLoading(false);
    }
  };

  const startEdit = (a: CrmActivity) => {
    setEditingId(a.id);
    setEditType(a.type);
    setEditSubject(a.subject || '');
    setEditDescription(a.description || '');
    setEditOutcome(a.outcome || '');
    setEditAttachments(a.attachments || []);
  };

  const handleSaveEdit = async () => {
    if (!editingId) return;
    setEditLoading(true);
    try {
      await updateContactActivity(editingId, {
        type: editType,
        subject: editSubject || null,
        description: editDescription || null,
        outcome: editOutcome || null,
        attachments: editAttachments.length > 0 ? editAttachments : null,
      });
      setEditingId(null);
      fetchActivities();
    } catch { /* ignore */ } finally {
      setEditLoading(false);
    }
  };

  const handleDeleteActivity = async (activityId: number) => {
    if (!confirm('Delete this activity?')) return;
    try {
      await deleteContactActivity(activityId);
      fetchActivities();
    } catch { /* ignore */ }
  };

  const handleResolve = async () => {
    if (!resolutionSub || !resolutionCategory || !data?.case_id) return;
    setResolveLoading(true);
    try {
      await updateCase(data.case_id, { status: 'resolved', resolution: resolutionSub, resolution_category: resolutionCategory });
      refetch();
      refetchCase();
    } catch { /* ignore */ } finally {
      setResolveLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="p-4">
        <div className="animate-pulse space-y-4">
          <div className="h-6 w-48 bg-neutral-200 dark:bg-neutral-700 rounded" />
          <div className="grid grid-cols-2 gap-4">
            <div className="h-96 bg-neutral-100 dark:bg-neutral-800 rounded-xl" />
            <div className="h-96 bg-neutral-100 dark:bg-neutral-800 rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-4">
        <div className="card-light p-8 text-center">
          <p className="text-rose-600 mb-2">{error || 'Trial not found'}</p>
          <button onClick={() => navigate('/trials')} className="text-sm text-primary-500 hover:underline">Back to Trial Pipeline</button>
        </div>
      </div>
    );
  }

  const t = data.trial;
  const badge = ACTIVATION_BADGE[t.activation_track];
  const statusBadge = TRIAL_STATUS_BADGE[t.trial_status];
  const isEnded = t.trial_status !== 'trialing';
  const dayProgress = isEnded ? 100 : Math.min(100, (t.trial_day_number / Math.max(1, t.trial_total_days)) * 100);
  const countdownColor = isEnded
    ? (t.trial_status === 'converted' ? 'text-emerald-600' : t.trial_status === 'past_due' ? 'text-orange-600' : 'text-rose-600')
    : t.days_remaining <= 1 ? 'text-rose-600' : t.days_remaining <= 3 ? 'text-orange-600' : 'text-neutral-700 dark:text-neutral-200';
  const countdownBarColor = isEnded
    ? (t.trial_status === 'converted' ? 'bg-emerald-500' : t.trial_status === 'past_due' ? 'bg-orange-500' : 'bg-rose-500')
    : t.days_remaining <= 1 ? 'bg-rose-500' : t.days_remaining <= 3 ? 'bg-orange-500' : 'bg-primary-500';
  const isResolved = data.case_status === 'resolved';
  const hasCase = data.case_id !== null;
  const maxCalls = Math.max(1, ...t.api_breakdown.map(a => a.total_calls));

  return (
    <div className="p-4">
      {/* Top bar */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-3">
          <Link to="/trials" className="text-sm text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300">&larr; Pipeline</Link>
          <h1 className="text-lg font-bold text-neutral-900 dark:text-neutral-100">{t.customer_name || 'Unknown'}</h1>
          <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold ${badge.cls}`}>{badge.label}</span>
          <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold ${statusBadge.cls}`}>{statusBadge.label}</span>
          {hasCase && (
            <>
              <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold ${isResolved ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'}`}>
                {isResolved ? 'Resolved' : 'Open'}
              </span>
              <span className="text-[10px] text-neutral-400 font-mono">Case #{data.case_id}</span>
            </>
          )}
        </div>
        <div className="text-xs text-neutral-500">
          {t.customer_email}
          {data.contact_phone && <span className="ml-3">{data.contact_phone}</span>}
        </div>
      </div>

      {/* AI Suggestion */}
      {data.ai_suggestion && (
        <div className="mb-3 rounded-xl border border-violet-200 dark:border-violet-800 bg-violet-50 dark:bg-violet-950/30 px-4 py-3 flex gap-3 items-start">
          <div className="w-6 h-6 rounded-full bg-violet-500 flex items-center justify-center flex-shrink-0 mt-0.5">
            <span className="text-white text-xs font-bold">AI</span>
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-medium text-violet-900 dark:text-violet-200">{data.ai_suggestion}</div>
            {data.ai_suggestion_at && (
              <div className="text-[10px] text-violet-400 dark:text-violet-500 mt-1">Updated {formatDateTime(data.ai_suggestion_at)}</div>
            )}
          </div>
        </div>
      )}

      {/* Split panel */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

        {/* ═══ LEFT: Context & Intelligence ═══ */}
        <div className="space-y-4">

          {/* Trial Journey */}
          <div className="card-light p-4">
            <div className="text-[10px] font-semibold text-neutral-500 uppercase tracking-wider mb-2">
              {isEnded
                ? `Trial Completed — ${t.trial_total_days} days`
                : `Trial Journey — Day ${t.trial_day_number} of ${t.trial_total_days}`}
            </div>
            <div className="flex items-center gap-3 mb-2">
              <div className="flex-1 h-2 bg-neutral-200 dark:bg-neutral-700 rounded-full overflow-hidden">
                <div className={`h-full ${countdownBarColor} rounded-full transition-all`} style={{ width: `${dayProgress}%` }} />
              </div>
              <span className={`text-xs font-semibold whitespace-nowrap ${countdownColor}`}>
                {isEnded
                  ? (t.trial_status === 'converted' ? 'Converted' : t.trial_status === 'past_due' ? 'Past Due' : 'Churned')
                  : t.days_remaining <= 0 ? 'Expired' : `${t.days_remaining}d left`}
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-neutral-500">
              <span>Started {formatDate(t.trial_start)}</span>
              <span>{isEnded ? 'Ended' : 'Ends'} {formatDate(t.trial_end)}</span>
            </div>
          </div>

          {/* API Usage */}
          <div className="card-light p-4">
            <div className="text-[10px] font-semibold text-neutral-500 uppercase tracking-wider mb-2">API Usage During Trial</div>
            <div className="grid grid-cols-3 gap-3 mb-3">
              <div className="bg-neutral-50 dark:bg-neutral-800 rounded-lg p-2.5">
                <div className="text-lg font-semibold text-violet-600 dark:text-violet-400">{t.total_api_calls.toLocaleString()}</div>
                <div className="text-[10px] text-neutral-500">Total calls</div>
              </div>
              <div className="bg-neutral-50 dark:bg-neutral-800 rounded-lg p-2.5">
                <div className="text-lg font-semibold text-emerald-600 dark:text-emerald-400">{t.calls_today}</div>
                <div className="text-[10px] text-neutral-500">Calls today</div>
              </div>
              <div className="bg-neutral-50 dark:bg-neutral-800 rounded-lg p-2.5">
                <div className="text-lg font-semibold text-amber-600 dark:text-amber-400">{t.api_breakdown.length}</div>
                <div className="text-[10px] text-neutral-500">APIs used</div>
              </div>
            </div>
            {t.api_breakdown.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[10px] text-neutral-400 mb-1">Endpoint breakdown</div>
                {t.api_breakdown.map((api: TrialApiUsage) => (
                  <div key={api.api_id} className="flex items-center justify-between text-xs">
                    <span className="text-neutral-700 dark:text-neutral-300 truncate max-w-[200px]">{api.api_name}</span>
                    <div className="flex items-center gap-2">
                      <div className="w-16 h-1.5 bg-neutral-200 dark:bg-neutral-700 rounded-full overflow-hidden">
                        <div className="h-full bg-violet-500 rounded-full" style={{ width: `${(api.total_calls / maxCalls) * 100}%` }} />
                      </div>
                      <span className="text-neutral-500 w-12 text-right">{api.total_calls.toLocaleString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {t.api_breakdown.length === 0 && (
              <div className="text-sm text-neutral-400 text-center py-4">No API calls made during trial</div>
            )}
          </div>

          {/* Subscription Info */}
          <div className="card-light p-4">
            <div className="text-[10px] font-semibold text-neutral-500 uppercase tracking-wider mb-2">Subscription Details</div>
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-neutral-500">Products</span>
                <span className="text-neutral-900 dark:text-neutral-100 font-medium text-right max-w-[250px] truncate">{t.products || '-'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Plan amount</span>
                <span className="text-neutral-900 dark:text-neutral-100 font-medium">{formatAmount(t.plan_amount, t.currency)}/mo</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">First API call</span>
                <span className="text-neutral-900 dark:text-neutral-100">{formatDate(t.first_call_date)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Last API call</span>
                <span className="text-neutral-900 dark:text-neutral-100">{formatDate(t.last_call_date)}</span>
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-neutral-100 dark:border-neutral-700 space-y-2">
              {data.contact_id && (
                <Link
                  to={`/customers/${data.contact_id}`}
                  className="flex items-center gap-2 text-sm text-violet-600 hover:text-violet-700 dark:text-violet-400 dark:hover:text-violet-300"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                  View Customer Profile
                </Link>
              )}
              <a
                href={`https://dashboard.stripe.com/customers/${t.customer_id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-sm text-violet-600 hover:text-violet-700 dark:text-violet-400 dark:hover:text-violet-300"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                </svg>
                View in Stripe Dashboard
              </a>
            </div>
          </div>
        </div>

        {/* ═══ RIGHT: Execution ═══ */}
        <div className="space-y-4">

          {!hasCase ? (
            <div className="card-light p-6 text-center">
              <p className="text-neutral-500 mb-3 text-sm">No case exists for this trial yet.</p>
              <p className="text-xs text-neutral-400 mb-1">Cases are auto-created by the scheduler every 2 hours.</p>
              <p className="text-xs text-neutral-400">You can also create one manually from the customer's profile.</p>
            </div>
          ) : (
            <>
              {/* Assignment + Follow-up */}
              <div className="card-light p-4">
                <div className="text-[10px] font-semibold text-neutral-500 uppercase tracking-wider mb-2">Assignment</div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] text-neutral-400 block mb-1">Assigned to</label>
                    <select
                      value={assignedTo}
                      onChange={(e) => { setAssignedTo(e.target.value); handleSaveField('assigned_to', e.target.value ? Number(e.target.value) : null); }}
                      disabled={isResolved}
                      className="w-full text-xs border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 rounded-lg px-2.5 py-1.5 text-neutral-900 dark:text-neutral-100"
                    >
                      <option value="">Unassigned</option>
                      {users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-neutral-400 block mb-1">Follow-up date</label>
                    <input
                      type="date"
                      value={followUpDate}
                      onChange={(e) => { setFollowUpDate(e.target.value); handleSaveField('follow_up_date', e.target.value || null); }}
                      disabled={isResolved}
                      className="w-full text-xs border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 rounded-lg px-2.5 py-1.5 text-neutral-900 dark:text-neutral-100"
                    />
                  </div>
                </div>
              </div>

              {/* Log Activity */}
              {!isResolved && (
                <div className="card-light p-4">
                  <div className="text-[10px] font-semibold text-neutral-500 uppercase tracking-wider mb-2">Log Activity</div>
                  <form onSubmit={handleSubmitActivity} className="space-y-2">
                    <div className="flex gap-2">
                      <select value={actType} onChange={(e) => setActType(e.target.value as ActivityType)} className="text-xs border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 rounded-lg px-2 py-1.5 text-neutral-900 dark:text-neutral-100">
                        {ACTIVITY_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                      </select>
                      {allowedOutcomes.length > 0 && (
                        <select value={actOutcome} onChange={(e) => setActOutcome(e.target.value)} className="flex-1 text-xs border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 rounded-lg px-2 py-1.5 text-neutral-900 dark:text-neutral-100">
                          <option value="">Outcome...</option>
                          {allowedOutcomes.map((o: string) => <option key={o} value={o}>{o.replace(/_/g, ' ')}</option>)}
                        </select>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={actSubject}
                        onChange={(e) => setActSubject(e.target.value)}
                        placeholder="Subject (e.g. FUP#1 Trial Experience)"
                        className="flex-1 text-xs border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 rounded-lg px-2.5 py-1.5 text-neutral-900 dark:text-neutral-100 placeholder-neutral-400"
                      />
                      <input
                        type="datetime-local"
                        value={actOccurredAt}
                        onChange={(e) => setActOccurredAt(e.target.value)}
                        className="text-xs border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 rounded-lg px-2 py-1.5 text-neutral-900 dark:text-neutral-100"
                      />
                    </div>
                    <textarea
                      value={actDescription}
                      onChange={(e) => setActDescription(e.target.value)}
                      onPaste={(e) => handlePaste(e, setActAttachments)}
                      placeholder="What happened? (paste screenshots with Ctrl+V)"
                      rows={2}
                      className="w-full text-xs border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 rounded-lg px-2.5 py-1.5 text-neutral-900 dark:text-neutral-100 placeholder-neutral-400 resize-none"
                    />
                    {uploadingImage && <p className="text-xs text-neutral-500">Uploading image...</p>}
                    {actAttachments.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {actAttachments.map((att, i) => (
                          <div key={i} className="relative group">
                            <a href={att.url} target="_blank" rel="noopener noreferrer">
                              <img src={att.url} alt={att.original_name} className="w-16 h-16 object-cover rounded-lg border border-neutral-200 dark:border-neutral-600 hover:shadow-md transition-shadow" />
                            </a>
                            <button
                              type="button"
                              onClick={() => setActAttachments(prev => prev.filter((_, j) => j !== i))}
                              className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-rose-500 text-white rounded-full text-xs flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                            >
                              &times;
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    <button
                      type="submit"
                      disabled={actLoading || !actDescription.trim()}
                      className="px-3 py-1.5 bg-primary-500 text-white text-xs font-medium rounded-lg hover:bg-primary-600 disabled:opacity-50 transition-colors"
                    >
                      {actLoading ? 'Saving...' : 'Save Activity'}
                    </button>
                  </form>
                </div>
              )}

              {/* Activity Timeline */}
              <div className="card-light p-4">
                <div className="text-[10px] font-semibold text-neutral-500 uppercase tracking-wider mb-2">
                  Activity Timeline {activities.length > 0 && `(${activities.length})`}
                </div>
                {activities.length === 0 ? (
                  <div className="text-xs text-neutral-400 text-center py-4">No activities logged yet</div>
                ) : (
                  <div className="space-y-3">
                    {activities.map(a => (
                      <div key={a.id} className="flex gap-2 group p-2 -mx-2 rounded-lg hover:bg-neutral-50 dark:hover:bg-neutral-700/30 transition-colors">
                        <div className={`w-2.5 h-2.5 rounded-full mt-1.5 flex-shrink-0 ring-2 ring-white dark:ring-neutral-800 ${ACTIVITY_DOT[a.type] || 'bg-neutral-400'}`} />
                        <div className="flex-1 min-w-0">
                          {editingId === a.id ? (
                            /* Inline Edit Form */
                            <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-700/50 space-y-2">
                              <div className="flex gap-2">
                                <select value={editType} onChange={(e) => setEditType(e.target.value as ActivityType)} className="text-xs border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 rounded-lg px-2 py-1.5 text-neutral-900 dark:text-neutral-100">
                                  {ACTIVITY_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                                </select>
                                {allowedOutcomes.length > 0 && (
                                  <select value={editOutcome} onChange={(e) => setEditOutcome(e.target.value)} className="text-xs border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 rounded-lg px-2 py-1.5 text-neutral-900 dark:text-neutral-100">
                                    <option value="">Outcome...</option>
                                    {allowedOutcomes.map((o: string) => <option key={o} value={o}>{o}</option>)}
                                  </select>
                                )}
                                <input type="text" value={editSubject} onChange={(e) => setEditSubject(e.target.value)} placeholder="Subject" className="flex-1 text-xs border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 rounded-lg px-2.5 py-1.5 text-neutral-900 dark:text-neutral-100 placeholder-neutral-400" />
                              </div>
                              <textarea
                                rows={2}
                                value={editDescription}
                                onChange={(e) => setEditDescription(e.target.value)}
                                onPaste={(e) => handlePaste(e, setEditAttachments)}
                                placeholder="What happened? (paste screenshots with Ctrl+V)"
                                className="w-full text-xs border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 rounded-lg px-2.5 py-1.5 text-neutral-900 dark:text-neutral-100 placeholder-neutral-400 resize-none"
                              />
                              {uploadingImage && <p className="text-xs text-neutral-500">Uploading image...</p>}
                              {editAttachments.length > 0 && (
                                <div className="flex flex-wrap gap-2">
                                  {editAttachments.map((att, i) => (
                                    <div key={i} className="relative group/thumb">
                                      <a href={att.url} target="_blank" rel="noopener noreferrer">
                                        <img src={att.url} alt={att.original_name} className="w-16 h-16 object-cover rounded-lg border border-neutral-200 dark:border-neutral-600" />
                                      </a>
                                      <button
                                        type="button"
                                        onClick={() => setEditAttachments(prev => prev.filter((_, j) => j !== i))}
                                        className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-rose-500 text-white rounded-full text-xs flex items-center justify-center opacity-0 group-hover/thumb:opacity-100 transition-opacity"
                                      >
                                        &times;
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              )}
                              <div className="flex gap-2">
                                <button onClick={handleSaveEdit} disabled={editLoading} className="px-3 py-1 bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 rounded-lg text-xs font-medium disabled:opacity-50">
                                  {editLoading ? 'Saving...' : 'Save'}
                                </button>
                                <button onClick={() => setEditingId(null)} className="px-3 py-1 text-xs text-neutral-600 dark:text-neutral-400">
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            /* Activity Display */
                            <>
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 capitalize">
                                  {a.type === 'whatsapp' ? 'WhatsApp' : a.type}
                                </span>
                                {a.subject && (
                                  <span className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                                    &mdash; {a.subject}
                                  </span>
                                )}
                                {!isResolved && (
                                  <div className="ml-auto flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <button onClick={() => startEdit(a)} className="p-1 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200" title="Edit">
                                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                                      </svg>
                                    </button>
                                    <button onClick={() => handleDeleteActivity(a.id)} className="p-1 text-neutral-400 hover:text-rose-600 dark:hover:text-rose-400" title="Delete">
                                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                      </svg>
                                    </button>
                                  </div>
                                )}
                              </div>
                              {a.outcome && (
                                <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-medium bg-neutral-100 text-neutral-700 dark:bg-neutral-700 dark:text-neutral-300 mt-0.5">
                                  {a.outcome.replace(/_/g, ' ')}
                                </span>
                              )}
                              {a.description && (
                                <p className="text-xs text-neutral-600 dark:text-neutral-300 mt-0.5 whitespace-pre-wrap">{a.description}</p>
                              )}
                              {a.attachments && a.attachments.length > 0 && (
                                <div className="flex flex-wrap gap-2 mt-2">
                                  {a.attachments.map((att, i) => (
                                    <a key={i} href={att.url} target="_blank" rel="noopener noreferrer">
                                      <img src={att.url} alt={att.original_name} className="max-w-xs max-h-40 rounded-lg border border-neutral-200 dark:border-neutral-600 hover:shadow-md transition-shadow" />
                                    </a>
                                  ))}
                                </div>
                              )}
                              <div className="text-[10px] text-neutral-400 mt-0.5">
                                {formatDateTime(a.occurred_at || a.created_at)}
                                {a.created_by_name && <span> &middot; {a.created_by_name}</span>}
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Notes */}
              <div className="card-light p-4">
                <div className="text-[10px] font-semibold text-neutral-500 uppercase tracking-wider mb-2">Case Notes</div>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  onBlur={() => handleSaveField('notes', notes)}
                  disabled={isResolved}
                  placeholder="e.g. 'Building an astrology app, needs high volume plan'"
                  rows={2}
                  className="w-full text-xs border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 rounded-lg px-2.5 py-1.5 text-neutral-900 dark:text-neutral-100 placeholder-neutral-400 resize-none"
                />
              </div>

              {/* Resolve */}
              {!isResolved && resolutions.length > 0 && (
                <div className="card-light p-4">
                  <div className="text-[10px] font-semibold text-neutral-500 uppercase tracking-wider mb-2">Resolve Case</div>
                  <div className="flex gap-2">
                    <select
                      value={resolutionCategory}
                      onChange={(e) => { setResolutionCategory(e.target.value); setResolutionSub(''); }}
                      className="flex-1 text-xs border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 rounded-lg px-2.5 py-1.5 text-neutral-900 dark:text-neutral-100 capitalize"
                    >
                      <option value="">Category...</option>
                      {resolutionCategories.map(c => <option key={c} value={c}>{c.replace(/_/g, ' ')}</option>)}
                    </select>
                    <select
                      value={resolutionSub}
                      onChange={(e) => setResolutionSub(e.target.value)}
                      disabled={!resolutionCategory}
                      className="flex-1 text-xs border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 rounded-lg px-2.5 py-1.5 text-neutral-900 dark:text-neutral-100 disabled:opacity-50"
                    >
                      <option value="">Reason...</option>
                      {resolutionSubs.map(r => <option key={r.sub_category} value={r.sub_category}>{r.label}</option>)}
                    </select>
                    <button
                      onClick={handleResolve}
                      disabled={!resolutionSub || resolveLoading}
                      className="px-4 py-1.5 bg-violet-600 text-white text-xs font-medium rounded-lg hover:bg-violet-700 disabled:opacity-50 transition-colors"
                    >
                      {resolveLoading ? 'Resolving...' : 'Resolve'}
                    </button>
                  </div>
                </div>
              )}

              {isResolved && (
                <div className="card-light p-4 border-emerald-200 dark:border-emerald-800">
                  <div className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                    Resolved: {data.case_resolution?.replace(/_/g, ' ') || 'Unknown'}
                  </div>
                  <div className="text-[10px] text-neutral-500 mt-0.5">on {formatDate(data.case_resolved_at)}</div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
