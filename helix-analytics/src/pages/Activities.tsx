import { useCallback, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getActivitiesList } from '../api/crm';
import { usePaginatedList } from '../hooks/usePaginatedList';
import Pagination from '../components/Pagination';
import DateInput from '../components/ui/DateInput';
import type { CrmActivity, ActivityType } from '../types';

// ─── Constants ──────────────────────────────────────────────────────

const ACTIVITY_TYPE_LABELS: Record<ActivityType, string> = {
  call: 'Call',
  email: 'Email',
  meeting: 'Meeting',
  note: 'Note',
  chat: 'Chat',
  demo: 'Demo',
  whatsapp: 'WhatsApp',
  other: 'Other',
};

const ACTIVITY_TYPE_STYLES: Record<ActivityType, string> = {
  call: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
  email: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300',
  meeting: 'bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300',
  note: 'bg-neutral-100 text-neutral-600 dark:bg-neutral-700 dark:text-neutral-300',
  chat: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
  demo: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
  whatsapp: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300',
  other: 'bg-neutral-100 text-neutral-500 dark:bg-neutral-700 dark:text-neutral-400',
};

// Extended type to include joined contact fields from backend
interface ActivityWithContact extends CrmActivity {
  contact_name: string | null;
  contact_email: string | null;
}

interface ActivityFilters {
  activityType: ActivityType | '';
  dateFrom: string;
  dateTo: string;
}

const VALID_ACTIVITY_TYPES = ['call', 'email', 'meeting', 'note', 'chat', 'demo', 'whatsapp', 'other'];

const COL_COUNT = 6;

// ─── Component ──────────────────────────────────────────────────────

export default function Activities() {
  const [searchParams, setSearchParams] = useSearchParams();

  // Read filters from URL
  const urlType = searchParams.get('type') || '';
  const urlSearch = searchParams.get('q') || '';
  const urlDateFrom = searchParams.get('from') || '';
  const urlDateTo = searchParams.get('to') || '';
  const urlPage = parseInt(searchParams.get('page') || '1', 10) || 1;
  const urlSortBy = searchParams.get('sort') || 'occurred_at';
  const urlSortDir = searchParams.get('dir') === 'asc' ? 'asc' : 'desc';

  const activityTypeFilter = VALID_ACTIVITY_TYPES.includes(urlType) ? urlType as ActivityType : '';
  const dateFrom = urlDateFrom;
  const dateTo = urlDateTo;

  const fetchFn = useCallback(async (params: {
    page: number;
    pageSize: number;
    search: string;
    sortBy: string;
    sortDirection: 'asc' | 'desc';
    filters: ActivityFilters;
  }) => {
    const result = await getActivitiesList({
      page: params.page,
      pageSize: params.pageSize,
      search: params.search || undefined,
      sortBy: params.sortBy || undefined,
      sortDirection: params.sortDirection || undefined,
      activityType: params.filters.activityType || undefined,
      dateFrom: params.filters.dateFrom || undefined,
      dateTo: params.filters.dateTo || undefined,
    });
    return { data: result.data, stats: {}, pagination: result.pagination };
  }, []);

  const {
    data: activities,
    loading,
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
  } = usePaginatedList<ActivityWithContact, ActivityFilters>({
    fetchFn,
    filters: { activityType: activityTypeFilter, dateFrom, dateTo },
    defaultSortBy: 'occurred_at',
    defaultSortDirection: 'desc',
    initialPage: urlPage,
    initialSearch: urlSearch,
    initialSortBy: urlSortBy || undefined,
    initialSortDirection: urlSortDir as 'asc' | 'desc',
  });

  // Sync state back to URL
  useEffect(() => {
    const params: Record<string, string> = {};
    if (activityTypeFilter) params.type = activityTypeFilter;
    if (search) params.q = search;
    if (dateFrom) params.from = dateFrom;
    if (dateTo) params.to = dateTo;
    if (page > 1) params.page = String(page);
    if (sortBy && sortBy !== 'occurred_at') params.sort = sortBy;
    if (sortBy && sortDirection === 'asc') params.dir = 'asc';

    setSearchParams(params, { replace: true });
  }, [activityTypeFilter, search, dateFrom, dateTo, page, sortBy, sortDirection, setSearchParams]);

  const handleTypeChange = (val: string) => {
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      if (val) next.set('type', val);
      else next.delete('type');
      next.delete('page');
      return next;
    }, { replace: true });
  };

  const handleDateFromChange = (val: string) => {
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      if (val) next.set('from', val);
      else next.delete('from');
      next.delete('page');
      return next;
    }, { replace: true });
  };

  const handleDateToChange = (val: string) => {
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      if (val) next.set('to', val);
      else next.delete('to');
      next.delete('page');
      return next;
    }, { replace: true });
  };

  const handleClearDates = () => {
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      next.delete('from');
      next.delete('to');
      next.delete('page');
      return next;
    }, { replace: true });
  };

  const handleRowClick = (a: ActivityWithContact) => {
    window.open(`/customers/${a.contact_id}`, '_blank');
  };

  const fmtDateTime = (d: string | null) => {
    if (!d) return '—';
    return new Date(d).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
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

  return (
    <div className="p-6 space-y-6">
      {/* ─── Header ──────────────────────────────────────────────── */}
      <div>
        <h1 className="text-xl font-bold text-neutral-900 dark:text-neutral-100">Activities</h1>
        <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-0.5">
          All logged activities across customers.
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
            placeholder="Search contacts or subject..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10 pr-4 py-2 text-sm border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-400 w-72"
          />
        </div>

        <select
          value={activityTypeFilter}
          onChange={(e) => handleTypeChange(e.target.value)}
          className="px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-400 select-chevron"
        >
          <option value="">All Types</option>
          <option value="call">Call</option>
          <option value="email">Email</option>
          <option value="meeting">Meeting</option>
          <option value="note">Note</option>
          <option value="chat">Chat</option>
          <option value="demo">Demo</option>
          <option value="whatsapp">WhatsApp</option>
          <option value="other">Other</option>
        </select>

        <div className="flex items-center gap-2 ml-auto">
          <label className="text-xs text-neutral-500 dark:text-neutral-400">From</label>
          <DateInput
            value={dateFrom}
            onChange={(val) => handleDateFromChange(val)}
            placeholder="From..."
            className="w-[130px] px-2 py-1.5 text-sm border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-400 cursor-pointer"
            isClearable={false}
          />
          <label className="text-xs text-neutral-500 dark:text-neutral-400">To</label>
          <DateInput
            value={dateTo}
            onChange={(val) => handleDateToChange(val)}
            placeholder="To..."
            className="w-[130px] px-2 py-1.5 text-sm border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-400 cursor-pointer"
            isClearable={false}
          />
          {(dateFrom || dateTo) && (
            <button
              onClick={handleClearDates}
              className="px-2 py-1.5 text-xs text-neutral-500 dark:text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 transition-colors"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* ─── Activities Table ─────────────────────────────────────── */}
      <div className="rounded-xl border border-neutral-200 dark:border-neutral-700 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-neutral-50 dark:bg-neutral-800/50 border-b border-neutral-200 dark:border-neutral-700">
                <th className={thClass} onClick={() => handleSort('contact_name')}>
                  <div className="flex items-center gap-1.5">Contact <SortIcon field="contact_name" /></div>
                </th>
                <th className={thClass} onClick={() => handleSort('type')}>
                  <div className="flex items-center gap-1.5">Type <SortIcon field="type" /></div>
                </th>
                <th className={thClass} onClick={() => handleSort('subject')}>
                  <div className="flex items-center gap-1.5">Subject <SortIcon field="subject" /></div>
                </th>
                <th className={thClass}>
                  <div className="flex items-center gap-1.5">Description</div>
                </th>
                <th className={thClass} onClick={() => handleSort('created_by_name')}>
                  <div className="flex items-center gap-1.5">Created By <SortIcon field="created_by_name" /></div>
                </th>
                <th className={thClass} onClick={() => handleSort('occurred_at')}>
                  <div className="flex items-center gap-1.5">Date <SortIcon field="occurred_at" /></div>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-700/50">
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    {Array.from({ length: COL_COUNT }).map((__, j) => (
                      <td key={j} className="px-4 py-3">
                        <div className="h-4 bg-neutral-200 dark:bg-neutral-700 rounded animate-pulse w-24" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : activities.length === 0 ? (
                <tr>
                  <td colSpan={COL_COUNT} className="px-4 py-16 text-center">
                    <div className="text-neutral-400 dark:text-neutral-500">
                      <svg className="w-12 h-12 mx-auto mb-3 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                      </svg>
                      <p className="text-sm font-medium">No activities found</p>
                      <p className="text-xs mt-1">
                        {activityTypeFilter || dateFrom || dateTo
                          ? 'Try adjusting your filters'
                          : 'No activities logged yet'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                activities.map((a) => (
                  <tr
                    key={a.id}
                    onClick={() => handleRowClick(a)}
                    className="cursor-pointer hover:bg-neutral-50 dark:hover:bg-neutral-700/30 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="font-medium text-neutral-900 dark:text-neutral-100 truncate max-w-[180px]">
                        {a.contact_name || 'Unknown'}
                      </div>
                      <div className="text-xs text-neutral-400 dark:text-neutral-500 truncate max-w-[180px]">
                        {a.contact_email}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${ACTIVITY_TYPE_STYLES[a.type] || ACTIVITY_TYPE_STYLES.other}`}>
                        {ACTIVITY_TYPE_LABELS[a.type] || a.type}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-neutral-700 dark:text-neutral-200 truncate max-w-[200px]">
                      {a.subject || <span className="text-neutral-400">—</span>}
                    </td>
                    <td className="px-4 py-3 text-neutral-500 dark:text-neutral-400 truncate max-w-[250px]">
                      {a.description || <span className="text-neutral-400">—</span>}
                    </td>
                    <td className="px-4 py-3 text-neutral-600 dark:text-neutral-300">
                      {a.created_by_name || <span className="text-neutral-400">—</span>}
                    </td>
                    <td className="px-4 py-3 text-neutral-500 dark:text-neutral-400 whitespace-nowrap tabular-nums">
                      {fmtDateTime(a.occurred_at)}
                    </td>
                  </tr>
                ))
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
