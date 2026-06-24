import { useState, useCallback, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getCasesList } from '../api/crm';
import { getUsers } from '../api/auth';
import { useDailyOpsStats, useTriggerMasters } from '../hooks/useCrm';
import { useCurrency } from '../context/CurrencyContext';
import { usePaginatedList } from '../hooks/usePaginatedList';
import Pagination from '../components/Pagination';
import type { CrmCase, CaseStatus, CaseTriggerSeverity, User } from '../types';

// ─── Constants ──────────────────────────────────────────────────────

const STATUS_STYLES: Record<string, string> = {
  open: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
  resolved: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
};

const SEVERITY_STYLES: Record<CaseTriggerSeverity, string> = {
  info: 'bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300',
  warning: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
  critical: 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300',
};

interface CaseFilters {
  triggerMasterId?: number;
  status: CaseStatus | '';
  assignedTo: string;
  sadPathOnly: boolean;
  currency: string;
}

const VALID_STATUSES = ['open', 'resolved'];

const COL_COUNT = 10;

// Trigger slugs by category — used for contextual "Key Date" column
const TRIAL_TRIGGERS = new Set(['trialing']);
const PAYMENT_TRIGGERS = new Set(['payment_overdue']);

// ─── Helpers ────────────────────────────────────────────────────────

function formatMRR(c: CrmCase): string {
  if (c.subscription_amount == null) return '';
  const interval = c.recurring_interval || 'month';
  const intervalCount = c.recurring_interval_count || 1;
  let multiplier = 1;
  if (interval === 'year') multiplier = 1 / (12 * intervalCount);
  else if (interval === 'month') multiplier = 1 / intervalCount;
  const monthly = Math.round(c.subscription_amount * multiplier);
  const currency = (c.subscription_currency || 'usd').toUpperCase();
  const symbol = currency === 'INR' ? '\u20B9' : '$';
  return `${symbol}${(monthly / 100).toFixed(0)}/mo`;
}

function formatPlanMRR(c: CrmCase): { plan: string; mrr: string } {
  return {
    plan: c.product_name || '',
    mrr: formatMRR(c),
  };
}

function daysSince(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const diff = Date.now() - new Date(dateStr).getTime();
  return Math.floor(diff / 86400000);
}

function daysAgo(dateStr: string | null): string {
  if (!dateStr) return '\u2014';
  const days = daysSince(dateStr);
  if (days === null) return '\u2014';
  if (days < 0) return 'Today';
  if (days === 0) return 'Today';
  if (days === 1) return '1d ago';
  if (days < 30) return `${days}d ago`;
  return `${Math.floor(days / 30)}mo ago`;
}

function formatFollowUp(dateStr: string | null): { text: string; color: string } {
  if (!dateStr) return { text: '\u2014', color: 'text-neutral-300 dark:text-neutral-600' };
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const fup = new Date(dateStr);
  fup.setHours(0, 0, 0, 0);
  const diff = Math.round((fup.getTime() - today.getTime()) / 86400000);
  if (diff < 0) return { text: 'Overdue', color: 'text-rose-600 dark:text-rose-400 font-semibold' };
  if (diff === 0) return { text: 'Today', color: 'text-amber-600 dark:text-amber-400 font-medium' };
  if (diff === 1) return { text: 'Tomorrow', color: 'text-neutral-700 dark:text-neutral-200' };
  return { text: `In ${diff}d`, color: 'text-neutral-500 dark:text-neutral-400' };
}

function getSeverityStyle(severity: CaseTriggerSeverity | null | undefined): string {
  if (!severity) return SEVERITY_STYLES.info;
  return SEVERITY_STYLES[severity] || SEVERITY_STYLES.info;
}

/** Urgency level based on case age + activity freshness */
function getUrgency(c: CrmCase): 'red' | 'yellow' | 'normal' {
  if (c.status === 'resolved') return 'normal';
  const ageDays = daysSince(c.opened_at) ?? 0;
  const actCount = c.activity_count ?? 0;
  // Red: open 3+ days with zero activities — nobody has touched it
  if (ageDays >= 3 && actCount === 0) return 'red';
  // Yellow: has activities but nothing in the last 2 days
  if (actCount > 0) {
    const lastActDays = daysSince(c.last_activity_at);
    if (lastActDays !== null && lastActDays >= 2) return 'yellow';
  }
  return 'normal';
}

const URGENCY_BORDER: Record<string, string> = {
  red: 'border-l-[3px] border-l-rose-400 dark:border-l-rose-500',
  yellow: 'border-l-[3px] border-l-amber-400 dark:border-l-amber-500',
  normal: 'border-l-[3px] border-l-transparent',
};

// ─── Component ──────────────────────────────────────────────────────

export default function Cases() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { currencyLower } = useCurrency();
  const { data: opsStats } = useDailyOpsStats(currencyLower);
  const { data: triggerMasters } = useTriggerMasters();
  const [users, setUsers] = useState<User[]>([]);

  // Fetch users for assigned-to filter
  useEffect(() => {
    getUsers().then(setUsers).catch(() => {});
  }, []);

  // Read filters from URL
  const urlTriggerMasterId = searchParams.get('type') || '';
  const urlStatus = searchParams.get('status') || '';
  const urlSearch = searchParams.get('q') || '';
  const urlPage = parseInt(searchParams.get('page') || '1', 10) || 1;
  const urlSortBy = searchParams.get('sort') || '';
  const urlSortDir = searchParams.get('dir') === 'asc' ? 'asc' : 'desc';
  const urlFlagged = searchParams.get('flagged') === 'true';
  const urlAssignedTo = searchParams.get('assigned') || '';

  const triggerMasterIdFilter = urlTriggerMasterId ? parseInt(urlTriggerMasterId, 10) || undefined : undefined;
  const statusFilter = VALID_STATUSES.includes(urlStatus) ? urlStatus as CaseStatus : '';

  // Update URL helper — replaces current entry to avoid polluting history
  const updateURL = useCallback((updates: Record<string, string>) => {
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(updates)) {
        if (v) next.set(k, v);
        else next.delete(k);
      }
      // Reset page to 1 on filter changes unless page is explicitly set
      if (!('page' in updates)) next.delete('page');
      return next;
    }, { replace: true });
  }, [setSearchParams]);

  const fetchFn = useCallback(async (params: {
    page: number;
    pageSize: number;
    search: string;
    sortBy: string;
    sortDirection: 'asc' | 'desc';
    filters: CaseFilters;
  }) => {
    const result = await getCasesList({
      page: params.page,
      pageSize: params.pageSize,
      search: params.search || undefined,
      triggerMasterId: params.filters.triggerMasterId || undefined,
      status: params.filters.status || undefined,
      assignedTo: params.filters.assignedTo || undefined,
      sortBy: params.sortBy || undefined,
      sortDirection: params.sortDirection || undefined,
      sadPathOnly: params.filters.sadPathOnly || undefined,
      excludeFlagged: !params.filters.sadPathOnly ? true : undefined,
      currency: params.filters.currency || undefined,
    });
    return { data: result.data, stats: {}, pagination: result.pagination };
  }, []);

  const {
    data: cases,
    loading: casesLoading,
    pagination,
    page,
    pageSize,
    search,
    sortBy,
    sortDirection,
    setPage,
    setPageSize,
    setSearch,
    handleSort,
  } = usePaginatedList<CrmCase, CaseFilters>({
    fetchFn,
    filters: { triggerMasterId: triggerMasterIdFilter, status: statusFilter, assignedTo: urlAssignedTo, sadPathOnly: urlFlagged, currency: currencyLower },
    defaultSortBy: '',
    defaultSortDirection: 'desc',
    initialPage: urlPage,
    initialSearch: urlSearch,
    initialSortBy: urlSortBy || undefined,
    initialSortDirection: urlSortDir as 'asc' | 'desc',
  });

  // Sync state back to URL
  useEffect(() => {
    const params: Record<string, string> = {};
    if (triggerMasterIdFilter) params.type = String(triggerMasterIdFilter);
    if (statusFilter) params.status = statusFilter;
    if (urlFlagged) params.flagged = 'true';
    if (urlAssignedTo) params.assigned = urlAssignedTo;
    if (search) params.q = search;
    if (page > 1) params.page = String(page);
    if (sortBy) params.sort = sortBy;
    if (sortBy && sortDirection === 'asc') params.dir = 'asc';

    setSearchParams(params, { replace: true });
  }, [triggerMasterIdFilter, statusFilter, urlFlagged, urlAssignedTo, search, page, sortBy, sortDirection, setSearchParams]);

  const handleTriggerMasterChange = (id: number | undefined) => {
    updateURL({ type: id ? String(id) : '', page: '' });
  };

  const handleStatusChange = (val: string) => {
    updateURL({ status: val, page: '' });
  };

  const handleAssignedToChange = (val: string) => {
    updateURL({ assigned: val, page: '' });
  };

  const handleCaseClick = (e: React.MouseEvent, c: CrmCase) => {
    const url = `/customers/${c.contact_id}?tab=cases&case=${c.id}`;
    if (e.ctrlKey || e.metaKey || e.button === 1) {
      window.open(url, '_blank');
    } else {
      window.open(url, '_blank');
    }
  };

  const fmtDate = (d: string | null) => {
    if (!d) return '\u2014';
    return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  // ─── Sort Icon ──────────────────────────────────────────────────
  const SortIcon = ({ field }: { field: string }) => {
    if (sortBy !== field) {
      return (
        <svg className="w-3.5 h-3.5 text-neutral-300 dark:text-neutral-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4" />
        </svg>
      );
    }
    return sortDirection === 'asc' ? (
      <svg className="w-3.5 h-3.5 text-primary-600 dark:text-primary-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
      </svg>
    ) : (
      <svg className="w-3.5 h-3.5 text-primary-600 dark:text-primary-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
      </svg>
    );
  };

  const thClass = 'text-left px-4 py-3 font-medium text-neutral-500 dark:text-neutral-400 cursor-pointer select-none hover:bg-neutral-100 dark:hover:bg-neutral-700/50 transition-colors whitespace-nowrap';
  const thCenterClass = thClass.replace('text-left', 'text-center');
  const thPlain = thClass.replace('cursor-pointer ', '').replace('hover:bg-neutral-100 dark:hover:bg-neutral-700/50 ', '');

  return (
    <div className="p-6 space-y-6">
      {/* ─── Header ──────────────────────────────────────────────── */}
      <div>
        <h1 className="text-xl font-bold text-neutral-900 dark:text-neutral-100">Cases</h1>
        <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-0.5">
          All cases across customers — filter, sort, and search.
        </p>
      </div>

      {/* ─── Filters ─────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            placeholder="Search contacts..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10 pr-4 py-2 text-sm border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-400 w-64"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => handleStatusChange(e.target.value)}
          className="px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-400"
        >
          <option value="">All Statuses</option>
          <option value="open">Open</option>
          <option value="resolved">Resolved</option>
        </select>

        <select
          value={urlAssignedTo}
          onChange={(e) => handleAssignedToChange(e.target.value)}
          className="px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-400"
        >
          <option value="">All Assignees</option>
          <option value="unassigned">Unassigned</option>
          {users.map((u) => (
            <option key={u.id} value={String(u.id)}>{u.name}</option>
          ))}
        </select>

        <button
          onClick={() => updateURL({ flagged: urlFlagged ? '' : 'true', page: '' })}
          className={`inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors ${
            urlFlagged
              ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300 ring-1 ring-rose-300 dark:ring-rose-700'
              : 'text-neutral-600 dark:text-neutral-400 border border-neutral-300 dark:border-neutral-600 hover:bg-neutral-100 dark:hover:bg-neutral-700'
          }`}
        >
          <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20">
            <path d="M3 6a3 3 0 013-3h10a1 1 0 01.8 1.6L14.25 8l2.55 3.4A1 1 0 0116 13H6a1 1 0 00-1 1v3a1 1 0 11-2 0V6z" />
          </svg>
          Flagged
          {(opsStats?.flagged ?? 0) > 0 && (
            <span className={`inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1.5 text-xs font-bold rounded-full ${
              urlFlagged
                ? 'bg-rose-200 text-rose-800 dark:bg-rose-800 dark:text-rose-200'
                : 'bg-rose-100 text-rose-600 dark:bg-rose-900/50 dark:text-rose-400'
            }`}>
              {opsStats!.flagged}
            </span>
          )}
        </button>

        <div className="flex items-center gap-1 ml-auto">
          <button
            onClick={() => handleTriggerMasterChange(undefined)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
              !triggerMasterIdFilter
                ? 'bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900'
                : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-700'
            }`}
          >
            All
          </button>
          {triggerMasters.map((tm) => (
            <button
              key={tm.id}
              onClick={() => handleTriggerMasterChange(triggerMasterIdFilter === tm.id ? undefined : tm.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                triggerMasterIdFilter === tm.id
                  ? 'bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900'
                  : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-700'
              }`}
            >
              {tm.name}
            </button>
          ))}
        </div>
      </div>

      {/* ─── Cases Table ─────────────────────────────────────────── */}
      <div className="rounded-xl border border-neutral-200 dark:border-neutral-700 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-neutral-50 dark:bg-neutral-800/50 border-b border-neutral-200 dark:border-neutral-700">
                <th className={thClass} onClick={() => handleSort('contact_name')}>
                  <div className="flex items-center gap-1.5">Contact <SortIcon field="contact_name" /></div>
                </th>
                <th className={thClass} onClick={() => handleSort('trigger_master_name')}>
                  <div className="flex items-center gap-1.5">Type <SortIcon field="trigger_master_name" /></div>
                </th>
                <th className={thClass} onClick={() => handleSort('status')}>
                  <div className="flex items-center gap-1.5">Status <SortIcon field="status" /></div>
                </th>
                <th className={thClass} onClick={() => handleSort('subscription_amount')}>
                  <div className="flex items-center gap-1.5">Plan &middot; MRR <SortIcon field="subscription_amount" /></div>
                </th>
                <th className={thClass} onClick={() => handleSort('assigned_to_name')}>
                  <div className="flex items-center gap-1.5">Assigned <SortIcon field="assigned_to_name" /></div>
                </th>
                <th className={thClass} onClick={() => handleSort('opened_at')}>
                  <div className="flex items-center gap-1.5">Opened <SortIcon field="opened_at" /></div>
                </th>
                <th className={thClass} onClick={() => handleSort('follow_up_date')}>
                  <div className="flex items-center gap-1.5">Follow-up <SortIcon field="follow_up_date" /></div>
                </th>
                <th className={thCenterClass} onClick={() => handleSort('activity_count')}>
                  <div className="flex items-center justify-center gap-1.5">Acts <SortIcon field="activity_count" /></div>
                </th>
                <th className={thClass} onClick={() => handleSort('last_activity_at')}>
                  <div className="flex items-center gap-1.5">Last Act <SortIcon field="last_activity_at" /></div>
                </th>
                <th className={thPlain}>
                  <div className="flex items-center gap-1.5">Key Date</div>
                </th>
              </tr>
            </thead>
            <tbody>
              {casesLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="border-b border-neutral-100 dark:border-neutral-700/50">
                    {Array.from({ length: COL_COUNT }).map((__, j) => (
                      <td key={j} className="px-4 py-3">
                        <div className="h-4 bg-neutral-200 dark:bg-neutral-700 rounded animate-pulse w-20" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : cases.length === 0 ? (
                <tr>
                  <td colSpan={COL_COUNT} className="px-4 py-16 text-center">
                    <div className="text-neutral-400 dark:text-neutral-500">
                      <svg className="w-12 h-12 mx-auto mb-3 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      <p className="text-sm font-medium">No cases found</p>
                      <p className="text-xs mt-1">
                        {triggerMasterIdFilter || statusFilter || urlFlagged
                          ? 'Try adjusting your filters'
                          : 'No cases to display'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                cases.map((c, idx) => {
                  const prevCase = idx > 0 ? cases[idx - 1] : null;
                  const nextCase = idx < cases.length - 1 ? cases[idx + 1] : null;
                  const hasMultiple = c.contact_open_case_count > 1;
                  const isSameAsPrev = prevCase?.contact_id === c.contact_id;
                  const isSameAsNext = nextCase?.contact_id === c.contact_id;
                  const inGroup = hasMultiple && (isSameAsPrev || isSameAsNext);
                  const urgency = getUrgency(c);
                  const { plan, mrr } = formatPlanMRR(c);
                  const slug = c.trigger_master_slug || '';

                  // Key Date: trial end for trial triggers, last paid for payment triggers
                  let keyDateLabel = '';
                  let keyDateValue = '\u2014';
                  if (TRIAL_TRIGGERS.has(slug) && c.trial_end_date) {
                    keyDateLabel = 'Trial ends';
                    keyDateValue = fmtDate(c.trial_end_date);
                  } else if (PAYMENT_TRIGGERS.has(slug) && c.last_payment_date) {
                    keyDateLabel = 'Last paid';
                    keyDateValue = daysAgo(c.last_payment_date);
                  }

                  return (
                    <tr
                      key={c.id}
                      onClick={(e) => handleCaseClick(e, c)}
                      className={[
                        'cursor-pointer transition-colors',
                        c.status === 'resolved' ? 'opacity-60' : '',
                        // Left border = urgency
                        URGENCY_BORDER[urgency],
                        // Background tint = contact grouping
                        inGroup
                          ? 'bg-violet-50/50 dark:bg-violet-950/20 hover:bg-violet-100/60 dark:hover:bg-violet-900/25'
                          : 'hover:bg-neutral-50 dark:hover:bg-neutral-700/30',
                        // Row separators
                        isSameAsPrev
                          ? 'border-t border-t-violet-200/50 dark:border-t-violet-800/30'
                          : idx > 0
                            ? 'border-t border-neutral-100 dark:border-neutral-700/50'
                            : '',
                      ].filter(Boolean).join(' ')}
                    >
                      {/* Contact */}
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          {!!c.sad_path_flagged && (
                            <span className="flex-shrink-0" title={c.sad_path_reason || 'Sad path detected'}>
                              <svg className="w-3.5 h-3.5 text-rose-500" fill="currentColor" viewBox="0 0 20 20">
                                <path d="M3 6a3 3 0 013-3h10a1 1 0 01.8 1.6L14.25 8l2.55 3.4A1 1 0 0116 13H6a1 1 0 00-1 1v3a1 1 0 11-2 0V6z" />
                              </svg>
                            </span>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-medium text-neutral-900 dark:text-neutral-100 truncate max-w-[180px]">
                                {c.contact_name || 'Unknown'}
                              </span>
                              {hasMultiple && (
                                <span className="flex-shrink-0 inline-flex items-center justify-center min-w-[1.25rem] h-[1.125rem] px-1 text-[10px] font-bold leading-none rounded-full bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300">
                                  ×{c.contact_open_case_count}
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-neutral-400 dark:text-neutral-500 truncate max-w-[180px]">
                              {c.contact_email}
                            </div>
                          </div>
                        </div>
                      </td>
                      {/* Type */}
                      <td className="px-4 py-3">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${getSeverityStyle(c.trigger_master_severity)}`}>
                          {c.trigger_master_name || 'Unknown'}
                        </span>
                      </td>
                      {/* Status */}
                      <td className="px-4 py-3">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${STATUS_STYLES[c.status] || ''}`}>
                          {c.status}
                        </span>
                      </td>
                      {/* Plan · MRR (combined) */}
                      <td className="px-4 py-3">
                        {plan || mrr ? (
                          <div className="min-w-0">
                            <div className="text-neutral-700 dark:text-neutral-200 truncate max-w-[160px]">
                              {plan || '\u2014'}
                            </div>
                            {mrr && (
                              <div className="text-xs tabular-nums font-medium text-neutral-500 dark:text-neutral-400">
                                {mrr}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-neutral-400">{'\u2014'}</span>
                        )}
                      </td>
                      {/* Assigned */}
                      <td className="px-4 py-3 text-neutral-600 dark:text-neutral-300">
                        {c.assigned_to_name || <span className="text-neutral-400">{'\u2014'}</span>}
                      </td>
                      {/* Opened (as "Xd ago") */}
                      <td className="px-4 py-3 text-neutral-500 dark:text-neutral-400 tabular-nums">
                        {daysAgo(c.opened_at)}
                      </td>
                      {/* Follow-up */}
                      <td className="px-4 py-3 tabular-nums">
                        {(() => {
                          const fup = formatFollowUp(c.follow_up_date);
                          return <span className={fup.color}>{fup.text}</span>;
                        })()}
                      </td>
                      {/* Acts (activity count) */}
                      <td className="px-4 py-3 text-center tabular-nums">
                        {(c.activity_count ?? 0) > 0 ? (
                          <span className="text-neutral-700 dark:text-neutral-200 font-medium">{c.activity_count}</span>
                        ) : (
                          <span className="text-neutral-300 dark:text-neutral-600">0</span>
                        )}
                      </td>
                      {/* Last Act */}
                      <td className="px-4 py-3 text-neutral-500 dark:text-neutral-400 tabular-nums">
                        {c.activity_count > 0 ? daysAgo(c.last_activity_at) : (
                          <span className="text-neutral-300 dark:text-neutral-600">Never</span>
                        )}
                      </td>
                      {/* Key Date (contextual: trial end / last paid) */}
                      <td className="px-4 py-3">
                        {keyDateLabel ? (
                          <div className="min-w-0">
                            <div className="text-[10px] uppercase tracking-wider text-neutral-400 dark:text-neutral-500 leading-none mb-0.5">{keyDateLabel}</div>
                            <div className="text-neutral-600 dark:text-neutral-300 tabular-nums">{keyDateValue}</div>
                          </div>
                        ) : (
                          <span className="text-neutral-300 dark:text-neutral-600">{'\u2014'}</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ─── Pagination ──────────────────────────────────────────── */}
      <Pagination
        page={page}
        pageSize={pageSize}
        totalCount={pagination.total_count}
        totalPages={pagination.total_pages}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
      />
    </div>
  );
}
