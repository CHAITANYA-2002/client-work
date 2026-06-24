import { useState, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDailyOpsStats, useTriggerMasters } from '../hooks/useCrm';
import { useCurrency } from '../context/CurrencyContext';
import { getCasesList } from '../api/crm';
import { getUsers } from '../api/auth';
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

// Colors for dynamically generated stat cards based on index
const STAT_CARD_COLORS = [
  { color: 'text-rose-600 dark:text-rose-400', bgLight: 'bg-rose-50 border-rose-200', bgDark: 'dark:bg-rose-900/20 dark:border-rose-800' },
  { color: 'text-amber-600 dark:text-amber-400', bgLight: 'bg-amber-50 border-amber-200', bgDark: 'dark:bg-amber-900/20 dark:border-amber-800' },
  { color: 'text-orange-600 dark:text-orange-400', bgLight: 'bg-orange-50 border-orange-200', bgDark: 'dark:bg-orange-900/20 dark:border-orange-800' },
  { color: 'text-purple-600 dark:text-purple-400', bgLight: 'bg-purple-50 border-purple-200', bgDark: 'dark:bg-purple-900/20 dark:border-purple-800' },
  { color: 'text-red-600 dark:text-red-400', bgLight: 'bg-red-50 border-red-200', bgDark: 'dark:bg-red-900/20 dark:border-red-800' },
  { color: 'text-sky-600 dark:text-sky-400', bgLight: 'bg-sky-50 border-sky-200', bgDark: 'dark:bg-sky-900/20 dark:border-sky-800' },
  { color: 'text-teal-600 dark:text-teal-400', bgLight: 'bg-teal-50 border-teal-200', bgDark: 'dark:bg-teal-900/20 dark:border-teal-800' },
  { color: 'text-indigo-600 dark:text-indigo-400', bgLight: 'bg-indigo-50 border-indigo-200', bgDark: 'dark:bg-indigo-900/20 dark:border-indigo-800' },
];

interface CaseFilters {
  triggerMasterId?: number;
  status: CaseStatus | '';
  assignedTo: string;
  sadPathOnly: boolean;
  currency: string;
}

const COL_COUNT = 11;

// ─── Helpers ────────────────────────────────────────────────────────

function formatMRR(c: CrmCase): string {
  if (c.subscription_amount == null) return '\u2014';
  const interval = c.recurring_interval || 'month';
  const intervalCount = c.recurring_interval_count || 1;
  let multiplier = 1;
  if (interval === 'year') multiplier = 1 / (12 * intervalCount);
  else if (interval === 'month') multiplier = 1 / intervalCount;
  const monthly = Math.round(c.subscription_amount * multiplier);
  const currency = (c.subscription_currency || 'usd').toUpperCase();
  const symbol = currency === 'INR' ? '\u20B9' : '$';
  return `${symbol}${(monthly / 100).toFixed(0)}`;
}

function daysSince(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const diff = Date.now() - new Date(dateStr).getTime();
  return Math.floor(diff / 86400000);
}

function getSeverityStyle(severity: CaseTriggerSeverity | null | undefined): string {
  if (!severity) return SEVERITY_STYLES.info;
  return SEVERITY_STYLES[severity] || SEVERITY_STYLES.info;
}

// ─── Component ──────────────────────────────────────────────────────

export default function DailyOps() {
  const navigate = useNavigate();
  const { currencyLower } = useCurrency();
  const { data: stats, loading: statsLoading } = useDailyOpsStats(currencyLower);
  const { data: triggerMasters } = useTriggerMasters();
  const [users, setUsers] = useState<User[]>([]);

  // Fetch users for assigned-to filter
  useEffect(() => {
    getUsers().then(setUsers).catch(() => {});
  }, []);

  const [triggerMasterIdFilter, setTriggerMasterIdFilter] = useState<number | undefined>(undefined);
  const [statusFilter, setStatusFilter] = useState<CaseStatus | ''>('');
  const [assignedToFilter, setAssignedToFilter] = useState('');
  const [sadPathOnly, setSadPathOnly] = useState(false);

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
    filters: { triggerMasterId: triggerMasterIdFilter, status: statusFilter, assignedTo: assignedToFilter, sadPathOnly, currency: currencyLower },
    defaultSortBy: '',
    defaultSortDirection: 'desc',
  });

  const handleCaseClick = (c: CrmCase) => {
    navigate(`/customers/${c.contact_id}`, { state: { from: 'daily-ops' } });
  };

  const fmtDate = (d: string | null) => {
    if (!d) return '\u2014';
    return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  const relativeTime = (d: string | null) => {
    if (!d) return '\u2014';
    const diff = Date.now() - new Date(d).getTime();
    const days = Math.floor(diff / 86400000);
    if (days === 0) return 'Today';
    if (days === 1) return '1d ago';
    if (days < 30) return `${days}d ago`;
    return `${Math.floor(days / 30)}mo ago`;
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
  const thRightClass = thClass.replace('text-left', 'text-right');

  // Build trigger count cards from stats
  const triggerCounts = stats?.trigger_counts ?? [];

  return (
    <div className="p-6 space-y-6">
      {/* ─── Header ──────────────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-neutral-900 dark:text-neutral-100">Daily Ops</h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-0.5">
            {stats ? `${stats.total_open} open cases` : 'Loading...'}
          </p>
        </div>
      </div>

      {/* ─── Stat Cards ──────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
        {triggerCounts.map((tc, idx) => {
          const cardStyle = STAT_CARD_COLORS[idx % STAT_CARD_COLORS.length];
          const isActive = triggerMasterIdFilter === tc.trigger_master_id;
          return (
            <button
              key={tc.trigger_master_id}
              onClick={() => setTriggerMasterIdFilter(isActive ? undefined : tc.trigger_master_id)}
              className={`p-4 rounded-xl border text-left transition-all ${cardStyle.bgLight} ${cardStyle.bgDark} ${
                isActive ? 'ring-2 ring-offset-1 ring-neutral-900 dark:ring-neutral-100' : ''
              } hover:shadow-sm`}
            >
              <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">{tc.name}</p>
              <p className={`text-2xl font-bold mt-1 ${cardStyle.color}`}>
                {statsLoading ? '...' : tc.count}
              </p>
            </button>
          );
        })}
        <button
          onClick={() => {
            setSadPathOnly(prev => !prev);
            setTriggerMasterIdFilter(undefined);
          }}
          className={`p-4 rounded-xl border text-left transition-all bg-rose-50 border-rose-200 dark:bg-rose-900/20 dark:border-rose-800 ${
            sadPathOnly ? 'ring-2 ring-offset-1 ring-neutral-900 dark:ring-neutral-100' : ''
          } hover:shadow-sm`}
        >
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wider flex items-center gap-1">
            <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
              <path d="M3 6a3 3 0 013-3h10a1 1 0 01.8 1.6L14.25 8l2.55 3.4A1 1 0 0116 13H6a1 1 0 00-1 1v3a1 1 0 11-2 0V6z" />
            </svg>
            Flagged
          </p>
          <p className="text-2xl font-bold mt-1 text-rose-600 dark:text-rose-400">
            {statsLoading ? '...' : stats?.flagged ?? 0}
          </p>
        </button>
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
          onChange={(e) => setStatusFilter(e.target.value as CaseStatus | '')}
          className="px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-400"
        >
          <option value="">All Statuses</option>
          <option value="open">Open</option>
          <option value="resolved">Resolved</option>
        </select>

        <select
          value={assignedToFilter}
          onChange={(e) => setAssignedToFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-400"
        >
          <option value="">All Assignees</option>
          <option value="unassigned">Unassigned</option>
          {users.map((u) => (
            <option key={u.id} value={String(u.id)}>{u.name}</option>
          ))}
        </select>

        <div className="flex items-center gap-1 ml-auto">
          <button
            onClick={() => setTriggerMasterIdFilter(undefined)}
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
              onClick={() => setTriggerMasterIdFilter(triggerMasterIdFilter === tm.id ? undefined : tm.id)}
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
                <th className={thClass} onClick={() => handleSort('product_name')}>
                  <div className="flex items-center gap-1.5">Plan <SortIcon field="product_name" /></div>
                </th>
                <th className={thRightClass} onClick={() => handleSort('subscription_amount')}>
                  <div className="flex items-center justify-end gap-1.5">MRR <SortIcon field="subscription_amount" /></div>
                </th>
                <th className={thClass} onClick={() => handleSort('assigned_to_name')}>
                  <div className="flex items-center gap-1.5">Assigned <SortIcon field="assigned_to_name" /></div>
                </th>
                <th className={thClass} onClick={() => handleSort('trial_end_date')}>
                  <div className="flex items-center gap-1.5">Trial End <SortIcon field="trial_end_date" /></div>
                </th>
                <th className={thRightClass} onClick={() => handleSort('last_payment_date')}>
                  <div className="flex items-center justify-end gap-1.5">Last Paid <SortIcon field="last_payment_date" /></div>
                </th>
                <th className={thClass}>
                  <div className="flex items-center gap-1.5">1st Payment</div>
                </th>
                <th className={thClass} onClick={() => handleSort('last_activity_at')}>
                  <div className="flex items-center gap-1.5">Activity <SortIcon field="last_activity_at" /></div>
                </th>
                <th className={thClass} onClick={() => handleSort('opened_at')}>
                  <div className="flex items-center gap-1.5">Opened <SortIcon field="opened_at" /></div>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-700/50">
              {casesLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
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
                        {triggerMasterIdFilter || statusFilter || sadPathOnly
                          ? 'Try adjusting your filters'
                          : 'All clear -- no open cases right now'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                cases.map((c) => {
                  const paymentDays = daysSince(c.last_payment_date);
                  return (
                    <tr
                      key={c.id}
                      onClick={() => handleCaseClick(c)}
                      className={`cursor-pointer hover:bg-neutral-50 dark:hover:bg-neutral-700/30 transition-colors ${
                        c.status === 'resolved' ? 'opacity-60' : ''
                      }`}
                    >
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
                            <div className="font-medium text-neutral-900 dark:text-neutral-100 truncate max-w-[180px]">
                              {c.contact_name || 'Unknown'}
                            </div>
                            <div className="text-xs text-neutral-400 dark:text-neutral-500 truncate max-w-[180px]">
                              {c.contact_email}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${getSeverityStyle(c.trigger_master_severity)}`}>
                          {c.trigger_master_name || 'Unknown'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${STATUS_STYLES[c.status] || ''}`}>
                          {c.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-neutral-600 dark:text-neutral-300 truncate max-w-[140px]">
                        {c.product_name || <span className="text-neutral-400">{'\u2014'}</span>}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums font-medium text-neutral-700 dark:text-neutral-200">
                        {formatMRR(c)}
                      </td>
                      <td className="px-4 py-3 text-neutral-600 dark:text-neutral-300">
                        {c.assigned_to_name || <span className="text-neutral-400">{'\u2014'}</span>}
                      </td>
                      <td className="px-4 py-3 text-neutral-600 dark:text-neutral-300">
                        {c.trial_end_date ? fmtDate(c.trial_end_date) : <span className="text-neutral-400">{'\u2014'}</span>}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {paymentDays !== null ? (
                          <span className={paymentDays > 30 ? 'text-rose-600 dark:text-rose-400 font-medium' : 'text-neutral-600 dark:text-neutral-300'}>
                            {paymentDays}d ago
                          </span>
                        ) : (
                          <span className="text-neutral-400">{'\u2014'}</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {c.is_first_payment ? (
                          <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">Yes</span>
                        ) : (
                          <span className="text-neutral-400">{'\u2014'}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-neutral-500 dark:text-neutral-400">
                        {relativeTime(c.last_activity_at)}
                      </td>
                      <td className="px-4 py-3 text-neutral-500 dark:text-neutral-400 tabular-nums">
                        {fmtDate(c.opened_at)}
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
