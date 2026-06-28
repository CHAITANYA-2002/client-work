import { useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useCurrency } from '../context/CurrencyContext';
import { useBillingInterval } from '../context/BillingIntervalContext';
import { getSubscriptionsList } from '../api/analytics';
import { usePaginatedList } from '../hooks/usePaginatedList';
import Pagination from '../components/Pagination';
import { exportToCsv, stampedFilename, type CsvColumn } from '../utils/exportCsv';
import { useToast } from '../context/ToastContext';

interface Subscription {
  id: string;
  customer_name: string | null;
  customer_email: string | null;
  customer_id: string;
  status: string;
  products: string | null;
  product_count: number;
  total_amount: number;
  currency: string | null;
  price_interval: string | null;
  current_period_start: string;
  current_period_end: string;
  trial_start: string | null;
  trial_end: string | null;
  cancel_at_period_end: boolean;
  created: string;
  canceled_at: string | null;
  ended_at: string | null;
  open_cases: number;
  case_id: number | null;
  case_trigger_type: string | null;
  contact_id: number | null;
  case_assigned_to_name: string | null;
  case_opened_at: string | null;
  case_follow_up_date: string | null;
  case_activity_count: number;
  case_last_activity_at: string | null;
  case_trigger_master_slug: string | null;
  case_trigger_master_name: string | null;
  case_trigger_master_severity: string | null;
}

interface SubFilters {
  currency: 'usd' | 'inr';
  billingInterval: string;
  status: string;
}

export default function Subscriptions() {
  const { formatAmount, currencyLower } = useCurrency();
  const { toast } = useToast();
  const { billingInterval } = useBillingInterval();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const toggleSel = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const subExportCols: CsvColumn<Subscription>[] = [
    { key: 'customer_name', label: 'Customer' },
    { key: 'customer_email', label: 'Email' },
    { key: 'products', label: 'Products' },
    { key: 'status', label: 'Status' },
    { key: 'total_amount', label: 'Amount', format: (r) => (r.total_amount ? formatAmount(r.total_amount) : '') },
    { key: 'price_interval', label: 'Interval' },
    { key: 'created', label: 'Started', format: (r) => (r.created ? new Date(r.created).toISOString().slice(0, 10) : '') },
    { key: 'current_period_end', label: 'Renews/Ends', format: (r) => (r.current_period_end ? new Date(r.current_period_end).toISOString().slice(0, 10) : '') },
    { key: 'case_assigned_to_name', label: 'Assigned' },
  ];
  const [searchParams, setSearchParams] = useSearchParams();
  const statusFilter = searchParams.get('status') || 'all';
  const setStatusFilter = useCallback((status: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (status === 'all') next.delete('status');
      else next.set('status', status);
      // Auto-set sort to canceled_at when switching to canceled tab
      if (status === 'canceled') {
        next.set('sort', 'canceled_at');
        next.set('dir', 'desc');
      } else if (prev.get('sort') === 'canceled_at') {
        // Reset to default sort when leaving canceled tab
        next.delete('sort');
        next.delete('dir');
      }
      return next;
    });
  }, [setSearchParams]);

  const filters = useMemo<SubFilters>(
    () => ({ currency: currencyLower, billingInterval, status: statusFilter }),
    [currencyLower, billingInterval, statusFilter]
  );

  const fetchFn = useCallback(
    async (params: {
      page: number;
      pageSize: number;
      search: string;
      sortBy: string;
      sortDirection: 'asc' | 'desc';
      filters: SubFilters;
    }) => {
      return getSubscriptionsList({
        page: params.page,
        pageSize: params.pageSize,
        search: params.search,
        sortBy: params.sortBy,
        sortDirection: params.sortDirection,
        currency: params.filters.currency,
        billingInterval: params.filters.billingInterval as 'all' | 'monthly' | 'half_yearly' | 'yearly',
        status: params.filters.status,
      });
    },
    []
  );

  const {
    data,
    loading,
    error,
    pagination,
    stats,
    page,
    pageSize,
    search,
    sortBy,
    sortDirection,
    setPage,
    setPageSize,
    setSearch,
    handleSort,
    refetch,
  } = usePaginatedList<Subscription, SubFilters>({
    fetchFn,
    filters,
    defaultSortBy: 'created',
    defaultSortDirection: 'desc',
    urlSort: true,
  });

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const daysUntil = (dateStr: string | null) => {
    if (!dateStr) return null;
    const diff = Math.ceil((new Date(dateStr).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    return diff;
  };

  const daysSince = (dateStr: string | null) => {
    if (!dateStr) return null;
    return Math.floor((Date.now() - new Date(dateStr).getTime()) / (1000 * 60 * 60 * 24));
  };

  const durationLabel = (startStr: string, endStr: string | null) => {
    if (!endStr) return '-';
    const start = new Date(startStr).getTime();
    const end = new Date(endStr).getTime();
    const days = Math.floor((end - start) / (1000 * 60 * 60 * 24));
    if (days < 30) return `${days}d`;
    const months = Math.floor(days / 30);
    return months < 12 ? `${months}mo` : `${Math.floor(months / 12)}y ${months % 12}mo`;
  };

  const getStatusBadge = (status: string, cancelAtPeriodEnd: boolean) => {
    if (cancelAtPeriodEnd && status === 'active') return 'bg-orange-100 text-orange-700';
    const styles: Record<string, string> = {
      active: 'bg-emerald-100 text-emerald-700',
      trialing: 'bg-primary-100 text-primary-700',
      past_due: 'bg-red-100 text-red-700',
      canceled: 'bg-neutral-100 text-neutral-700',
      incomplete: 'bg-yellow-100 text-yellow-700',
    };
    return styles[status] || 'bg-neutral-100 text-neutral-700';
  };

  const getStatusLabel = (status: string, cancelAtPeriodEnd: boolean) => {
    if (cancelAtPeriodEnd && status === 'active') return 'Canceling';
    return status;
  };

  const getIntervalLabel = (interval: string) => {
    const labels: Record<string, string> = { month: '/mo', year: '/yr', week: '/wk', day: '/day' };
    return labels[interval] || '';
  };

  // ─── Case column helpers ────────────────────────────────────
  const cDaysAgo = (dateStr: string | null): string => {
    if (!dateStr) return '\u2014';
    const days = Math.floor((Date.now() - new Date(dateStr).getTime()) / 86400000);
    if (days <= 0) return 'Today';
    if (days === 1) return '1d ago';
    if (days < 30) return `${days}d ago`;
    return `${Math.floor(days / 30)}mo ago`;
  };

  const cFollowUp = (dateStr: string | null): { text: string; color: string } => {
    if (!dateStr) return { text: '\u2014', color: 'text-neutral-300 dark:text-neutral-600' };
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const fup = new Date(dateStr); fup.setHours(0, 0, 0, 0);
    const diff = Math.round((fup.getTime() - today.getTime()) / 86400000);
    if (diff < 0) return { text: 'Overdue', color: 'text-rose-600 dark:text-rose-400 font-semibold' };
    if (diff === 0) return { text: 'Today', color: 'text-amber-600 dark:text-amber-400 font-medium' };
    if (diff === 1) return { text: 'Tomorrow', color: 'text-neutral-700 dark:text-neutral-200' };
    return { text: `In ${diff}d`, color: 'text-neutral-500 dark:text-neutral-400' };
  };

  const cKeyDate = (sub: Subscription): { label: string; value: string } | null => {
    if (sub.case_trigger_master_slug === 'trialing' && sub.trial_end) {
      const d = new Date(sub.trial_end);
      return { label: 'TRIAL ENDS', value: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) };
    }
    if (sub.case_trigger_master_slug === 'payment_overdue') {
      return { label: 'LAST PAID', value: cDaysAgo(sub.current_period_start) };
    }
    return null;
  };

  const thClass = 'border border-neutral-200 dark:border-neutral-700 text-left px-2.5 py-1.5 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider cursor-pointer hover:bg-neutral-50 dark:hover:bg-neutral-700/50 whitespace-nowrap';
  const thClassRight = thClass.replace('text-left', 'text-right');
  const tdClass = 'border border-neutral-150 dark:border-neutral-700/50 px-2.5 py-1 text-xs';

  const SortIcon = ({ field }: { field: string }) => {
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
  };

  if (loading && data.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-primary-400 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-neutral-600">Loading subscriptions...</p>
        </div>
      </div>
    );
  }

  if (error && data.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-600 mb-4">{error}</p>
          <button onClick={refetch} className="px-4 py-2 bg-primary-500 text-white rounded-lg">
            Retry
          </button>
        </div>
      </div>
    );
  }

  // ─── Column definitions per filter ───────────────────────────
  const renderTableHead = () => {
    const common = (
      <>
        <th className={`${thClass} w-8 text-center`}>
          <input type="checkbox" aria-label="Select all" checked={data.length > 0 && data.every((s) => selected.has(s.id))} onChange={(e) => setSelected(e.target.checked ? new Set(data.map((s) => s.id)) : new Set())} className="accent-primary-500 cursor-pointer align-middle" />
        </th>
        <th className={thClass} onClick={() => handleSort('customer_name')}>
          <div className="flex items-center gap-2">Customer <SortIcon field="customer_name" /></div>
        </th>
        <th className={thClass} onClick={() => handleSort('products')}>
          <div className="flex items-center gap-2">Products <SortIcon field="products" /></div>
        </th>
      </>
    );
    const caseHeaders = (
      <>
        <th className={thClass} onClick={() => handleSort('case_assigned_to_name')}>
          <div className="flex items-center gap-2">Assigned <SortIcon field="case_assigned_to_name" /></div>
        </th>
        <th className={thClass}>Case</th>
        <th className={thClass} onClick={() => handleSort('case_opened_at')}>
          <div className="flex items-center gap-2">Opened <SortIcon field="case_opened_at" /></div>
        </th>
        <th className={thClass} onClick={() => handleSort('case_follow_up_date')}>
          <div className="flex items-center gap-2">Follow-up <SortIcon field="case_follow_up_date" /></div>
        </th>
        <th className={thClassRight} onClick={() => handleSort('case_activity_count')}>
          <div className="flex items-center justify-end gap-2">Acts <SortIcon field="case_activity_count" /></div>
        </th>
        <th className={thClass} onClick={() => handleSort('case_last_activity_at')}>
          <div className="flex items-center gap-2">Last Act <SortIcon field="case_last_activity_at" /></div>
        </th>
        <th className={thClass}>Key Date</th>
      </>
    );

    if (statusFilter === 'trialing') {
      return (
        <tr className="bg-neutral-50 dark:bg-neutral-800/50 border-b border-neutral-200 dark:border-neutral-700">
          {common}
          <th className={thClassRight} onClick={() => handleSort('total_amount')}>
            <div className="flex items-center justify-end gap-2">Price <SortIcon field="total_amount" /></div>
          </th>
          <th className={thClass} onClick={() => handleSort('current_period_end')}>
            <div className="flex items-center gap-2">Trial Ends <SortIcon field="current_period_end" /></div>
          </th>
          <th className={thClass}>Days Left</th>
          <th className={thClass} onClick={() => handleSort('created')}>
            <div className="flex items-center gap-2">Started <SortIcon field="created" /></div>
          </th>
          <th className={thClass}>Trial Started</th>
          {caseHeaders}
        </tr>
      );
    }

    if (statusFilter === 'canceling') {
      return (
        <tr className="bg-neutral-50 dark:bg-neutral-800/50 border-b border-neutral-200 dark:border-neutral-700">
          {common}
          <th className={thClassRight} onClick={() => handleSort('total_amount')}>
            <div className="flex items-center justify-end gap-2">MRR Lost <SortIcon field="total_amount" /></div>
          </th>
          <th className={thClass} onClick={() => handleSort('current_period_end')}>
            <div className="flex items-center gap-2">Cancels On <SortIcon field="current_period_end" /></div>
          </th>
          <th className={thClass}>Days Left</th>
          <th className={thClass} onClick={() => handleSort('created')}>
            <div className="flex items-center gap-2">Active Since <SortIcon field="created" /></div>
          </th>
          {caseHeaders}
        </tr>
      );
    }

    if (statusFilter === 'canceled') {
      return (
        <tr className="bg-neutral-50 dark:bg-neutral-800/50 border-b border-neutral-200 dark:border-neutral-700">
          {common}
          <th className={thClassRight} onClick={() => handleSort('total_amount')}>
            <div className="flex items-center justify-end gap-2">Was Paying <SortIcon field="total_amount" /></div>
          </th>
          <th className={thClass} onClick={() => handleSort('canceled_at')}>
            <div className="flex items-center gap-2">Canceled <SortIcon field="canceled_at" /></div>
          </th>
          <th className={thClass}>Was Active</th>
          {caseHeaders}
        </tr>
      );
    }

    // All / Active (default)
    return (
      <tr className="bg-neutral-50 dark:bg-neutral-800/50 border-b border-neutral-200 dark:border-neutral-700">
        {common}
        <th className={thClass} onClick={() => handleSort('status')}>
          <div className="flex items-center gap-2">Status <SortIcon field="status" /></div>
        </th>
        <th className={thClassRight} onClick={() => handleSort('total_amount')}>
          <div className="flex items-center justify-end gap-2">Price <SortIcon field="total_amount" /></div>
        </th>
        <th className={thClass} onClick={() => handleSort('created')}>
          <div className="flex items-center gap-2">Started <SortIcon field="created" /></div>
        </th>
        <th className={thClass} onClick={() => handleSort('current_period_end')}>
          <div className="flex items-center gap-2">Renews <SortIcon field="current_period_end" /></div>
        </th>
        {caseHeaders}
      </tr>
    );
  };

  const renderTableRow = (sub: Subscription) => {
    const customerCell = (
      <>
      <td className={`${tdClass} text-center`} onClick={(e) => e.stopPropagation()}>
        <input type="checkbox" aria-label="Select row" checked={selected.has(sub.id)} onChange={() => toggleSel(sub.id)} className="accent-primary-500 cursor-pointer align-middle" />
      </td>
      <td className={tdClass}>
        <div className="font-medium text-neutral-900 dark:text-neutral-100 leading-tight">{sub.customer_name || 'No Name'}</div>
        <div className="text-[11px] text-neutral-400 leading-tight">{sub.customer_email || 'No Email'}</div>
      </td>
      </>
    );
    const productsCell = (
      <td className={tdClass}>
        <div className="text-neutral-900 dark:text-neutral-100 leading-tight max-w-[160px] truncate" title={sub.products || '-'}>{sub.products || '-'}</div>
        {sub.product_count > 1 && (
          <div className="text-[10px] text-neutral-400">{sub.product_count} products</div>
        )}
      </td>
    );
    const priceCell = (
      <td className={`${tdClass} text-right`}>
        <span className="font-semibold text-neutral-900 dark:text-neutral-100">
          {sub.total_amount ? formatAmount(sub.total_amount) : '-'}
        </span>
        {sub.total_amount > 0 && sub.price_interval && (
          <span className="text-[10px] text-neutral-400 block">{getIntervalLabel(sub.price_interval)}</span>
        )}
      </td>
    );
    const followUp = cFollowUp(sub.case_follow_up_date);
    const keyDate = cKeyDate(sub);
    const SEVERITY_STYLES: Record<string, string> = {
      info: 'bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300',
      warning: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
      critical: 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300',
    };
    const caseTagCell = sub.open_cases > 0 && sub.case_trigger_master_name ? (
      <td className={tdClass}>
        <a
          href={sub.contact_id && sub.case_id ? `/customers/${sub.contact_id}?tab=cases&case=${sub.case_id}` : '#'}
          className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap hover:opacity-80 transition-opacity ${SEVERITY_STYLES[sub.case_trigger_master_severity || 'info'] || SEVERITY_STYLES.info}`}
        >
          {sub.case_trigger_master_name}
        </a>
      </td>
    ) : (
      <td className={`${tdClass} text-neutral-300 dark:text-neutral-600`}>&mdash;</td>
    );
    const caseCells = (
      <>
        <td className={`${tdClass} text-neutral-700 dark:text-neutral-300`}>
          {sub.case_assigned_to_name || <span className="text-neutral-300 dark:text-neutral-600">&mdash;</span>}
        </td>
        {caseTagCell}
        <td className={`${tdClass} text-neutral-600 dark:text-neutral-400`}>
          {sub.open_cases > 0 ? cDaysAgo(sub.case_opened_at) : <span className="text-neutral-300 dark:text-neutral-600">&mdash;</span>}
        </td>
        <td className={tdClass}>
          {sub.open_cases > 0 ? <span className={followUp.color}>{followUp.text}</span> : <span className="text-neutral-300 dark:text-neutral-600">&mdash;</span>}
        </td>
        <td className={`${tdClass} text-right font-medium text-neutral-700 dark:text-neutral-300`}>
          {sub.open_cases > 0 ? (sub.case_activity_count || <span className="text-neutral-300 dark:text-neutral-600">0</span>) : <span className="text-neutral-300 dark:text-neutral-600">&mdash;</span>}
        </td>
        <td className={`${tdClass} text-neutral-600 dark:text-neutral-400`}>
          {sub.open_cases > 0
            ? (sub.case_last_activity_at ? cDaysAgo(sub.case_last_activity_at) : <span className="text-neutral-300 dark:text-neutral-600">Never</span>)
            : <span className="text-neutral-300 dark:text-neutral-600">&mdash;</span>}
        </td>
        <td className={tdClass}>
          {keyDate && sub.open_cases > 0 ? (
            <div>
              <p className="text-[10px] font-semibold text-neutral-400 dark:text-neutral-500 uppercase tracking-wider leading-none mb-0.5">{keyDate.label}</p>
              <p className="text-neutral-700 dark:text-neutral-300">{keyDate.value}</p>
            </div>
          ) : (
            <span className="text-neutral-300 dark:text-neutral-600">&mdash;</span>
          )}
        </td>
      </>
    );

    if (statusFilter === 'trialing') {
      const days = daysUntil(sub.trial_end || sub.current_period_end);
      return (
        <tr key={sub.id} className="even:bg-neutral-50 dark:even:bg-neutral-800/50 hover:bg-amber-50/50 dark:hover:bg-neutral-700/40 transition-colors">
          {customerCell}
          {productsCell}
          {priceCell}
          <td className={`${tdClass} text-neutral-600 dark:text-neutral-400`}>{formatDate(sub.trial_end || sub.current_period_end)}</td>
          <td className={tdClass}>
            {days !== null && (
              <span className={`inline-flex px-2 py-0.5 rounded text-xs font-semibold ${
                days <= 3 ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400' :
                days <= 7 ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400' :
                'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
              }`}>
                {days}d
              </span>
            )}
          </td>
          <td className={`${tdClass} text-neutral-600 dark:text-neutral-400`}>{formatDate(sub.created)}</td>
          <td className={`${tdClass} text-neutral-600 dark:text-neutral-400`}>{sub.trial_start ? cDaysAgo(sub.trial_start) : <span className="text-neutral-300 dark:text-neutral-600">&mdash;</span>}</td>
          {caseCells}
        </tr>
      );
    }

    if (statusFilter === 'canceling') {
      const days = daysUntil(sub.current_period_end);
      return (
        <tr key={sub.id} className="even:bg-neutral-50 dark:even:bg-neutral-800/50 hover:bg-amber-50/50 dark:hover:bg-neutral-700/40 transition-colors">
          {customerCell}
          {productsCell}
          {priceCell}
          <td className={`${tdClass} text-orange-600 dark:text-orange-400 font-medium`}>{formatDate(sub.current_period_end)}</td>
          <td className={tdClass}>
            {days !== null && (
              <span className={`inline-flex px-2 py-0.5 rounded text-xs font-semibold ${
                days <= 3 ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400' :
                days <= 7 ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400' :
                'bg-neutral-100 text-neutral-700 dark:bg-neutral-700 dark:text-neutral-300'
              }`}>
                {days}d
              </span>
            )}
          </td>
          <td className={`${tdClass} text-neutral-600 dark:text-neutral-400`}>{formatDate(sub.created)}</td>
          {caseCells}
        </tr>
      );
    }

    if (statusFilter === 'canceled') {
      const ago = daysSince(sub.canceled_at);
      return (
        <tr key={sub.id} className="even:bg-neutral-50 dark:even:bg-neutral-800/50 hover:bg-amber-50/50 dark:hover:bg-neutral-700/40 transition-colors">
          {customerCell}
          {productsCell}
          {priceCell}
          <td className={tdClass}>
            <div className="text-neutral-600 dark:text-neutral-400">{formatDate(sub.canceled_at)}</div>
            {ago !== null && (
              <div className="text-xs text-neutral-400">{ago}d ago</div>
            )}
          </td>
          <td className={`${tdClass} text-neutral-500`}>
            {durationLabel(sub.created, sub.canceled_at || sub.ended_at)}
          </td>
          {caseCells}
        </tr>
      );
    }

    // All / Active (default)
    return (
      <tr key={sub.id} className="even:bg-neutral-50 dark:even:bg-neutral-800/50 hover:bg-amber-50/50 dark:hover:bg-neutral-700/40 transition-colors">
        {customerCell}
        {productsCell}
        <td className={tdClass}>
          <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap ${getStatusBadge(sub.status, Boolean(sub.cancel_at_period_end))}`}>
            {getStatusLabel(sub.status, Boolean(sub.cancel_at_period_end))}
          </span>
          {sub.trial_end && sub.status === 'trialing' && (
            <div className="text-[10px] text-neutral-500 whitespace-nowrap">Ends {formatDate(sub.trial_end)}</div>
          )}
          {Boolean(sub.cancel_at_period_end) && (
            <div className="text-[10px] text-orange-600 whitespace-nowrap">Cancels {formatDate(sub.current_period_end)}</div>
          )}
        </td>
        {priceCell}
        <td className={`${tdClass} text-neutral-600 dark:text-neutral-400`}>{formatDate(sub.created)}</td>
        <td className={`${tdClass} text-neutral-600 dark:text-neutral-400`}>{formatDate(sub.current_period_end)}</td>
        {caseCells}
      </tr>
    );
  };

  return (
    <div className="p-4">
      {/* Row 1: Title + inline stats */}
      <div className="flex items-center gap-4 mb-2 flex-wrap">
        <h1 className="text-lg font-bold text-neutral-900 dark:text-neutral-100">Subscriptions</h1>
        <div className="flex items-center gap-1 text-xs">
          <button onClick={() => setStatusFilter('all')} className="px-1.5 py-0.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors">
            <span className="text-neutral-500">Total</span>{' '}
            <span className="font-bold text-neutral-900 dark:text-neutral-100">{(stats.total ?? 0).toLocaleString()}</span>
          </button>
          <span className="text-neutral-300 dark:text-neutral-600">·</span>
          <button onClick={() => setStatusFilter('active')} className="px-1.5 py-0.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors">
            <span className="text-neutral-500">Active</span>{' '}
            <span className="font-bold text-emerald-600 dark:text-emerald-400">{(stats.active ?? 0).toLocaleString()}</span>
          </button>
          <span className="text-neutral-300 dark:text-neutral-600">·</span>
          <button onClick={() => setStatusFilter('trialing')} className="px-1.5 py-0.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors">
            <span className="text-neutral-500">Trialing</span>{' '}
            <span className="font-bold text-primary-600 dark:text-primary-400">{(stats.trialing ?? 0).toLocaleString()}</span>
          </button>
          <span className="text-neutral-300 dark:text-neutral-600">·</span>
          <button onClick={() => setStatusFilter('canceling')} className="px-1.5 py-0.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors">
            <span className="text-neutral-500">Canceling</span>{' '}
            <span className="font-bold text-orange-600 dark:text-orange-400">{(stats.canceling ?? 0).toLocaleString()}</span>
          </button>
          <span className="text-neutral-300 dark:text-neutral-600">·</span>
          <button onClick={() => setStatusFilter('canceled')} className="px-1.5 py-0.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors">
            <span className="text-neutral-500">Canceled</span>{' '}
            <span className="font-bold text-rose-600 dark:text-rose-400">{(stats.canceled ?? 0).toLocaleString()}</span>
          </button>
        </div>
      </div>

      {/* Row 2: Search + filter pills */}
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="relative">
          <svg className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            placeholder="Search by customer or product..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 pr-4 py-1.5 border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 placeholder-neutral-400 dark:placeholder-neutral-500 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-400 w-72"
          />
        </div>
        <div className="flex items-center gap-1.5">
          {['all', 'active', 'trialing', 'canceling', 'canceled'].map((status) => (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                statusFilter === status
                  ? 'bg-primary-400 text-white'
                  : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200 dark:hover:bg-neutral-700'
              }`}
            >
              {status === 'all' ? 'All' : status.charAt(0).toUpperCase() + status.slice(1)}
            </button>
          ))}
          {loading && (
            <div className="ml-1 w-4 h-4 border-2 border-primary-400 border-t-transparent rounded-full animate-spin"></div>
          )}
          <button
            onClick={() => { exportToCsv(stampedFilename('subscriptions'), data, subExportCols); toast(`Exported ${data.length} subscriptions to CSV`); }}
            disabled={data.length === 0}
            title="Export the current page to CSV"
            className="ml-1 px-3 py-1 rounded-lg text-xs font-medium bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700 disabled:opacity-50 inline-flex items-center gap-1.5"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            Export
          </button>
        </div>
      </div>

      {selected.size > 0 && (
        <div className="flex items-center gap-3 mb-2 px-3 py-2 rounded-lg bg-primary-50 dark:bg-primary-900/20 border border-primary-200 dark:border-primary-800">
          <span className="text-sm font-semibold text-primary-700 dark:text-primary-300">{selected.size} selected</span>
          <button type="button" onClick={() => { const rows = data.filter((s) => selected.has(s.id)); exportToCsv(stampedFilename('subscriptions-selected'), rows, subExportCols); toast(`Exported ${rows.length} selected subscriptions`); }} className="inline-flex items-center gap-1 text-xs font-medium text-primary-700 dark:text-primary-300 hover:underline">
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
            Export selected
          </button>
          <button type="button" onClick={() => setSelected(new Set())} className="ml-auto text-xs text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300">Clear</button>
        </div>
      )}
      {/* Subscriptions Table */}
      <div className="card-light overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse border border-neutral-200 dark:border-neutral-700">
            <thead>
              {renderTableHead()}
            </thead>
            <tbody>
              {data.map((sub) => renderTableRow(sub))}
            </tbody>
          </table>
        </div>

        {data.length === 0 && !loading && (
          <div className="text-center py-12">
            <svg className="w-12 h-12 text-neutral-300 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
            <p className="text-neutral-500">
              {search || statusFilter !== 'all' ? 'No subscriptions match your filters' : 'No subscriptions found'}
            </p>
          </div>
        )}
      </div>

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
