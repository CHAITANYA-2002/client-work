import { useState, useEffect, useCallback } from 'react';
import * as dashboardApi from '../api/dashboard';
import type {
  BillingInterval,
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
  TrialFunnelMonth,
  TrialPipelineData,
  TrialDetailData,
} from '../types';

/**
 * Common params for all dashboard hooks
 */
interface DashboardHookParams {
  dateFrom?: Date | null;
  dateTo?: Date | null;
  currency: 'usd' | 'inr';
  granularity: 'daily' | 'weekly' | 'monthly';
  billingInterval: BillingInterval;
}

/**
 * Generic hook factory for dashboard metrics
 */
function useDashboardMetric<T>(
  fetchFn: (opts: DashboardHookParams) => Promise<T>,
  params: DashboardHookParams,
  deps: unknown[]
) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchFn(params);
      setData(result);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}

// ─── Individual Hooks ───────────────────────────────────────────────

export function usePaymentsSummary(params: DashboardHookParams) {
  return useDashboardMetric<DashboardPaymentsSummary>(
    dashboardApi.getPaymentsSummary,
    params,
    [params.dateFrom?.getTime(), params.dateTo?.getTime(), params.currency, params.billingInterval]
  );
}

export function useGrossVolume(params: DashboardHookParams) {
  return useDashboardMetric<DashboardVolume>(
    dashboardApi.getGrossVolume,
    params,
    [params.dateFrom?.getTime(), params.dateTo?.getTime(), params.currency, params.granularity, params.billingInterval]
  );
}

export function useNetVolume(params: DashboardHookParams) {
  return useDashboardMetric<DashboardVolume>(
    dashboardApi.getNetVolume,
    params,
    [params.dateFrom?.getTime(), params.dateTo?.getTime(), params.currency, params.granularity, params.billingInterval]
  );
}

export function useFailedPayments(params: DashboardHookParams) {
  return useDashboardMetric<DashboardFailedPayment[]>(
    dashboardApi.getFailedPayments,
    params,
    [params.dateFrom?.getTime(), params.dateTo?.getTime(), params.currency, params.billingInterval]
  );
}

export function useNewCustomers(params: DashboardHookParams) {
  return useDashboardMetric<DashboardNewCustomers>(
    dashboardApi.getNewCustomers,
    params,
    [params.dateFrom?.getTime(), params.dateTo?.getTime(), params.currency, params.granularity, params.billingInterval]
  );
}

export function useTopCustomers(params: DashboardHookParams, periodMode: 'all_time' | 'this_period') {
  const [data, setData] = useState<DashboardTopCustomer[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await dashboardApi.getTopCustomers(params, periodMode);
      setData(result);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [params.dateFrom?.getTime(), params.dateTo?.getTime(), params.currency, params.billingInterval, periodMode]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}

export function useInvoicesSummary(params: DashboardHookParams) {
  return useDashboardMetric<DashboardInvoicesSummary>(
    dashboardApi.getInvoicesSummary,
    params,
    [params.dateFrom?.getTime(), params.dateTo?.getTime(), params.currency, params.billingInterval]
  );
}

export function useActiveSubscribers(params: DashboardHookParams) {
  return useDashboardMetric<DashboardActiveSubscribers>(
    dashboardApi.getActiveSubscribers,
    params,
    [params.dateFrom?.getTime(), params.dateTo?.getTime(), params.currency, params.granularity, params.billingInterval]
  );
}

export function useSuccessfulPayments(params: DashboardHookParams) {
  return useDashboardMetric<DashboardSuccessfulPayments>(
    dashboardApi.getSuccessfulPayments,
    params,
    [params.dateFrom?.getTime(), params.dateTo?.getTime(), params.currency, params.granularity, params.billingInterval]
  );
}

export function useSpendPerCustomer(params: DashboardHookParams) {
  return useDashboardMetric<DashboardSpendPerCustomer>(
    dashboardApi.getSpendPerCustomer,
    params,
    [params.dateFrom?.getTime(), params.dateTo?.getTime(), params.currency, params.granularity, params.billingInterval]
  );
}

export function useDashboardRevenueRetention() {
  const [data, setData] = useState<DashboardRevenueRetention | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await dashboardApi.getRevenueRetention();
      setData(result);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}

export function useRevenueSummary(params: DashboardHookParams) {
  return useDashboardMetric<RevenueSummaryData>(
    dashboardApi.getRevenueSummary,
    params,
    [params.dateFrom?.getTime(), params.dateTo?.getTime(), params.currency, params.billingInterval]
  );
}

export function useCustomerMovement(params: DashboardHookParams) {
  return useDashboardMetric<CustomerMovementData>(
    dashboardApi.getCustomerMovement,
    params,
    [params.dateFrom?.getTime(), params.dateTo?.getTime(), params.currency, params.billingInterval]
  );
}

export function useTrialFunnel(params: DashboardHookParams) {
  return useDashboardMetric<TrialFunnelMonth[]>(
    dashboardApi.getTrialFunnel,
    params,
    [params.currency, params.billingInterval]
  );
}

export function useTrialPipeline() {
  const [data, setData] = useState<TrialPipelineData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await dashboardApi.getTrialPipeline();
      setData(result);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}

export function useTrialDetail(subscriptionId: string | undefined) {
  const [data, setData] = useState<TrialDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    if (!subscriptionId) return;
    setLoading(true);
    setError(null);
    try {
      const result = await dashboardApi.getTrialDetail(subscriptionId);
      setData(result);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [subscriptionId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}
