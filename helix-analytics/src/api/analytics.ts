import axios, { AxiosInstance, AxiosError } from 'axios';
import type {
  AnalyticsSummary,
  TimeSeriesData,
  CohortData,
  BreakdownData,
  HealthStatus,
  ApiResponse,
  SelectOption,
  BillingInterval,
  OneTimePaymentsSummary,
  Invoice,
  InvoiceStatus,
  InvoiceFrequency,
  CollectionMethod,
  PaginationMeta,
} from '../types';

const envUrl = (import.meta as any).env?.VITE_API_URL;
const API_URL = envUrl !== undefined ? envUrl : 'http://localhost:3001';

// Create axios instance with default config.
// Authentication is JWT-only — bearer token is attached via interceptor below.
const api: AxiosInstance = axios.create({
  baseURL: API_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Attach JWT bearer token from localStorage on every request
api.interceptors.request.use((reqConfig) => {
  const token = localStorage.getItem('auth_token');
  if (token) {
    reqConfig.headers.Authorization = `Bearer ${token}`;
  }
  return reqConfig;
});

// Request interceptor for logging
api.interceptors.request.use(
  (config) => {
    console.debug(`API Request: ${config.method?.toUpperCase()} ${config.url}`);
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor for error handling
api.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ApiResponse<unknown>>) => {
    const status = error.response?.status;
    if (status === 401) {
      console.error('API authentication failed');
    } else if (status === 403) {
      console.error('API access forbidden');
    } else if (status && status >= 500) {
      console.error('API server error');
    }
    return Promise.reject(error);
  }
);

// Date formatting helper
function formatDate(date: Date | null): string | undefined {
  if (!date) return undefined;
  return date.toISOString().split('T')[0];
}

/**
 * Get analytics summary
 */
export async function getSummary(
  dateFrom?: Date | null,
  dateTo?: Date | null,
  currency: 'usd' | 'inr' = 'usd',
  billingInterval: BillingInterval = 'all'
): Promise<AnalyticsSummary> {
  const params = new URLSearchParams();
  if (dateFrom) params.append('date_from', formatDate(dateFrom)!);
  if (dateTo) params.append('date_to', formatDate(dateTo)!);
  params.append('currency', currency);
  params.append('billing_interval', billingInterval);

  const response = await api.get<ApiResponse<AnalyticsSummary>>(
    `/api/analytics/summary?${params}`
  );

  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to fetch summary');
  }

  return response.data.data;
}

/**
 * Get time series data
 */
export async function getTimeSeries(
  metric: string,
  interval: 'daily' | 'weekly' | 'monthly' = 'daily',
  dateFrom?: Date | null,
  dateTo?: Date | null,
  currency: 'usd' | 'inr' = 'usd',
  billingInterval: BillingInterval = 'all'
): Promise<TimeSeriesData> {
  const params = new URLSearchParams();
  params.append('metric', metric);
  params.append('interval', interval);
  if (dateFrom) params.append('date_from', formatDate(dateFrom)!);
  if (dateTo) params.append('date_to', formatDate(dateTo)!);
  params.append('currency', currency);
  if (billingInterval !== 'all') params.append('billing_interval', billingInterval);

  const response = await api.get<ApiResponse<TimeSeriesData>>(
    `/api/analytics/series?${params}`
  );

  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to fetch time series');
  }

  return response.data.data;
}

/**
 * Get cohort data
 */
export async function getCohorts(
  cohortType: 'trial' | 'signup' = 'trial',
  months: number = 12,
  currency?: 'usd' | 'inr',
  billingInterval?: BillingInterval
): Promise<CohortData> {
  const params = new URLSearchParams();
  params.append('cohort_type', cohortType);
  params.append('months', months.toString());
  if (currency) params.append('currency', currency);
  if (billingInterval && billingInterval !== 'all') params.append('billing_interval', billingInterval);

  const response = await api.get<ApiResponse<CohortData>>(
    `/api/analytics/cohorts?${params}`
  );

  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to fetch cohorts');
  }

  return response.data.data;
}

/**
 * Get breakdown data
 */
export async function getBreakdown(
  dimension: 'product' | 'plan' | 'currency' | 'interval',
  dateFrom?: Date | null,
  dateTo?: Date | null,
  currency: 'usd' | 'inr' = 'usd',
  billingInterval: BillingInterval = 'all'
): Promise<BreakdownData> {
  const params = new URLSearchParams();
  params.append('dimension', dimension);
  if (dateFrom) params.append('date_from', formatDate(dateFrom)!);
  if (dateTo) params.append('date_to', formatDate(dateTo)!);
  params.append('currency', currency);
  if (billingInterval !== 'all') params.append('billing_interval', billingInterval);

  const response = await api.get<ApiResponse<BreakdownData>>(
    `/api/analytics/breakdowns?${params}`
  );

  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to fetch breakdown');
  }

  return response.data.data;
}

/**
 * Get trial funnel data
 */
export async function getTrials(
  dateFrom?: Date | null,
  dateTo?: Date | null,
  currency?: 'usd' | 'inr',
  billingInterval?: BillingInterval
): Promise<{
  trials_started: number;
  currently_in_trial: number;
  converted: number;
  churned_during_trial: number;
  conversion_rate: number;
  conversion_by_week: Array<{ week: string; started: number; converted: number }>;
}> {
  const params = new URLSearchParams();
  if (dateFrom) params.append('date_from', formatDate(dateFrom)!);
  if (dateTo) params.append('date_to', formatDate(dateTo)!);
  if (currency) params.append('currency', currency);
  if (billingInterval && billingInterval !== 'all') params.append('billing_interval', billingInterval);

  const response = await api.get(`/api/analytics/trials?${params}`);

  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to fetch trials');
  }

  return response.data.data;
}

/**
 * Get health status
 */
export async function getHealth(): Promise<HealthStatus> {
  const response = await api.get<ApiResponse<HealthStatus>>('/api/health');

  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to fetch health status');
  }

  return response.data.data;
}

/**
 * Get products list for filters
 */
export async function getProducts(): Promise<SelectOption[]> {
  const response = await api.get<
    ApiResponse<Array<{ id: string; name: string; active: boolean }>>
  >('/api/analytics/products');

  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to fetch products');
  }

  return response.data.data.map((p) => ({
    value: p.id,
    label: p.name,
  }));
}

/**
 * Get prices list for filters
 */
export async function getPrices(productId?: string): Promise<SelectOption[]> {
  const params = new URLSearchParams();
  if (productId) params.append('product_id', productId);

  const response = await api.get<
    ApiResponse<
      Array<{
        id: string;
        nickname: string | null;
        currency: string;
        unit_amount: number;
        recurring_interval: string;
        product_name: string;
      }>
    >
  >(`/api/analytics/prices?${params}`);

  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to fetch prices');
  }

  return response.data.data.map((p) => ({
    value: p.id,
    label: p.nickname || `${p.product_name} - ${p.currency.toUpperCase()} ${(p.unit_amount / 100).toFixed(2)}/${p.recurring_interval}`,
  }));
}

/**
 * Trigger data backfill
 */
export async function triggerBackfill(): Promise<{ message: string }> {
  const response = await api.post<ApiResponse<{ message: string }>>(
    '/api/sync/backfill'
  );

  if (!response.data.success) {
    throw new Error(response.data.error || 'Failed to trigger backfill');
  }

  return { message: 'Backfill started' };
}

/**
 * Trigger active-only sync (products, prices, active subs, their customers/invoices)
 */
export async function triggerActiveSync(): Promise<{ message: string }> {
  const response = await api.post<ApiResponse<{ message: string }>>(
    '/api/sync/active'
  );

  if (!response.data.success) {
    throw new Error(response.data.error || 'Failed to trigger sync');
  }

  return { message: 'Active sync complete' };
}

/**
 * Get one-time payments
 */
export async function getOneTimePayments(
  dateFrom?: Date | null,
  dateTo?: Date | null,
  currency?: 'usd' | 'inr'
): Promise<OneTimePaymentsSummary> {
  const params = new URLSearchParams();
  if (dateFrom) params.append('date_from', formatDate(dateFrom)!);
  if (dateTo) params.append('date_to', formatDate(dateTo)!);
  if (currency) params.append('currency', currency);

  const response = await api.get<ApiResponse<OneTimePaymentsSummary>>(
    `/api/analytics/one-time-payments?${params}`
  );

  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to fetch one-time payments');
  }

  return response.data.data;
}

/**
 * Get invoices list with optional filters
 */
export interface GetInvoicesParams {
  currency: 'usd' | 'inr';
  billingInterval: BillingInterval;
  status?: InvoiceStatus[];
  createdFrom?: string | null;   // YYYY-MM-DD
  createdTo?: string | null;
  dueDateFrom?: string | null;
  dueDateTo?: string | null;
  frequency?: InvoiceFrequency | null;
  collectionMethod?: CollectionMethod | null;
  amountDueMin?: number | null;  // in cents/paisa
  amountDueMax?: number | null;
  paidFrom?: string | null;      // YYYY-MM-DD
  paidTo?: string | null;
  billingReason?: string[];
  customerId?: string | null;
  hasTaxInfo?: boolean | null;
  nextInvoiceFrom?: string | null; // YYYY-MM-DD
  nextInvoiceTo?: string | null;
}

export async function getInvoices(params: GetInvoicesParams): Promise<Invoice[]> {
  const sp = new URLSearchParams();
  sp.append('currency', params.currency);
  if (params.billingInterval !== 'all') {
    sp.append('billing_interval', params.billingInterval);
  }
  if (params.status && params.status.length > 0) {
    sp.append('status', params.status.join(','));
  }
  if (params.createdFrom) sp.append('created_from', params.createdFrom);
  if (params.createdTo) sp.append('created_to', params.createdTo);
  if (params.dueDateFrom) sp.append('due_date_from', params.dueDateFrom);
  if (params.dueDateTo) sp.append('due_date_to', params.dueDateTo);
  if (params.frequency) sp.append('frequency', params.frequency);
  if (params.collectionMethod) sp.append('collection_method', params.collectionMethod);

  const response = await api.get<ApiResponse<Invoice[]>>(
    `/api/analytics/invoices/list?${sp}`
  );

  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to fetch invoices');
  }

  return response.data.data;
}

// ── Pagination helpers ──────────────────────────────────────────────

interface PaginationQueryParams {
  page: number;
  pageSize: number;
  search: string;
  sortBy: string;
  sortDirection: 'asc' | 'desc';
}

interface PaginatedResponse<T> {
  data: T[];
  pagination: PaginationMeta;
  stats: Record<string, number>;
}

function appendPaginationParams(sp: URLSearchParams, p: PaginationQueryParams): void {
  sp.append('page', String(p.page));
  sp.append('page_size', String(p.pageSize));
  if (p.search) sp.append('search', p.search);
  sp.append('sort_by', p.sortBy);
  sp.append('sort_direction', p.sortDirection);
}

/**
 * Get paginated subscriptions list
 */
export async function getSubscriptionsList(
  params: PaginationQueryParams & {
    currency: 'usd' | 'inr';
    billingInterval: BillingInterval;
    status?: string;
  }
): Promise<PaginatedResponse<Record<string, unknown>>> {
  const sp = new URLSearchParams();
  sp.append('currency', params.currency);
  if (params.billingInterval !== 'all') sp.append('billing_interval', params.billingInterval);
  if (params.status && params.status !== 'all') sp.append('status', params.status);
  appendPaginationParams(sp, params);

  const response = await api.get(`/api/analytics/subscriptions/list?${sp}`);

  if (!response.data.success) {
    throw new Error(response.data.error || 'Failed to fetch subscriptions');
  }

  return {
    data: response.data.data,
    pagination: response.data.pagination,
    stats: response.data.stats || {},
  };
}

/**
 * Get paginated customers list
 */
export async function getCustomersList(
  params: PaginationQueryParams & {
    currency: 'usd' | 'inr';
    billingInterval: BillingInterval;
    status?: string;
  }
): Promise<PaginatedResponse<Record<string, unknown>>> {
  const sp = new URLSearchParams();
  sp.append('currency', params.currency);
  if (params.billingInterval !== 'all') sp.append('billing_interval', params.billingInterval);
  if (params.status && params.status !== 'all') sp.append('status', params.status);
  appendPaginationParams(sp, params);

  const response = await api.get(`/api/analytics/customers/list?${sp}`);

  if (!response.data.success) {
    throw new Error(response.data.error || 'Failed to fetch customers');
  }

  return {
    data: response.data.data,
    pagination: response.data.pagination,
    stats: response.data.stats || {},
  };
}

/**
 * Get paginated product stats
 */
export async function getProductStatsList(
  params: PaginationQueryParams & {
    currency: 'usd' | 'inr';
    billingInterval: BillingInterval;
  }
): Promise<PaginatedResponse<Record<string, unknown>>> {
  const sp = new URLSearchParams();
  sp.append('currency', params.currency);
  if (params.billingInterval !== 'all') sp.append('billing_interval', params.billingInterval);
  appendPaginationParams(sp, params);

  const response = await api.get(`/api/analytics/products/stats?${sp}`);

  if (!response.data.success) {
    throw new Error(response.data.error || 'Failed to fetch product stats');
  }

  return {
    data: response.data.data,
    pagination: response.data.pagination,
    stats: response.data.stats || {},
  };
}

/**
 * Get paginated invoices list with filters
 */
export async function getInvoicesPaginated(
  params: PaginationQueryParams & GetInvoicesParams
): Promise<PaginatedResponse<Invoice>> {
  const sp = new URLSearchParams();
  sp.append('currency', params.currency);
  if (params.billingInterval !== 'all') sp.append('billing_interval', params.billingInterval);
  if (params.status && params.status.length > 0) sp.append('status', params.status.join(','));
  if (params.createdFrom) sp.append('created_from', params.createdFrom);
  if (params.createdTo) sp.append('created_to', params.createdTo);
  if (params.dueDateFrom) sp.append('due_date_from', params.dueDateFrom);
  if (params.dueDateTo) sp.append('due_date_to', params.dueDateTo);
  if (params.frequency) sp.append('frequency', params.frequency);
  if (params.collectionMethod) sp.append('collection_method', params.collectionMethod);
  if (params.amountDueMin != null) sp.append('amount_due_min', String(params.amountDueMin));
  if (params.amountDueMax != null) sp.append('amount_due_max', String(params.amountDueMax));
  if (params.paidFrom) sp.append('paid_from', params.paidFrom);
  if (params.paidTo) sp.append('paid_to', params.paidTo);
  if (params.billingReason && params.billingReason.length > 0) sp.append('billing_reason', params.billingReason.join(','));
  if (params.customerId) sp.append('customer_id', params.customerId);
  if (params.hasTaxInfo != null) sp.append('has_tax_info', String(params.hasTaxInfo));
  if (params.nextInvoiceFrom) sp.append('next_invoice_from', params.nextInvoiceFrom);
  if (params.nextInvoiceTo) sp.append('next_invoice_to', params.nextInvoiceTo);
  appendPaginationParams(sp, params);

  const response = await api.get(`/api/analytics/invoices/list?${sp}`);

  if (!response.data.success) {
    throw new Error(response.data.error || 'Failed to fetch invoices');
  }

  return {
    data: response.data.data,
    pagination: response.data.pagination,
    stats: response.data.stats || {},
  };
}

export default api;
