import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getContactsList, triggerDetection } from '../api/crm';
import { useAuth } from '../context/AuthContext';
import { useCurrency } from '../context/CurrencyContext';
import { usePaginatedList } from '../hooks/usePaginatedList';
import Pagination from '../components/Pagination';
import ContactStatusBadge from '../components/crm/ContactStatusBadge';
import SourceBadge from '../components/crm/SourceBadge';
import EngagementScore from '../components/crm/EngagementScore';
import AddLeadModal from '../components/crm/AddLeadModal';
import { exportToCsv, stampedFilename } from '../utils/exportCsv';
import { useToast } from '../context/ToastContext';
import type { UnifiedContact, ContactStatus, ContactSource } from '../types';

// ── Column Configuration ─────────────────────────────────────────────

interface ColumnDef {
  key: string;
  label: string;
  sortKey?: string;
  align?: 'left' | 'right';
  defaultVisible: boolean;
  alwaysVisible?: boolean;
}

const ALL_COLUMNS: ColumnDef[] = [
  { key: 'contact', label: 'Contact', sortKey: 'name', defaultVisible: true, alwaysVisible: true },
  { key: 'contact_status', label: 'Status', sortKey: 'contact_status', defaultVisible: true },
  { key: 'source', label: 'Source', sortKey: 'source', defaultVisible: true },
  { key: 'engagement', label: 'Engagement', sortKey: 'engagement_score', defaultVisible: true },
  { key: 'products', label: 'Products', defaultVisible: true },
  { key: 'triggers', label: 'Triggers', defaultVisible: true },
  { key: 'created_at', label: 'Created', sortKey: 'created_at', defaultVisible: true },
  { key: 'phone', label: 'Phone', defaultVisible: false },
  { key: 'currency', label: 'Currency', defaultVisible: false },
  { key: 'subscription_status', label: 'Subscription', defaultVisible: false },
  { key: 'total_amount', label: 'MRR', align: 'right', defaultVisible: false },
  { key: 'open_tasks', label: 'Open Tasks', align: 'right', defaultVisible: false },
  { key: 'last_activity', label: 'Last Activity', defaultVisible: false },
  { key: 'stripe_id', label: 'Stripe ID', defaultVisible: false },
  { key: 'product_count', label: 'Product Count', align: 'right', defaultVisible: false },
];

const STORAGE_KEY = 'helix-customers-visible-columns';

// ── Filter types ─────────────────────────────────────────────────────

interface CrmFilters {
  contactStatus: string;
  hasTriggers: boolean;
}

type FilterTab = 'all' | 'customer' | 'lead' | 'at_risk';

// ── Component ────────────────────────────────────────────────────────

export default function Customers() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { formatAmount } = useCurrency();
  const { toast } = useToast();
  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [addLeadOpen, setAddLeadOpen] = useState(false);
  const [detectLoading, setDetectLoading] = useState(false);

  // ── Column visibility state (localStorage persistence) ──
  const [visibleColumns, setVisibleColumns] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const arr = JSON.parse(saved) as string[];
        if (Array.isArray(arr) && arr.length > 0) return new Set(arr);
      }
    } catch { /* ignore corrupt data */ }
    return new Set(ALL_COLUMNS.filter(c => c.defaultVisible).map(c => c.key));
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...visibleColumns]));
  }, [visibleColumns]);

  const toggleColumn = (key: string) => {
    setVisibleColumns(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const activeColumns = useMemo(
    () => ALL_COLUMNS.filter(c => c.alwaysVisible || visibleColumns.has(c.key)),
    [visibleColumns]
  );

  // ── Column toggle dropdown state ──
  const [columnsOpen, setColumnsOpen] = useState(false);
  const columnsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (columnsRef.current && !columnsRef.current.contains(e.target as Node)) {
        setColumnsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const hiddenCount = ALL_COLUMNS.filter(c => !c.alwaysVisible && !visibleColumns.has(c.key)).length;

  // ── Data fetching ──

  const filters = useMemo<CrmFilters>(
    () => ({
      contactStatus: filterTab === 'at_risk' ? 'all' : filterTab,
      hasTriggers: filterTab === 'at_risk',
    }),
    [filterTab]
  );

  const fetchFn = useCallback(
    async (params: {
      page: number;
      pageSize: number;
      search: string;
      sortBy: string;
      sortDirection: 'asc' | 'desc';
      filters: CrmFilters;
    }) => {
      return getContactsList({
        page: params.page,
        pageSize: params.pageSize,
        search: params.search,
        sortBy: params.sortBy,
        sortDirection: params.sortDirection,
        contactStatus: params.filters.contactStatus,
        hasSignals: params.filters.hasTriggers,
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
  } = usePaginatedList<UnifiedContact, CrmFilters>({
    fetchFn,
    filters,
    defaultSortBy: 'created_at',
    defaultSortDirection: 'desc',
  });

  // ── Helpers ──

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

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

  const FILTER_TABS: { key: FilterTab; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'customer', label: 'Customers' },
    { key: 'lead', label: 'Leads' },
    { key: 'at_risk', label: 'At-Risk' },
  ];

  const handleDetectTriggers = useCallback(async () => {
    setDetectLoading(true);
    try {
      await triggerDetection();
      refetch();
    } catch (err) {
      console.error('Trigger detection failed:', err);
    } finally {
      setDetectLoading(false);
    }
  }, [refetch]);

  // ── Cell renderer ──

  const renderCell = (col: ColumnDef, contact: UnifiedContact) => {
    switch (col.key) {
      case 'contact':
        return (
          <div>
            <div className="font-medium text-neutral-900 dark:text-neutral-100">
              {contact.name || 'No Name'}
            </div>
            <div className="text-sm text-neutral-500">{contact.email || 'No Email'}</div>
            {contact.company && (
              <div className="text-xs text-neutral-400 mt-0.5">{contact.company}</div>
            )}
          </div>
        );
      case 'contact_status':
        return (
          <div>
            <ContactStatusBadge status={contact.contact_status as ContactStatus} />
            {contact.subscription_status && (
              <div className="text-xs text-neutral-400 mt-1">{contact.subscription_status}</div>
            )}
          </div>
        );
      case 'source':
        return <SourceBadge source={contact.source as ContactSource} />;
      case 'engagement':
        return <EngagementScore score={contact.engagement_score} readonly size="sm" />;
      case 'products':
        return (
          <div>
            <div className="text-neutral-900 dark:text-neutral-100 text-sm">{contact.product_names || '-'}</div>
            {contact.product_count > 1 && (
              <div className="text-xs text-neutral-400 mt-0.5">{contact.product_count} products</div>
            )}
          </div>
        );
      case 'triggers':
        return contact.unresolved_triggers_count > 0 ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-rose-100 dark:bg-rose-900/30 text-rose-700 dark:text-rose-400">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
            {contact.unresolved_triggers_count}
          </span>
        ) : (
          <span className="text-xs text-neutral-400">-</span>
        );
      case 'created_at':
        return <span className="text-neutral-600 dark:text-neutral-400 text-sm">{formatDate(contact.created_at)}</span>;
      case 'phone':
        return contact.phone
          ? <span className="text-sm text-neutral-700 dark:text-neutral-300">{contact.phone}</span>
          : <span className="text-xs text-neutral-400">-</span>;
      case 'currency':
        return contact.currency
          ? <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-semibold bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 uppercase">{contact.currency}</span>
          : <span className="text-xs text-neutral-400">-</span>;
      case 'subscription_status':
        if (!contact.subscription_status) return <span className="text-xs text-neutral-400">-</span>;
        {
          const subStyles: Record<string, string> = {
            active: 'bg-emerald-100 text-emerald-700',
            trialing: 'bg-blue-100 text-blue-700',
            canceled: 'bg-neutral-200 text-neutral-600',
            past_due: 'bg-rose-100 text-rose-700',
            unpaid: 'bg-rose-100 text-rose-700',
            paused: 'bg-amber-100 text-amber-700',
          };
          return (
            <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${subStyles[contact.subscription_status] || 'bg-neutral-100 text-neutral-600'}`}>
              {contact.subscription_status}
            </span>
          );
        }
      case 'total_amount':
        return contact.total_amount
          ? <span className="font-semibold text-neutral-900 dark:text-neutral-100">{formatAmount(contact.total_amount)}</span>
          : <span className="text-xs text-neutral-400">-</span>;
      case 'open_tasks':
        return contact.open_tasks_count > 0 ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400">
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
            {contact.open_tasks_count}
          </span>
        ) : (
          <span className="text-xs text-neutral-400">0</span>
        );
      case 'last_activity':
        return contact.last_activity_at
          ? <span className="text-sm text-neutral-600 dark:text-neutral-400">{formatDate(contact.last_activity_at)}</span>
          : <span className="text-xs text-neutral-400">No activity</span>;
      case 'stripe_id':
        return contact.stripe_customer_id ? (
          <a
            href={`https://dashboard.stripe.com/customers/${contact.stripe_customer_id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm font-mono text-primary-600 dark:text-primary-400 hover:text-primary-800 dark:hover:text-primary-300 hover:underline"
            onClick={(e) => e.stopPropagation()}
          >
            {contact.stripe_customer_id.replace('cus_', '').slice(0, 10)}...
          </a>
        ) : (
          <span className="text-xs text-neutral-400">-</span>
        );
      case 'product_count':
        return <span className="text-sm text-neutral-700 dark:text-neutral-300">{contact.product_count || 0}</span>;
      default:
        return '-';
    }
  };

  // ── Loading / Error states ──

  if (loading && data.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-primary-400 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-neutral-600">Loading contacts...</p>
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

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900 dark:text-neutral-100">Contacts</h1>
          <p className="text-neutral-600 dark:text-neutral-400 mt-1">Manage customers, leads, and engagement</p>
        </div>
        <div className="flex items-center gap-3">
          {user?.role === 'super_admin' && (
            <button
              onClick={handleDetectTriggers}
              disabled={detectLoading}
              className="px-4 py-2 bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-lg text-sm font-medium hover:bg-neutral-200 dark:hover:bg-neutral-700 disabled:opacity-50 flex items-center gap-2"
            >
              {detectLoading ? (
                <>
                  <div className="w-4 h-4 border-2 border-neutral-400 border-t-transparent rounded-full animate-spin" />
                  Detecting...
                </>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  Detect Triggers
                </>
              )}
            </button>
          )}
          <button
            onClick={() => { exportToCsv(stampedFilename('customers'), data, [
              { key: 'name', label: 'Name' },
              { key: 'email', label: 'Email' },
              { key: 'company', label: 'Company' },
              { key: 'phone', label: 'Phone' },
              { key: 'contact_status', label: 'Status' },
              { key: 'source', label: 'Source' },
              { key: 'engagement_score', label: 'Engagement' },
              { key: 'product_names', label: 'Products' },
              { key: 'total_amount', label: 'MRR', format: (r) => (r.total_amount ? formatAmount(r.total_amount) : '') },
              { key: 'created_at', label: 'Created', format: (r) => (r.created_at ? new Date(r.created_at).toISOString().slice(0, 10) : '') },
            ]); toast(`Exported ${data.length} contacts to CSV`); }}
            disabled={data.length === 0}
            title="Export the current page to CSV"
            className="px-4 py-2 bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-lg text-sm font-medium hover:bg-neutral-200 dark:hover:bg-neutral-700 disabled:opacity-50 flex items-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            Export CSV
          </button>
          <button
            onClick={() => setAddLeadOpen(true)}
            className="px-4 py-2 bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 rounded-lg text-sm font-medium hover:bg-neutral-800 dark:hover:bg-neutral-200 flex items-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Add Lead
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-4 gap-4 mb-6">
        <div className="card-light p-4">
          <p className="text-xs text-neutral-500 uppercase tracking-wide">Total Contacts</p>
          <p className="text-2xl font-bold text-neutral-900 dark:text-neutral-100 mt-1">{(stats.total ?? 0).toLocaleString()}</p>
        </div>
        <div className="card-light p-4">
          <p className="text-xs text-neutral-500 uppercase tracking-wide">Customers</p>
          <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">{(stats.customers ?? 0).toLocaleString()}</p>
        </div>
        <div className="card-light p-4">
          <p className="text-xs text-neutral-500 uppercase tracking-wide">Leads</p>
          <p className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-1">{(stats.leads ?? 0).toLocaleString()}</p>
        </div>
        <div className="card-light p-4">
          <p className="text-xs text-neutral-500 uppercase tracking-wide">At-Risk</p>
          <p className="text-2xl font-bold text-rose-600 dark:text-rose-400 mt-1">{(stats.at_risk ?? 0).toLocaleString()}</p>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="card-light p-4 mb-6 relative z-10">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="relative">
            <svg className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              placeholder="Search by name, email, or company..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10 pr-4 py-2 border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 placeholder-neutral-400 dark:placeholder-neutral-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-400 w-80"
            />
          </div>
          <div className="flex items-center gap-2">
            {FILTER_TABS.map((tab) => (
              <button
                key={tab.key}
                onClick={() => setFilterTab(tab.key)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  filterTab === tab.key
                    ? 'bg-primary-400 text-white'
                    : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200 dark:hover:bg-neutral-700'
                }`}
              >
                {tab.label}
              </button>
            ))}

            <div className="w-px h-6 bg-neutral-200 dark:bg-neutral-700 mx-1" />

            {/* Column Visibility Toggle */}
            <div className="relative" ref={columnsRef}>
              <button
                onClick={() => setColumnsOpen(!columnsOpen)}
                className={`flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg transition-all ${
                  hiddenCount > 0
                    ? 'bg-primary-100 text-primary-800 border border-primary-200 dark:bg-primary-900/30 dark:text-primary-200 dark:border-primary-700'
                    : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200 border border-transparent dark:bg-neutral-800 dark:text-neutral-400 dark:hover:bg-neutral-700'
                }`}
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7" />
                </svg>
                Columns
                {hiddenCount > 0 && (
                  <span className="ml-0.5 text-xs bg-primary-200 text-primary-800 rounded-full px-1.5 py-0.5 leading-none">
                    {ALL_COLUMNS.length - hiddenCount}/{ALL_COLUMNS.length}
                  </span>
                )}
              </button>

              {columnsOpen && (
                <div className="absolute top-full mt-1 right-0 bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl shadow-lg z-50 min-w-[240px] p-3 max-h-[400px] overflow-y-auto">
                  <div className="text-xs font-semibold text-neutral-400 uppercase tracking-wider mb-2 px-2">
                    Toggle columns
                  </div>
                  <div className="space-y-0.5">
                    {ALL_COLUMNS.map((col) => (
                      <label
                        key={col.key}
                        className={`flex items-center gap-2.5 px-2 py-1.5 rounded-lg cursor-pointer ${
                          col.alwaysVisible ? 'opacity-50 cursor-not-allowed' : 'hover:bg-neutral-50 dark:hover:bg-neutral-700'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={col.alwaysVisible || visibleColumns.has(col.key)}
                          disabled={col.alwaysVisible}
                          onChange={() => !col.alwaysVisible && toggleColumn(col.key)}
                          className="w-4 h-4 rounded border-neutral-300 text-primary-500 focus:ring-primary-400"
                        />
                        <span className="text-sm text-neutral-700 dark:text-neutral-300">{col.label}</span>
                        {col.alwaysVisible && (
                          <span className="ml-auto text-[10px] text-neutral-400 uppercase">Always</span>
                        )}
                      </label>
                    ))}
                  </div>
                  <div className="border-t border-neutral-100 dark:border-neutral-700 mt-2 pt-2 flex gap-2">
                    <button
                      onClick={() => setVisibleColumns(new Set(ALL_COLUMNS.map(c => c.key)))}
                      className="text-xs text-primary-600 hover:text-primary-800 font-medium px-2 py-1"
                    >
                      Show all
                    </button>
                    <button
                      onClick={() => setVisibleColumns(new Set(ALL_COLUMNS.filter(c => c.defaultVisible).map(c => c.key)))}
                      className="text-xs text-neutral-500 hover:text-neutral-700 font-medium px-2 py-1"
                    >
                      Reset defaults
                    </button>
                  </div>
                </div>
              )}
            </div>

            {loading && (
              <div className="ml-2 w-5 h-5 border-2 border-primary-400 border-t-transparent rounded-full animate-spin"></div>
            )}
          </div>
        </div>
      </div>

      {/* Contacts Table */}
      <div className="card-light overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse border border-neutral-200 dark:border-neutral-700">
            <thead>
              <tr className="bg-neutral-50 dark:bg-neutral-800/50 border-b border-neutral-200 dark:border-neutral-700">
                {activeColumns.map((col) => (
                  <th
                    key={col.key}
                    className={`border border-neutral-200 dark:border-neutral-700 px-4 py-3 text-xs font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider whitespace-nowrap ${
                      col.align === 'right' ? 'text-right' : 'text-left'
                    } ${col.sortKey ? 'cursor-pointer hover:bg-neutral-100 dark:hover:bg-neutral-700/50' : ''}`}
                    onClick={col.sortKey ? () => handleSort(col.sortKey!) : undefined}
                  >
                    <div className={`flex items-center gap-2 ${col.align === 'right' ? 'justify-end' : ''}`}>
                      {col.label}
                      {col.sortKey && <SortIcon field={col.sortKey} />}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((contact) => (
                <tr
                  key={contact.contact_id}
                  className="even:bg-neutral-50/70 dark:even:bg-neutral-800/30 hover:bg-neutral-50 dark:hover:bg-neutral-700/30 transition-colors cursor-pointer"
                  onClick={() => navigate(`/customers/${contact.contact_id}`, { state: { from: 'customers' } })}
                >
                  {activeColumns.map((col) => (
                    <td
                      key={col.key}
                      className={`border border-neutral-200 dark:border-neutral-700/50 px-4 py-3 whitespace-nowrap ${
                        col.align === 'right' ? 'text-right' : ''
                      }`}
                    >
                      {renderCell(col, contact)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {data.length === 0 && !loading && (
          <div className="text-center py-12">
            <svg className="w-12 h-12 text-neutral-300 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
            <p className="text-neutral-500">
              {search || filterTab !== 'all' ? 'No contacts match your filters' : 'No contacts found'}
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

      <AddLeadModal
        open={addLeadOpen}
        onClose={() => setAddLeadOpen(false)}
        onCreated={refetch}
      />
    </div>
  );
}
