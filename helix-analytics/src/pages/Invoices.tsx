import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { useCurrency } from '../context/CurrencyContext';
import { useBillingInterval } from '../context/BillingIntervalContext';
import { useAuth } from '../context/AuthContext';
import { getInvoicesPaginated } from '../api/analytics';
import { FilterChip } from '../components/filters/FilterChip';
import { usePaginatedList } from '../hooks/usePaginatedList';
import { useInvoiceUrlFilters } from '../hooks/useInvoiceUrlFilters';
import Pagination from '../components/Pagination';
import type { Invoice, InvoiceFilters, InvoiceStatus, InvoiceFrequency, CollectionMethod, BillingReason } from '../types';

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
  { key: 'id', label: 'Invoice', defaultVisible: true, alwaysVisible: true },
  { key: 'customer', label: 'Customer', sortKey: 'customer_name', defaultVisible: true, alwaysVisible: true },
  { key: 'status', label: 'Status', sortKey: 'status', defaultVisible: true },
  { key: 'amount_due', label: 'Amount Due', sortKey: 'amount_due', align: 'right', defaultVisible: true },
  { key: 'amount_paid', label: 'Amount Paid', sortKey: 'amount_paid', align: 'right', defaultVisible: true },
  { key: 'amount_remaining', label: 'Amount Remaining', align: 'right', defaultVisible: false },
  { key: 'subtotal', label: 'Subtotal', sortKey: 'subtotal', align: 'right', defaultVisible: false },
  { key: 'total', label: 'Total', sortKey: 'total', align: 'right', defaultVisible: false },
  { key: 'tax', label: 'Tax', sortKey: 'tax', align: 'right', defaultVisible: false },
  { key: 'tax_info', label: 'Tax Info', defaultVisible: false },
  { key: 'billing_reason', label: 'Billing Reason', sortKey: 'billing_reason', defaultVisible: false },
  { key: 'collection_method', label: 'Collection Method', sortKey: 'collection_method', defaultVisible: false },
  { key: 'subscription_status', label: 'Sub Status', defaultVisible: false },
  { key: 'subscription_plan', label: 'Plan / Interval', defaultVisible: false },
  { key: 'subscription_next_billing', label: 'Next Billing', defaultVisible: false },
  { key: 'subscription_cancel_info', label: 'Cancel Info', defaultVisible: false },
  { key: 'subscription_trial_info', label: 'Trial Info', defaultVisible: false },
  { key: 'created', label: 'Created', sortKey: 'created', defaultVisible: true },
  { key: 'period_start', label: 'Period Start', sortKey: 'period_start', defaultVisible: false },
  { key: 'period_end', label: 'Period End', sortKey: 'period_end', defaultVisible: false },
  { key: 'due_date', label: 'Due Date', sortKey: 'due_date', defaultVisible: true },
  { key: 'paid_at', label: 'Paid At', sortKey: 'paid_at', defaultVisible: true },
  { key: 'invoice_link', label: 'Link', defaultVisible: true },
];

const STORAGE_KEY = 'helix-invoices-visible-columns';

const BILLING_REASON_LABELS: Record<string, string> = {
  subscription_cycle: 'Renewal',
  subscription_create: 'New Subscription',
  subscription_update: 'Update / Proration',
  manual: 'Manual',
};

const COLLECTION_METHOD_LABELS: Record<string, string> = {
  charge_automatically: 'Auto-charge',
  send_invoice: 'Send Invoice',
};

// ── Filter types ─────────────────────────────────────────────────────

const defaultFilters: InvoiceFilters = {
  status: [],
  createdFrom: null,
  createdTo: null,
  dueDateFrom: null,
  dueDateTo: null,
  frequency: null,
  collectionMethod: null,
  amountDueMin: null,
  amountDueMax: null,
  paidFrom: null,
  paidTo: null,
  billingReason: [],
  customerId: null,
  customerLabel: null,
  hasTaxInfo: null,
  nextInvoiceFrom: null,
  nextInvoiceTo: null,
};

const ALL_BILLING_REASONS: { value: BillingReason; label: string }[] = [
  { value: 'subscription_cycle', label: 'Renewal' },
  { value: 'subscription_create', label: 'New Subscription' },
  { value: 'subscription_update', label: 'Update / Proration' },
  { value: 'manual', label: 'Manual' },
];

const ALL_STATUSES: InvoiceStatus[] = ['paid', 'open', 'draft', 'uncollectible', 'void'];

interface InvPaginationFilters {
  currency: 'usd' | 'inr';
  billingInterval: string;
  invoiceFilters: InvoiceFilters;
}

// ── Component ────────────────────────────────────────────────────────

export default function Invoices() {
  const { formatAmount, currencyLower } = useCurrency();
  const { billingInterval } = useBillingInterval();
  const { user } = useAuth();
  const canExport = user?.role !== 'sales_lite';
  const {
    invoiceFilters,
    setInvoiceFilters,
    initialState,
    syncPaginationToUrl,
  } = useInvoiceUrlFilters('created');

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

  // ── CSV Export state ──
  const [exporting, setExporting] = useState(false);

  // ── Column toggle dropdown state ──
  const [columnsOpen, setColumnsOpen] = useState(false);
  const columnsRef = useRef<HTMLDivElement>(null);

  // ── Copy invoice link state ──
  const [copiedInvoiceId, setCopiedInvoiceId] = useState<string | null>(null);
  const handleCopyInvoiceUrl = useCallback((invoiceId: string, url: string) => {
    navigator.clipboard.writeText(url).then(() => {
      setCopiedInvoiceId(invoiceId);
      setTimeout(() => setCopiedInvoiceId(null), 2000);
    });
  }, []);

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

  // ── Invoice filters ──
  const hasActiveFilters = invoiceFilters.status.length > 0
    || invoiceFilters.createdFrom !== null || invoiceFilters.createdTo !== null
    || invoiceFilters.dueDateFrom !== null || invoiceFilters.dueDateTo !== null
    || invoiceFilters.frequency !== null
    || invoiceFilters.collectionMethod !== null
    || invoiceFilters.amountDueMin !== null || invoiceFilters.amountDueMax !== null
    || invoiceFilters.paidFrom !== null || invoiceFilters.paidTo !== null
    || invoiceFilters.billingReason.length > 0
    || invoiceFilters.customerId !== null
    || invoiceFilters.hasTaxInfo !== null
    || invoiceFilters.nextInvoiceFrom !== null || invoiceFilters.nextInvoiceTo !== null;

  const clearAllFilters = () => setInvoiceFilters({ ...defaultFilters });

  const toggleStatus = (s: InvoiceStatus) => {
    setInvoiceFilters(prev => ({
      ...prev,
      status: prev.status.includes(s)
        ? prev.status.filter(x => x !== s)
        : [...prev.status, s],
    }));
  };

  const formatDateRange = (from: Date | null, to: Date | null): string => {
    const fmt = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    if (from && to) return `${fmt(from)} - ${fmt(to)}`;
    if (from) return `From ${fmt(from)}`;
    if (to) return `Until ${fmt(to)}`;
    return '';
  };

  const toDateStr = (d: Date | null): string | null => {
    if (!d) return null;
    return d.toISOString().split('T')[0];
  };

  const filters = useMemo<InvPaginationFilters>(
    () => ({ currency: currencyLower, billingInterval, invoiceFilters }),
    [currencyLower, billingInterval, invoiceFilters]
  );

  const fetchFn = useCallback(
    async (params: {
      page: number;
      pageSize: number;
      search: string;
      sortBy: string;
      sortDirection: 'asc' | 'desc';
      filters: InvPaginationFilters;
    }) => {
      const f = params.filters.invoiceFilters;
      return getInvoicesPaginated({
        page: params.page,
        pageSize: params.pageSize,
        search: params.search,
        sortBy: params.sortBy,
        sortDirection: params.sortDirection,
        currency: params.filters.currency,
        billingInterval: params.filters.billingInterval as 'all' | 'monthly' | 'half_yearly' | 'yearly',
        status: f.status.length > 0 ? f.status : undefined,
        createdFrom: toDateStr(f.createdFrom),
        createdTo: toDateStr(f.createdTo),
        dueDateFrom: toDateStr(f.dueDateFrom),
        dueDateTo: toDateStr(f.dueDateTo),
        frequency: f.frequency,
        collectionMethod: f.collectionMethod,
        amountDueMin: f.amountDueMin != null ? Math.round(f.amountDueMin * 100) : null,
        amountDueMax: f.amountDueMax != null ? Math.round(f.amountDueMax * 100) : null,
        paidFrom: toDateStr(f.paidFrom),
        paidTo: toDateStr(f.paidTo),
        billingReason: f.billingReason.length > 0 ? f.billingReason : undefined,
        customerId: f.customerId,
        hasTaxInfo: f.hasTaxInfo,
        nextInvoiceFrom: toDateStr(f.nextInvoiceFrom),
        nextInvoiceTo: toDateStr(f.nextInvoiceTo),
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
  } = usePaginatedList<Invoice, InvPaginationFilters>({
    fetchFn,
    filters,
    defaultSortBy: 'created',
    defaultSortDirection: 'desc',
    initialPage: initialState.page,
    initialPageSize: initialState.pageSize,
    initialSearch: initialState.search,
    initialSortBy: initialState.sortBy,
    initialSortDirection: initialState.sortDirection,
  });

  // ── Sync pagination/sort/search to URL ──
  useEffect(() => {
    syncPaginationToUrl({ page, pageSize, search, sortBy, sortDirection });
  }, [page, pageSize, search, sortBy, sortDirection, syncPaginationToUrl]);

  // ── CSV Export ──

  const handleExportCsv = useCallback(async () => {
    setExporting(true);
    try {
      const f = invoiceFilters;
      const toDateStr = (d: Date | null): string | null => d ? d.toISOString().split('T')[0] : null;

      // Fetch all pages with current filters
      const allInvoices: Invoice[] = [];
      let pg = 1;
      while (true) {
        const result = await getInvoicesPaginated({
          page: pg,
          pageSize: 1000,
          search,
          sortBy,
          sortDirection,
          currency: currencyLower,
          billingInterval: billingInterval as 'all' | 'monthly' | 'half_yearly' | 'yearly',
          status: f.status.length > 0 ? f.status : undefined,
          createdFrom: toDateStr(f.createdFrom),
          createdTo: toDateStr(f.createdTo),
          dueDateFrom: toDateStr(f.dueDateFrom),
          dueDateTo: toDateStr(f.dueDateTo),
          frequency: f.frequency,
          collectionMethod: f.collectionMethod,
          amountDueMin: f.amountDueMin != null ? Math.round(f.amountDueMin * 100) : null,
          amountDueMax: f.amountDueMax != null ? Math.round(f.amountDueMax * 100) : null,
          paidFrom: toDateStr(f.paidFrom),
          paidTo: toDateStr(f.paidTo),
          billingReason: f.billingReason.length > 0 ? f.billingReason : undefined,
          customerId: f.customerId,
          hasTaxInfo: f.hasTaxInfo,
          nextInvoiceFrom: toDateStr(f.nextInvoiceFrom),
          nextInvoiceTo: toDateStr(f.nextInvoiceTo),
        });
        allInvoices.push(...result.data);
        if (pg >= result.pagination.total_pages) break;
        pg++;
      }

      // CSV cell value escaping
      const esc = (val: string): string => {
        if (val.includes(',') || val.includes('"') || val.includes('\n')) {
          return `"${val.replace(/"/g, '""')}"`;
        }
        return val;
      };

      // Format a date for CSV (YYYY-MM-DD)
      const fmtDate = (d: string | null): string => {
        if (!d) return '';
        const dt = new Date(d);
        return isNaN(dt.getTime()) ? '' : dt.toISOString().split('T')[0];
      };

      // Format amount from cents/paisa to dollars/rupees
      const fmtAmt = (cents: number): string => (cents / 100).toFixed(2);

      // Tax type labels for CSV
      const taxTypeLabel = (type: string): string => {
        const labels: Record<string, string> = {
          in_gst: 'GST', eu_vat: 'VAT', gb_vat: 'UK VAT', au_abn: 'ABN',
          us_ein: 'EIN', sg_gst: 'SG GST', br_cnpj: 'CNPJ', br_cpf: 'CPF',
          tr_tin: 'TIN', kr_brn: 'BRN', ch_vat: 'CH VAT', nz_gst: 'NZ GST',
        };
        return labels[type] || type.replace(/_/g, ' ').toUpperCase();
      };

      // Get cell value for a column
      const getCellValue = (inv: Invoice, key: string): string => {
        switch (key) {
          case 'id': return inv.id;
          case 'customer': return inv.customer_name || inv.customer_email || inv.customer_id;
          case 'status': return inv.status;
          case 'amount_due': return fmtAmt(inv.amount_due);
          case 'amount_paid': return fmtAmt(inv.amount_paid);
          case 'amount_remaining': return fmtAmt(inv.amount_remaining);
          case 'subtotal': return fmtAmt(inv.subtotal);
          case 'total': return fmtAmt(inv.total);
          case 'tax': return fmtAmt(inv.tax);
          case 'tax_info': {
            const parts: string[] = [];
            if (inv.customer_tax_ids) {
              inv.customer_tax_ids.split('|').forEach(entry => {
                const idx = entry.indexOf(':');
                if (idx > 0) {
                  parts.push(`${taxTypeLabel(entry.slice(0, idx))}: ${entry.slice(idx + 1)}`);
                }
              });
            }
            const exempt = inv.customer_tax_exempt;
            if (exempt === 'exempt') parts.push('Tax Exempt');
            else if (exempt === 'reverse') parts.push('Reverse Charge');
            return parts.join('; ');
          }
          case 'billing_reason':
            return inv.billing_reason ? (BILLING_REASON_LABELS[inv.billing_reason] || inv.billing_reason) : '';
          case 'collection_method':
            return inv.collection_method ? (COLLECTION_METHOD_LABELS[inv.collection_method] || inv.collection_method) : '';
          case 'subscription_status':
            return inv.subscription_status ? inv.subscription_status.replace(/_/g, ' ') : '';
          case 'subscription_plan':
            return inv.subscription_plan || '';
          case 'subscription_next_billing':
            return fmtDate(inv.subscription_current_period_end ?? null);
          case 'subscription_cancel_info': {
            if (inv.subscription_canceled_at) return `Canceled ${fmtDate(inv.subscription_canceled_at ?? null)}`;
            if (inv.subscription_cancel_at_period_end) return 'Cancels at period end';
            return inv.subscription_id ? 'Active' : '';
          }
          case 'subscription_trial_info': {
            if (!inv.subscription_trial_start && !inv.subscription_trial_end) return '';
            const end = inv.subscription_trial_end ? new Date(inv.subscription_trial_end) : null;
            const active = end && end > new Date();
            return `${active ? 'Trialing' : 'Trial ended'}${inv.subscription_trial_end ? ` (${fmtDate(inv.subscription_trial_end ?? null)})` : ''}`;
          }
          case 'created': return fmtDate(inv.created);
          case 'period_start': return fmtDate(inv.period_start);
          case 'period_end': return fmtDate(inv.period_end);
          case 'due_date': return fmtDate(inv.due_date);
          case 'paid_at': return fmtDate(inv.paid_at);
          default: return '';
        }
      };

      // Build CSV: header + rows using visible columns
      const headers = activeColumns.map(c => esc(c.label));
      const rows = allInvoices.map(inv =>
        activeColumns.map(c => esc(getCellValue(inv, c.key)))
      );

      // UTF-8 BOM + header + data rows
      const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');

      // Trigger download
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `invoices-${currencyLower}-${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('CSV export failed:', err);
    } finally {
      setExporting(false);
    }
  }, [invoiceFilters, search, sortBy, sortDirection, currencyLower, billingInterval, activeColumns]);

  // ── Helpers ──

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const getStatusBadge = (status: string) => {
    const styles: Record<string, string> = {
      paid: 'bg-emerald-100 text-emerald-700',
      open: 'bg-primary-100 text-primary-700',
      draft: 'bg-neutral-100 text-neutral-600',
      uncollectible: 'bg-rose-100 text-rose-700',
      void: 'bg-neutral-200 text-neutral-500',
    };
    return styles[status] || 'bg-neutral-100 text-neutral-700';
  };

  const getCollectionMethodBadge = (method: string | null) => {
    if (!method) return null;
    const label = COLLECTION_METHOD_LABELS[method] || method;
    const style = method === 'charge_automatically'
      ? 'bg-blue-50 text-blue-700'
      : 'bg-violet-50 text-violet-700';
    return (
      <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${style}`}>
        {label}
      </span>
    );
  };

  // ── Cell renderer ──

  const renderCell = (col: ColumnDef, inv: Invoice) => {
    switch (col.key) {
      case 'id':
        return (
          <a
            href={`https://dashboard.stripe.com/invoices/${inv.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-mono text-primary-600 dark:text-primary-400 hover:text-primary-800 dark:hover:text-primary-300 hover:underline"
          >
            {inv.id.replace('in_', '').slice(0, 12)}...
          </a>
        );
      case 'customer':
        return (
          <div>
            <a
              href={`https://dashboard.stripe.com/customers/${inv.customer_id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-neutral-900 dark:text-neutral-100 hover:text-primary-700 hover:underline leading-tight"
            >
              {inv.customer_name || 'No Name'}
            </a>
            <div className="text-[11px] text-neutral-400 leading-tight">{inv.customer_email || 'No Email'}</div>
          </div>
        );
      case 'status':
        return (
          <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold ${getStatusBadge(inv.status)}`}>
            {inv.status}
          </span>
        );
      case 'amount_due':
        return <span className="font-semibold text-neutral-900 dark:text-neutral-100">{formatAmount(inv.amount_due)}</span>;
      case 'amount_paid':
        return (
          <span className={`font-semibold ${inv.amount_paid > 0 ? 'text-emerald-600' : 'text-neutral-400'}`}>
            {formatAmount(inv.amount_paid)}
          </span>
        );
      case 'amount_remaining':
        return (
          <span className={`font-semibold ${inv.amount_remaining > 0 ? 'text-rose-600' : 'text-neutral-400'}`}>
            {formatAmount(inv.amount_remaining)}
          </span>
        );
      case 'subtotal':
        return <span className="font-medium text-neutral-700 dark:text-neutral-300">{formatAmount(inv.subtotal)}</span>;
      case 'total':
        return <span className="font-semibold text-neutral-900 dark:text-neutral-100">{formatAmount(inv.total)}</span>;
      case 'tax':
        return (
          <span className={`font-medium ${inv.tax > 0 ? 'text-neutral-700' : 'text-neutral-400'}`}>
            {formatAmount(inv.tax)}
          </span>
        );
      case 'tax_info': {
        const taxExempt = inv.customer_tax_exempt;
        const taxIds = inv.customer_tax_ids;
        const parsedIds = taxIds
          ? taxIds.split('|').map(entry => {
              const colonIdx = entry.indexOf(':');
              return colonIdx > 0
                ? { type: entry.slice(0, colonIdx), value: entry.slice(colonIdx + 1) }
                : { type: entry, value: '' };
            })
          : [];
        const hasExemption = taxExempt && taxExempt !== 'none';

        if (parsedIds.length === 0 && !hasExemption) {
          return <span className="text-neutral-400">&mdash;</span>;
        }

        const formatTaxType = (type: string): string => {
          const labels: Record<string, string> = {
            in_gst: 'GST', eu_vat: 'VAT', gb_vat: 'UK VAT', au_abn: 'ABN',
            us_ein: 'EIN', sg_gst: 'SG GST', br_cnpj: 'CNPJ', br_cpf: 'CPF',
            tr_tin: 'TIN', kr_brn: 'BRN', ch_vat: 'CH VAT', nz_gst: 'NZ GST',
          };
          return labels[type] || type.replace(/_/g, ' ').toUpperCase();
        };

        return (
          <div className="space-y-0.5 min-w-[120px]">
            {parsedIds.map((tid, idx) => (
              <div key={idx} className="text-sm leading-tight">
                <span className="font-medium text-neutral-600 dark:text-neutral-400">{formatTaxType(tid.type)}</span>
                <span className="text-neutral-400 mx-0.5">:</span>
                <span className="text-neutral-500 font-mono text-xs">
                  {tid.value.length > 18 ? tid.value.slice(0, 18) + '…' : tid.value}
                </span>
              </div>
            ))}
            {hasExemption && (
              <span className={`inline-flex px-1.5 py-0.5 rounded text-[11px] font-medium ${
                taxExempt === 'exempt' ? 'bg-blue-50 text-blue-700' : 'bg-violet-50 text-violet-700'
              }`}>
                {taxExempt === 'exempt' ? 'Tax Exempt' : 'Reverse Charge'}
              </span>
            )}
          </div>
        );
      }
      case 'billing_reason':
        return (
          <span className="text-sm text-neutral-600 dark:text-neutral-400">
            {inv.billing_reason ? (BILLING_REASON_LABELS[inv.billing_reason] || inv.billing_reason) : '-'}
          </span>
        );
      case 'collection_method':
        return inv.collection_method ? getCollectionMethodBadge(inv.collection_method) : <span className="text-neutral-400">-</span>;
      case 'subscription_status': {
        if (!inv.subscription_status) return <span className="text-neutral-400">&mdash;</span>;
        const subStyles: Record<string, string> = {
          active: 'bg-emerald-100 text-emerald-700',
          trialing: 'bg-blue-100 text-blue-700',
          past_due: 'bg-amber-100 text-amber-700',
          canceled: 'bg-neutral-200 text-neutral-500',
          incomplete: 'bg-rose-100 text-rose-600',
          incomplete_expired: 'bg-rose-100 text-rose-600',
          unpaid: 'bg-rose-100 text-rose-700',
          paused: 'bg-neutral-100 text-neutral-600',
        };
        return (
          <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${subStyles[inv.subscription_status] || 'bg-neutral-100 text-neutral-700'}`}>
            {inv.subscription_status.replace(/_/g, ' ')}
          </span>
        );
      }
      case 'subscription_plan':
        return inv.subscription_plan
          ? <span className="text-sm text-neutral-700 dark:text-neutral-300">{inv.subscription_plan}</span>
          : <span className="text-neutral-400">&mdash;</span>;
      case 'subscription_next_billing':
        return inv.subscription_current_period_end
          ? <span className="text-neutral-600">{formatDate(inv.subscription_current_period_end)}</span>
          : <span className="text-neutral-400">&mdash;</span>;
      case 'subscription_cancel_info': {
        if (!inv.subscription_id) return <span className="text-neutral-400">&mdash;</span>;
        if (inv.subscription_canceled_at) {
          return (
            <div className="space-y-0.5">
              <span className="inline-flex px-2 py-0.5 rounded text-[11px] font-medium bg-rose-50 text-rose-700">
                Canceled
              </span>
              <div className="text-xs text-neutral-500">{formatDate(inv.subscription_canceled_at)}</div>
            </div>
          );
        }
        if (inv.subscription_cancel_at_period_end) {
          return (
            <span className="inline-flex px-2 py-0.5 rounded text-[11px] font-medium bg-amber-50 text-amber-700">
              Cancels at period end
            </span>
          );
        }
        return <span className="text-neutral-400 text-sm">Active</span>;
      }
      case 'subscription_trial_info': {
        if (!inv.subscription_trial_start && !inv.subscription_trial_end) {
          return <span className="text-neutral-400">&mdash;</span>;
        }
        const trialEnd = inv.subscription_trial_end ? new Date(inv.subscription_trial_end) : null;
        const isTrialing = trialEnd && trialEnd > new Date();
        return (
          <div className="space-y-0.5">
            {isTrialing ? (
              <span className="inline-flex px-2 py-0.5 rounded text-[11px] font-medium bg-blue-50 text-blue-700">
                Trialing
              </span>
            ) : (
              <span className="inline-flex px-2 py-0.5 rounded text-[11px] font-medium bg-neutral-100 text-neutral-600">
                Trial ended
              </span>
            )}
            {inv.subscription_trial_end && (
              <div className="text-xs text-neutral-500">
                {isTrialing ? 'Ends' : 'Ended'} {formatDate(inv.subscription_trial_end)}
              </div>
            )}
          </div>
        );
      }
      case 'created':
        return <span className="text-neutral-600 dark:text-neutral-400">{formatDate(inv.created)}</span>;
      case 'period_start':
        return <span className="text-neutral-600 dark:text-neutral-400">{formatDate(inv.period_start)}</span>;
      case 'period_end':
        return <span className="text-neutral-600 dark:text-neutral-400">{formatDate(inv.period_end)}</span>;
      case 'due_date':
        return <span className="text-neutral-600 dark:text-neutral-400">{formatDate(inv.due_date)}</span>;
      case 'paid_at':
        return <span className="text-neutral-600 dark:text-neutral-400">{formatDate(inv.paid_at)}</span>;
      case 'invoice_link':
        return inv.hosted_invoice_url ? (
          <button
            onClick={() => handleCopyInvoiceUrl(inv.id, inv.hosted_invoice_url!)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all duration-150 bg-neutral-100 dark:bg-neutral-700 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-neutral-600 hover:text-neutral-900 dark:hover:text-white"
            title={copiedInvoiceId === inv.id ? 'Copied!' : 'Copy invoice link'}
          >
            {copiedInvoiceId === inv.id ? (
              <>
                <svg className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                <span className="text-emerald-700 dark:text-emerald-400">Copied</span>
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
          <span className="text-neutral-300 dark:text-neutral-600">—</span>
        );
      default:
        return '-';
    }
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

  // ── Loading / Error states ──

  if (loading && data.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-primary-400 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-neutral-600">Loading invoices...</p>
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
    <div className="p-4">
      {/* Row 1: Title + inline stats */}
      <div className="flex items-center gap-4 mb-2 flex-wrap">
        <h1 className="text-lg font-bold text-neutral-900 dark:text-neutral-100">Invoices</h1>
        <div className="flex items-center gap-1 text-xs">
          <span className="px-1.5 py-0.5">
            <span className="text-neutral-500">Total</span>{' '}
            <span className="font-bold text-neutral-900 dark:text-neutral-100">{(stats.total ?? 0).toLocaleString()}</span>
          </span>
          <span className="text-neutral-300 dark:text-neutral-600">·</span>
          <span className="px-1.5 py-0.5">
            <span className="text-neutral-500">Paid</span>{' '}
            <span className="font-bold text-emerald-600 dark:text-emerald-400">{(stats.paid ?? 0).toLocaleString()}</span>
          </span>
          <span className="text-neutral-300 dark:text-neutral-600">·</span>
          <span className="px-1.5 py-0.5">
            <span className="text-neutral-500">Open</span>{' '}
            <span className="font-bold text-primary-600 dark:text-primary-400">{(stats.open ?? 0).toLocaleString()}</span>
          </span>
          <span className="text-neutral-300 dark:text-neutral-600">·</span>
          <span className="px-1.5 py-0.5">
            <span className="text-neutral-500">Draft</span>{' '}
            <span className="font-bold text-neutral-600 dark:text-neutral-400">{(stats.draft ?? 0).toLocaleString()}</span>
          </span>
          <span className="text-neutral-300 dark:text-neutral-600">·</span>
          <span className="px-1.5 py-0.5">
            <span className="text-neutral-500">Uncollectible</span>{' '}
            <span className="font-bold text-rose-600 dark:text-rose-400">{(stats.uncollectible ?? 0).toLocaleString()}</span>
          </span>
          <span className="text-neutral-300 dark:text-neutral-600">·</span>
          <span className="px-1.5 py-0.5">
            <span className="text-neutral-500">Void</span>{' '}
            <span className="font-bold text-neutral-500">{(stats.void ?? 0).toLocaleString()}</span>
          </span>
        </div>
      </div>

      {/* Row 2: Search & Filter Chips */}
      <div className="mb-3 relative z-10">
        <div className="flex items-center gap-3 flex-wrap">
          {/* Search */}
          <div className="relative">
            <svg className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              placeholder="Search..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 pr-4 py-1.5 border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 placeholder-neutral-400 dark:placeholder-neutral-500 rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-primary-400 w-56"
            />
          </div>

          <div className="w-px h-6 bg-neutral-200 dark:bg-neutral-700" />

          {/* Status Filter Chip */}
          <FilterChip
            label="Status"
            activeLabel={invoiceFilters.status.length === 1
              ? invoiceFilters.status[0].charAt(0).toUpperCase() + invoiceFilters.status[0].slice(1)
              : `${invoiceFilters.status.length} selected`}
            isActive={invoiceFilters.status.length > 0}
            onClear={() => setInvoiceFilters(prev => ({ ...prev, status: [] }))}
          >
            <div className="space-y-1">
              {ALL_STATUSES.map((s) => (
                <label key={s} className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-neutral-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={invoiceFilters.status.includes(s)}
                    onChange={() => toggleStatus(s)}
                    className="w-4 h-4 rounded border-neutral-300 text-primary-500 focus:ring-primary-400"
                  />
                  <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${getStatusBadge(s)}`}>{s}</span>
                </label>
              ))}
            </div>
          </FilterChip>

          {/* Created Date Range Chip */}
          <FilterChip
            label="Created"
            activeLabel={formatDateRange(invoiceFilters.createdFrom, invoiceFilters.createdTo)}
            isActive={invoiceFilters.createdFrom !== null || invoiceFilters.createdTo !== null}
            onClear={() => setInvoiceFilters(prev => ({ ...prev, createdFrom: null, createdTo: null }))}
          >
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-neutral-500 mb-1">From</label>
                <DatePicker
                  selected={invoiceFilters.createdFrom}
                  onChange={(date: Date | null) => setInvoiceFilters(prev => ({ ...prev, createdFrom: date }))}
                  selectsStart
                  startDate={invoiceFilters.createdFrom}
                  endDate={invoiceFilters.createdTo}
                  maxDate={invoiceFilters.createdTo || undefined}
                  placeholderText="Start date"
                  className="w-full px-3 py-1.5 border border-neutral-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
                  dateFormat="MMM d, yyyy"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-500 mb-1">To</label>
                <DatePicker
                  selected={invoiceFilters.createdTo}
                  onChange={(date: Date | null) => setInvoiceFilters(prev => ({ ...prev, createdTo: date }))}
                  selectsEnd
                  startDate={invoiceFilters.createdFrom}
                  endDate={invoiceFilters.createdTo}
                  minDate={invoiceFilters.createdFrom || undefined}
                  placeholderText="End date"
                  className="w-full px-3 py-1.5 border border-neutral-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
                  dateFormat="MMM d, yyyy"
                />
              </div>
            </div>
          </FilterChip>

          {/* Due Date Range Chip */}
          <FilterChip
            label="Due date"
            activeLabel={formatDateRange(invoiceFilters.dueDateFrom, invoiceFilters.dueDateTo)}
            isActive={invoiceFilters.dueDateFrom !== null || invoiceFilters.dueDateTo !== null}
            onClear={() => setInvoiceFilters(prev => ({ ...prev, dueDateFrom: null, dueDateTo: null }))}
          >
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-neutral-500 mb-1">From</label>
                <DatePicker
                  selected={invoiceFilters.dueDateFrom}
                  onChange={(date: Date | null) => setInvoiceFilters(prev => ({ ...prev, dueDateFrom: date }))}
                  selectsStart
                  startDate={invoiceFilters.dueDateFrom}
                  endDate={invoiceFilters.dueDateTo}
                  maxDate={invoiceFilters.dueDateTo || undefined}
                  placeholderText="Start date"
                  className="w-full px-3 py-1.5 border border-neutral-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
                  dateFormat="MMM d, yyyy"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-500 mb-1">To</label>
                <DatePicker
                  selected={invoiceFilters.dueDateTo}
                  onChange={(date: Date | null) => setInvoiceFilters(prev => ({ ...prev, dueDateTo: date }))}
                  selectsEnd
                  startDate={invoiceFilters.dueDateFrom}
                  endDate={invoiceFilters.dueDateTo}
                  minDate={invoiceFilters.dueDateFrom || undefined}
                  placeholderText="End date"
                  className="w-full px-3 py-1.5 border border-neutral-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
                  dateFormat="MMM d, yyyy"
                />
              </div>
            </div>
          </FilterChip>

          {/* Frequency Chip */}
          <FilterChip
            label="Frequency"
            activeLabel={invoiceFilters.frequency === 'subscription' ? 'Subscription' : invoiceFilters.frequency === 'one_off' ? 'One-off' : ''}
            isActive={invoiceFilters.frequency !== null}
            onClear={() => setInvoiceFilters(prev => ({ ...prev, frequency: null }))}
          >
            <div className="space-y-1">
              {([
                { value: 'subscription' as InvoiceFrequency, label: 'Subscription invoice' },
                { value: 'one_off' as InvoiceFrequency, label: 'One-off invoice' },
              ]).map((opt) => (
                <label key={opt.value} className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-neutral-50 cursor-pointer">
                  <input
                    type="radio"
                    name="frequency"
                    checked={invoiceFilters.frequency === opt.value}
                    onChange={() => setInvoiceFilters(prev => ({ ...prev, frequency: opt.value }))}
                    className="w-4 h-4 border-neutral-300 text-primary-500 focus:ring-primary-400"
                  />
                  <span className="text-sm text-neutral-700">{opt.label}</span>
                </label>
              ))}
            </div>
          </FilterChip>

          {/* Collection Method Chip */}
          <FilterChip
            label="Collection"
            activeLabel={
              invoiceFilters.collectionMethod === 'charge_automatically'
                ? 'Auto-charge'
                : invoiceFilters.collectionMethod === 'send_invoice'
                  ? 'Send Invoice'
                  : ''
            }
            isActive={invoiceFilters.collectionMethod !== null}
            onClear={() => setInvoiceFilters(prev => ({ ...prev, collectionMethod: null }))}
          >
            <div className="space-y-1">
              {([
                { value: 'charge_automatically' as CollectionMethod, label: 'Auto-charge' },
                { value: 'send_invoice' as CollectionMethod, label: 'Send Invoice' },
              ]).map((opt) => (
                <label key={opt.value} className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-neutral-50 cursor-pointer">
                  <input
                    type="radio"
                    name="collection_method"
                    checked={invoiceFilters.collectionMethod === opt.value}
                    onChange={() => setInvoiceFilters(prev => ({ ...prev, collectionMethod: opt.value }))}
                    className="w-4 h-4 border-neutral-300 text-primary-500 focus:ring-primary-400"
                  />
                  <span className="text-sm text-neutral-700">{opt.label}</span>
                </label>
              ))}
            </div>
          </FilterChip>

          {/* Paid Date Range Chip */}
          <FilterChip
            label="Paid date"
            activeLabel={formatDateRange(invoiceFilters.paidFrom, invoiceFilters.paidTo)}
            isActive={invoiceFilters.paidFrom !== null || invoiceFilters.paidTo !== null}
            onClear={() => setInvoiceFilters(prev => ({ ...prev, paidFrom: null, paidTo: null }))}
          >
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-neutral-500 mb-1">From</label>
                <DatePicker
                  selected={invoiceFilters.paidFrom}
                  onChange={(date: Date | null) => setInvoiceFilters(prev => ({ ...prev, paidFrom: date }))}
                  selectsStart
                  startDate={invoiceFilters.paidFrom}
                  endDate={invoiceFilters.paidTo}
                  maxDate={invoiceFilters.paidTo || undefined}
                  placeholderText="Start date"
                  className="w-full px-3 py-1.5 border border-neutral-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
                  dateFormat="MMM d, yyyy"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-500 mb-1">To</label>
                <DatePicker
                  selected={invoiceFilters.paidTo}
                  onChange={(date: Date | null) => setInvoiceFilters(prev => ({ ...prev, paidTo: date }))}
                  selectsEnd
                  startDate={invoiceFilters.paidFrom}
                  endDate={invoiceFilters.paidTo}
                  minDate={invoiceFilters.paidFrom || undefined}
                  placeholderText="End date"
                  className="w-full px-3 py-1.5 border border-neutral-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
                  dateFormat="MMM d, yyyy"
                />
              </div>
            </div>
          </FilterChip>

          {/* Amount Range Chip */}
          <FilterChip
            label="Amount"
            activeLabel={
              invoiceFilters.amountDueMin != null && invoiceFilters.amountDueMax != null
                ? `$${invoiceFilters.amountDueMin} – $${invoiceFilters.amountDueMax}`
                : invoiceFilters.amountDueMin != null
                  ? `Min $${invoiceFilters.amountDueMin}`
                  : invoiceFilters.amountDueMax != null
                    ? `Max $${invoiceFilters.amountDueMax}`
                    : ''
            }
            isActive={invoiceFilters.amountDueMin !== null || invoiceFilters.amountDueMax !== null}
            onClear={() => setInvoiceFilters(prev => ({ ...prev, amountDueMin: null, amountDueMax: null }))}
          >
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-neutral-500 mb-1">Min amount</label>
                <input
                  type="number"
                  min={0}
                  step="1"
                  placeholder="0"
                  value={invoiceFilters.amountDueMin ?? ''}
                  onChange={(e) => {
                    const val = e.target.value === '' ? null : Number(e.target.value);
                    setInvoiceFilters(prev => ({ ...prev, amountDueMin: val }));
                  }}
                  className="w-full px-3 py-1.5 border border-neutral-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-500 mb-1">Max amount</label>
                <input
                  type="number"
                  min={0}
                  step="1"
                  placeholder="No limit"
                  value={invoiceFilters.amountDueMax ?? ''}
                  onChange={(e) => {
                    const val = e.target.value === '' ? null : Number(e.target.value);
                    setInvoiceFilters(prev => ({ ...prev, amountDueMax: val }));
                  }}
                  className="w-full px-3 py-1.5 border border-neutral-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
                />
              </div>
            </div>
          </FilterChip>

          {/* Billing Reason Chip */}
          <FilterChip
            label="Reason"
            activeLabel={
              invoiceFilters.billingReason.length === 1
                ? ALL_BILLING_REASONS.find(r => r.value === invoiceFilters.billingReason[0])?.label || invoiceFilters.billingReason[0]
                : `${invoiceFilters.billingReason.length} selected`
            }
            isActive={invoiceFilters.billingReason.length > 0}
            onClear={() => setInvoiceFilters(prev => ({ ...prev, billingReason: [] }))}
          >
            <div className="space-y-1">
              {ALL_BILLING_REASONS.map((opt) => (
                <label key={opt.value} className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-neutral-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={invoiceFilters.billingReason.includes(opt.value)}
                    onChange={() => {
                      setInvoiceFilters(prev => ({
                        ...prev,
                        billingReason: prev.billingReason.includes(opt.value)
                          ? prev.billingReason.filter(r => r !== opt.value)
                          : [...prev.billingReason, opt.value],
                      }));
                    }}
                    className="w-4 h-4 rounded border-neutral-300 text-primary-500 focus:ring-primary-400"
                  />
                  <span className="text-sm text-neutral-700">{opt.label}</span>
                </label>
              ))}
            </div>
          </FilterChip>

          {/* Tax Info Chip */}
          <FilterChip
            label="Tax info"
            activeLabel={invoiceFilters.hasTaxInfo === true ? 'Has tax info' : invoiceFilters.hasTaxInfo === false ? 'No tax info' : ''}
            isActive={invoiceFilters.hasTaxInfo !== null}
            onClear={() => setInvoiceFilters(prev => ({ ...prev, hasTaxInfo: null }))}
          >
            <div className="space-y-1">
              <p className="text-[11px] text-neutral-400 px-2 pb-1">Filter by customer&apos;s tax profile (GST, VAT, tax-exempt status)</p>
              {([
                { value: true, label: 'Has tax info' },
                { value: false, label: 'No tax info' },
              ] as const).map((opt) => (
                <label key={String(opt.value)} className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-neutral-50 cursor-pointer">
                  <input
                    type="radio"
                    name="has_tax_info"
                    checked={invoiceFilters.hasTaxInfo === opt.value}
                    onChange={() => setInvoiceFilters(prev => ({ ...prev, hasTaxInfo: opt.value }))}
                    className="w-4 h-4 border-neutral-300 text-primary-500 focus:ring-primary-400"
                  />
                  <span className="text-sm text-neutral-700">{opt.label}</span>
                </label>
              ))}
            </div>
          </FilterChip>

          {/* Next Invoice Date Chip */}
          <FilterChip
            label="Next invoice"
            activeLabel={formatDateRange(invoiceFilters.nextInvoiceFrom, invoiceFilters.nextInvoiceTo)}
            isActive={invoiceFilters.nextInvoiceFrom !== null || invoiceFilters.nextInvoiceTo !== null}
            onClear={() => setInvoiceFilters(prev => ({ ...prev, nextInvoiceFrom: null, nextInvoiceTo: null }))}
          >
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-neutral-500 mb-1">From</label>
                <DatePicker
                  selected={invoiceFilters.nextInvoiceFrom}
                  onChange={(date: Date | null) => setInvoiceFilters(prev => ({ ...prev, nextInvoiceFrom: date }))}
                  selectsStart
                  startDate={invoiceFilters.nextInvoiceFrom}
                  endDate={invoiceFilters.nextInvoiceTo}
                  maxDate={invoiceFilters.nextInvoiceTo || undefined}
                  placeholderText="Start date"
                  className="w-full px-3 py-1.5 border border-neutral-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
                  dateFormat="MMM d, yyyy"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-500 mb-1">To</label>
                <DatePicker
                  selected={invoiceFilters.nextInvoiceTo}
                  onChange={(date: Date | null) => setInvoiceFilters(prev => ({ ...prev, nextInvoiceTo: date }))}
                  selectsEnd
                  startDate={invoiceFilters.nextInvoiceFrom}
                  endDate={invoiceFilters.nextInvoiceTo}
                  minDate={invoiceFilters.nextInvoiceFrom || undefined}
                  placeholderText="End date"
                  className="w-full px-3 py-1.5 border border-neutral-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
                  dateFormat="MMM d, yyyy"
                />
              </div>
            </div>
          </FilterChip>

          {/* Customer Chip */}
          <FilterChip
            label="Customer"
            activeLabel={invoiceFilters.customerLabel || (invoiceFilters.customerId ? invoiceFilters.customerId.replace('cus_', '').slice(0, 8) + '...' : '')}
            isActive={invoiceFilters.customerId !== null}
            onClear={() => setInvoiceFilters(prev => ({ ...prev, customerId: null, customerLabel: null }))}
          >
            <div className="space-y-2">
              <label className="block text-xs font-medium text-neutral-500">Stripe Customer ID</label>
              <input
                type="text"
                placeholder="cus_..."
                value={invoiceFilters.customerId ?? ''}
                onChange={(e) => {
                  const val = e.target.value.trim() || null;
                  setInvoiceFilters(prev => ({ ...prev, customerId: val, customerLabel: null }));
                }}
                className="w-full px-3 py-1.5 border border-neutral-200 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary-400"
              />
              <p className="text-[11px] text-neutral-400">Paste from Stripe or copy from the table</p>
            </div>
          </FilterChip>

          {/* Column Visibility Toggle */}
          <div className="relative" ref={columnsRef}>
            <button
              onClick={() => setColumnsOpen(!columnsOpen)}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-full transition-all ${
                hiddenCount > 0
                  ? 'bg-primary-100 text-primary-800 border border-primary-200'
                  : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200 border border-transparent'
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

          {/* Clear all */}
          {hasActiveFilters && (
            <button
              onClick={clearAllFilters}
              className="text-sm text-neutral-500 hover:text-neutral-700 underline underline-offset-2"
            >
              Clear all
            </button>
          )}

          {/* Export CSV — hidden for sales_lite role */}
          {canExport && (
          <button
            onClick={handleExportCsv}
            disabled={exporting || loading || !data.length}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-full transition-all ${
              exporting
                ? 'bg-primary-100 text-primary-700 border border-primary-200 cursor-wait'
                : !data.length
                  ? 'bg-neutral-100 text-neutral-400 border border-transparent cursor-not-allowed'
                  : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200 border border-transparent'
            }`}
          >
            {exporting ? (
              <div className="w-3.5 h-3.5 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
            ) : (
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            )}
            {exporting ? 'Exporting…' : 'Export'}
          </button>
          )}

          {/* Loading indicator */}
          {loading && (
            <div className="ml-auto">
              <div className="w-5 h-5 border-2 border-primary-400 border-t-transparent rounded-full animate-spin"></div>
            </div>
          )}
        </div>
      </div>

      {/* Invoices Table */}
      <div className="card-light overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse border border-neutral-200 dark:border-neutral-700">
            <thead>
              <tr className="bg-neutral-50 dark:bg-neutral-800/50 border-b border-neutral-200 dark:border-neutral-700">
                {activeColumns.map((col) => (
                  <th
                    key={col.key}
                    className={`border border-neutral-200 dark:border-neutral-700 px-2.5 py-1.5 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider whitespace-nowrap ${
                      col.align === 'right' ? 'text-right' : 'text-left'
                    } ${col.sortKey ? 'cursor-pointer hover:bg-neutral-50 dark:hover:bg-neutral-700/50' : ''}`}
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
              {data.map((inv) => (
                <tr key={inv.id} className="even:bg-neutral-50 dark:even:bg-neutral-800/50 hover:bg-amber-50/50 dark:hover:bg-neutral-700/40 transition-colors">
                  {activeColumns.map((col) => (
                    <td
                      key={col.key}
                      className={`border border-neutral-150 dark:border-neutral-700/50 px-2.5 py-1 text-xs whitespace-nowrap ${
                        col.align === 'right' ? 'text-right' : ''
                      }`}
                    >
                      {renderCell(col, inv)}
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
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <p className="text-neutral-500">
              {search || hasActiveFilters ? 'No invoices match your filters' : 'No invoices found'}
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
