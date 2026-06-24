import { useState, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { InvoiceStatus, InvoiceFrequency, CollectionMethod, BillingReason, InvoiceFilters } from '../types';

// ── URL param keys ──────────────────────────────────────────────────

const PARAM = {
  STATUS: 'status',
  CREATED_FROM: 'created_from',
  CREATED_TO: 'created_to',
  DUE_FROM: 'due_from',
  DUE_TO: 'due_to',
  FREQUENCY: 'frequency',
  COLLECTION_METHOD: 'collection_method',
  AMOUNT_MIN: 'amount_min',
  AMOUNT_MAX: 'amount_max',
  PAID_FROM: 'paid_from',
  PAID_TO: 'paid_to',
  BILLING_REASON: 'billing_reason',
  CUSTOMER_ID: 'customer_id',
  CUSTOMER_LABEL: 'customer_label',
  HAS_TAX_INFO: 'has_tax_info',
  NEXT_INVOICE_FROM: 'next_invoice_from',
  NEXT_INVOICE_TO: 'next_invoice_to',
  SEARCH: 'search',
  PAGE: 'page',
  PAGE_SIZE: 'page_size',
  SORT: 'sort',
  DIR: 'dir',
} as const;

const VALID_STATUSES: InvoiceStatus[] = ['paid', 'open', 'draft', 'uncollectible', 'void'];
const VALID_FREQUENCIES: InvoiceFrequency[] = ['subscription', 'one_off'];
const VALID_COLLECTION_METHODS: CollectionMethod[] = ['charge_automatically', 'send_invoice'];
const VALID_BILLING_REASONS: BillingReason[] = ['subscription_cycle', 'subscription_create', 'subscription_update', 'manual'];
const VALID_PAGE_SIZES = [25, 50, 100];

// ── Parsing helpers ─────────────────────────────────────────────────

function parseDate(str: string | null): Date | null {
  if (!str) return null;
  const d = new Date(str + 'T00:00:00');
  return isNaN(d.getTime()) ? null : d;
}

function formatDateStr(d: Date | null): string | null {
  if (!d) return null;
  return d.toISOString().split('T')[0];
}

function parseStatuses(str: string | null): InvoiceStatus[] {
  if (!str) return [];
  return str.split(',').filter((s): s is InvoiceStatus =>
    VALID_STATUSES.includes(s as InvoiceStatus)
  );
}

function parseBillingReasons(str: string | null): BillingReason[] {
  if (!str) return [];
  return str.split(',').filter((s): s is BillingReason =>
    VALID_BILLING_REASONS.includes(s as BillingReason)
  );
}

function parseFrequency(str: string | null): InvoiceFrequency | null {
  if (VALID_FREQUENCIES.includes(str as InvoiceFrequency)) return str as InvoiceFrequency;
  return null;
}

function parseCollectionMethod(str: string | null): CollectionMethod | null {
  if (VALID_COLLECTION_METHODS.includes(str as CollectionMethod)) return str as CollectionMethod;
  return null;
}

function parseIntSafe(str: string | null, fallback: number): number {
  if (!str) return fallback;
  const n = Number(str);
  return isNaN(n) || n < 1 ? fallback : Math.floor(n);
}

function parseNumberOrNull(str: string | null): number | null {
  if (!str) return null;
  const n = Number(str);
  return isNaN(n) ? null : n;
}

function parseBooleanOrNull(str: string | null): boolean | null {
  if (str === 'true') return true;
  if (str === 'false') return false;
  return null;
}

// ── Return type ─────────────────────────────────────────────────────

export interface InvoiceUrlState {
  invoiceFilters: InvoiceFilters;
  search: string;
  page: number;
  pageSize: number;
  sortBy: string;
  sortDirection: 'asc' | 'desc';
}

// ── Hook ────────────────────────────────────────────────────────────

export function useInvoiceUrlFilters(defaultSortBy = 'created') {
  const [searchParams, setSearchParams] = useSearchParams();

  // Read initial state from URL (computed once on mount)
  const initialState = useMemo((): InvoiceUrlState => {
    const rawPageSize = parseIntSafe(searchParams.get(PARAM.PAGE_SIZE), 25);
    return {
      invoiceFilters: {
        status: parseStatuses(searchParams.get(PARAM.STATUS)),
        createdFrom: parseDate(searchParams.get(PARAM.CREATED_FROM)),
        createdTo: parseDate(searchParams.get(PARAM.CREATED_TO)),
        dueDateFrom: parseDate(searchParams.get(PARAM.DUE_FROM)),
        dueDateTo: parseDate(searchParams.get(PARAM.DUE_TO)),
        frequency: parseFrequency(searchParams.get(PARAM.FREQUENCY)),
        collectionMethod: parseCollectionMethod(searchParams.get(PARAM.COLLECTION_METHOD)),
        amountDueMin: parseNumberOrNull(searchParams.get(PARAM.AMOUNT_MIN)),
        amountDueMax: parseNumberOrNull(searchParams.get(PARAM.AMOUNT_MAX)),
        paidFrom: parseDate(searchParams.get(PARAM.PAID_FROM)),
        paidTo: parseDate(searchParams.get(PARAM.PAID_TO)),
        billingReason: parseBillingReasons(searchParams.get(PARAM.BILLING_REASON)),
        customerId: searchParams.get(PARAM.CUSTOMER_ID) || null,
        customerLabel: searchParams.get(PARAM.CUSTOMER_LABEL) || null,
        hasTaxInfo: parseBooleanOrNull(searchParams.get(PARAM.HAS_TAX_INFO)),
        nextInvoiceFrom: parseDate(searchParams.get(PARAM.NEXT_INVOICE_FROM)),
        nextInvoiceTo: parseDate(searchParams.get(PARAM.NEXT_INVOICE_TO)),
      },
      search: searchParams.get(PARAM.SEARCH) ?? '',
      page: parseIntSafe(searchParams.get(PARAM.PAGE), 1),
      pageSize: VALID_PAGE_SIZES.includes(rawPageSize) ? rawPageSize : 25,
      sortBy: searchParams.get(PARAM.SORT) ?? defaultSortBy,
      sortDirection: searchParams.get(PARAM.DIR) === 'asc' ? 'asc' : 'desc',
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Empty deps: compute once from initial URL

  const [invoiceFilters, setInvoiceFiltersState] = useState<InvoiceFilters>(
    initialState.invoiceFilters
  );

  // Write filter changes to URL
  const syncFiltersToUrl = useCallback((filters: InvoiceFilters) => {
    setSearchParams(prev => {
      // Status
      if (filters.status.length > 0) {
        prev.set(PARAM.STATUS, filters.status.join(','));
      } else {
        prev.delete(PARAM.STATUS);
      }
      // Created dates
      const cf = formatDateStr(filters.createdFrom);
      if (cf) prev.set(PARAM.CREATED_FROM, cf); else prev.delete(PARAM.CREATED_FROM);
      const ct = formatDateStr(filters.createdTo);
      if (ct) prev.set(PARAM.CREATED_TO, ct); else prev.delete(PARAM.CREATED_TO);
      // Due dates
      const df = formatDateStr(filters.dueDateFrom);
      if (df) prev.set(PARAM.DUE_FROM, df); else prev.delete(PARAM.DUE_FROM);
      const dt = formatDateStr(filters.dueDateTo);
      if (dt) prev.set(PARAM.DUE_TO, dt); else prev.delete(PARAM.DUE_TO);
      // Frequency
      if (filters.frequency) prev.set(PARAM.FREQUENCY, filters.frequency);
      else prev.delete(PARAM.FREQUENCY);
      // Collection method
      if (filters.collectionMethod) prev.set(PARAM.COLLECTION_METHOD, filters.collectionMethod);
      else prev.delete(PARAM.COLLECTION_METHOD);
      // Amount range
      if (filters.amountDueMin != null) prev.set(PARAM.AMOUNT_MIN, String(filters.amountDueMin));
      else prev.delete(PARAM.AMOUNT_MIN);
      if (filters.amountDueMax != null) prev.set(PARAM.AMOUNT_MAX, String(filters.amountDueMax));
      else prev.delete(PARAM.AMOUNT_MAX);
      // Paid dates
      const pf = formatDateStr(filters.paidFrom);
      if (pf) prev.set(PARAM.PAID_FROM, pf); else prev.delete(PARAM.PAID_FROM);
      const pt = formatDateStr(filters.paidTo);
      if (pt) prev.set(PARAM.PAID_TO, pt); else prev.delete(PARAM.PAID_TO);
      // Billing reason
      if (filters.billingReason.length > 0) {
        prev.set(PARAM.BILLING_REASON, filters.billingReason.join(','));
      } else {
        prev.delete(PARAM.BILLING_REASON);
      }
      // Customer
      if (filters.customerId) prev.set(PARAM.CUSTOMER_ID, filters.customerId);
      else prev.delete(PARAM.CUSTOMER_ID);
      if (filters.customerLabel) prev.set(PARAM.CUSTOMER_LABEL, filters.customerLabel);
      else prev.delete(PARAM.CUSTOMER_LABEL);
      // Has tax info
      if (filters.hasTaxInfo != null) prev.set(PARAM.HAS_TAX_INFO, String(filters.hasTaxInfo));
      else prev.delete(PARAM.HAS_TAX_INFO);
      // Next invoice dates
      const nf = formatDateStr(filters.nextInvoiceFrom);
      if (nf) prev.set(PARAM.NEXT_INVOICE_FROM, nf); else prev.delete(PARAM.NEXT_INVOICE_FROM);
      const nt = formatDateStr(filters.nextInvoiceTo);
      if (nt) prev.set(PARAM.NEXT_INVOICE_TO, nt); else prev.delete(PARAM.NEXT_INVOICE_TO);
      // Reset page to 1 when filters change
      prev.delete(PARAM.PAGE);
      return prev;
    }, { replace: true });
  }, [setSearchParams]);

  const setInvoiceFilters = useCallback((
    updater: InvoiceFilters | ((prev: InvoiceFilters) => InvoiceFilters)
  ) => {
    setInvoiceFiltersState(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      syncFiltersToUrl(next);
      return next;
    });
  }, [syncFiltersToUrl]);

  // Sync pagination/sort/search to URL (called from Invoices.tsx useEffect)
  const syncPaginationToUrl = useCallback((params: {
    page: number;
    pageSize: number;
    search: string;
    sortBy: string;
    sortDirection: 'asc' | 'desc';
  }) => {
    setSearchParams(prev => {
      // Page (omit if page 1)
      if (params.page > 1) prev.set(PARAM.PAGE, String(params.page));
      else prev.delete(PARAM.PAGE);
      // Page size (omit if default 25)
      if (params.pageSize !== 25) prev.set(PARAM.PAGE_SIZE, String(params.pageSize));
      else prev.delete(PARAM.PAGE_SIZE);
      // Search
      if (params.search) prev.set(PARAM.SEARCH, params.search);
      else prev.delete(PARAM.SEARCH);
      // Sort (omit if default)
      if (params.sortBy !== defaultSortBy) prev.set(PARAM.SORT, params.sortBy);
      else prev.delete(PARAM.SORT);
      // Direction (omit if default desc)
      if (params.sortDirection !== 'desc') prev.set(PARAM.DIR, params.sortDirection);
      else prev.delete(PARAM.DIR);
      return prev;
    }, { replace: true });
  }, [setSearchParams, defaultSortBy]);

  return {
    invoiceFilters,
    setInvoiceFilters,
    initialState,
    syncPaginationToUrl,
  };
}
