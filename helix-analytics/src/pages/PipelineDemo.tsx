import { useState } from 'react';
import {
  inquiryCases,
  signupCases,
  trialCases,
  winbackCases,
  REP_OPTIONS,
  TARGETS,
  TREND_DAYS,
  RESPONSE_TREND_MINS,
  QUALITY_TREND,
  CONVERSION_BY_SPEED,
  SIGNUP_FUNNEL,
  CONVERSION,
  LOST_COLD,
  SIGNUP_VOLUME_TREND,
  PRODUCT_MRR,
  LOST_MRR_COLD,
  CONVERSION_BY_QUALITY,
  type QualityFlag,
  type PipelineId,
  type Currency,
  type ActivityType,
  type MockActivity,
  type SignupCase,
  type TrialCase,
} from '../data/mockPipelineData';

type ViewAs = 'dg' | 'sales';

// ── Demo notice: this page is a frontend-only prototype with mock data. ──
// No backend, no API. Reuses the app's real design system (card-light, badges).

// ─── Helpers ───────────────────────────────────────────────────────────
function formatMoney(amountSmallestUnit: number, currency: Currency): string {
  const value = amountSmallestUnit / 100;
  const locale = currency === 'inr' ? 'en-IN' : 'en-US';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: currency.toUpperCase(),
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

function formatDate(iso: string | null): string {
  if (!iso) return '-';
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

// Most recent activity date from a list, formatted, with colour by recency.
function lastActivityCell(activities: MockActivity[]): { text: string; color: string } {
  if (activities.length === 0) return { text: '—', color: 'text-neutral-300 dark:text-neutral-600' };
  const latest = activities.reduce((a, b) => (new Date(a.date) > new Date(b.date) ? a : b));
  const days = Math.floor((Date.now() - new Date(latest.date).getTime()) / 86400000);
  const text = days <= 0 ? 'Today' : days === 1 ? '1d ago' : `${days}d ago`;
  const color = days <= 0 ? 'text-emerald-600 dark:text-emerald-400' : days <= 3 ? 'text-neutral-600 dark:text-neutral-300' : days <= 7 ? 'text-orange-600 dark:text-orange-400' : 'text-rose-600 dark:text-rose-400';
  return { text, color };
}

// Next follow-up date, with Overdue / Today / upcoming colouring.
function nextFollowUpCell(iso: string | null): { text: string; color: string } {
  if (!iso) return { text: '—', color: 'text-neutral-300 dark:text-neutral-600' };
  const days = Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000);
  if (days < 0) return { text: 'Overdue', color: 'text-rose-600 dark:text-rose-400 font-medium' };
  if (days === 0) return { text: 'Today', color: 'text-orange-600 dark:text-orange-400 font-medium' };
  return { text: formatDate(iso), color: 'text-neutral-600 dark:text-neutral-300' };
}

function formatMins(mins: number | null): string {
  if (mins === null) return '—';
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

// Colour a response time vs target: green within, amber up to 2x, red beyond.
function responseColor(mins: number | null, target: number): string {
  if (mins === null) return 'text-rose-600 dark:text-rose-400';
  if (mins <= target) return 'text-emerald-600 dark:text-emerald-400';
  if (mins <= target * 2) return 'text-amber-600 dark:text-amber-400';
  return 'text-rose-600 dark:text-rose-400';
}

function qualityColor(score: number): string {
  if (score >= 4) return 'text-emerald-600 dark:text-emerald-400';
  if (score >= 3) return 'text-amber-600 dark:text-amber-400';
  return 'text-rose-600 dark:text-rose-400';
}

function Stars({ score }: { score: number }) {
  return (
    <span className={`font-semibold ${qualityColor(score)}`} title={`${score} / 5`}>
      {'★'.repeat(Math.round(score))}<span className="text-neutral-300 dark:text-neutral-600">{'★'.repeat(5 - Math.round(score))}</span>
    </span>
  );
}

// Lightweight inline SVG trend line (no chart library).
function MiniLine({ data, stroke, labels, fmt }: { data: number[]; stroke: string; labels: string[]; fmt: (n: number) => string }) {
  const w = 240, h = 48, pad = 4;
  const min = Math.min(...data), max = Math.max(...data);
  const span = max - min || 1;
  const pts = data.map((v, i) => {
    const x = pad + (i / (data.length - 1)) * (w - pad * 2);
    const y = h - pad - ((v - min) / span) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const last = data[data.length - 1];
  const first = data[0];
  return (
    <div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-12" preserveAspectRatio="none">
        <polyline points={pts.join(' ')} fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        {data.map((_, i) => {
          const [x, y] = pts[i].split(',');
          return <circle key={i} cx={x} cy={y} r="1.8" fill={stroke} />;
        })}
      </svg>
      <div className="flex items-center justify-between text-[9px] text-neutral-400 mt-0.5">
        <span>{labels[0]}: {fmt(first)}</span>
        <span>{labels[labels.length - 1]}: {fmt(last)}</span>
      </div>
    </div>
  );
}

const SECTION = 'text-[10px] font-semibold text-neutral-500 uppercase tracking-wider mb-2';
const INPUT = 'text-xs border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 rounded-lg px-2.5 py-1.5 text-neutral-900 dark:text-neutral-100';

const ACTIVITY_DOT: Record<ActivityType, string> = {
  call: 'bg-green-500',
  email: 'bg-blue-500',
  whatsapp: 'bg-green-600',
  meeting: 'bg-purple-500',
  note: 'bg-neutral-500',
  demo: 'bg-primary-500',
};

function leadScoreBadge(score: number): { label: string; cls: string } {
  if (score >= 65) return { label: `Hot · ${score}`, cls: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300' };
  if (score >= 35) return { label: `Warm · ${score}`, cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' };
  return { label: `Cold · ${score}`, cls: 'bg-neutral-100 text-neutral-600 dark:bg-neutral-700 dark:text-neutral-300' };
}

const ACTIVATION_BADGE: Record<TrialCase['activation'], { label: string; cls: string }> = {
  hot: { label: 'Hot Lead', cls: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300' },
  active: { label: 'Activated', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' },
  low: { label: 'Low Use', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' },
  none: { label: 'Not Activated', cls: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300' },
};

const TRIAL_STATUS_BADGE: Record<TrialCase['status'], { label: string; cls: string }> = {
  trialing: { label: 'Trialing', cls: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300' },
  converted: { label: 'Converted', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' },
  churned: { label: 'Churned', cls: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300' },
  past_due: { label: 'Past Due', cls: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300' },
};

const STAGE_BADGE = 'inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold bg-neutral-100 text-neutral-600 dark:bg-neutral-700 dark:text-neutral-200';

const PIPELINES: { id: PipelineId; label: string; count: number }[] = [
  { id: 'inquiry', label: 'Sales Inquiry', count: inquiryCases.length },
  { id: 'signup', label: 'Signup', count: signupCases.length },
  { id: 'trial', label: 'Trial', count: trialCases.length },
  { id: 'winback', label: 'Win-back', count: winbackCases.length },
];

const PIPELINE_LABEL: Record<PipelineId, string> = {
  inquiry: 'Sales Inquiry',
  signup: 'Signup',
  trial: 'Trial',
  winback: 'Win-back',
};

// Table cell classes
const TH = 'border border-neutral-200 dark:border-neutral-700 text-left px-2.5 py-1.5 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider whitespace-nowrap';
const TD = 'border border-neutral-150 dark:border-neutral-700/50 px-2.5 py-1.5 text-xs';
const ROW = 'even:bg-neutral-50 dark:even:bg-neutral-800/50 hover:bg-amber-50/50 dark:hover:bg-neutral-700/40 transition-colors';

function StatPill({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <span className="px-1.5 py-0.5 rounded">
      <span className="text-neutral-500">{label}</span>{' '}
      <span className={`font-bold ${color}`}>{value}</span>
    </span>
  );
}

// ─── Shared right panel (assignment + CRM-standard log activity + timeline) ─
const ACT_ACTIONS = [
  { id: 'call', label: 'Call' },
  { id: 'email', label: 'Email' },
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'note', label: 'Note' },
  { id: 'task', label: 'Task' },
] as const;
type ActChoice = typeof ACT_ACTIONS[number]['id'];

const ACT_OUTCOMES: Record<ActChoice, string[]> = {
  call: ['Connected', 'No answer', 'Left voicemail', 'Busy'],
  email: ['Sent', 'Replied', 'Bounced'],
  whatsapp: ['Sent', 'Replied', 'No response'],
  note: [],
  task: [],
};

function RightPanel({ assignedTo, activities, onSetFollowUp }: { assignedTo: string | null; activities: MockActivity[]; onSetFollowUp: (d: string) => void }) {
  const [log, setLog] = useState<MockActivity[]>(activities);
  const [actType, setActType] = useState<ActChoice>('call');
  const [outcome, setOutcome] = useState('');
  const [note, setNote] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [nextFollowUp, setNextFollowUp] = useState('');
  const [resolution, setResolution] = useState<string | null>(null); // null = open
  const [resolutionNote, setResolutionNote] = useState('');
  const [pendingRes, setPendingRes] = useState('');
  const [pendingResNote, setPendingResNote] = useState('');

  const pickType = (t: ActChoice) => { setActType(t); setOutcome(''); };

  const save = () => {
    const now = new Date().toISOString();
    let entry: MockActivity;
    if (actType === 'task') {
      if (!taskTitle.trim()) return;
      entry = { type: 'meeting', subject: `Task: ${taskTitle}`, outcome: dueDate ? `due ${dueDate}` : undefined, date: now, by: 'You' };
    } else {
      if (!note.trim() && !outcome) return;
      const desc = [note.trim(), nextFollowUp ? `Next follow-up set: ${nextFollowUp}` : ''].filter(Boolean).join('\n');
      entry = { type: actType, outcome: outcome || undefined, description: desc || undefined, date: now, by: 'You' };
      if (nextFollowUp) onSetFollowUp(nextFollowUp); // logging updates the case follow-up date (shown in header)
    }
    setLog([entry, ...log]);
    setOutcome(''); setNote(''); setTaskTitle(''); setDueDate(''); setNextFollowUp('');
  };

  const outcomes = ACT_OUTCOMES[actType];

  return (
    <div className="space-y-4">
      <div className="card-light p-4">
        <div className={SECTION}>Assignment</div>
        <label className="text-[10px] text-neutral-400 block mb-1">Assigned to</label>
        <select defaultValue={assignedTo ?? ''} className={`w-full ${INPUT}`}>
          <option value="">Unassigned</option>
          {REP_OPTIONS.map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
        <p className="text-[9px] text-neutral-400 mt-1">Next follow-up shows in the header; set it when you log an activity.</p>
      </div>

      {resolution ? (
        <div className="card-light p-4 border-l-4 border-l-emerald-400">
          <div className={SECTION}>Case Resolved</div>
          <p className="text-sm font-medium text-emerald-700 dark:text-emerald-300">{resolution}</p>
          {resolutionNote && <p className="text-xs text-neutral-600 dark:text-neutral-300 mt-1 whitespace-pre-wrap">{resolutionNote}</p>}
          <p className="text-[10px] text-neutral-500 mt-0.5">Resolved just now. Kept as history.</p>
          <button type="button" onClick={() => { setResolution(null); setResolutionNote(''); setPendingRes(''); setPendingResNote(''); }} className="mt-2 px-3 py-1.5 text-xs font-medium rounded-lg border border-neutral-300 dark:border-neutral-600 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-700">
            Reopen case
          </button>
        </div>
      ) : (
      <div className="card-light p-4">
        <div className={SECTION}>Log Activity</div>
        {/* Quick-action buttons */}
        <div className="flex gap-1 mb-3">
          {ACT_ACTIONS.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => pickType(a.id)}
              className={`flex-1 px-2 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                actType === a.id
                  ? 'bg-primary-500 text-white border-primary-500'
                  : 'bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-700'
              }`}
            >{a.label}</button>
          ))}
        </div>

        {actType === 'task' ? (
          <div className="space-y-2">
            <input value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} placeholder="Task (e.g. Send Forecast API pricing)" className={`w-full ${INPUT} placeholder-neutral-400`} />
            <div>
              <label className="text-[10px] text-neutral-400 block mb-1">Due date</label>
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={`w-full ${INPUT}`} />
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {outcomes.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {outcomes.map((o) => (
                  <button key={o} type="button" onClick={() => setOutcome(outcome === o ? '' : o)}
                    className={`px-2 py-0.5 rounded-full text-[11px] font-medium border transition-colors ${
                      outcome === o ? 'bg-primary-100 text-primary-700 border-primary-300 dark:bg-primary-900/40 dark:text-primary-200 dark:border-primary-700' : 'bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-700'
                    }`}>{o}</button>
                ))}
              </div>
            )}
            <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="What happened? (paste screenshots with Ctrl+V)" rows={2} className={`w-full ${INPUT} placeholder-neutral-400 resize-none`} />
            <div className="flex items-center gap-2">
              <label className="text-[10px] text-neutral-400 whitespace-nowrap">Next follow-up</label>
              <input type="date" value={nextFollowUp} onChange={(e) => setNextFollowUp(e.target.value)} className={INPUT} />
            </div>
          </div>
        )}

        <button type="button" onClick={save} className="mt-2 px-3 py-1.5 bg-primary-500 text-white text-xs font-medium rounded-lg hover:bg-primary-600 transition-colors">
          {actType === 'task' ? 'Schedule task' : 'Log activity'}
        </button>
      </div>
      )}

      {!resolution && (
        <div className="card-light p-4">
          <div className={SECTION}>Resolve Case</div>
          <div className="flex gap-2">
            <select value={pendingRes} onChange={(e) => setPendingRes(e.target.value)} className={`flex-1 ${INPUT}`}>
              <option value="">Pick a reason…</option>
              <optgroup label="Won">
                <option value="Converted to trial">Converted to trial</option>
              </optgroup>
              <optgroup label="Lost">
                <option value="Not interested">Not interested</option>
                <option value="Wrong fit / no use-case">Wrong fit / no use-case</option>
                <option value="No response">No response</option>
                <option value="Junk / spam">Junk / spam</option>
              </optgroup>
            </select>
            <button type="button" disabled={!pendingRes} onClick={() => { setResolution(pendingRes); setResolutionNote(pendingResNote.trim()); }} className="px-4 py-1.5 bg-emerald-600 text-white text-xs font-medium rounded-lg hover:bg-emerald-700 disabled:opacity-50 transition-colors">
              Resolve
            </button>
          </div>
          <textarea value={pendingResNote} onChange={(e) => setPendingResNote(e.target.value)} placeholder="Add a note (optional) — context for why this resolution" rows={2} className={`w-full mt-2 ${INPUT} placeholder-neutral-400 resize-none`} />
          <p className="text-[10px] text-neutral-400 mt-1.5">Reason = the category. Note = the detail. Losing a lead is always manual; only "Converted to trial" can auto-resolve.</p>
        </div>
      )}

      <div className="card-light p-4">
        <div className={SECTION}>Activity Timeline {log.length > 0 && `(${log.length})`}</div>
        {log.length === 0 ? (
          <p className="text-xs text-neutral-400">No activities logged yet.</p>
        ) : (
          <div className="space-y-3">
            {log.map((a, i) => (
              <div key={i} className="flex gap-2 p-2 -mx-2 rounded-lg">
                <div className={`w-2.5 h-2.5 rounded-full mt-1.5 flex-shrink-0 ring-2 ring-white dark:ring-neutral-800 ${ACTIVITY_DOT[a.type]}`} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 capitalize">
                      {a.type === 'whatsapp' ? 'WhatsApp' : a.type}
                    </span>
                    {a.subject && <span className="text-xs text-neutral-500 dark:text-neutral-400 truncate">&mdash; {a.subject}</span>}
                  </div>
                  {a.outcome && (
                    <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-medium bg-neutral-100 text-neutral-700 dark:bg-neutral-700 dark:text-neutral-300 mt-0.5">
                      {a.outcome.replace(/_/g, ' ')}
                    </span>
                  )}
                  {a.description && <p className="text-xs text-neutral-600 dark:text-neutral-300 mt-0.5 whitespace-pre-wrap">{a.description}</p>}
                  <div className="text-[10px] text-neutral-400 mt-0.5">
                    {formatDateTime(a.date)} &middot; {a.by}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── AI banner + header ──────────────────────────────────────────────────
function DetailHeader({
  pipeline, name, email, phone, stage, caseNo, statusBadge, followUp, onBack,
}: {
  pipeline: PipelineId; name: string; email: string; phone?: string; stage: string; caseNo: string;
  statusBadge?: { label: string; cls: string }; followUp?: string | null; onBack: () => void;
}) {
  return (
    <div className="flex items-center justify-between flex-wrap gap-2">
      <div className="flex items-center gap-2 flex-wrap">
        <button onClick={onBack} className="text-sm text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300">&larr; Pipeline</button>
        <h1 className="text-lg font-bold text-neutral-900 dark:text-neutral-100">{name}</h1>
        <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold bg-primary-100 text-primary-700 dark:bg-primary-900/40 dark:text-primary-300">{PIPELINE_LABEL[pipeline]}</span>
        {statusBadge && <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold ${statusBadge.cls}`}>{statusBadge.label}</span>}
        <span className={STAGE_BADGE}>{stage}</span>
        <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">Open</span>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
          Next follow-up: {followUp ? formatDate(followUp) : <span className="text-neutral-400">not set</span>}
        </span>
        <span className="text-[10px] text-neutral-400 font-mono">{caseNo}</span>
      </div>
      <div className="text-xs text-neutral-500 text-right">
        <div>{email}</div>
        {phone && <div>{phone}</div>}
      </div>
    </div>
  );
}

function AiBanner({ text }: { text: string }) {
  return (
    <div className="rounded-xl border border-violet-200 dark:border-violet-800 bg-violet-50 dark:bg-violet-950/30 px-4 py-3 flex gap-3 items-start">
      <div className="w-6 h-6 rounded-full bg-violet-500 flex items-center justify-center flex-shrink-0">
        <span className="text-white text-xs font-bold">AI</span>
      </div>
      <div>
        <p className="text-sm font-medium text-violet-900 dark:text-violet-200">{text}</p>
        <p className="text-[10px] text-violet-400 dark:text-violet-500 mt-1">Updated just now</p>
      </div>
    </div>
  );
}

// ─── Signup detail (left panel: signup info + lead score + interest) ──────
function SignupDetail({ c, onBack }: { c: SignupCase; onBack: () => void }) {
  const badge = leadScoreBadge(c.leadScore);
  const [followUp, setFollowUp] = useState<string | null>(c.followUpDate ?? null);
  return (
    <div className="p-4 space-y-4">
      <DetailHeader pipeline="signup" name={c.contactName} email={c.email} phone={c.phone} stage={c.stage} caseNo={c.caseNo} followUp={followUp} onBack={onBack} />
      <AiBanner text={c.aiSuggestion} />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="space-y-4">
          <div className="card-light p-4">
            <div className={SECTION}>Signup Info</div>
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between"><span className="text-neutral-500">Signed up</span><span className="text-neutral-900 dark:text-neutral-100 font-medium">{formatDate(c.signupDate)}</span></div>
              <div className="flex justify-between"><span className="text-neutral-500">Days since signup</span><span className="text-neutral-900 dark:text-neutral-100 font-medium">{c.daysSinceSignup}d</span></div>
              <div className="flex justify-between"><span className="text-neutral-500">Source site</span><span className="text-neutral-900 dark:text-neutral-100 font-medium">{c.sourceSite}</span></div>
              <div className="flex justify-between"><span className="text-neutral-500">Country</span><span className="text-neutral-900 dark:text-neutral-100 font-medium">{c.country || '-'}</span></div>
            </div>
          </div>

          <div className="card-light p-4">
            <div className={SECTION}>Lead Score</div>
            <div className="flex items-center gap-3">
              <div className="text-3xl font-bold text-neutral-900 dark:text-neutral-100">{c.leadScore}</div>
              <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold ${badge.cls}`}>{badge.label}</span>
            </div>
            <div className="mt-2 h-2 bg-neutral-200 dark:bg-neutral-700 rounded-full overflow-hidden">
              <div className="h-full bg-violet-500 rounded-full transition-all" style={{ width: `${c.leadScore}%` }} />
            </div>
            <p className="text-[10px] text-neutral-400 mt-1.5">Intent-by-proxy score. No usage data exists before a trial.</p>
          </div>

          <div className="card-light p-4">
            <div className={SECTION}>Response &amp; Quality</div>
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between"><span className="text-neutral-500">Attended via</span><span className="text-neutral-900 dark:text-neutral-100 font-medium capitalize">{c.attendedVia ? (c.attendedVia === 'whatsapp' ? 'WhatsApp' : c.attendedVia) : 'Not yet attended'}</span></div>
              <div className="flex justify-between"><span className="text-neutral-500">First response</span><span className={`font-medium ${responseColor(c.firstResponseMins, TARGETS.firstResponseMins)}`}>{formatMins(c.firstResponseMins)} <span className="text-neutral-400">(target &lt; {formatMins(TARGETS.firstResponseMins)})</span></span></div>
            </div>
            {c.quality ? (
              <div className="mt-3 pt-3 border-t border-neutral-100 dark:border-neutral-700">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">AI Quality</span>
                  <Stars score={c.quality.overall} />
                </div>
                <div className="grid grid-cols-4 gap-2 text-center mb-2">
                  {([['Tone', c.quality.tone], ['Accuracy', c.quality.accuracy], ['Relevance', c.quality.relevance], ['Playbook', c.quality.playbook]] as const).map(([label, val]) => (
                    <div key={label} className="bg-neutral-50 dark:bg-neutral-800 rounded-lg p-1.5">
                      <div className={`text-sm font-bold ${qualityColor(val)}`}>{val}</div>
                      <div className="text-[9px] text-neutral-500">{label}</div>
                    </div>
                  ))}
                </div>
                <div className="flex items-center gap-1.5 flex-wrap mb-2 text-[10px]">
                  <span className={`inline-flex px-1.5 py-0.5 rounded ${c.quality.answeredAsk ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'}`}>{c.quality.answeredAsk ? 'Answered their ask' : 'Did not answer ask'}</span>
                  {c.quality.promiseKept === false && <span className="inline-flex px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">Broke a promise</span>}
                  <span className={`inline-flex px-1.5 py-0.5 rounded capitalize ${c.quality.sentiment === 'positive' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' : c.quality.sentiment === 'negative' ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300' : 'bg-neutral-100 text-neutral-600 dark:bg-neutral-700 dark:text-neutral-300'}`}>{c.quality.sentiment}</span>
                </div>
                <p className="text-[11px] text-neutral-600 dark:text-neutral-300"><span className="font-semibold">Do better:</span> {c.quality.note}</p>
              </div>
            ) : (
              <p className="text-[11px] text-neutral-500 mt-3 pt-3 border-t border-neutral-100 dark:border-neutral-700">Not attended yet, no quality rating.</p>
            )}
          </div>

          <div className="card-light p-4">
            <div className={SECTION}>Interest</div>
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between"><span className="text-neutral-500">Product interest</span><span className="text-neutral-900 dark:text-neutral-100 font-medium">{c.productInterest}</span></div>
              <div className="flex justify-between"><span className="text-neutral-500">Phone</span><span className="text-neutral-900 dark:text-neutral-100 font-medium">{c.phone || '-'}</span></div>
            </div>
            <div className="mt-3 pt-3 border-t border-neutral-100 dark:border-neutral-700">
              <p className="text-[11px] text-neutral-500">No trial started yet. No API usage to show.</p>
            </div>
          </div>
        </div>
        <RightPanel assignedTo={c.assignedTo} activities={c.activities} onSetFollowUp={setFollowUp} />
      </div>
    </div>
  );
}

// ─── Trial detail (left panel: journey + usage + subscription) ────────────
function TrialDetail({ c, onBack }: { c: TrialCase; onBack: () => void }) {
  const isEnded = c.status !== 'trialing';
  const [followUp, setFollowUp] = useState<string | null>(c.followUpDate ?? null);
  const dayProgress = Math.min(100, (c.trialDay / c.totalDays) * 100);
  const maxCalls = Math.max(1, ...c.apiBreakdown.map((a) => a.total_calls));
  const barColor = c.status === 'converted' ? 'bg-emerald-500' : c.status === 'churned' ? 'bg-rose-500' : c.daysRemaining <= 2 ? 'bg-orange-500' : 'bg-primary-500';
  return (
    <div className="p-4 space-y-4">
      <DetailHeader pipeline="trial" name={c.contactName} email={c.email} phone={c.phone} stage={c.stage} caseNo={c.caseNo} statusBadge={TRIAL_STATUS_BADGE[c.status]} followUp={followUp} onBack={onBack} />
      <AiBanner text={c.aiSuggestion} />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="space-y-4">
          <div className="card-light p-4">
            <div className={SECTION}>{isEnded ? `Trial Completed — ${c.totalDays} days` : `Trial Journey — Day ${c.trialDay} of ${c.totalDays}`}</div>
            <div className="flex items-center gap-3 mb-2">
              <div className="flex-1 h-2 bg-neutral-200 dark:bg-neutral-700 rounded-full overflow-hidden">
                <div className={`h-full ${barColor} rounded-full transition-all`} style={{ width: `${dayProgress}%` }} />
              </div>
              <span className="text-xs font-semibold whitespace-nowrap text-neutral-700 dark:text-neutral-200">
                {isEnded ? TRIAL_STATUS_BADGE[c.status].label : `${c.daysRemaining}d left`}
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-neutral-500">
              <span>Started {formatDate(c.trialStart)}</span>
              <span>{isEnded ? 'Ended' : 'Ends'} {formatDate(c.trialEnd)}</span>
            </div>
          </div>

          <div className="card-light p-4">
            <div className={SECTION}>API Usage During Trial</div>
            <div className="grid grid-cols-3 gap-3 mb-3">
              <div className="bg-neutral-50 dark:bg-neutral-800 rounded-lg p-2.5">
                <div className="text-lg font-semibold text-violet-600 dark:text-violet-400">{c.apiCalls.toLocaleString()}</div>
                <div className="text-[10px] text-neutral-500">Total calls</div>
              </div>
              <div className="bg-neutral-50 dark:bg-neutral-800 rounded-lg p-2.5">
                <div className="text-lg font-semibold text-emerald-600 dark:text-emerald-400">{c.callsToday}</div>
                <div className="text-[10px] text-neutral-500">Calls today</div>
              </div>
              <div className="bg-neutral-50 dark:bg-neutral-800 rounded-lg p-2.5">
                <div className="text-lg font-semibold text-amber-600 dark:text-amber-400">{c.apiBreakdown.length}</div>
                <div className="text-[10px] text-neutral-500">APIs used</div>
              </div>
            </div>
            {c.apiBreakdown.length === 0 ? (
              <p className="text-xs text-neutral-400">No API calls made during trial.</p>
            ) : (
              <div className="space-y-1.5">
                <div className="text-[10px] text-neutral-400 mb-1">Endpoint breakdown</div>
                {c.apiBreakdown.map((api) => (
                  <div key={api.api_name} className="flex items-center justify-between text-xs">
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
          </div>

          <div className="card-light p-4">
            <div className={SECTION}>Subscription Details</div>
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between"><span className="text-neutral-500">Products</span><span className="text-neutral-900 dark:text-neutral-100 font-medium text-right max-w-[250px] truncate">{c.products}</span></div>
              <div className="flex justify-between"><span className="text-neutral-500">Plan amount</span><span className="text-neutral-900 dark:text-neutral-100 font-medium">{formatMoney(c.planAmount, c.currency)}/mo</span></div>
              <div className="flex justify-between"><span className="text-neutral-500">First API call</span><span className="text-neutral-900 dark:text-neutral-100">{formatDate(c.firstCall)}</span></div>
              <div className="flex justify-between"><span className="text-neutral-500">Last API call</span><span className="text-neutral-900 dark:text-neutral-100">{formatDate(c.lastCall)}</span></div>
            </div>
          </div>
        </div>
        <RightPanel assignedTo={c.assignedTo} activities={c.activities} onSetFollowUp={setFollowUp} />
      </div>
    </div>
  );
}

// ─── List views ───────────────────────────────────────────────────────────
function InquiryList() {
  return (
    <div className="p-4">
      <div className="flex items-center gap-4 mb-3 flex-wrap">
        <h1 className="text-lg font-bold text-neutral-900 dark:text-neutral-100">Sales Inquiry</h1>
        <div className="flex items-center gap-1 text-xs">
          <StatPill label="Total" value={inquiryCases.length} color="text-neutral-900 dark:text-neutral-100" />
        </div>
      </div>
      <div className="card-light overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead className="bg-neutral-50 dark:bg-neutral-800/50">
              <tr>
                <th className={TH}>Contact</th><th className={TH}>Type</th><th className={TH}>Message</th><th className={TH}>When</th><th className={TH}>Stage</th><th className={TH}>Assigned</th><th className={TH}>Last Activity</th>
              </tr>
            </thead>
            <tbody>
              {inquiryCases.map((c) => {
                const la = lastActivityCell(c.activities);
                return (
                <tr key={c.id} className={ROW}>
                  <td className={TD}><div className="font-medium text-neutral-900 dark:text-neutral-100">{c.contactName}</div><div className="text-[10px] text-neutral-500 truncate max-w-[180px]">{c.email}</div></td>
                  <td className={TD}><span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold ${c.inquiryType === 'demo' ? 'bg-primary-100 text-primary-700 dark:bg-primary-900/40 dark:text-primary-300' : 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'}`}>{c.inquiryType === 'demo' ? 'Demo' : "Let's Talk"}</span></td>
                  <td className={TD}><div className="max-w-[320px] truncate text-neutral-700 dark:text-neutral-300" title={c.message}>{c.message}</div></td>
                  <td className={`${TD} whitespace-nowrap`}>{formatDateTime(c.when)}</td>
                  <td className={TD}><span className={STAGE_BADGE}>{c.stage}</span></td>
                  <td className={`${TD} whitespace-nowrap`}>{c.assignedTo || <span className="text-neutral-300 dark:text-neutral-600">&mdash;</span>}</td>
                  <td className={`${TD} whitespace-nowrap`}><span className={la.color}>{la.text}</span></td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-[11px] text-neutral-400 mt-2">Detail view for Sales Inquiry is not part of this demo (list only).</p>
    </div>
  );
}

// ─── Quality drill-down (slide-over) ─────────────────────────────────────
const FLAG_LABEL: Record<QualityFlag, string> = {
  unanswered_question: 'Unanswered question',
  wrong_info: 'Wrong info given',
  broken_promise: 'Broken promise',
  negative_sentiment: 'Negative sentiment',
};

function QualityDrillPanel({ cases, onClose }: { cases: SignupCase[]; onClose: () => void }) {
  const rated = cases.filter((c) => c.quality);
  const avg = (sel: (q: NonNullable<SignupCase['quality']>) => number) => rated.length ? rated.reduce((s, c) => s + sel(c.quality!), 0) / rated.length : 0;
  const dims = [
    { label: 'Tone', val: avg((q) => q.tone) },
    { label: 'Accuracy', val: avg((q) => q.accuracy) },
    { label: 'Relevance (answered ask)', val: avg((q) => q.relevance) },
    { label: 'Playbook adherence', val: avg((q) => q.playbook) },
  ].sort((a, b) => a.val - b.val); // weakest first
  const dist = [5, 4, 3, 2, 1].map((n) => ({ n, count: rated.filter((c) => Math.round(c.quality!.overall) === n).length }));
  const maxDist = Math.max(1, ...dist.map((d) => d.count));
  const answeredRate = rated.length ? Math.round((rated.filter((c) => c.quality!.answeredAsk).length / rated.length) * 100) : 0;
  const flagTally: Record<string, number> = {};
  rated.forEach((c) => c.quality!.flags.forEach((f) => { flagTally[f] = (flagTally[f] || 0) + 1; }));
  const lowExamples = rated.filter((c) => c.quality!.overall <= 3).sort((a, b) => a.quality!.overall - b.quality!.overall);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full max-w-md bg-white dark:bg-neutral-900 h-full overflow-y-auto shadow-2xl p-4 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-neutral-900 dark:text-neutral-100">Quality Breakdown</h2>
            <p className="text-[11px] text-neutral-500">AI-scored nightly across all channels &middot; {rated.length} conversations rated</p>
          </div>
          <button onClick={onClose} className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 text-lg leading-none">&times;</button>
        </div>

        {/* Overall + answered-ask */}
        <div className="grid grid-cols-2 gap-3">
          <div className="card-light p-3">
            <div className="text-[10px] text-neutral-500 uppercase tracking-wider">Avg Quality</div>
            <div className="text-xl font-bold"><Stars score={avg((q) => q.overall)} /></div>
          </div>
          <div className="card-light p-3">
            <div className="text-[10px] text-neutral-500 uppercase tracking-wider">Answered Their Ask</div>
            <div className={`text-xl font-bold ${answeredRate >= 80 ? 'text-emerald-600 dark:text-emerald-400' : answeredRate >= 50 ? 'text-amber-600 dark:text-amber-400' : 'text-rose-600 dark:text-rose-400'}`}>{answeredRate}%</div>
          </div>
        </div>

        {/* Dimension breakdown (weakest first) */}
        <div className="card-light p-3">
          <div className={SECTION}>By Dimension (weakest first)</div>
          <div className="space-y-1.5">
            {dims.map((d) => (
              <div key={d.label} className="flex items-center justify-between text-xs gap-2">
                <span className="text-neutral-700 dark:text-neutral-300 w-40 truncate">{d.label}</span>
                <div className="flex-1 h-2 bg-neutral-100 dark:bg-neutral-700 rounded-full overflow-hidden">
                  <div className={`h-full rounded-full ${d.val >= 4 ? 'bg-emerald-500' : d.val >= 3 ? 'bg-amber-500' : 'bg-rose-500'}`} style={{ width: `${(d.val / 5) * 100}%` }} />
                </div>
                <span className={`font-medium w-8 text-right ${qualityColor(d.val)}`}>{d.val.toFixed(1)}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Distribution */}
        <div className="card-light p-3">
          <div className={SECTION}>Score Distribution</div>
          <div className="space-y-1">
            {dist.map((d) => (
              <div key={d.n} className="flex items-center gap-2 text-xs">
                <span className="w-6 text-neutral-500">{d.n}★</span>
                <div className="flex-1 h-2 bg-neutral-100 dark:bg-neutral-700 rounded-full overflow-hidden">
                  <div className={`h-full rounded-full ${d.n >= 4 ? 'bg-emerald-500' : d.n === 3 ? 'bg-amber-500' : 'bg-rose-500'}`} style={{ width: `${(d.count / maxDist) * 100}%` }} />
                </div>
                <span className="w-6 text-right text-neutral-500">{d.count}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Flags */}
        <div className="card-light p-3">
          <div className={SECTION}>Issues Flagged</div>
          {Object.keys(flagTally).length === 0 ? (
            <p className="text-xs text-emerald-600 dark:text-emerald-400">No issues flagged.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(flagTally).map(([f, n]) => (
                <span key={f} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">
                  {FLAG_LABEL[f as QualityFlag]} · {n}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Quality -> conversion */}
        <div className="card-light p-3 border-l-4 border-l-emerald-400">
          <div className={SECTION}>Quality → Conversion</div>
          <p className="text-xs text-neutral-700 dark:text-neutral-300">High-quality replies (4-5★) convert at <span className="font-bold">{CONVERSION_BY_QUALITY.highPct}%</span>; low-quality (1-2★) at just <span className="font-bold text-rose-600 dark:text-rose-400">{CONVERSION_BY_QUALITY.lowPct}%</span>.</p>
        </div>

        {/* Low-quality examples */}
        <div className="card-light p-3 border-l-4 border-l-rose-400">
          <div className={SECTION}>Low-quality examples (≤3★)</div>
          {lowExamples.length === 0 ? (
            <p className="text-xs text-emerald-600 dark:text-emerald-400">None. Every rated reply is 4★+.</p>
          ) : (
            <ul className="space-y-2">
              {lowExamples.map((c) => (
                <li key={c.id} className="text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-neutral-900 dark:text-neutral-100">{c.contactName}</span>
                    <Stars score={c.quality!.overall} />
                    <span className="text-[10px] text-neutral-400">{c.assignedTo || 'unassigned'}</span>
                  </div>
                  <p className="text-neutral-600 dark:text-neutral-300 mt-0.5">{c.quality!.note}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Lens 2: Execution (time + quality per agent) ────────────────────────
function ExecutionLens({ cases }: { cases: SignupCase[] }) {
  const [showQuality, setShowQuality] = useState(false);
  const attended = cases.filter((c) => c.firstResponseMins !== null);
  const unattended = cases.filter((c) => c.activities.length === 0);
  const teamAvg = attended.length ? Math.round(attended.reduce((s, c) => s + (c.firstResponseMins || 0), 0) / attended.length) : null;
  const slaBreaches = attended.filter((c) => (c.firstResponseMins || 0) > TARGETS.firstResponseMins).length;

  const agents = REP_OPTIONS.map((name) => {
    const mine = cases.filter((c) => c.assignedTo === name);
    const withFr = mine.filter((c) => c.firstResponseMins !== null);
    const withQ = mine.filter((c) => c.quality);
    const avgFr = withFr.length ? Math.round(withFr.reduce((s, c) => s + (c.firstResponseMins || 0), 0) / withFr.length) : null;
    const onTime = withFr.filter((c) => (c.firstResponseMins || 0) <= TARGETS.firstResponseMins).length;
    const onTimePct = withFr.length ? Math.round((onTime / withFr.length) * 100) : 0;
    const avgQ = withQ.length ? withQ.reduce((s, c) => s + (c.quality!.overall), 0) / withQ.length : 0;
    const channels: Record<string, number> = {};
    mine.forEach((c) => { if (c.attendedVia) channels[c.attendedVia] = (channels[c.attendedVia] || 0) + 1; });
    return { name, handled: mine.length, avgFr, onTimePct, avgQ, channels };
  }).filter((a) => a.handled > 0 || cases.length === signupCases.length);

  // Worst misses: unattended hot leads, very slow, or low quality
  const misses = cases
    .filter((c) => (c.firstResponseMins === null && c.leadScore >= 65) || (c.firstResponseMins !== null && c.firstResponseMins > TARGETS.firstResponseMins * 2) || (c.quality && c.quality.overall <= 2))
    .slice(0, 4);

  return (
    <div className="space-y-3">
      {/* Team summary tiles */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="card-light p-3">
          <div className="text-[10px] text-neutral-500 uppercase tracking-wider">Avg First Response</div>
          <div className={`text-xl font-bold ${responseColor(teamAvg, TARGETS.firstResponseMins)}`}>{formatMins(teamAvg)}</div>
          <div className="text-[10px] text-neutral-400">team-wide</div>
        </div>
        <div className="card-light p-3">
          <div className="text-[10px] text-neutral-500 uppercase tracking-wider">SLA Breaches</div>
          <div className={`text-xl font-bold ${slaBreaches ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>{slaBreaches}<span className="text-sm text-neutral-400">/{attended.length}</span></div>
          <div className="text-[10px] text-neutral-400">over {formatMins(TARGETS.firstResponseMins)}</div>
        </div>
        <div className="card-light p-3">
          <div className="text-[10px] text-neutral-500 uppercase tracking-wider">Attended</div>
          <div className="text-xl font-bold text-neutral-900 dark:text-neutral-100">{attended.length}<span className="text-sm text-neutral-400">/{cases.length}</span></div>
          <div className="text-[10px] text-neutral-400">signups touched</div>
        </div>
        <div className="card-light p-3">
          <div className="text-[10px] text-neutral-500 uppercase tracking-wider">Unattended</div>
          <div className={`text-xl font-bold ${unattended.length ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>{unattended.length}</div>
          <div className="text-[10px] text-neutral-400">need an owner</div>
        </div>
        <button type="button" onClick={() => setShowQuality(true)} className="card-light p-3 text-left hover:ring-2 hover:ring-primary-300 dark:hover:ring-primary-700 transition-shadow cursor-pointer">
          <div className="text-[10px] text-neutral-500 uppercase tracking-wider flex items-center gap-1">Avg Quality <span className="text-primary-500">↗</span></div>
          <div className="text-xl font-bold"><Stars score={attended.length ? attended.reduce((s, c) => s + (c.quality?.overall || 0), 0) / attended.length : 0} /></div>
          <div className="text-[10px] text-neutral-400">click to break down</div>
        </button>
      </div>
      {showQuality && <QualityDrillPanel cases={cases} onClose={() => setShowQuality(false)} />}

      {/* Trends + speed-to-conversion */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="card-light p-4">
          <div className={SECTION}>First Response Trend (7d)</div>
          <MiniLine data={RESPONSE_TREND_MINS} stroke="#10b981" labels={TREND_DAYS} fmt={(n) => formatMins(Math.round(n))} />
        </div>
        <div className="card-light p-4">
          <div className={SECTION}>Quality Trend (7d)</div>
          <MiniLine data={QUALITY_TREND} stroke="#8b5cf6" labels={TREND_DAYS} fmt={(n) => `${n.toFixed(1)}★`} />
        </div>
        <div className="card-light p-4 border-l-4 border-l-emerald-400">
          <div className={SECTION}>Speed → Conversion</div>
          <p className="text-xs text-neutral-700 dark:text-neutral-300">
            Leads answered <span className="font-semibold text-emerald-600 dark:text-emerald-400">within {formatMins(TARGETS.firstResponseMins)}</span> start a trial at <span className="font-bold">{CONVERSION_BY_SPEED.underTargetPct}%</span>.
          </p>
          <p className="text-xs text-neutral-700 dark:text-neutral-300 mt-1">
            Answered <span className="font-semibold text-rose-600 dark:text-rose-400">late</span>: just <span className="font-bold">{CONVERSION_BY_SPEED.overTargetPct}%</span>.
          </p>
          <p className="text-[10px] text-neutral-400 mt-2">Faster first response directly lifts conversion.</p>
        </div>
      </div>

      {/* Per-agent cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {agents.map((a) => (
          <div key={a.name} className="card-light p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">{a.name}</span>
              <span className="text-[10px] text-neutral-500">{a.handled} handled</span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="bg-neutral-50 dark:bg-neutral-800 rounded-lg p-2">
                <div className={`text-base font-bold ${responseColor(a.avgFr, TARGETS.firstResponseMins)}`}>{formatMins(a.avgFr)}</div>
                <div className="text-[10px] text-neutral-500">Avg 1st response</div>
              </div>
              <div className="bg-neutral-50 dark:bg-neutral-800 rounded-lg p-2">
                <div className={`text-base font-bold ${a.onTimePct >= 80 ? 'text-emerald-600 dark:text-emerald-400' : a.onTimePct >= 50 ? 'text-amber-600 dark:text-amber-400' : 'text-rose-600 dark:text-rose-400'}`}>{a.onTimePct}%</div>
                <div className="text-[10px] text-neutral-500">On-time</div>
              </div>
              <div className="bg-neutral-50 dark:bg-neutral-800 rounded-lg p-2">
                <div className="text-base font-bold"><Stars score={a.avgQ} /></div>
                <div className="text-[10px] text-neutral-500">Avg quality</div>
              </div>
            </div>
            <div className="mt-2 flex items-center gap-2 flex-wrap text-[10px] text-neutral-500">
              <span>Channels:</span>
              {Object.entries(a.channels).length === 0 ? <span>—</span> : Object.entries(a.channels).map(([ch, n]) => (
                <span key={ch} className="inline-flex px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-700 capitalize">{ch === 'whatsapp' ? 'WhatsApp' : ch} · {n}</span>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* What should have been done better */}
      <div className="card-light p-4 border-l-4 border-l-rose-400">
        <div className={SECTION}>What could be done better</div>
        <ul className="space-y-1.5">
          {misses.map((c) => (
            <li key={c.id} className="text-xs text-neutral-700 dark:text-neutral-300 flex gap-2">
              <span className="text-rose-500 mt-0.5">●</span>
              <span><span className="font-medium">{c.contactName}</span> ({c.assignedTo || 'unassigned'}) — {c.quality?.note || (c.firstResponseMins === null ? `Hot lead (score ${c.leadScore}) still unattended.` : `Slow first response: ${formatMins(c.firstResponseMins)}.`)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// ─── Lens 1: Funnel Health (the outcome) ─────────────────────────────────
function FunnelLens({ cases }: { cases: SignupCase[] }) {
  const f = SIGNUP_FUNNEL;
  const convDelta = CONVERSION.currentPct - CONVERSION.prevPct;
  const steps = [
    { label: 'Signups', n: f.signups, color: 'bg-neutral-400' },
    { label: 'Attended', n: f.attended, color: 'bg-blue-500' },
    { label: 'Engaged', n: f.engaged, color: 'bg-violet-500' },
    { label: 'Trial started', n: f.trialStarted, color: 'bg-emerald-500' },
  ];
  const why = { no_product: 0, not_contacted: 0, contacted_no_reply: 0, engaged: 0 };
  cases.forEach((c) => {
    if (c.productInterest === 'Not chosen') why.no_product++;
    else if (c.activities.length === 0) why.not_contacted++;
    else if (c.stage === 'Engaged') why.engaged++;
    else why.contacted_no_reply++;
  });
  const whyRows = [
    { label: 'No product chosen (site friction)', n: why.no_product, color: 'text-rose-600 dark:text-rose-400' },
    { label: 'Picked product, never contacted', n: why.not_contacted, color: 'text-rose-600 dark:text-rose-400' },
    { label: 'Contacted, no reply', n: why.contacted_no_reply, color: 'text-amber-600 dark:text-amber-400' },
    { label: 'Engaged, still hesitating', n: why.engaged, color: 'text-blue-600 dark:text-blue-400' },
  ];

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="card-light p-3">
          <div className="text-[10px] text-neutral-500 uppercase tracking-wider">Signup → Trial</div>
          <div className="text-xl font-bold text-neutral-900 dark:text-neutral-100">{CONVERSION.currentPct}%
            <span className={`text-xs ml-1 ${convDelta < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>{convDelta < 0 ? '▼' : '▲'}{Math.abs(convDelta)}</span>
          </div>
          <div className="text-[10px] text-neutral-400">vs {CONVERSION.prevPct}% last period</div>
        </div>
        <div className="card-light p-3">
          <div className="text-[10px] text-neutral-500 uppercase tracking-wider">Signups</div>
          <div className="text-xl font-bold text-neutral-900 dark:text-neutral-100">{f.signups}</div>
          <div className="text-[10px] text-neutral-400">this period</div>
        </div>
        <div className="card-light p-3">
          <div className="text-[10px] text-neutral-500 uppercase tracking-wider">Trials Started</div>
          <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400">{f.trialStarted}</div>
          <div className="text-[10px] text-neutral-400">converted from signup</div>
        </div>
        <div className="card-light p-3">
          <div className="text-[10px] text-neutral-500 uppercase tracking-wider">Lost / Cold</div>
          <div className="text-xl font-bold text-rose-600 dark:text-rose-400">{LOST_COLD}</div>
          <div className="text-[10px] text-neutral-400">aged out, no trial</div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {/* Funnel */}
        <div className="card-light p-4 md:col-span-2">
          <div className={SECTION}>Signup → Trial Funnel (this period)</div>
          <div className="space-y-2">
            {steps.map((s, i) => {
              const pct = Math.round((s.n / f.signups) * 100);
              const drop = i > 0 ? Math.round(((steps[i - 1].n - s.n) / steps[i - 1].n) * 100) : 0;
              return (
                <div key={s.label}>
                  <div className="flex items-center justify-between text-xs mb-0.5">
                    <span className="text-neutral-700 dark:text-neutral-300">{s.label}</span>
                    <span className="text-neutral-500">{s.n} ({pct}%){i > 0 && drop > 0 && <span className="text-rose-500 ml-1">−{drop}% drop</span>}</span>
                  </div>
                  <div className="h-3 bg-neutral-100 dark:bg-neutral-700 rounded-full overflow-hidden">
                    <div className={`h-full ${s.color} rounded-full transition-all`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        {/* Volume trend */}
        <div className="card-light p-4">
          <div className={SECTION}>Signup Volume (7d)</div>
          <MiniLine data={SIGNUP_VOLUME_TREND} stroke="#3b82f6" labels={TREND_DAYS} fmt={(n) => `${Math.round(n)}`} />
        </div>
      </div>

      {/* Why no trial yet */}
      <div className="card-light p-4 border-l-4 border-l-amber-400">
        <div className={SECTION}>Why haven&apos;t the shown signups trialed yet?</div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {whyRows.map((r) => (
            <div key={r.label} className="bg-neutral-50 dark:bg-neutral-800 rounded-lg p-2.5">
              <div className={`text-lg font-bold ${r.color}`}>{r.n}</div>
              <div className="text-[10px] text-neutral-500 leading-tight">{r.label}</div>
            </div>
          ))}
        </div>
        <p className="text-[10px] text-neutral-400 mt-2">Top two are site/team friction we can fix directly.</p>
      </div>
    </div>
  );
}

// ─── Lens 3: Money at Stake ───────────────────────────────────────────────
function MoneyLens({ cases }: { cases: SignupCase[] }) {
  const mrr = (c: SignupCase) => PRODUCT_MRR[c.productInterest] ?? 0;
  const pipeline = cases.reduce((s, c) => s + mrr(c), 0);
  const unattendedMrr = cases.filter((c) => c.activities.length === 0).reduce((s, c) => s + mrr(c), 0);
  const highValue = cases.filter((c) => mrr(c) >= 7900);
  const highValueAttended = highValue.filter((c) => c.activities.length > 0).length;

  const byProduct: Record<string, { mrr: number; count: number }> = {};
  cases.forEach((c) => {
    const v = mrr(c);
    if (v <= 0) return;
    byProduct[c.productInterest] = { mrr: (byProduct[c.productInterest]?.mrr || 0) + v, count: (byProduct[c.productInterest]?.count || 0) + 1 };
  });
  const sorted = Object.entries(byProduct).sort((a, b) => b[1].mrr - a[1].mrr);
  const maxMrr = sorted.length ? sorted[0][1].mrr : 1;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="card-light p-3">
          <div className="text-[10px] text-neutral-500 uppercase tracking-wider">Potential MRR in Pipeline</div>
          <div className="text-xl font-bold text-neutral-900 dark:text-neutral-100">{formatMoney(pipeline, 'usd')}</div>
          <div className="text-[10px] text-neutral-400">if shown signups convert</div>
        </div>
        <div className="card-light p-3">
          <div className="text-[10px] text-neutral-500 uppercase tracking-wider">Unattended $ at Risk</div>
          <div className={`text-xl font-bold ${unattendedMrr ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>{formatMoney(unattendedMrr, 'usd')}</div>
          <div className="text-[10px] text-neutral-400">no owner yet</div>
        </div>
        <div className="card-light p-3">
          <div className="text-[10px] text-neutral-500 uppercase tracking-wider">High-value Attended</div>
          <div className="text-xl font-bold text-neutral-900 dark:text-neutral-100">{highValueAttended}<span className="text-sm text-neutral-400">/{highValue.length}</span></div>
          <div className="text-[10px] text-neutral-400">premium tiers touched</div>
        </div>
        <div className="card-light p-3">
          <div className="text-[10px] text-neutral-500 uppercase tracking-wider">Lost to Cold</div>
          <div className="text-xl font-bold text-rose-600 dark:text-rose-400">{formatMoney(LOST_MRR_COLD, 'usd')}</div>
          <div className="text-[10px] text-neutral-400">aged-out signups /mo</div>
        </div>
      </div>

      <div className="card-light p-4">
        <div className={SECTION}>Potential MRR by Product Interest</div>
        {sorted.length === 0 ? (
          <p className="text-xs text-neutral-400">No revenue-bearing product interest in the shown signups.</p>
        ) : (
          <div className="space-y-1.5">
            {sorted.map(([name, v]) => (
              <div key={name} className="flex items-center justify-between text-xs gap-2">
                <span className="text-neutral-700 dark:text-neutral-300 w-40 truncate">{name} <span className="text-neutral-400">({v.count})</span></span>
                <div className="flex-1 h-2 bg-neutral-100 dark:bg-neutral-700 rounded-full overflow-hidden">
                  <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${(v.mrr / maxMrr) * 100}%` }} />
                </div>
                <span className="text-neutral-900 dark:text-neutral-100 font-medium w-20 text-right">{formatMoney(v.mrr, 'usd')}/mo</span>
              </div>
            ))}
          </div>
        )}
        <p className="text-[10px] text-neutral-400 mt-2">Chase the biggest bars first. That is where the revenue is.</p>
      </div>
    </div>
  );
}

// ─── Persona 1: Founder overview with 3 lens toggles ──────────────────
type Lens = 'funnel' | 'execution' | 'money';
const LENS_TABS: { id: Lens; label: string }[] = [
  { id: 'funnel', label: 'Funnel Health' },
  { id: 'execution', label: 'Execution' },
  { id: 'money', label: 'Money at Stake' },
];

function DgScorecardStrip({ cases }: { cases: SignupCase[] }) {
  const [lens, setLens] = useState<Lens>('funnel');
  return (
    <div className="mb-4 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-sm font-bold text-neutral-900 dark:text-neutral-100">Founder Overview</span>
        <div className="inline-flex rounded-lg border border-neutral-300 dark:border-neutral-600 overflow-hidden">
          {LENS_TABS.map((t) => (
            <button key={t.id} type="button" onClick={() => setLens(t.id)} className={`px-3 py-1 text-xs font-medium transition-colors ${lens === t.id ? 'bg-primary-500 text-white' : 'bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-700'}`}>
              {t.label}
            </button>
          ))}
        </div>
      </div>
      {lens === 'funnel' && <FunnelLens cases={cases} />}
      {lens === 'execution' && <ExecutionLens cases={cases} />}
      {lens === 'money' && <MoneyLens cases={cases} />}
    </div>
  );
}

// ─── Persona 2: Sales work-queue (what to do right now, ranked) ──────────
const SALES_REP = 'Alex Rivera'; // the logged-in sales persona for the demo
const PROD_MRR_LOOKUP: Record<string, number> = {
  'Forecast API': 14900, 'Vision API': 7900, 'Geocoding API': 3900,
  'Document AI': 14900, 'Translation API': 1900, 'Sentiment API': 7900,
  'Enrichment API': 4900, 'Stream API': 1900, 'Not chosen': 0,
};

// Days a lead has been waiting: signup age if unattended, else days overdue.
function queueAgingDays(c: SignupCase): number {
  if (c.activities.length === 0) return c.daysSinceSignup;
  if ((c.followUpOverdueDays ?? 0) > 0) return c.followUpOverdueDays ?? 0;
  return 0;
}

function priorityScore(c: SignupCase): number {
  const unattended = c.activities.length === 0;
  const overdue = (c.followUpOverdueDays ?? 0) > 0;
  const mrr = PROD_MRR_LOOKUP[c.productInterest] ?? 0;
  // Aging is capped at 7 days of weight so a stale cold lead can't outrank a fresh hot one.
  const agingBoost = Math.min(queueAgingDays(c), 7) * 3;
  return c.leadScore
    + (unattended ? 40 : 0)
    + (overdue ? 30 : 0)
    + (c.needsFollowUpToday ? 20 : 0)
    + (mrr >= 7900 ? 15 : 0)
    + agingBoost;
}

type QueueSort = 'priority' | 'waiting' | 'value' | 'hot';

function SalesActionStrip({ cases, onOpen }: { cases: SignupCase[]; onOpen: (id: number) => void }) {
  const [mineOnly, setMineOnly] = useState(false);
  const [sortBy, setSortBy] = useState<QueueSort>('priority');

  // "My queue" = assigned to me OR unassigned (so I can claim unowned leads).
  const scoped = mineOnly ? cases.filter((c) => c.assignedTo === SALES_REP || c.assignedTo === null) : cases;

  const mrrOf = (c: SignupCase) => PROD_MRR_LOOKUP[c.productInterest] ?? 0;
  const sortFns: Record<QueueSort, (a: SignupCase, b: SignupCase) => number> = {
    priority: (a, b) => priorityScore(b) - priorityScore(a),
    waiting: (a, b) => queueAgingDays(b) - queueAgingDays(a) || b.leadScore - a.leadScore,
    value: (a, b) => mrrOf(b) - mrrOf(a) || b.leadScore - a.leadScore,
    hot: (a, b) => b.leadScore - a.leadScore,
  };
  const cmp = sortFns[sortBy];

  // Each actionable lead lands in exactly ONE section (highest urgency wins),
  // then ranked by priority score inside the section.
  const sectionOf = (c: SignupCase): 'unattended' | 'overdue' | 'due_today' | null => {
    if (c.activities.length === 0) return 'unattended';
    if ((c.followUpOverdueDays ?? 0) > 0) return 'overdue';
    if (c.needsFollowUpToday) return 'due_today';
    return null;
  };
  const sections = [
    { id: 'unattended', label: 'Unattended', dot: 'bg-rose-500', items: scoped.filter((c) => sectionOf(c) === 'unattended').sort(cmp) },
    { id: 'overdue', label: 'Overdue follow-up', dot: 'bg-rose-500', items: scoped.filter((c) => sectionOf(c) === 'overdue').sort(cmp) },
    { id: 'due_today', label: 'Due today', dot: 'bg-amber-500', items: scoped.filter((c) => sectionOf(c) === 'due_today').sort(cmp) },
  ].filter((s) => s.items.length > 0);
  const totalToAction = sections.reduce((n, s) => n + s.items.length, 0);

  const newToday = scoped.filter((c) => c.daysSinceSignup <= 1).length;

  // Value-only tags (section header already conveys urgency).
  const valueTags = (c: SignupCase) => {
    const tags: { label: string; cls: string }[] = [];
    if (c.leadScore >= 65) tags.push({ label: 'Hot', cls: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300' });
    if ((PROD_MRR_LOOKUP[c.productInterest] ?? 0) >= 7900) tags.push({ label: 'High value', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' });
    return tags;
  };
  const sectionAging = (c: SignupCase, section: string): string | null => {
    if (section === 'unattended') return `waiting ${c.daysSinceSignup}d`;
    if (section === 'overdue') return `overdue ${c.followUpOverdueDays ?? 1}d`;
    return null;
  };

  // Light personal stats for the logged-in rep.
  const mine = cases.filter((c) => c.assignedTo === SALES_REP);
  const mineFr = mine.filter((c) => c.firstResponseMins !== null);
  const myAvgFr = mineFr.length ? Math.round(mineFr.reduce((s, c) => s + (c.firstResponseMins || 0), 0) / mineFr.length) : null;
  const myOnTime = mineFr.length ? Math.round((mineFr.filter((c) => (c.firstResponseMins || 0) <= TARGETS.firstResponseMins).length / mineFr.length) * 100) : 0;

  return (
    <div className="mb-4 space-y-3">
      {/* Header: title + my-queue toggle + new-today + personal stats */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <span className="text-sm font-bold text-neutral-900 dark:text-neutral-100">Today&apos;s Work Queue</span>
          {newToday > 0 && <span className="inline-flex items-center px-1.5 h-5 rounded-full text-[10px] font-semibold bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">{newToday} new today</span>}
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden md:flex items-center gap-3 text-[11px] text-neutral-500">
            <span>You: <span className="font-semibold text-neutral-800 dark:text-neutral-200">{mine.length}</span> handled</span>
            <span>Avg <span className={`font-semibold ${responseColor(myAvgFr, TARGETS.firstResponseMins)}`}>{formatMins(myAvgFr)}</span></span>
            <span>On-time <span className={`font-semibold ${myOnTime >= 80 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>{myOnTime}%</span></span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[10px] text-neutral-400 uppercase tracking-wider">Sort</span>
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value as QueueSort)} className={INPUT}>
              <option value="priority">Priority</option>
              <option value="waiting">Longest waiting</option>
              <option value="value">Highest value</option>
              <option value="hot">Hottest lead</option>
            </select>
          </div>
          <div className="inline-flex rounded-lg border border-neutral-300 dark:border-neutral-600 overflow-hidden">
            <button type="button" onClick={() => setMineOnly(false)} className={`px-3 py-1 text-xs font-medium transition-colors ${!mineOnly ? 'bg-primary-500 text-white' : 'bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-700'}`}>All</button>
            <button type="button" onClick={() => setMineOnly(true)} className={`px-3 py-1 text-xs font-medium transition-colors ${mineOnly ? 'bg-primary-500 text-white' : 'bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-700'}`}>My queue</button>
          </div>
        </div>
      </div>

      {/* Count strip: categories at a glance */}
      <div className="flex items-center gap-2 flex-wrap text-[11px]">
        <span className="text-neutral-500">In queue:</span>
        {sections.map((s) => (
          <span key={s.id} className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800">
            <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
            {s.label} <span className="font-bold">{s.items.length}</span>
          </span>
        ))}
      </div>

      {/* Sectioned queue */}
      {totalToAction === 0 ? (
        <div className="card-light p-6 text-center text-xs text-emerald-600 dark:text-emerald-400">Queue clear. Nothing urgent right now.</div>
      ) : (
        <div className="space-y-3">
          {sections.map((s) => (
            <div key={s.id} className="card-light overflow-hidden">
              <div className="px-3 py-2 border-b border-neutral-100 dark:border-neutral-800 flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full ${s.dot}`} />
                <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">{s.label}</span>
                <span className="text-[10px] text-neutral-400">({s.items.length})</span>
              </div>
              <ul className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {s.items.map((c) => {
                  const tags = valueTags(c);
                  const aging = sectionAging(c, s.id);
                  return (
                    <li key={c.id} onClick={() => onOpen(c.id)} className="p-3 flex items-start gap-3 hover:bg-neutral-50 dark:hover:bg-neutral-800/40 transition-colors cursor-pointer">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium text-neutral-900 dark:text-neutral-100">{c.contactName}</span>
                          <span className="text-[11px] text-neutral-500">{c.productInterest}</span>
                          {tags.map((t) => <span key={t.label} className={`inline-flex px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${t.cls}`}>{t.label}</span>)}
                          {aging && <span className="text-[10px] font-medium text-rose-600 dark:text-rose-400">· {aging}</span>}
                        </div>
                        <p className="text-[11px] text-neutral-600 dark:text-neutral-300 mt-0.5"><span className="font-semibold text-violet-600 dark:text-violet-400">Next:</span> {c.aiSuggestion}</p>
                      </div>
                      <span className="text-neutral-300 dark:text-neutral-600 mt-0.5">›</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Shared signup filter bar (drives both strip + table) ────────────────
const tempOf = (c: SignupCase) => (c.leadScore >= 65 ? 'hot' : c.leadScore >= 35 ? 'warm' : 'cold');
const attendedOf = (c: SignupCase) => (c.activities.length === 0 ? 'unattended' : 'attended');
const assignedOf = (c: SignupCase) => c.assignedTo ?? 'Unassigned';
const channelOf = (c: SignupCase) => c.attendedVia ?? 'none';
const slaOf = (c: SignupCase) => (c.firstResponseMins !== null && c.firstResponseMins <= TARGETS.firstResponseMins ? 'ontime' : 'breached');
const qualityOf = (c: SignupCase) => (!c.quality ? 'unrated' : c.quality.overall >= 4 ? 'high' : c.quality.overall >= 3 ? 'mid' : 'low');
const followupOf = (c: SignupCase) => {
  if (!c.followUpDate) return 'none';
  const days = Math.ceil((new Date(c.followUpDate).getTime() - Date.now()) / 86400000);
  return days < 0 ? 'overdue' : days === 0 ? 'due_today' : 'upcoming';
};

type RangeOpt = '24h' | '7d' | '30d' | 'all';
const RANGE_DAYS_MAP: Record<RangeOpt, number> = { '24h': 1, '7d': 7, '30d': 30, all: 9999 };

interface SignupFilters {
  search: string;
  range: RangeOpt;
  temp: string[];
  attended: string[];
  assigned: string[];
  stage: string[];
  channel: string[];
  sla: string[];
  quality: string[];
  followup: string[];
}

const EMPTY_FILTERS: SignupFilters = { search: '', range: 'all', temp: [], attended: [], assigned: [], stage: [], channel: [], sla: [], quality: [], followup: [] };

function applySignupFilters(cases: SignupCase[], f: SignupFilters): SignupCase[] {
  const q = f.search.trim().toLowerCase();
  return cases.filter((c) => {
    if (q && !(`${c.contactName} ${c.email} ${c.productInterest}`.toLowerCase().includes(q))) return false;
    if (c.daysSinceSignup > RANGE_DAYS_MAP[f.range]) return false;
    if (f.temp.length && !f.temp.includes(tempOf(c))) return false;
    if (f.attended.length && !f.attended.includes(attendedOf(c))) return false;
    if (f.assigned.length && !f.assigned.includes(assignedOf(c))) return false;
    if (f.stage.length && !f.stage.includes(c.stage)) return false;
    if (f.channel.length && !f.channel.includes(channelOf(c))) return false;
    if (f.sla.length && !f.sla.includes(slaOf(c))) return false;
    if (f.quality.length && !f.quality.includes(qualityOf(c))) return false;
    if (f.followup.length && !f.followup.includes(followupOf(c))) return false;
    return true;
  });
}

function ChipGroup({ label, options, selected, onToggle }: { label: string; options: { value: string; label: string }[]; selected: string[]; onToggle: (v: string) => void }) {
  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      <span className="text-[10px] font-semibold text-neutral-400 uppercase tracking-wider">{label}</span>
      {options.map((o) => {
        const active = selected.includes(o.value);
        return (
          <button key={o.value} type="button" onClick={() => onToggle(o.value)} className={`px-2 py-0.5 rounded-full text-[11px] font-medium transition-colors ${active ? 'bg-primary-500 text-white' : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700'}`}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

const STAGE_OPTS = ['New', 'Contacted', 'Engaged'];

function SignupFilterBar({ filters, setFilters }: { filters: SignupFilters; setFilters: (f: SignupFilters) => void }) {
  const toggle = (key: keyof SignupFilters, v: string) => {
    const arr = filters[key] as string[];
    setFilters({ ...filters, [key]: arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v] });
  };
  const activeCount = (['temp', 'attended', 'assigned', 'stage', 'channel', 'sla', 'quality', 'followup'] as const).reduce((n, k) => n + (filters[k] as string[]).length, 0) + (filters.search ? 1 : 0) + (filters.range !== 'all' ? 1 : 0);

  return (
    <div className="card-light p-3 mb-4 space-y-2">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 flex-1 min-w-[200px]">
          <input value={filters.search} onChange={(e) => setFilters({ ...filters, search: e.target.value })} placeholder="Search name, email, product..." className={`${INPUT} flex-1 max-w-xs placeholder-neutral-400`} />
          <div className="inline-flex rounded-lg border border-neutral-300 dark:border-neutral-600 overflow-hidden">
            {(['24h', '7d', '30d', 'all'] as RangeOpt[]).map((r) => (
              <button key={r} type="button" onClick={() => setFilters({ ...filters, range: r })} className={`px-2.5 py-1 text-[11px] font-medium transition-colors ${filters.range === r ? 'bg-primary-500 text-white' : 'bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-700'}`}>
                {r === '24h' ? 'Last 24h' : r === '7d' ? '7 days' : r === '30d' ? '30 days' : 'All time'}
              </button>
            ))}
          </div>
        </div>
        {activeCount > 0 && (
          <button type="button" onClick={() => setFilters({ ...EMPTY_FILTERS })} className="text-[11px] text-rose-600 dark:text-rose-400 hover:underline">Clear all ({activeCount})</button>
        )}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-2 pt-1 border-t border-neutral-100 dark:border-neutral-800">
        <ChipGroup label="Temp" selected={filters.temp} onToggle={(v) => toggle('temp', v)} options={[{ value: 'hot', label: 'Hot' }, { value: 'warm', label: 'Warm' }, { value: 'cold', label: 'Cold' }]} />
        <ChipGroup label="Attended" selected={filters.attended} onToggle={(v) => toggle('attended', v)} options={[{ value: 'attended', label: 'Attended' }, { value: 'unattended', label: 'Unattended' }]} />
        <ChipGroup label="Assigned" selected={filters.assigned} onToggle={(v) => toggle('assigned', v)} options={[...REP_OPTIONS.map((r) => ({ value: r, label: r.split(' ')[0] })), { value: 'Unassigned', label: 'Unassigned' }]} />
        <ChipGroup label="Stage" selected={filters.stage} onToggle={(v) => toggle('stage', v)} options={STAGE_OPTS.map((s) => ({ value: s, label: s }))} />
        <ChipGroup label="Channel" selected={filters.channel} onToggle={(v) => toggle('channel', v)} options={[{ value: 'whatsapp', label: 'WhatsApp' }, { value: 'email', label: 'Email' }, { value: 'call', label: 'Call' }]} />
        <ChipGroup label="SLA" selected={filters.sla} onToggle={(v) => toggle('sla', v)} options={[{ value: 'ontime', label: 'On-time' }, { value: 'breached', label: 'Breached' }]} />
        <ChipGroup label="Quality" selected={filters.quality} onToggle={(v) => toggle('quality', v)} options={[{ value: 'high', label: 'High' }, { value: 'mid', label: 'Mid' }, { value: 'low', label: 'Low' }, { value: 'unrated', label: 'Unrated' }]} />
        <ChipGroup label="Follow-up" selected={filters.followup} onToggle={(v) => toggle('followup', v)} options={[{ value: 'due_today', label: 'Due today' }, { value: 'overdue', label: 'Overdue' }, { value: 'upcoming', label: 'Upcoming' }, { value: 'none', label: 'None' }]} />
      </div>
    </div>
  );
}

// ─── Kanban board view for the signup pipeline ──────────────────────────
const SIGNUP_STAGES: { key: string; label: string; dot: string }[] = [
  { key: 'New', label: 'New', dot: 'bg-blue-500' },
  { key: 'Contacted', label: 'Contacted', dot: 'bg-violet-500' },
  { key: 'Engaged', label: 'Engaged', dot: 'bg-emerald-500' },
];

function tempAccent(score: number): string {
  return score >= 65 ? 'border-l-violet-400' : score >= 35 ? 'border-l-amber-400' : 'border-l-neutral-300 dark:border-l-neutral-600';
}

function SignupBoard({ cases, onOpen }: { cases: SignupCase[]; onOpen: (id: number) => void }) {
  return (
    <div className="flex gap-4 overflow-x-auto pb-2">
      {SIGNUP_STAGES.map((stage) => {
        const items = cases.filter((c) => c.stage === stage.key);
        return (
          <div key={stage.key} className="flex-1 min-w-[250px]">
            <div className="flex items-center gap-2 mb-2.5 px-1">
              <span className={`w-2 h-2 rounded-full ${stage.dot}`} />
              <span className="text-sm font-semibold text-neutral-800 dark:text-neutral-200">{stage.label}</span>
              <span className="text-[11px] font-semibold text-neutral-500 bg-neutral-100 dark:bg-neutral-800 rounded-full px-1.5 min-w-[1.25rem] text-center">{items.length}</span>
            </div>
            <div className="space-y-2.5">
              {items.length === 0 && (
                <p className="text-[11px] text-neutral-400 px-2 py-6 text-center border border-dashed border-neutral-200 dark:border-neutral-700 rounded-xl">Nothing here</p>
              )}
              {items.map((c) => {
                const badge = leadScoreBadge(c.leadScore);
                const fup = nextFollowUpCell(c.followUpDate);
                return (
                  <button
                    key={c.id}
                    onClick={() => onOpen(c.id)}
                    className={`w-full text-left card-light p-3 border-l-4 ${tempAccent(c.leadScore)} hover:shadow-card hover:-translate-y-0.5 transition-all`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 truncate">{c.contactName}</p>
                        <p className="text-[10px] text-neutral-500 truncate">{c.productInterest}</p>
                      </div>
                      <span className={`inline-flex px-1.5 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap ${badge.cls}`}>{badge.label}</span>
                    </div>
                    <p className="text-[11px] text-neutral-600 dark:text-neutral-300 mt-1.5 line-clamp-2">
                      <span className="font-semibold text-violet-600 dark:text-violet-400">Next:</span> {c.aiSuggestion}
                    </p>
                    <div className="flex items-center justify-between mt-2 text-[10px]">
                      {c.attendedVia
                        ? <span className="capitalize text-neutral-500 dark:text-neutral-400">{c.attendedVia === 'whatsapp' ? 'WhatsApp' : c.attendedVia}</span>
                        : <span className="text-rose-500 font-semibold">Unattended</span>}
                      <span className={fup.color}>{fup.text}</span>
                    </div>
                    <div className="mt-2 pt-2 border-t border-neutral-100 dark:border-neutral-800 flex items-center gap-1.5 text-[10px] text-neutral-400">
                      <span className="w-4 h-4 rounded-full bg-neutral-200 dark:bg-neutral-700 inline-flex items-center justify-center font-semibold text-neutral-600 dark:text-neutral-300">{(c.assignedTo || '?').charAt(0)}</span>
                      {c.assignedTo || 'Unassigned'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function SignupList({ onOpen, viewAs }: { onOpen: (id: number) => void; viewAs: ViewAs }) {
  const [filters, setFilters] = useState<SignupFilters>(EMPTY_FILTERS);
  const [layout, setLayout] = useState<'table' | 'board'>('table');
  const filtered = applySignupFilters(signupCases, filters);
  const hot = filtered.filter((c) => c.leadScore >= 65).length;
  return (
    <div className="p-4">
      {viewAs === 'dg' ? <DgScorecardStrip cases={filtered} /> : <SalesActionStrip cases={filtered} onOpen={onOpen} />}
      <SignupFilterBar filters={filters} setFilters={setFilters} />
      <div className="flex items-center gap-4 mb-3 flex-wrap">
        <h1 className="text-lg font-bold text-neutral-900 dark:text-neutral-100">Signup Pipeline</h1>
        <div className="flex items-center gap-1 text-xs">
          <StatPill label="Showing" value={filtered.length} color="text-neutral-900 dark:text-neutral-100" />
          <span className="text-neutral-300 dark:text-neutral-600">&middot;</span>
          <StatPill label="Hot" value={hot} color="text-violet-600 dark:text-violet-400" />
        </div>
        <div className="ml-auto inline-flex rounded-lg border border-neutral-300 dark:border-neutral-600 overflow-hidden">
          {(['table', 'board'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setLayout(m)}
              className={`px-3 py-1 text-xs font-medium capitalize transition-colors ${layout === m ? 'bg-primary-500 text-white' : 'bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-700'}`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>
      {layout === 'board' ? (
        <SignupBoard cases={filtered} onOpen={onOpen} />
      ) : (
      <>
      <div className="card-light overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead className="bg-neutral-50 dark:bg-neutral-800/50">
              <tr>
                <th className={TH}>Contact</th><th className={TH}>Product Interest</th><th className={TH}>Lead Score</th><th className={TH}>Attended Via</th><th className={TH}>1st Response</th><th className={TH}>Quality</th><th className={TH}>Stage</th><th className={TH}>Assigned</th><th className={TH}>Next Follow-up</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr><td colSpan={9} className={`${TD} text-center text-neutral-400 py-6`}>No signups match these filters.</td></tr>
              )}
              {filtered.map((c) => {
                const badge = leadScoreBadge(c.leadScore);
                const fup = nextFollowUpCell(c.followUpDate);
                return (
                  <tr key={c.id} className={`${ROW} cursor-pointer`} onClick={() => onOpen(c.id)}>
                    <td className={TD}><div className="font-medium text-neutral-900 dark:text-neutral-100">{c.contactName}</div><div className="text-[10px] text-neutral-500 truncate max-w-[180px]">{c.email}</div></td>
                    <td className={TD}><span className="text-neutral-700 dark:text-neutral-300">{c.productInterest}</span></td>
                    <td className={TD}><span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold ${badge.cls}`}>{badge.label}</span></td>
                    <td className={TD}>{c.attendedVia ? <span className="capitalize text-neutral-700 dark:text-neutral-300">{c.attendedVia === 'whatsapp' ? 'WhatsApp' : c.attendedVia}</span> : <span className="inline-flex px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">Unattended</span>}</td>
                    <td className={`${TD} whitespace-nowrap`}><span className={`font-medium ${responseColor(c.firstResponseMins, TARGETS.firstResponseMins)}`}>{formatMins(c.firstResponseMins)}</span></td>
                    <td className={TD}>{c.quality ? <span title={c.quality.note}><Stars score={c.quality.overall} /></span> : <span className="text-neutral-300 dark:text-neutral-600">&mdash;</span>}</td>
                    <td className={TD}><span className={STAGE_BADGE}>{c.stage}</span></td>
                    <td className={`${TD} whitespace-nowrap`}>{c.assignedTo || <span className="text-neutral-300 dark:text-neutral-600">&mdash;</span>}</td>
                    <td className={`${TD} whitespace-nowrap`}><span className={fup.color}>{fup.text}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-[11px] text-neutral-400 mt-2">Click a row to open the Signup detail view.</p>
      </>
      )}
    </div>
  );
}

// ─── Kanban board view for the trial pipeline ───────────────────────────
const TRIAL_COLUMNS: { key: TrialCase['status']; label: string; dot: string }[] = [
  { key: 'trialing', label: 'Trialing', dot: 'bg-blue-500' },
  { key: 'converted', label: 'Converted', dot: 'bg-emerald-500' },
  { key: 'churned', label: 'Churned', dot: 'bg-rose-500' },
  { key: 'past_due', label: 'Past Due', dot: 'bg-orange-500' },
];

function TrialBoard({ onOpen }: { onOpen: (id: number) => void }) {
  return (
    <div className="flex gap-4 overflow-x-auto pb-2">
      {TRIAL_COLUMNS.map((col) => {
        const items = trialCases.filter((t) => t.status === col.key);
        if (items.length === 0 && col.key === 'past_due') return null;
        return (
          <div key={col.key} className="flex-1 min-w-[260px]">
            <div className="flex items-center gap-2 mb-2.5 px-1">
              <span className={`w-2 h-2 rounded-full ${col.dot}`} />
              <span className="text-sm font-semibold text-neutral-800 dark:text-neutral-200">{col.label}</span>
              <span className="text-[11px] font-semibold text-neutral-500 bg-neutral-100 dark:bg-neutral-800 rounded-full px-1.5 min-w-[1.25rem] text-center">{items.length}</span>
            </div>
            <div className="space-y-2.5">
              {items.length === 0 && (
                <p className="text-[11px] text-neutral-400 px-2 py-6 text-center border border-dashed border-neutral-200 dark:border-neutral-700 rounded-xl">Nothing here</p>
              )}
              {items.map((t) => {
                const ab = ACTIVATION_BADGE[t.activation];
                const dayProgress = Math.min(100, (t.trialDay / t.totalDays) * 100);
                return (
                  <button
                    key={t.id}
                    onClick={() => onOpen(t.id)}
                    className="w-full text-left card-light p-3 hover:shadow-card hover:-translate-y-0.5 transition-all"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 truncate">{t.contactName}</p>
                        <p className="text-[10px] text-neutral-500 truncate">{t.products}</p>
                      </div>
                      <span className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">{formatMoney(t.planAmount, t.currency)}<span className="text-[9px] text-neutral-400">/mo</span></span>
                    </div>
                    <div className="flex items-center gap-1.5 mt-2">
                      <div className="flex-1 h-1.5 bg-neutral-200 dark:bg-neutral-700 rounded-full overflow-hidden"><div className="h-full bg-primary-500 rounded-full" style={{ width: `${dayProgress}%` }} /></div>
                      <span className="text-[10px] text-neutral-500 whitespace-nowrap">{t.status === 'trialing' ? `${t.daysRemaining}d left` : `${t.totalDays}d`}</span>
                    </div>
                    <p className="text-[11px] text-neutral-600 dark:text-neutral-300 mt-2 line-clamp-2"><span className="font-semibold text-violet-600 dark:text-violet-400">AI:</span> {t.aiSuggestion}</p>
                    <div className="mt-2 pt-2 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between text-[10px]">
                      <span className={`inline-flex px-1.5 py-0.5 rounded-full font-semibold ${ab.cls}`}>{ab.label}</span>
                      <span className="text-neutral-400">{t.apiCalls.toLocaleString()} calls</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function TrialList({ onOpen }: { onOpen: (id: number) => void }) {
  const maxCalls = Math.max(1, ...trialCases.map((t) => t.apiCalls));
  const [layout, setLayout] = useState<'table' | 'board'>('table');
  const counts = {
    trialing: trialCases.filter((t) => t.status === 'trialing').length,
    converted: trialCases.filter((t) => t.status === 'converted').length,
    churned: trialCases.filter((t) => t.status === 'churned').length,
    hot: trialCases.filter((t) => t.activation === 'hot').length,
  };
  return (
    <div className="p-4">
      <div className="flex items-center gap-4 mb-3 flex-wrap">
        <h1 className="text-lg font-bold text-neutral-900 dark:text-neutral-100">Trial Pipeline</h1>
        <div className="flex items-center gap-1 text-xs">
          <StatPill label="Total" value={trialCases.length} color="text-neutral-900 dark:text-neutral-100" />
          <span className="text-neutral-300 dark:text-neutral-600">&middot;</span>
          <StatPill label="Trialing" value={counts.trialing} color="text-blue-600 dark:text-blue-400" />
          <span className="text-neutral-300 dark:text-neutral-600">&middot;</span>
          <StatPill label="Converted" value={counts.converted} color="text-emerald-600 dark:text-emerald-400" />
          <span className="text-neutral-300 dark:text-neutral-600">&middot;</span>
          <StatPill label="Churned" value={counts.churned} color="text-rose-600 dark:text-rose-400" />
          <span className="text-neutral-300 dark:text-neutral-600">&middot;</span>
          <StatPill label="Hot" value={counts.hot} color="text-violet-600 dark:text-violet-400" />
        </div>
        <div className="ml-auto inline-flex rounded-lg border border-neutral-300 dark:border-neutral-600 overflow-hidden">
          {(['table', 'board'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setLayout(m)}
              className={`px-3 py-1 text-xs font-medium capitalize transition-colors ${layout === m ? 'bg-primary-500 text-white' : 'bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-700'}`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>
      {layout === 'board' ? (
        <TrialBoard onOpen={onOpen} />
      ) : (
      <>
      <div className="card-light overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead className="bg-neutral-50 dark:bg-neutral-800/50">
              <tr>
                <th className={TH}>Customer</th><th className={TH}>Status</th><th className={TH}>Products</th><th className={`${TH} text-right`}>Plan</th><th className={TH}>Trial Day</th><th className={TH}>Expires</th><th className={TH}>API Calls</th><th className={TH}>Activation</th><th className={TH}>AI</th><th className={TH}>Assigned</th><th className={`${TH} text-center`}>Follow-ups</th><th className={TH}>Last Activity</th><th className={TH}>Next Follow-up</th>
              </tr>
            </thead>
            <tbody>
              {trialCases.map((t) => {
                const dayProgress = Math.min(100, (t.trialDay / t.totalDays) * 100);
                const sb = TRIAL_STATUS_BADGE[t.status];
                const ab = ACTIVATION_BADGE[t.activation];
                const la = lastActivityCell(t.activities);
                const fup = nextFollowUpCell(t.followUpDate);
                return (
                  <tr key={t.id} className={`${ROW} cursor-pointer`} onClick={() => onOpen(t.id)}>
                    <td className={TD}><div className="font-medium text-neutral-900 dark:text-neutral-100">{t.contactName}</div><div className="text-[10px] text-neutral-500 truncate max-w-[180px]">{t.email}</div></td>
                    <td className={TD}><span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap ${sb.cls}`}>{sb.label}</span></td>
                    <td className={TD}><div className="max-w-[140px] truncate text-neutral-700 dark:text-neutral-300" title={t.products}>{t.products}</div></td>
                    <td className={`${TD} text-right whitespace-nowrap`}><span className="font-medium text-neutral-900 dark:text-neutral-100">{formatMoney(t.planAmount, t.currency)}</span><span className="text-neutral-400 text-[10px]">/mo</span></td>
                    <td className={TD}>
                      <div className="flex items-center gap-1.5">
                        <div className="w-16 h-1.5 bg-neutral-200 dark:bg-neutral-700 rounded-full overflow-hidden"><div className="h-full bg-primary-500 rounded-full" style={{ width: `${dayProgress}%` }} /></div>
                        <span className="text-[10px] text-neutral-500 whitespace-nowrap">{t.status !== 'trialing' ? `${t.totalDays}d` : `Day ${t.trialDay}/${t.totalDays}`}</span>
                      </div>
                    </td>
                    <td className={`${TD} whitespace-nowrap`}>
                      {t.status === 'trialing'
                        ? <><div className={t.daysRemaining <= 2 ? 'text-orange-600 dark:text-orange-400 font-medium' : 'text-neutral-700 dark:text-neutral-300'}>{t.daysRemaining <= 0 ? 'Expired' : `${t.daysRemaining}d left`}</div><div className="text-[10px] text-neutral-400">{formatDate(t.trialEnd)}</div></>
                        : <><div className={`font-medium ${t.status === 'converted' ? 'text-emerald-600 dark:text-emerald-400' : t.status === 'churned' ? 'text-rose-600 dark:text-rose-400' : 'text-orange-600 dark:text-orange-400'}`}>{TRIAL_STATUS_BADGE[t.status].label}</div><div className="text-[10px] text-neutral-400">{formatDate(t.trialEnd)}</div></>}
                    </td>
                    <td className={TD}>
                      <div className="flex items-center gap-1.5">
                        <div className="w-14 h-2 bg-neutral-100 dark:bg-neutral-700 rounded overflow-hidden"><div className="h-full bg-violet-500 rounded" style={{ width: `${(t.apiCalls / maxCalls) * 100}%` }} /></div>
                        <span className="text-xs font-medium text-neutral-900 dark:text-neutral-100">{t.apiCalls.toLocaleString()}</span>
                        {t.callsToday > 0 && <span className="text-[10px] text-neutral-400">({t.callsToday} today)</span>}
                      </div>
                    </td>
                    <td className={TD}><span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap ${ab.cls}`}>{ab.label}</span></td>
                    <td className={TD}><span title={t.aiSuggestion} className="cursor-help inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-violet-100 dark:bg-violet-900/40 text-violet-700 dark:text-violet-300 text-[10px] font-semibold">AI</span></td>
                    <td className={`${TD} whitespace-nowrap`}>{t.assignedTo || <span className="text-neutral-300 dark:text-neutral-600">&mdash;</span>}</td>
                    <td className={`${TD} text-center tabular-nums`}>{t.activities.length > 0 ? <span className="font-medium text-neutral-900 dark:text-neutral-100">{t.activities.length}</span> : <span className="font-medium text-rose-500">0</span>}</td>
                    <td className={`${TD} whitespace-nowrap`}><span className={la.color}>{la.text}</span></td>
                    <td className={`${TD} whitespace-nowrap`}><span className={fup.color}>{fup.text}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-[11px] text-neutral-400 mt-2">Click a row to open the Trial detail view.</p>
      </>
      )}
    </div>
  );
}

function WinbackList() {
  return (
    <div className="p-4">
      <div className="flex items-center gap-4 mb-3 flex-wrap">
        <h1 className="text-lg font-bold text-neutral-900 dark:text-neutral-100">Win-back Pipeline</h1>
        <div className="flex items-center gap-1 text-xs">
          <StatPill label="Total" value={winbackCases.length} color="text-neutral-900 dark:text-neutral-100" />
        </div>
      </div>
      <div className="card-light overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead className="bg-neutral-50 dark:bg-neutral-800/50">
              <tr>
                <th className={TH}>Customer</th><th className={TH}>Had Product</th><th className={`${TH} text-right`}>MRR Lost</th><th className={TH}>Days Since Cancel</th><th className={TH}>Reason</th><th className={TH}>Stage</th><th className={TH}>Assigned</th><th className={TH}>Last Activity</th>
              </tr>
            </thead>
            <tbody>
              {winbackCases.map((c) => {
                const la = lastActivityCell(c.activities);
                return (
                <tr key={c.id} className={ROW}>
                  <td className={TD}><div className="font-medium text-neutral-900 dark:text-neutral-100">{c.contactName}</div><div className="text-[10px] text-neutral-500 truncate max-w-[180px]">{c.email}</div></td>
                  <td className={TD}><span className="text-neutral-700 dark:text-neutral-300">{c.hadProduct}</span></td>
                  <td className={`${TD} text-right whitespace-nowrap`}><span className="font-medium text-rose-600 dark:text-rose-400">{formatMoney(c.mrrLost, c.currency)}</span><span className="text-neutral-400 text-[10px]">/mo</span></td>
                  <td className={TD}>{c.daysSinceCancel}d</td>
                  <td className={TD}><span className="text-neutral-600 dark:text-neutral-400">{c.cancelReason || '-'}</span></td>
                  <td className={TD}><span className={STAGE_BADGE}>{c.stage}</span></td>
                  <td className={`${TD} whitespace-nowrap`}>{c.assignedTo || <span className="text-neutral-300 dark:text-neutral-600">&mdash;</span>}</td>
                  <td className={`${TD} whitespace-nowrap`}><span className={la.color}>{la.text}</span></td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-[11px] text-neutral-400 mt-2">Detail view for Win-back is not part of this demo (list only).</p>
    </div>
  );
}

// ─── Page shell ────────────────────────────────────────────────────────────
export default function PipelineDemo() {
  const [tab, setTab] = useState<PipelineId>('signup');
  const [openId, setOpenId] = useState<number | null>(null);
  const [viewAs, setViewAs] = useState<ViewAs>('dg');

  const back = () => setOpenId(null);
  const open = (id: number) => setOpenId(id);

  // Detail routing
  if (openId !== null && tab === 'signup') {
    const c = signupCases.find((x) => x.id === openId);
    if (c) return <SignupDetail c={c} onBack={back} />;
  }
  if (openId !== null && tab === 'trial') {
    const c = trialCases.find((x) => x.id === openId);
    if (c) return <TrialDetail c={c} onBack={back} />;
  }

  return (
    <div className="flex flex-col">
      {/* Demo banner + role toggle */}
      <div className="bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-900 px-4 py-1.5 flex items-center justify-between gap-3 flex-wrap">
        <span className="text-[11px] text-amber-800 dark:text-amber-300">Prototype with sample data. For management review of the multi-pipeline CRM concept. Not connected to live data.</span>
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-semibold text-neutral-500 uppercase tracking-wider">View as</span>
          <div className="inline-flex rounded-lg border border-neutral-300 dark:border-neutral-600 overflow-hidden">
            <button
              type="button"
              onClick={() => setViewAs('dg')}
              className={`px-3 py-1 text-xs font-medium transition-colors ${viewAs === 'dg' ? 'bg-primary-500 text-white' : 'bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-700'}`}
            >Founder</button>
            <button
              type="button"
              onClick={() => setViewAs('sales')}
              className={`px-3 py-1 text-xs font-medium transition-colors ${viewAs === 'sales' ? 'bg-primary-500 text-white' : 'bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-700'}`}
            >Sales (Alex)</button>
          </div>
        </div>
      </div>

      {/* Tab bar */}
      <div className="border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-4">
        <div className="flex items-center gap-1 overflow-x-auto">
          {PIPELINES.map((p) => {
            const active = p.id === tab;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => { setTab(p.id); setOpenId(null); }}
                className={`relative px-3 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap flex items-center gap-2 ${
                  active
                    ? 'border-primary-500 text-primary-700 dark:text-primary-300'
                    : 'border-transparent text-neutral-500 hover:text-neutral-700 dark:text-neutral-400 dark:hover:text-neutral-200'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                {p.label}
                <span className={`inline-flex items-center justify-center px-1.5 min-w-[1.25rem] h-5 rounded-full text-[10px] font-semibold tabular-nums ${
                  active ? 'bg-primary-100 text-primary-700 dark:bg-primary-900/40 dark:text-primary-200' : 'bg-neutral-200 text-neutral-700 dark:bg-neutral-700 dark:text-neutral-200'
                }`}>{p.count}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex-1">
        {tab === 'inquiry' && <InquiryList />}
        {tab === 'signup' && <SignupList onOpen={open} viewAs={viewAs} />}
        {tab === 'trial' && <TrialList onOpen={open} />}
        {tab === 'winback' && <WinbackList />}
      </div>
    </div>
  );
}
