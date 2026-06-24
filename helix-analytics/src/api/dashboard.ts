import axios from 'axios';
import type {
  ApiResponse,
  BillingInterval,
  TrialFunnelMonth,
  TrialPipelineData,
  TrialDetailData,
  DashboardPaymentsSummary,
  DashboardVolume,
  DashboardFailedPayment,
  DashboardNewCustomers,
  DashboardTopCustomer,
  DashboardInvoicesSummary,
  DashboardActiveSubscribers,
  DashboardSuccessfulPayments,
  DashboardSpendPerCustomer,
  DashboardRevenueRetention,
  CustomerMovementData,
  RevenueSummaryData,
} from '../types';

const envUrl = (import.meta as any).env?.VITE_API_URL;
const API_URL = envUrl !== undefined ? envUrl : 'http://localhost:3001';

// Create axios instance (same config as analytics.ts).
// Authentication is JWT-only — bearer token is attached via interceptor below.
const api = axios.create({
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

// Exported so the Helix demo mock adapter can attach to this instance.
export default api;

// Date formatting helper
function formatDate(date: Date | null): string | undefined {
  if (!date) return undefined;
  return date.toISOString().split('T')[0];
}

// Common params builder
function buildParams(opts: {
  dateFrom?: Date | null;
  dateTo?: Date | null;
  currency?: 'usd' | 'inr';
  granularity?: 'daily' | 'weekly' | 'monthly';
  billingInterval?: BillingInterval;
}): URLSearchParams {
  const params = new URLSearchParams();
  if (opts.dateFrom) params.append('date_from', formatDate(opts.dateFrom)!);
  if (opts.dateTo) params.append('date_to', formatDate(opts.dateTo)!);
  if (opts.currency) params.append('currency', opts.currency);
  if (opts.granularity) params.append('granularity', opts.granularity);
  if (opts.billingInterval && opts.billingInterval !== 'all') {
    params.append('billing_interval', opts.billingInterval);
  }
  return params;
}

interface DashboardOpts {
  dateFrom?: Date | null;
  dateTo?: Date | null;
  currency?: 'usd' | 'inr';
  granularity?: 'daily' | 'weekly' | 'monthly';
  billingInterval?: BillingInterval;
}

// ─── API Functions ──────────────────────────────────────────────────

export async function getPaymentsSummary(opts: DashboardOpts): Promise<DashboardPaymentsSummary> {
  const params = buildParams(opts);
  const response = await api.get<ApiResponse<DashboardPaymentsSummary>>(
    `/api/dashboard/payments-summary?${params}`
  );
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to fetch payments summary');
  }
  return response.data.data;
}

export async function getGrossVolume(opts: DashboardOpts): Promise<DashboardVolume> {
  const params = buildParams(opts);
  const response = await api.get<ApiResponse<DashboardVolume>>(
    `/api/dashboard/gross-volume?${params}`
  );
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to fetch gross volume');
  }
  return response.data.data;
}

export async function getNetVolume(opts: DashboardOpts): Promise<DashboardVolume> {
  const params = buildParams(opts);
  const response = await api.get<ApiResponse<DashboardVolume>>(
    `/api/dashboard/net-volume?${params}`
  );
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to fetch net volume');
  }
  return response.data.data;
}

export async function getFailedPayments(opts: DashboardOpts): Promise<DashboardFailedPayment[]> {
  const params = buildParams(opts);
  const response = await api.get<ApiResponse<DashboardFailedPayment[]>>(
    `/api/dashboard/failed-payments?${params}`
  );
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to fetch failed payments');
  }
  return response.data.data;
}

export async function getNewCustomers(opts: DashboardOpts): Promise<DashboardNewCustomers> {
  const params = buildParams(opts);
  const response = await api.get<ApiResponse<DashboardNewCustomers>>(
    `/api/dashboard/new-customers?${params}`
  );
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to fetch new customers');
  }
  return response.data.data;
}

export async function getTopCustomers(
  opts: DashboardOpts,
  periodMode: 'all_time' | 'this_period' = 'all_time'
): Promise<DashboardTopCustomer[]> {
  const params = buildParams(opts);
  params.append('period_mode', periodMode);
  const response = await api.get<ApiResponse<DashboardTopCustomer[]>>(
    `/api/dashboard/top-customers?${params}`
  );
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to fetch top customers');
  }
  return response.data.data;
}

export async function getInvoicesSummary(opts: DashboardOpts): Promise<DashboardInvoicesSummary> {
  const params = buildParams(opts);
  const response = await api.get<ApiResponse<DashboardInvoicesSummary>>(
    `/api/dashboard/invoices-summary?${params}`
  );
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to fetch invoices summary');
  }
  return response.data.data;
}

export async function getActiveSubscribers(opts: DashboardOpts): Promise<DashboardActiveSubscribers> {
  const params = buildParams(opts);
  const response = await api.get<ApiResponse<DashboardActiveSubscribers>>(
    `/api/dashboard/active-subscribers?${params}`
  );
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to fetch active subscribers');
  }
  return response.data.data;
}

export async function getSuccessfulPayments(opts: DashboardOpts): Promise<DashboardSuccessfulPayments> {
  const params = buildParams(opts);
  const response = await api.get<ApiResponse<DashboardSuccessfulPayments>>(
    `/api/dashboard/successful-payments?${params}`
  );
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to fetch successful payments');
  }
  return response.data.data;
}

export async function getSpendPerCustomer(opts: DashboardOpts): Promise<DashboardSpendPerCustomer> {
  const params = buildParams(opts);
  const response = await api.get<ApiResponse<DashboardSpendPerCustomer>>(
    `/api/dashboard/spend-per-customer?${params}`
  );
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to fetch spend per customer');
  }
  return response.data.data;
}

export async function getRevenueRetention(): Promise<DashboardRevenueRetention> {
  const response = await api.get<ApiResponse<DashboardRevenueRetention>>(
    `/api/dashboard/revenue-retention`
  );
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to fetch revenue retention');
  }
  return response.data.data;
}

export async function getRevenueSummary(opts: DashboardOpts): Promise<RevenueSummaryData> {
  const params = buildParams(opts);
  const response = await api.get<ApiResponse<RevenueSummaryData>>(
    `/api/dashboard/revenue-summary?${params}`
  );
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to fetch revenue summary');
  }
  return response.data.data;
}

export async function getCustomerMovement(opts: DashboardOpts): Promise<CustomerMovementData> {
  const params = buildParams(opts);
  const response = await api.get<ApiResponse<CustomerMovementData>>(
    `/api/dashboard/customer-movement?${params}`
  );
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to fetch customer movement');
  }
  return response.data.data;
}

export async function getTrialFunnel(opts: DashboardOpts): Promise<TrialFunnelMonth[]> {
  const params = buildParams(opts);
  const response = await api.get<ApiResponse<TrialFunnelMonth[]>>(
    `/api/dashboard/trial-funnel?${params}`
  );
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to fetch trial funnel');
  }
  return response.data.data;
}

export async function getTrialPipeline(): Promise<TrialPipelineData> {
  const response = await api.get<ApiResponse<TrialPipelineData>>(
    '/api/dashboard/trial-pipeline'
  );
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to fetch trial pipeline');
  }
  return response.data.data;
}

export async function getTrialDetail(subscriptionId: string): Promise<TrialDetailData> {
  const response = await api.get<ApiResponse<TrialDetailData>>(
    `/api/dashboard/trial-detail/${encodeURIComponent(subscriptionId)}`
  );
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to fetch trial detail');
  }
  return response.data.data;
}
