import React, { useState, useCallback, useMemo } from 'react';
import { useParams, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import {
  useContactDetail,
  useContactSubscriptions,
  useContactInvoices,
  useContactActivities,
  useContactTasks,
  useContactTriggers,
  useContactChats,
  useContactCases,
} from '../hooks/useCrm';
import { useContactEmails } from '../hooks/useEmail';
import { getEmailById, getEmailThread } from '../api/email';
import type { CrmEmail } from '../types';
import {
  useClientSort,
  TASK_PRIORITY_ORDER,
  TASK_STATUS_ORDER,
  SUBSCRIPTION_STATUS_ORDER,
  INVOICE_STATUS_ORDER,
  ACTIVITY_TYPE_ORDER,
} from '../hooks/useClientSort';
import { updateContact, updateContactTask, resolveCaseTrigger } from '../api/crm';
import CaseDetailModal from '../components/crm/CaseDetailModal';
import CreateCaseModal from '../components/crm/CreateCaseModal';
import ContactStatusBadge from '../components/crm/ContactStatusBadge';
import SourceBadge from '../components/crm/SourceBadge';
import EngagementScore from '../components/crm/EngagementScore';
import CaseTriggerCard from '../components/crm/CaseTriggerCard';
import InlineThreadView from '../components/email/InlineThreadView';
import TaskCard from '../components/crm/TaskCard';
import EditContactModal from '../components/crm/EditContactModal';
import LogActivityModal from '../components/crm/LogActivityModal';
import CreateTaskModal from '../components/crm/CreateTaskModal';
import Pagination from '../components/Pagination';
import type { CrmTaskStatus, CrmCase, CaseTriggerSeverity } from '../types';

type TabKey = 'overview' | 'subscriptions' | 'invoices' | 'activities' | 'cases' | 'tasks' | 'chats' | 'emails';

// ─── Sort Icon Component ─────────────────────────────────────────────

function SortIcon({ field, sortBy, sortDirection }: { field: string; sortBy: string; sortDirection: 'asc' | 'desc' }) {
  if (sortBy !== field) {
    return (
      <svg className="w-4 h-4 text-neutral-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4" />
      </svg>
    );
  }
  return sortDirection === 'asc' ? (
    <svg className="w-4 h-4 text-primary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
    </svg>
  ) : (
    <svg className="w-4 h-4 text-primary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
    </svg>
  );
}

// ─── Priority & Status Badge Helpers ──────────────────────────────────

const PRIORITY_COLORS: Record<string, string> = {
  urgent: 'bg-rose-100 text-rose-700',
  high: 'bg-primary-100 text-primary-700',
  medium: 'bg-blue-100 text-blue-700',
  low: 'bg-neutral-100 text-neutral-600',
};

const TASK_STATUS_COLORS: Record<string, string> = {
  open: 'bg-blue-100 text-blue-700',
  in_progress: 'bg-primary-100 text-primary-700',
  completed: 'bg-emerald-100 text-emerald-700',
  canceled: 'bg-neutral-100 text-neutral-600',
};

const TASK_STATUS_LABELS: Record<string, string> = {
  open: 'Open',
  in_progress: 'In Progress',
  completed: 'Completed',
  canceled: 'Canceled',
};

const TASK_TYPE_LABELS: Record<string, string> = {
  follow_up: 'Follow-up',
  technical: 'Technical',
  sales: 'Sales',
  support: 'Support',
  onboarding: 'Onboarding',
  other: 'Other',
};

const ACTIVITY_TYPE_COLORS: Record<string, string> = {
  call: 'bg-green-100 text-green-700',
  email: 'bg-blue-100 text-blue-700',
  whatsapp: 'bg-green-100 text-green-700',
  meeting: 'bg-purple-100 text-purple-700',
  note: 'bg-neutral-100 text-neutral-600',
  chat: 'bg-cyan-100 text-cyan-700',
  demo: 'bg-primary-100 text-primary-700',
  other: 'bg-neutral-100 text-neutral-500',
};

const ACTIVITY_TYPE_LABELS: Record<string, string> = {
  call: 'Call',
  email: 'Email',
  whatsapp: 'WhatsApp',
  meeting: 'Meeting',
  note: 'Note',
  chat: 'Chat',
  demo: 'Demo',
  other: 'Other',
};

const TRIGGER_SEVERITY_STYLES: Record<CaseTriggerSeverity, string> = {
  critical: 'bg-transparent border-rose-300 text-rose-600 dark:border-rose-700 dark:text-rose-400',
  warning: 'bg-transparent border-amber-300 text-amber-600 dark:border-amber-700 dark:text-amber-400',
  info: 'bg-transparent border-neutral-300 text-neutral-600 dark:border-neutral-600 dark:text-neutral-400',
};

function getTriggerStyle(severity: CaseTriggerSeverity | null): string {
  return severity ? TRIGGER_SEVERITY_STYLES[severity] : TRIGGER_SEVERITY_STYLES.info;
}

const CASE_STATUS_STYLES: Record<string, string> = {
  open: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
  in_progress: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
  resolved: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
  closed: 'bg-neutral-100 text-neutral-600 dark:bg-neutral-700 dark:text-neutral-400',
};

// ─── Sortable Table Header ────────────────────────────────────────────

function SortableHeader({
  label,
  field,
  sortBy,
  sortDirection,
  onSort,
  align = 'left',
}: {
  label: string;
  field: string;
  sortBy: string;
  sortDirection: 'asc' | 'desc';
  onSort: (field: string) => void;
  align?: 'left' | 'right';
}) {
  return (
    <th
      className="border border-neutral-300 px-4 py-3 text-xs font-semibold text-neutral-600 uppercase tracking-wider cursor-pointer hover:bg-neutral-200 select-none"
      style={{ textAlign: align }}
      onClick={() => onSort(field)}
    >
      <div className={`flex items-center gap-1 ${align === 'right' ? 'justify-end' : ''}`}>
        {label}
        <SortIcon field={field} sortBy={sortBy} sortDirection={sortDirection} />
      </div>
    </th>
  );
}

// ─── Main Component ────────────────────────────────────────────────────

export default function CustomerDetail() {
  const { contactId: contactIdParam } = useParams<{ contactId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const contactId = Number(contactIdParam);

  const fromPage = (location.state as { from?: string } | null)?.from;
  const backLabel = fromPage === 'daily-ops' ? 'Back to Daily Ops' : 'Back to Contacts';
  const backPath = fromPage === 'daily-ops' ? '/daily-ops' : '/customers';

  const { data: contact, loading, error, refetch: refetchContact } = useContactDetail(contactId);
  const { data: subscriptions, loading: subsLoading } = useContactSubscriptions(contactId);
  const {
    data: invoices,
    loading: invLoading,
    pagination: invPagination,
    page: invPage,
    pageSize: invPageSize,
    setPage: setInvPage,
    setPageSize: setInvPageSize,
  } = useContactInvoices(contactId);
  const {
    data: activities,
    loading: actLoading,
    pagination: actPagination,
    page: actPage,
    pageSize: actPageSize,
    setPage: setActPage,
    setPageSize: setActPageSize,
    refetch: refetchActivities,
  } = useContactActivities(contactId);
  const { data: triggers, refetch: refetchTriggers } = useContactTriggers(contactId);

  const {
    data: chats,
    loading: chatsLoading,
    pagination: chatsPagination,
    page: chatsPage,
    pageSize: chatsPageSize,
    setPage: setChatsPage,
    setPageSize: setChatsPageSize,
  } = useContactChats(contactId);

  const {
    data: contactEmails,
    loading: emailsLoading,
    pagination: emailsPagination,
    page: emailsPage,
    pageSize: emailsPageSize,
    setPage: setEmailsPage,
    setPageSize: setEmailsPageSize,
  } = useContactEmails(contactId);

  const [expandedEmailId, setExpandedEmailId] = useState<number | null>(null);
  const [expandedThreadData, setExpandedThreadData] = useState<Record<number, { emails: CrmEmail[]; loading: boolean }>>({});

  const handleExpandEmail = useCallback(async (emailId: number, threadId: string | null) => {
    if (expandedEmailId === emailId) {
      setExpandedEmailId(null);
      return;
    }
    setExpandedEmailId(emailId);
    // Fetch full thread if not already loaded
    if (!expandedThreadData[emailId]) {
      setExpandedThreadData(prev => ({ ...prev, [emailId]: { emails: [], loading: true } }));
      try {
        if (threadId) {
          const threadEmails = await getEmailThread(threadId);
          setExpandedThreadData(prev => ({ ...prev, [emailId]: { emails: threadEmails, loading: false } }));
        } else {
          // No thread_id — fall back to single email
          const single = await getEmailById(emailId);
          setExpandedThreadData(prev => ({ ...prev, [emailId]: { emails: [single], loading: false } }));
        }
      } catch {
        setExpandedThreadData(prev => ({ ...prev, [emailId]: { emails: [], loading: false } }));
      }
    }
  }, [expandedEmailId, expandedThreadData]);

  const [taskStatusFilter, setTaskStatusFilter] = useState<CrmTaskStatus | undefined>(undefined);
  const { data: tasks, refetch: refetchTasks } = useContactTasks(contactId, taskStatusFilter);
  const { data: cases, refetch: refetchCases } = useContactCases(contactId);

  // URL-based tab and case modal state
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = (searchParams.get('tab') as TabKey) || 'overview';
  const setActiveTab = useCallback((tab: TabKey) => {
    setSearchParams(prev => { prev.set('tab', tab); prev.delete('case'); return prev; }, { replace: true });
  }, [setSearchParams]);

  const selectedCaseId = searchParams.get('case') ? Number(searchParams.get('case')) : null;
  const selectedCaseContactId = contactId;

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [logActivityOpen, setLogActivityOpen] = useState(false);
  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const [createCaseOpen, setCreateCaseOpen] = useState(false);
  const [copiedInvoiceId, setCopiedInvoiceId] = useState<string | null>(null);

  const handleCopyInvoiceUrl = useCallback((invoiceId: string, url: string) => {
    navigator.clipboard.writeText(url).then(() => {
      setCopiedInvoiceId(invoiceId);
      setTimeout(() => setCopiedInvoiceId(null), 2000);
    });
  }, []);

  // ─── Sorting hooks ─────────────────────────────────────────────

  const subsComparators = useMemo(() => ({ status: SUBSCRIPTION_STATUS_ORDER }), []);
  const {
    sortedData: sortedSubscriptions,
    sortBy: subsSortBy,
    sortDirection: subsSortDir,
    handleSort: handleSubsSort,
  } = useClientSort({
    data: subscriptions,
    comparators: subsComparators,
  });

  const invComparators = useMemo(() => ({ status: INVOICE_STATUS_ORDER }), []);
  const {
    sortedData: sortedInvoices,
    sortBy: invSortBy,
    sortDirection: invSortDir,
    handleSort: handleInvSort,
  } = useClientSort({
    data: invoices,
    comparators: invComparators,
  });

  const actComparators = useMemo(() => ({ type: ACTIVITY_TYPE_ORDER }), []);
  const {
    sortedData: sortedActivities,
    sortBy: actSortBy,
    sortDirection: actSortDir,
    handleSort: handleActSort,
  } = useClientSort({
    data: activities,
    comparators: actComparators,
  });

  const taskComparators = useMemo(() => ({
    priority: TASK_PRIORITY_ORDER,
    status: TASK_STATUS_ORDER,
  }), []);
  const {
    sortedData: sortedTasks,
    sortBy: taskSortBy,
    sortDirection: taskSortDir,
    handleSort: handleTaskSort,
  } = useClientSort({
    data: tasks,
    comparators: taskComparators,
  });

  // ─── Handlers ──────────────────────────────────────────────────

  const handleEngagementChange = useCallback(async (score: number) => {
    try {
      await updateContact(contactId, { engagement_score: score });
      refetchContact();
    } catch {
      // Silently fail — score will revert on next refetch
    }
  }, [contactId, refetchContact]);

  const handleToggleTaskComplete = useCallback(async (taskId: number, completed: boolean) => {
    try {
      await updateContactTask(taskId, { status: completed ? 'completed' : 'open' });
      refetchTasks();
    } catch {
      // Silently fail
    }
  }, [refetchTasks]);

  const handleCaseClick = useCallback((c: CrmCase) => {
    setSearchParams(prev => { prev.set('case', String(c.id)); return prev; }, { replace: true });
  }, [setSearchParams]);

  const handleCaseUpdated = useCallback(() => {
    refetchCases();
    refetchContact();
  }, [refetchCases, refetchContact]);

  const handleResolveTrigger = useCallback(async (triggerId: number) => {
    try {
      await resolveCaseTrigger(triggerId);
      refetchTriggers();
      refetchContact();
    } catch {
      // Silently fail
    }
  }, [refetchTriggers, refetchContact]);

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  };

  const formatDateTime = (dateStr: string | null) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
    });
  };

  const formatCurrency = (amount: number, currency: string | undefined | null) => {
    if (!currency) return '-';
    const majorAmount = amount / 100;
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: currency.toUpperCase() }).format(majorAmount);
  };

  // ─── Customer Journey Timeline ────────────────────────────────────
  const [timelineExpanded, setTimelineExpanded] = useState(false);

  const timelineEvents = useMemo(() => {
    if (!contact) return [];
    const events: { date: string; title: string; detail?: string; color: string }[] = [];

    // Stripe signup
    if (contact.stripe_created) {
      events.push({ date: contact.stripe_created, title: 'Signed up on Stripe', color: 'bg-emerald-500' });
    }

    // Subscriptions
    for (const sub of subscriptions) {
      if (sub.trial_start) {
        events.push({ date: sub.trial_start, title: `Started trial — ${sub.product_name}`, detail: sub.trial_end ? `Trial ends ${formatDate(sub.trial_end)}` : undefined, color: 'bg-amber-500' });
      }
      if (sub.trial_end && new Date(sub.trial_end) < new Date()) {
        if (sub.status === 'active') {
          events.push({ date: sub.trial_end, title: `Converted to paid — ${sub.product_name}`, color: 'bg-emerald-500' });
        } else if (sub.status !== 'trialing') {
          events.push({ date: sub.trial_end, title: `Trial ended — ${sub.product_name}`, detail: `Status: ${sub.status}`, color: 'bg-neutral-400' });
        }
      }
      if (!sub.trial_start && sub.created) {
        events.push({ date: sub.created, title: `Subscribed to ${sub.product_name}`, detail: `${sub.price_interval}ly`, color: 'bg-emerald-500' });
      }
      if (sub.cancel_at_period_end && sub.status === 'active') {
        events.push({ date: sub.current_period_end || sub.created, title: `Requested cancellation — ${sub.product_name}`, detail: `Ends ${formatDate(sub.current_period_end)}`, color: 'bg-rose-500' });
      }
      if (sub.status === 'canceled') {
        events.push({ date: sub.current_period_end || sub.created, title: `Subscription canceled — ${sub.product_name}`, color: 'bg-rose-500' });
      }
    }

    // First paid invoice
    const paidInvoices = invoices.filter(i => i.status === 'paid' && i.paid_at).sort((a, b) => new Date(a.paid_at!).getTime() - new Date(b.paid_at!).getTime());
    if (paidInvoices.length > 0) {
      const first = paidInvoices[0];
      events.push({ date: first.paid_at!, title: 'First payment received', detail: formatCurrency(first.amount_paid, first.currency), color: 'bg-emerald-500' });
      if (paidInvoices.length > 1) {
        const last = paidInvoices[paidInvoices.length - 1];
        if (last.id !== first.id) {
          events.push({ date: last.paid_at!, title: 'Last payment received', detail: `${formatCurrency(last.amount_paid, last.currency)} (${paidInvoices.length} total)`, color: 'bg-emerald-500' });
        }
      }
    }

    // Failed/void invoices
    for (const inv of invoices) {
      if (inv.status === 'uncollectible' || inv.status === 'void') {
        events.push({ date: inv.created, title: `Invoice ${inv.status}`, detail: formatCurrency(inv.amount_due, inv.currency), color: 'bg-rose-500' });
      }
    }

    // Case Triggers
    for (const trig of triggers) {
      events.push({ date: trig.detected_at, title: trig.title, detail: trig.resolved ? `Resolved ${formatDate(trig.resolved_at)}` : 'Unresolved', color: trig.severity === 'critical' ? 'bg-rose-500' : trig.severity === 'warning' ? 'bg-amber-500' : 'bg-blue-500' });
    }

    // Cases
    for (const c of cases) {
      events.push({ date: c.opened_at, title: `Case opened: ${c.trigger_master_name || 'Unknown'}`, detail: c.assigned_to_name ? `Assigned to ${c.assigned_to_name}` : undefined, color: 'bg-blue-500' });
      if (c.resolved_at && c.resolution) {
        events.push({ date: c.resolved_at, title: `Case resolved: ${c.trigger_master_name || 'Unknown'}`, detail: c.resolution.replace(/_/g, ' '), color: 'bg-emerald-500' });
      }
    }

    // Sort newest first
    events.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    return events;
  }, [contact, subscriptions, invoices, triggers, cases, formatDate, formatCurrency]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-primary-400 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-neutral-600">Loading contact...</p>
        </div>
      </div>
    );
  }

  if (error || !contact) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-600 mb-4">{error || 'Contact not found'}</p>
          <button onClick={() => navigate(backPath)} className="px-4 py-2 bg-primary-500 text-white rounded-lg">
            {backLabel}
          </button>
        </div>
      </div>
    );
  }

  const isStripeCustomer = !!contact.stripe_customer_id;
  const unresolvedTriggers = triggers.filter((t) => !t.resolved);

  const TABS: { key: TabKey; label: string; hidden?: boolean }[] = [
    { key: 'overview', label: 'Overview' },
    { key: 'subscriptions', label: 'Subscriptions', hidden: !isStripeCustomer },
    { key: 'invoices', label: 'Invoices', hidden: !isStripeCustomer },
    { key: 'activities', label: 'Activities' },
    { key: 'cases', label: 'Cases' },
    { key: 'tasks', label: 'Tasks' },
    { key: 'chats', label: 'Chats' },
    { key: 'emails', label: 'Emails' },
  ];

  const TASK_FILTER_TABS: { key: CrmTaskStatus | 'all'; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'open', label: 'Open' },
    { key: 'in_progress', label: 'In Progress' },
    { key: 'completed', label: 'Completed' },
  ];

  const initials = (contact.name || 'U')
    .split(' ')
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  return (
    <div className="p-6">
      {/* Back button */}
      <button
        onClick={() => navigate(backPath)}
        className="flex items-center gap-1 text-sm text-neutral-500 hover:text-neutral-700 dark:text-neutral-400 dark:hover:text-neutral-200 mb-4"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
        </svg>
        {backLabel}
      </button>

      <div className="flex gap-6">
        {/* Left Sidebar */}
        <div className="w-80 flex-shrink-0">
          <div className="card-light p-5 space-y-4">
            {/* Avatar + Name */}
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center font-bold text-lg flex-shrink-0">
                {initials}
              </div>
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-neutral-900 truncate">{contact.name || 'No Name'}</h2>
                {contact.email && <p className="text-sm text-neutral-500 truncate">{contact.email}</p>}
              </div>
            </div>

            {/* Badges */}
            <div className="flex items-center gap-2 flex-wrap">
              <ContactStatusBadge status={contact.status} />
              <SourceBadge source={contact.source} />
            </div>

            {/* Engagement Score */}
            <div>
              <p className="text-xs text-neutral-500 uppercase tracking-wide mb-1">Engagement</p>
              <EngagementScore
                score={contact.engagement_score}
                onChange={handleEngagementChange}
              />
            </div>

            {/* Contact Info */}
            <div className="space-y-2 text-sm">
              {contact.phone && (
                <div className="flex items-center gap-2 text-neutral-600">
                  <svg className="w-4 h-4 text-neutral-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                  </svg>
                  <div>
                    <span>{contact.phone}</span>
                    {contact.phone_secondary && (
                      <span className="text-neutral-400 ml-1.5">/ {contact.phone_secondary}</span>
                    )}
                  </div>
                </div>
              )}
              {contact.company && (
                <div className="flex items-center gap-2 text-neutral-600">
                  <svg className="w-4 h-4 text-neutral-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                  </svg>
                  {contact.company}
                </div>
              )}
              {contact.currency && (
                <div className="flex items-center gap-2 text-neutral-600">
                  <svg className="w-4 h-4 text-neutral-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  {contact.currency.toUpperCase()}
                </div>
              )}
            </div>

            {/* Stripe Link */}
            {isStripeCustomer && (
              <a
                href={`https://dashboard.stripe.com/customers/${contact.stripe_customer_id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-sm text-violet-600 hover:text-violet-700"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                </svg>
                View in Stripe Dashboard
              </a>
            )}

            {/* Billing Address */}
            {contact.billing_address_line1 && (
              <div>
                <p className="text-xs text-neutral-500 uppercase tracking-wide mb-1">Billing Address</p>
                <p className="text-sm text-neutral-600">
                  {contact.billing_address_line1}
                  {contact.billing_address_line2 && <><br />{contact.billing_address_line2}</>}
                  <br />
                  {[contact.billing_address_city, contact.billing_address_state].filter(Boolean).join(', ')}
                  {contact.billing_address_postal_code && ` ${contact.billing_address_postal_code}`}
                  {contact.billing_address_country && <><br />{contact.billing_address_country}</>}
                </p>
              </div>
            )}

            {/* Quick Stats */}
            {isStripeCustomer && (
              <div className="border-t border-neutral-200 pt-4 space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-neutral-500">Total Spend</span>
                  <span className="font-medium text-neutral-900">
                    {contact.total_spend !== null && contact.currency
                      ? formatCurrency(contact.total_spend, contact.currency)
                      : '-'}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-neutral-500">Subscriptions</span>
                  <span className="font-medium text-neutral-900">{contact.subscription_count}</span>
                </div>
              </div>
            )}

            {/* API Usage - hidden until quota data model is verified */}

            {/* Dates */}
            <div className="border-t border-neutral-200 pt-4 text-xs text-neutral-400">
              <p>Created {formatDate(contact.created_at)}</p>
              {contact.stripe_created && <p>Stripe since {formatDate(contact.stripe_created)}</p>}
            </div>

            {/* Edit Button */}
            <button
              onClick={() => setEditModalOpen(true)}
              className="w-full py-2 bg-neutral-100 text-neutral-700 rounded-lg text-sm font-medium hover:bg-neutral-200"
            >
              Edit Contact
            </button>
          </div>
        </div>

        {/* Right Content */}
        <div className="flex-1 min-w-0">
          {/* Tabs */}
          <div className="flex items-center gap-1 border-b border-neutral-200 mb-6">
            {TABS.filter((t) => !t.hidden).map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                  activeTab === tab.key
                    ? 'border-primary-500 text-primary-600'
                    : 'border-transparent text-neutral-500 hover:text-neutral-700'
                }`}
              >
                {tab.label}
                {tab.key === 'cases' && cases.filter(c => c.status === 'open').length > 0 && (
                  <span className="ml-1.5 inline-flex items-center justify-center w-5 h-5 rounded-full bg-rose-100 text-rose-700 text-xs font-bold">
                    {cases.filter(c => c.status === 'open').length}
                  </span>
                )}
                {tab.key === 'tasks' && contact.open_tasks_count > 0 && (
                  <span className="ml-1.5 inline-flex items-center justify-center w-5 h-5 rounded-full bg-primary-100 text-primary-700 text-xs font-bold">
                    {contact.open_tasks_count}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* ─── Overview Tab ──────────────────────────────────────────── */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Compact Subscriptions */}
              {isStripeCustomer && (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-neutral-700 dark:text-neutral-300">Subscriptions</h3>
                    <button
                      onClick={() => setActiveTab('subscriptions')}
                      className="text-xs text-primary-600 hover:text-primary-700 dark:text-primary-400 dark:hover:text-primary-300"
                    >
                      View all
                    </button>
                  </div>
                  {subsLoading ? (
                    <div className="card-light p-4 flex justify-center">
                      <div className="w-5 h-5 border-2 border-primary-400 border-t-transparent rounded-full animate-spin" />
                    </div>
                  ) : subscriptions.length === 0 ? (
                    <div className="card-light p-4 text-center text-sm text-neutral-400 dark:text-neutral-500">No subscriptions</div>
                  ) : (
                    <div className="card-light overflow-hidden divide-y divide-neutral-100 dark:divide-neutral-700/50">
                      {subscriptions.map((sub) => (
                        <div key={sub.id} className="flex items-center justify-between px-4 py-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className={`w-2 h-2 rounded-full flex-shrink-0 ${
                              sub.status === 'active' ? 'bg-emerald-500' :
                              sub.status === 'trialing' ? 'bg-amber-500' :
                              sub.status === 'canceled' ? 'bg-neutral-400' :
                              'bg-rose-500'
                            }`} />
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100 truncate">
                                {sub.product_name}
                                {sub.product_count > 1 && (
                                  <span className="text-xs text-neutral-400 dark:text-neutral-500 ml-1">
                                    and {sub.product_count - 1} more
                                  </span>
                                )}
                              </p>
                              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                                Billing {sub.price_interval}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-3 flex-shrink-0">
                            <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold capitalize ${
                              sub.status === 'active' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300' :
                              sub.status === 'trialing' ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300' :
                              sub.status === 'canceled' ? 'bg-neutral-100 text-neutral-600 dark:bg-neutral-700 dark:text-neutral-400' :
                              'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300'
                            }`}>
                              {sub.cancel_at_period_end && sub.status === 'active' ? 'Canceling' : sub.status}
                            </span>
                            <span className="text-xs text-neutral-500 dark:text-neutral-400 whitespace-nowrap tabular-nums">
                              {sub.status !== 'canceled'
                                ? `Next: ${formatDate(sub.current_period_end)}`
                                : 'No future invoices'}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Compact Invoices */}
              {isStripeCustomer && (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-neutral-700 dark:text-neutral-300">Recent Invoices</h3>
                    <button
                      onClick={() => setActiveTab('invoices')}
                      className="text-xs text-primary-600 hover:text-primary-700 dark:text-primary-400 dark:hover:text-primary-300"
                    >
                      View all
                    </button>
                  </div>
                  {invLoading ? (
                    <div className="card-light p-4 flex justify-center">
                      <div className="w-5 h-5 border-2 border-primary-400 border-t-transparent rounded-full animate-spin" />
                    </div>
                  ) : invoices.length === 0 ? (
                    <div className="card-light p-4 text-center text-sm text-neutral-400 dark:text-neutral-500">No invoices</div>
                  ) : (
                    <div className="card-light overflow-hidden divide-y divide-neutral-100 dark:divide-neutral-700/50">
                      {invoices.slice(0, 5).map((inv) => (
                        <div key={inv.id} className="flex items-center justify-between px-4 py-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
                                {formatCurrency(inv.amount_due, inv.currency)}
                                <span className="text-xs text-neutral-400 dark:text-neutral-500 ml-1.5 uppercase">{inv.currency}</span>
                              </p>
                              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                                <span className="font-mono text-neutral-400 dark:text-neutral-500">...{inv.id.slice(-8)}</span>
                                {inv.billing_reason && (
                                  <span className="ml-1.5">
                                    {inv.billing_reason.replace(/_/g, ' ')}
                                  </span>
                                )}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-3 flex-shrink-0">
                            <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold capitalize ${
                              inv.status === 'paid' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300' :
                              inv.status === 'open' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300' :
                              inv.status === 'draft' ? 'bg-neutral-100 text-neutral-600 dark:bg-neutral-700 dark:text-neutral-400' :
                              'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300'
                            }`}>
                              {inv.status}
                            </span>
                            <span className="text-xs text-neutral-500 dark:text-neutral-400 whitespace-nowrap tabular-nums">
                              {formatDate(inv.paid_at || inv.due_date || inv.created)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Customer Journey */}
              {timelineEvents.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-neutral-700 dark:text-neutral-200 mb-3">Customer Journey</h3>
                  <div className="relative pl-6">
                    <div className="absolute left-[7px] top-2 bottom-2 w-px bg-neutral-200 dark:bg-neutral-700" />
                    {(timelineExpanded ? timelineEvents : timelineEvents.slice(0, 8)).map((evt, i) => (
                      <div key={i} className="relative flex items-start gap-3 pb-4 last:pb-0">
                        <div className={`absolute left-[-17px] top-1.5 w-2.5 h-2.5 rounded-full ${evt.color} ring-2 ring-white dark:ring-neutral-900 flex-shrink-0`} />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm text-neutral-800 dark:text-neutral-200">{evt.title}</p>
                          {evt.detail && <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">{evt.detail}</p>}
                        </div>
                        <span className="text-xs text-neutral-400 dark:text-neutral-500 whitespace-nowrap flex-shrink-0 tabular-nums">
                          {formatDate(evt.date)}
                        </span>
                      </div>
                    ))}
                  </div>
                  {timelineEvents.length > 8 && (
                    <button
                      onClick={() => setTimelineExpanded(prev => !prev)}
                      className="mt-2 text-xs text-violet-600 hover:text-violet-700 dark:text-violet-400 font-medium"
                    >
                      {timelineExpanded ? 'Show less' : `Show all ${timelineEvents.length} events`}
                    </button>
                  )}
                </div>
              )}

              {/* Case Triggers */}
              {unresolvedTriggers.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-neutral-700 mb-3">Case Triggers</h3>
                  <div className="space-y-2">
                    {unresolvedTriggers.map((trigger) => (
                      <CaseTriggerCard key={trigger.id} trigger={trigger} onResolve={handleResolveTrigger} />
                    ))}
                  </div>
                </div>
              )}

              {/* Recent Activities */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-semibold text-neutral-700">Recent Activities</h3>
                  <button
                    onClick={() => setActiveTab('activities')}
                    className="text-xs text-primary-600 hover:text-primary-700"
                  >
                    View all
                  </button>
                </div>
                <div className="card-light overflow-hidden">
                  {activities.length === 0 ? (
                    <div className="text-center py-8 text-neutral-400 text-sm">No activities yet</div>
                  ) : (
                    <table className="w-full border-collapse border border-neutral-300">
                      <thead>
                        <tr className="bg-neutral-100 border-b border-neutral-300">
                          <th className="border border-neutral-300 text-left px-3 py-2 text-xs font-semibold text-neutral-600 uppercase">Type</th>
                          <th className="border border-neutral-300 text-left px-3 py-2 text-xs font-semibold text-neutral-600 uppercase">Subject</th>
                          <th className="border border-neutral-300 text-left px-3 py-2 text-xs font-semibold text-neutral-600 uppercase">By</th>
                          <th className="border border-neutral-300 text-left px-3 py-2 text-xs font-semibold text-neutral-600 uppercase">Date</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activities.slice(0, 5).map((a) => (
                          <tr key={a.id} className="even:bg-neutral-50/70">
                            <td className="border border-neutral-200 px-3 py-2">
                              <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${ACTIVITY_TYPE_COLORS[a.type] || ACTIVITY_TYPE_COLORS.other}`}>
                                {ACTIVITY_TYPE_LABELS[a.type] || a.type}
                              </span>
                            </td>
                            <td className="border border-neutral-200 px-3 py-2 text-sm text-neutral-900 truncate max-w-[200px]">{a.subject || '-'}</td>
                            <td className="border border-neutral-200 px-3 py-2 text-sm text-neutral-600">{a.created_by_name}</td>
                            <td className="border border-neutral-200 px-3 py-2 text-sm text-neutral-600">{formatDate(a.occurred_at)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>

              {/* Open Tasks */}
              {tasks.filter((t) => t.status !== 'completed' && t.status !== 'canceled').length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-neutral-700">Open Tasks</h3>
                    <button
                      onClick={() => setActiveTab('tasks')}
                      className="text-xs text-primary-600 hover:text-primary-700"
                    >
                      View all
                    </button>
                  </div>
                  <div className="space-y-2">
                    {tasks
                      .filter((t) => t.status !== 'completed' && t.status !== 'canceled')
                      .slice(0, 3)
                      .map((task) => (
                        <TaskCard key={task.id} task={task} onToggleComplete={handleToggleTaskComplete} />
                      ))}
                  </div>
                </div>
              )}

              {/* Notes */}
              {contact.notes && (
                <div>
                  <h3 className="text-sm font-semibold text-neutral-700 mb-2">Notes</h3>
                  <div className="card-light p-4">
                    <p className="text-sm text-neutral-600 whitespace-pre-wrap">{contact.notes}</p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ─── Subscriptions Tab (Sortable) ─────────────────────────── */}
          {activeTab === 'subscriptions' && (
            <div>
              {subsLoading ? (
                <div className="flex justify-center py-12">
                  <div className="w-8 h-8 border-4 border-primary-400 border-t-transparent rounded-full animate-spin"></div>
                </div>
              ) : subscriptions.length === 0 ? (
                <div className="text-center py-12 text-neutral-400">No subscriptions found</div>
              ) : (
                <div className="card-light overflow-hidden">
                  <table className="w-full border-collapse border border-neutral-300">
                    <thead>
                      <tr className="bg-neutral-100 border-b border-neutral-300">
                        <th className="border border-neutral-300 text-left px-4 py-3 text-xs font-semibold text-neutral-600 uppercase">ID</th>
                        <SortableHeader label="Product" field="product_name" sortBy={subsSortBy} sortDirection={subsSortDir} onSort={handleSubsSort} />
                        <SortableHeader label="Status" field="status" sortBy={subsSortBy} sortDirection={subsSortDir} onSort={handleSubsSort} />
                        <SortableHeader label="Price" field="price_amount" sortBy={subsSortBy} sortDirection={subsSortDir} onSort={handleSubsSort} align="right" />
                        <SortableHeader label="Period" field="current_period_start" sortBy={subsSortBy} sortDirection={subsSortDir} onSort={handleSubsSort} />
                        <SortableHeader label="Trial End" field="trial_end" sortBy={subsSortBy} sortDirection={subsSortDir} onSort={handleSubsSort} />
                      </tr>
                    </thead>
                    <tbody>
                      {sortedSubscriptions.map((sub) => (
                        <tr key={sub.id} className="even:bg-neutral-50/70">
                          <td className="border border-neutral-200 px-4 py-3 text-sm font-mono text-neutral-600">{sub.id.slice(-8)}</td>
                          <td className="border border-neutral-200 px-4 py-3 text-sm text-neutral-900">
                            {sub.product_name}
                            {sub.product_count > 1 && <span className="text-xs text-neutral-400 ml-1">+{sub.product_count - 1}</span>}
                          </td>
                          <td className="border border-neutral-200 px-4 py-3">
                            <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                              sub.status === 'active' ? 'bg-emerald-100 text-emerald-700' :
                              sub.status === 'trialing' ? 'bg-primary-100 text-primary-700' :
                              sub.status === 'canceled' ? 'bg-neutral-100 text-neutral-600' :
                              'bg-red-100 text-red-700'
                            }`}>
                              {sub.status}
                            </span>
                            {sub.status === 'active' && sub.cancel_at_period_end && (
                              <span className="text-xs text-rose-500 ml-1">Canceling</span>
                            )}
                          </td>
                          <td className="border border-neutral-200 px-4 py-3 text-right text-sm font-medium text-neutral-900">
                            {formatCurrency(sub.price_amount, sub.price_currency)}
                            <span className="text-xs text-neutral-400">/{sub.price_interval}</span>
                          </td>
                          <td className="border border-neutral-200 px-4 py-3 text-sm text-neutral-600">
                            {formatDate(sub.current_period_start)} - {formatDate(sub.current_period_end)}
                          </td>
                          <td className="border border-neutral-200 px-4 py-3 text-sm text-neutral-600">
                            {sub.trial_end ? formatDate(sub.trial_end) : '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ─── Invoices Tab (Sortable) ──────────────────────────────── */}
          {activeTab === 'invoices' && (
            <div>
              {invLoading ? (
                <div className="flex justify-center py-12">
                  <div className="w-8 h-8 border-4 border-primary-400 border-t-transparent rounded-full animate-spin"></div>
                </div>
              ) : invoices.length === 0 ? (
                <div className="text-center py-12 text-neutral-400">No invoices found</div>
              ) : (
                <>
                  <div className="card-light overflow-hidden">
                    <table className="w-full border-collapse border border-neutral-300">
                      <thead>
                        <tr className="bg-neutral-100 border-b border-neutral-300">
                          <th className="border border-neutral-300 text-left px-4 py-3 text-xs font-semibold text-neutral-600 uppercase">ID</th>
                          <SortableHeader label="Status" field="status" sortBy={invSortBy} sortDirection={invSortDir} onSort={handleInvSort} />
                          <SortableHeader label="Amount Due" field="amount_due" sortBy={invSortBy} sortDirection={invSortDir} onSort={handleInvSort} align="right" />
                          <SortableHeader label="Amount Paid" field="amount_paid" sortBy={invSortBy} sortDirection={invSortDir} onSort={handleInvSort} align="right" />
                          <SortableHeader label="Created" field="created" sortBy={invSortBy} sortDirection={invSortDir} onSort={handleInvSort} />
                          <SortableHeader label="Due Date" field="due_date" sortBy={invSortBy} sortDirection={invSortDir} onSort={handleInvSort} />
                          <SortableHeader label="Paid At" field="paid_at" sortBy={invSortBy} sortDirection={invSortDir} onSort={handleInvSort} />
                          <th className="border border-neutral-300 text-center px-4 py-3 text-xs font-semibold text-neutral-600 uppercase">Link</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sortedInvoices.map((inv) => (
                          <tr key={inv.id} className="even:bg-neutral-50/70">
                            <td className="border border-neutral-200 px-4 py-3 text-sm font-mono text-neutral-600">{inv.id.slice(-8)}</td>
                            <td className="border border-neutral-200 px-4 py-3">
                              <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                inv.status === 'paid' ? 'bg-emerald-100 text-emerald-700' :
                                inv.status === 'open' ? 'bg-blue-100 text-blue-700' :
                                inv.status === 'draft' ? 'bg-neutral-100 text-neutral-600' :
                                'bg-red-100 text-red-700'
                              }`}>
                                {inv.status}
                              </span>
                            </td>
                            <td className="border border-neutral-200 px-4 py-3 text-right text-sm font-medium text-neutral-900">
                              {formatCurrency(inv.amount_due, inv.currency)}
                            </td>
                            <td className="border border-neutral-200 px-4 py-3 text-right text-sm text-neutral-600">
                              {formatCurrency(inv.amount_paid, inv.currency)}
                            </td>
                            <td className="border border-neutral-200 px-4 py-3 text-sm text-neutral-600">{formatDate(inv.created)}</td>
                            <td className="border border-neutral-200 px-4 py-3 text-sm text-neutral-600">{formatDate(inv.due_date)}</td>
                            <td className="border border-neutral-200 px-4 py-3 text-sm text-neutral-600">{formatDate(inv.paid_at)}</td>
                            <td className="border border-neutral-200 px-4 py-3 text-center">
                              {inv.hosted_invoice_url ? (
                                <button
                                  onClick={() => handleCopyInvoiceUrl(inv.id, inv.hosted_invoice_url!)}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all duration-150 bg-neutral-100 text-neutral-700 hover:bg-neutral-200 hover:text-neutral-900"
                                  title={copiedInvoiceId === inv.id ? 'Copied!' : 'Copy invoice link'}
                                >
                                  {copiedInvoiceId === inv.id ? (
                                    <>
                                      <svg className="w-3.5 h-3.5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                      </svg>
                                      <span className="text-emerald-700">Copied</span>
                                    </>
                                  ) : (
                                    <>
                                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                                      </svg>
                                      Copy
                                    </>
                                  )}
                                </button>
                              ) : (
                                <span className="text-neutral-300">—</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <Pagination
                    page={invPage}
                    pageSize={invPageSize}
                    totalCount={invPagination.total_count}
                    totalPages={invPagination.total_pages}
                    onPageChange={setInvPage}
                    onPageSizeChange={setInvPageSize}
                  />
                </>
              )}
            </div>
          )}

          {/* ─── Activities Tab (Table with Sorting) ──────────────────── */}
          {activeTab === 'activities' && (
            <div>
              {actLoading ? (
                <div className="flex justify-center py-12">
                  <div className="w-8 h-8 border-4 border-primary-400 border-t-transparent rounded-full animate-spin"></div>
                </div>
              ) : activities.length === 0 ? (
                <div className="text-center py-12 text-neutral-400">No activities logged yet</div>
              ) : (
                <>
                  <div className="card-light overflow-hidden">
                    <table className="w-full border-collapse border border-neutral-300">
                      <thead>
                        <tr className="bg-neutral-100 border-b border-neutral-300">
                          <SortableHeader label="Type" field="type" sortBy={actSortBy} sortDirection={actSortDir} onSort={handleActSort} />
                          <SortableHeader label="Subject" field="subject" sortBy={actSortBy} sortDirection={actSortDir} onSort={handleActSort} />
                          <th className="border border-neutral-300 text-left px-4 py-3 text-xs font-semibold text-neutral-600 uppercase">Description</th>
                          <SortableHeader label="Case" field="case_trigger_master_name" sortBy={actSortBy} sortDirection={actSortDir} onSort={handleActSort} />
                          <SortableHeader label="Created By" field="created_by_name" sortBy={actSortBy} sortDirection={actSortDir} onSort={handleActSort} />
                          <SortableHeader label="Date" field="occurred_at" sortBy={actSortBy} sortDirection={actSortDir} onSort={handleActSort} />
                        </tr>
                      </thead>
                      <tbody>
                        {sortedActivities.map((a) => (
                          <tr key={a.id} className="even:bg-neutral-50/70">
                            <td className="border border-neutral-200 px-4 py-3">
                              <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${ACTIVITY_TYPE_COLORS[a.type] || ACTIVITY_TYPE_COLORS.other}`}>
                                {ACTIVITY_TYPE_LABELS[a.type] || a.type}
                              </span>
                            </td>
                            <td className="border border-neutral-200 px-4 py-3 text-sm text-neutral-900">
                              {a.subject || '-'}
                            </td>
                            <td className="border border-neutral-200 px-4 py-3 text-sm text-neutral-600 max-w-[250px]">
                              <div className="truncate">{a.description || '-'}</div>
                            </td>
                            <td className="border border-neutral-200 px-4 py-3 text-sm">
                              {a.case_id && a.case_trigger_master_name ? (
                                <button
                                  type="button"
                                  onClick={() => handleCaseClick({ id: a.case_id } as CrmCase)}
                                  className="inline-flex items-center gap-1.5 text-primary-600 dark:text-primary-400 hover:underline text-xs font-medium"
                                >
                                  {a.case_trigger_master_name}
                                  <span className={`ml-0.5 inline-flex px-1.5 py-0.5 rounded text-[10px] font-medium ${
                                    a.case_status === 'open'
                                      ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                                      : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                                  }`}>
                                    {a.case_status}
                                  </span>
                                </button>
                              ) : (
                                <span className="text-neutral-300 dark:text-neutral-600">--</span>
                              )}
                            </td>
                            <td className="border border-neutral-200 px-4 py-3 text-sm text-neutral-600">
                              {a.created_by_name}
                            </td>
                            <td className="border border-neutral-200 px-4 py-3 text-sm text-neutral-600 whitespace-nowrap">
                              {formatDateTime(a.occurred_at)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <Pagination
                    page={actPage}
                    pageSize={actPageSize}
                    totalCount={actPagination.total_count}
                    totalPages={actPagination.total_pages}
                    onPageChange={setActPage}
                    onPageSizeChange={setActPageSize}
                  />
                </>
              )}
            </div>
          )}

          {/* ─── Cases Tab ──────────────────────────────────────────── */}
          {activeTab === 'cases' && (
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-neutral-700 dark:text-neutral-300">Cases</h3>
                <button
                  onClick={() => setCreateCaseOpen(true)}
                  className="px-4 py-2 bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 rounded-lg text-sm font-medium hover:bg-neutral-800 dark:hover:bg-neutral-200 flex items-center gap-2"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                  Open Case
                </button>
              </div>

              {cases.length === 0 ? (
                <div className="text-center py-12">
                  <svg className="w-12 h-12 mx-auto mb-3 text-neutral-300 dark:text-neutral-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <p className="text-sm font-medium text-neutral-400 dark:text-neutral-500">No cases for this contact</p>
                  <p className="text-xs text-neutral-400 dark:text-neutral-500 mt-1">Cases are opened automatically from case triggers or manually</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Active cases first, then resolved/closed */}
                  {[...cases]
                    .sort((a, b) => {
                      const aActive = a.status === 'open' ? 0 : 1;
                      const bActive = b.status === 'open' ? 0 : 1;
                      if (aActive !== bActive) return aActive - bActive;
                      return new Date(b.opened_at).getTime() - new Date(a.opened_at).getTime();
                    })
                    .map((c) => {
                      const isActive = c.status === 'open';
                      const isOverdue = false;
                      return (
                        <button
                          key={c.id}
                          onClick={() => handleCaseClick(c)}
                          className={`w-full text-left p-4 rounded-lg border transition-all hover:shadow-sm group ${
                            isActive
                              ? `border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 ${isOverdue ? 'ring-1 ring-rose-200 dark:ring-rose-800' : ''}`
                              : 'border-neutral-100 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/50 opacity-60'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex-1 min-w-0">
                              {/* Trigger reason */}
                              {c.trigger_title && (
                                <p className="text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">{c.trigger_title}</p>
                              )}

                              {/* Notes preview */}
                              {c.notes && (
                                <p className="text-xs text-neutral-400 dark:text-neutral-500 mb-1.5 line-clamp-1">{c.notes}</p>
                              )}

                              {/* Metadata row */}
                              <div className="flex items-center gap-3 text-xs text-neutral-500 dark:text-neutral-400 mb-1.5">
                                <span>{formatDate(c.opened_at)}</span>
                                {c.assigned_to_name && (
                                  <span>{c.assigned_to_name}</span>
                                )}
                                {c.activity_count > 0 && (
                                  <span>{c.activity_count} {c.activity_count === 1 ? 'activity' : 'activities'}</span>
                                )}
                                {c.resolution && (
                                  <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                                    {c.resolution.replace(/_/g, ' ')}
                                  </span>
                                )}
                              </div>

                              {/* Tags row */}
                              <div className="flex items-center gap-2">
                                <span className={`inline-flex px-2 py-0.5 rounded text-xs font-medium border ${getTriggerStyle(c.trigger_master_severity)}`}>
                                  {c.trigger_master_name || 'Unknown'}
                                </span>
                                <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${CASE_STATUS_STYLES[c.status] || ''}`}>
                                  {c.status.replace('_', ' ')}
                                </span>
                                {c.sad_path_flagged && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300">
                                    <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M3 6a3 3 0 013-3h2.25a3 3 0 013 3v2.25a3 3 0 01-3 3H6a3 3 0 01-3-3V6zm9.75 0a3 3 0 013-3H18a3 3 0 013 3v2.25a3 3 0 01-3 3h-2.25a3 3 0 01-3-3V6zM3 15.75a3 3 0 013-3h2.25a3 3 0 013 3V18a3 3 0 01-3 3H6a3 3 0 01-3-3v-2.25z" clipRule="evenodd" /></svg>
                                    Flagged
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Chevron */}
                            <svg className="w-5 h-5 text-neutral-300 dark:text-neutral-600 group-hover:text-neutral-500 dark:group-hover:text-neutral-400 transition-colors flex-shrink-0 mt-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                            </svg>
                          </div>
                        </button>
                      );
                    })}
                </div>
              )}
            </div>
          )}

          {/* ─── Tasks Tab (Table with Sorting) ───────────────────────── */}
          {activeTab === 'tasks' && (
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  {TASK_FILTER_TABS.map((tab) => (
                    <button
                      key={tab.key}
                      onClick={() => setTaskStatusFilter(tab.key === 'all' ? undefined : tab.key as CrmTaskStatus)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                        (tab.key === 'all' && !taskStatusFilter) || tab.key === taskStatusFilter
                          ? 'bg-primary-400 text-white'
                          : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => setCreateTaskOpen(true)}
                  className="px-4 py-2 bg-neutral-900 text-white rounded-lg text-sm font-medium hover:bg-neutral-800 flex items-center gap-2"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                  Create Task
                </button>
              </div>
              {tasks.length === 0 ? (
                <div className="text-center py-12 text-neutral-400">No tasks found</div>
              ) : (
                <div className="card-light overflow-hidden">
                  <table className="w-full border-collapse border border-neutral-300">
                    <thead>
                      <tr className="bg-neutral-100 border-b border-neutral-300">
                        <th className="border border-neutral-300 px-3 py-3 text-xs font-semibold text-neutral-600 uppercase w-10"></th>
                        <SortableHeader label="Title" field="title" sortBy={taskSortBy} sortDirection={taskSortDir} onSort={handleTaskSort} />
                        <SortableHeader label="Type" field="type" sortBy={taskSortBy} sortDirection={taskSortDir} onSort={handleTaskSort} />
                        <SortableHeader label="Priority" field="priority" sortBy={taskSortBy} sortDirection={taskSortDir} onSort={handleTaskSort} />
                        <SortableHeader label="Status" field="status" sortBy={taskSortBy} sortDirection={taskSortDir} onSort={handleTaskSort} />
                        <SortableHeader label="Assignee" field="assigned_to_name" sortBy={taskSortBy} sortDirection={taskSortDir} onSort={handleTaskSort} />
                        <SortableHeader label="Due Date" field="due_date" sortBy={taskSortBy} sortDirection={taskSortDir} onSort={handleTaskSort} />
                        <th className="border border-neutral-300 text-left px-4 py-3 text-xs font-semibold text-neutral-600 uppercase">Notes</th>
                        <SortableHeader label="Created" field="created_at" sortBy={taskSortBy} sortDirection={taskSortDir} onSort={handleTaskSort} />
                      </tr>
                    </thead>
                    <tbody>
                      {sortedTasks.map((task) => {
                        const isCompleted = task.status === 'completed' || task.status === 'canceled';
                        const isOverdue = !isCompleted && task.due_date && new Date(task.due_date) < new Date();
                        return (
                          <tr
                            key={task.id}
                            className={`even:bg-neutral-50/70 ${isOverdue ? 'bg-rose-50/50' : ''} ${isCompleted ? 'opacity-60' : ''}`}
                          >
                            <td className="border border-neutral-200 px-3 py-3 text-center">
                              <input
                                type="checkbox"
                                checked={isCompleted}
                                onChange={() => handleToggleTaskComplete(task.id, !isCompleted)}
                                className="w-4 h-4 rounded border-neutral-300 text-primary-500 focus:ring-primary-400 cursor-pointer"
                              />
                            </td>
                            <td className="border border-neutral-200 px-4 py-3">
                              <div className={`text-sm font-medium text-neutral-900 ${isCompleted ? 'line-through' : ''}`}>
                                {task.title}
                              </div>
                              {task.description && (
                                <div className="text-xs text-neutral-400 mt-0.5 truncate max-w-[200px]">{task.description}</div>
                              )}
                            </td>
                            <td className="border border-neutral-200 px-4 py-3">
                              <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium bg-neutral-100 text-neutral-600">
                                {TASK_TYPE_LABELS[task.type] || task.type}
                              </span>
                            </td>
                            <td className="border border-neutral-200 px-4 py-3">
                              <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${PRIORITY_COLORS[task.priority] || PRIORITY_COLORS.medium}`}>
                                {task.priority.charAt(0).toUpperCase() + task.priority.slice(1)}
                              </span>
                            </td>
                            <td className="border border-neutral-200 px-4 py-3">
                              <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${TASK_STATUS_COLORS[task.status] || TASK_STATUS_COLORS.open}`}>
                                {TASK_STATUS_LABELS[task.status] || task.status}
                              </span>
                            </td>
                            <td className="border border-neutral-200 px-4 py-3 text-sm text-neutral-600">
                              {task.assigned_to_name || <span className="text-neutral-400">-</span>}
                            </td>
                            <td className="border border-neutral-200 px-4 py-3 text-sm whitespace-nowrap">
                              <span className={isOverdue ? 'text-rose-600 font-medium' : 'text-neutral-600'}>
                                {formatDate(task.due_date)}
                              </span>
                            </td>
                            <td className="border border-neutral-200 px-4 py-3 text-sm text-neutral-600 max-w-[180px]">
                              <div className="truncate">{task.notes || '-'}</div>
                            </td>
                            <td className="border border-neutral-200 px-4 py-3 text-sm text-neutral-600 whitespace-nowrap">
                              {formatDate(task.created_at)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ─── Chats Tab (SalesIQ) ──────────────────────────────────── */}
          {activeTab === 'chats' && (
            <div>
              {chatsLoading ? (
                <div className="flex justify-center py-12">
                  <div className="w-8 h-8 border-4 border-primary-400 border-t-transparent rounded-full animate-spin"></div>
                </div>
              ) : chats.length === 0 ? (
                <div className="text-center py-12 text-neutral-400">No chats found for this customer</div>
              ) : (
                <>
                  <div className="card-light overflow-hidden">
                    <table className="w-full border-collapse border border-neutral-300">
                      <thead>
                        <tr className="bg-neutral-100 border-b border-neutral-300">
                          <th className="border border-neutral-300 text-left px-4 py-3 text-xs font-semibold text-neutral-600 uppercase">Date</th>
                          <th className="border border-neutral-300 text-left px-4 py-3 text-xs font-semibold text-neutral-600 uppercase">Visitor</th>
                          <th className="border border-neutral-300 text-left px-4 py-3 text-xs font-semibold text-neutral-600 uppercase">Question</th>
                          <th className="border border-neutral-300 text-left px-4 py-3 text-xs font-semibold text-neutral-600 uppercase">Agent</th>
                          <th className="border border-neutral-300 text-left px-4 py-3 text-xs font-semibold text-neutral-600 uppercase">Duration</th>
                          <th className="border border-neutral-300 text-left px-4 py-3 text-xs font-semibold text-neutral-600 uppercase">Wait Time</th>
                          <th className="border border-neutral-300 text-left px-4 py-3 text-xs font-semibold text-neutral-600 uppercase">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {chats.map((chat) => {
                          const isAnswered = !!chat.pickup_time;
                          const isMissed = !!chat.missed_time && !chat.pickup_time;

                          const formatDuration = (seconds: number | null) => {
                            if (seconds === null || seconds === undefined) return '-';
                            const m = Math.floor(seconds / 60);
                            const s = seconds % 60;
                            return m > 0 ? `${m}m ${s}s` : `${s}s`;
                          };

                          return (
                            <tr key={chat.chat_id} className="even:bg-neutral-50/70">
                              <td className="border border-neutral-200 px-4 py-3 text-sm text-neutral-600 whitespace-nowrap">
                                {formatDateTime(chat.chatinitiated_time)}
                              </td>
                              <td className="border border-neutral-200 px-4 py-3 text-sm text-neutral-900">
                                {chat.visitor_name || '-'}
                              </td>
                              <td className="border border-neutral-200 px-4 py-3 text-sm text-neutral-600 max-w-[250px]">
                                <div className="truncate">{chat.question || '-'}</div>
                              </td>
                              <td className="border border-neutral-200 px-4 py-3 text-sm text-neutral-600">
                                {chat.attender_name || '-'}
                              </td>
                              <td className="border border-neutral-200 px-4 py-3 text-sm text-neutral-600 whitespace-nowrap">
                                {formatDuration(chat.chat_duration)}
                              </td>
                              <td className="border border-neutral-200 px-4 py-3 text-sm text-neutral-600 whitespace-nowrap">
                                {formatDuration(chat.waited_duration)}
                              </td>
                              <td className="border border-neutral-200 px-4 py-3">
                                <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                  isAnswered
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : isMissed
                                      ? 'bg-rose-100 text-rose-700'
                                      : 'bg-neutral-100 text-neutral-600'
                                }`}>
                                  {isAnswered ? 'Answered' : isMissed ? 'Missed' : 'Left Message'}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <Pagination
                    page={chatsPage}
                    pageSize={chatsPageSize}
                    totalCount={chatsPagination.total_count}
                    totalPages={chatsPagination.total_pages}
                    onPageChange={setChatsPage}
                    onPageSizeChange={setChatsPageSize}
                  />
                </>
              )}
            </div>
          )}

          {/* ─── Emails Tab ──────────────────────────────────────────── */}
          {activeTab === 'emails' && (
            <div>
              {emailsLoading ? (
                <div className="flex justify-center py-12">
                  <div className="w-8 h-8 border-4 border-primary-400 border-t-transparent rounded-full animate-spin"></div>
                </div>
              ) : contactEmails.length === 0 ? (
                <div className="text-center py-12">
                  <div className="w-14 h-14 rounded-full bg-neutral-100 flex items-center justify-center mx-auto mb-3">
                    <svg className="w-7 h-7 text-neutral-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                  </div>
                  <p className="text-neutral-400">No emails found for this customer</p>
                </div>
              ) : (
                <>
                  <div className="card-light overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse">
                        <thead>
                          <tr className="bg-neutral-50 border-b border-neutral-200">
                            <th className="text-left px-4 py-3 text-xs font-semibold text-neutral-500 uppercase tracking-wider">Date</th>
                            <th className="text-left px-4 py-3 text-xs font-semibold text-neutral-500 uppercase tracking-wider">From / To</th>
                            <th className="text-left px-4 py-3 text-xs font-semibold text-neutral-500 uppercase tracking-wider">Subject</th>
                            <th className="text-left px-3 py-3 text-xs font-semibold text-neutral-500 uppercase tracking-wider">Thread</th>
                            <th className="text-center px-3 py-3 text-xs font-semibold text-neutral-500 uppercase tracking-wider w-14"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-100">
                          {contactEmails.map((email) => {
                            const isExpanded = expandedEmailId === email.id;
                            const isOutbound = email.direction === 'outbound';
                            const senderDisplay = isOutbound
                              ? `To: ${email.to_addresses?.[0]?.name || email.to_addresses?.[0]?.address || 'Unknown'}`
                              : (email.from_name || email.from_address);
                            const threadCount = email.thread_count || 1;

                            return (
                              <React.Fragment key={email.id}>
                                <tr
                                  className={`cursor-pointer transition-colors ${
                                    isExpanded
                                      ? 'bg-primary-50/50'
                                      : 'hover:bg-neutral-50'
                                  }`}
                                  onClick={() => handleExpandEmail(email.id, email.thread_id || null)}
                                >
                                  <td className="px-4 py-3 text-sm text-neutral-500 whitespace-nowrap">
                                    {formatDateTime(email.received_at)}
                                  </td>
                                  <td className="px-4 py-3 text-sm">
                                    <div className="flex items-center gap-2">
                                      {!email.is_read && (
                                        <span className="w-1.5 h-1.5 rounded-full bg-primary-500 flex-shrink-0" />
                                      )}
                                      <span className={`inline-flex items-center gap-1 ${isOutbound ? 'text-emerald-700' : 'text-neutral-900'}`}>
                                        {isOutbound && (
                                          <svg className="w-3 h-3 text-emerald-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 10l7-7m0 0l7 7m-7-7v18" />
                                          </svg>
                                        )}
                                        {senderDisplay}
                                      </span>
                                      {!!email.has_attachments && (
                                        <svg className="w-3.5 h-3.5 text-neutral-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                                        </svg>
                                      )}
                                    </div>
                                  </td>
                                  <td className="px-4 py-3 text-sm text-neutral-600">
                                    <div className="flex items-center gap-2">
                                      <span className="truncate max-w-[400px]">{email.subject || '(No subject)'}</span>
                                      {threadCount > 1 && (
                                        <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-primary-100 text-primary-700 text-xs font-semibold flex-shrink-0">
                                          {threadCount}
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="px-3 py-3 text-xs text-neutral-400 font-mono truncate max-w-[120px]" title={email.thread_id || '—'}>
                                    {email.thread_id ? email.thread_id.slice(0, 12) + '…' : '—'}
                                  </td>
                                  <td className="px-3 py-3 text-center">
                                    <a
                                      href={`/email/${email.id}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={(e) => e.stopPropagation()}
                                      className="p-1.5 rounded-lg text-neutral-400 hover:text-primary-600 hover:bg-primary-50 transition-colors inline-flex"
                                      title="Open in Email (new tab)"
                                    >
                                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                                      </svg>
                                    </a>
                                  </td>
                                </tr>
                                {isExpanded && (
                                  <tr>
                                    <td colSpan={5} className="p-0 bg-neutral-50/80 border-t border-neutral-100">
                                      {expandedThreadData[email.id]?.loading ? (
                                        <div className="flex items-center gap-2 px-6 py-6">
                                          <div className="w-4 h-4 border-2 border-neutral-300 border-t-neutral-600 rounded-full animate-spin" />
                                          <span className="text-sm text-neutral-400">Loading conversation...</span>
                                        </div>
                                      ) : (expandedThreadData[email.id]?.emails?.length || 0) === 0 ? (
                                        <div className="px-6 py-6">
                                          <p className="text-sm text-neutral-400 italic">No content available</p>
                                        </div>
                                      ) : (
                                        <InlineThreadView emails={expandedThreadData[email.id].emails} />
                                      )}
                                    </td>
                                  </tr>
                                )}
                              </React.Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <Pagination
                    page={emailsPage}
                    pageSize={emailsPageSize}
                    totalCount={emailsPagination.total_count}
                    totalPages={emailsPagination.total_pages}
                    onPageChange={setEmailsPage}
                    onPageSizeChange={setEmailsPageSize}
                  />
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Modals */}
      <EditContactModal
        open={editModalOpen}
        contact={contact}
        onClose={() => setEditModalOpen(false)}
        onUpdated={refetchContact}
      />
      <LogActivityModal
        open={logActivityOpen}
        contactId={contactId}
        onClose={() => setLogActivityOpen(false)}
        onCreated={refetchActivities}
      />
      <CreateTaskModal
        open={createTaskOpen}
        contactId={contactId}
        onClose={() => setCreateTaskOpen(false)}
        onCreated={refetchTasks}
      />
      <CreateCaseModal
        open={createCaseOpen}
        contactId={contactId}
        onClose={() => setCreateCaseOpen(false)}
        onCreated={refetchCases}
      />
      <CaseDetailModal
        open={!!selectedCaseId}
        caseId={selectedCaseId}
        contactId={selectedCaseContactId}
        onClose={() => { setSearchParams(prev => { prev.delete('case'); return prev; }, { replace: true }); }}
        onUpdated={handleCaseUpdated}
      />
    </div>
  );
}
