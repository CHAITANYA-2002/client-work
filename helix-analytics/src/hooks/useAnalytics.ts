import { useState, useEffect, useCallback } from 'react';
import * as analyticsApi from '../api/analytics';
import type {
  AnalyticsSummary,
  TimeSeriesData,
  CohortData,
  BreakdownData,
  HealthStatus,
  AnalyticsFilters,
  SelectOption,
  BillingInterval,
  OneTimePaymentsSummary,
} from '../types';

// Default filters
const defaultFilters: AnalyticsFilters = {
  dateFrom: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), // 30 days ago
  dateTo: new Date(),
  productId: null,
  priceId: null,
  currency: 'usd',
  interval: 'daily',
  billingInterval: 'all',
  trialOnly: false,
};

/**
 * Hook for managing analytics filters
 */
export function useFilters() {
  const [filters, setFilters] = useState<AnalyticsFilters>(defaultFilters);

  const updateFilter = useCallback(
    <K extends keyof AnalyticsFilters>(key: K, value: AnalyticsFilters[K]) => {
      setFilters((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  const resetFilters = useCallback(() => {
    setFilters(defaultFilters);
  }, []);

  return { filters, updateFilter, resetFilters, setFilters };
}

/**
 * Hook for fetching analytics summary
 */
export function useSummary(filters: AnalyticsFilters, billingInterval?: BillingInterval) {
  const [data, setData] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Use billingInterval from param or from filters
  const effectiveBillingInterval = billingInterval || filters.billingInterval || 'all';

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await analyticsApi.getSummary(
        filters.dateFrom,
        filters.dateTo,
        filters.currency,
        effectiveBillingInterval
      );
      setData(result);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [filters.dateFrom, filters.dateTo, filters.currency, effectiveBillingInterval]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}

/**
 * Hook for fetching time series data
 */
export function useTimeSeries(
  metric: string,
  filters: AnalyticsFilters,
  billingInterval?: BillingInterval
) {
  const [data, setData] = useState<TimeSeriesData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const effectiveInterval = billingInterval || filters.billingInterval || 'all';

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await analyticsApi.getTimeSeries(
        metric,
        filters.interval,
        filters.dateFrom,
        filters.dateTo,
        filters.currency,
        effectiveInterval
      );
      setData(result);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [metric, filters.interval, filters.dateFrom, filters.dateTo, filters.currency, effectiveInterval]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}

/**
 * Hook for fetching cohort data
 */
export function useCohorts(
  cohortType: 'trial' | 'signup' = 'trial',
  currency?: 'usd' | 'inr',
  billingInterval?: BillingInterval
) {
  const [data, setData] = useState<CohortData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await analyticsApi.getCohorts(cohortType, 12, currency, billingInterval);
      setData(result);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [cohortType, currency, billingInterval]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}

/**
 * Hook for fetching breakdown data
 */
export function useBreakdown(
  dimension: 'product' | 'plan' | 'currency' | 'interval',
  filters: AnalyticsFilters,
  billingInterval?: BillingInterval
) {
  const [data, setData] = useState<BreakdownData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const effectiveInterval = billingInterval || filters.billingInterval || 'all';

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await analyticsApi.getBreakdown(
        dimension,
        filters.dateFrom,
        filters.dateTo,
        filters.currency,
        effectiveInterval
      );
      setData(result);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [dimension, filters.dateFrom, filters.dateTo, filters.currency, effectiveInterval]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}

/**
 * Hook for fetching trial funnel data
 */
export function useTrials(
  filters: AnalyticsFilters,
  currency?: 'usd' | 'inr',
  billingInterval?: BillingInterval
) {
  const [data, setData] = useState<{
    trials_started: number;
    currently_in_trial: number;
    converted: number;
    churned_during_trial: number;
    conversion_rate: number;
    conversion_by_week: Array<{ week: string; started: number; converted: number }>;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await analyticsApi.getTrials(
        filters.dateFrom,
        filters.dateTo,
        currency,
        billingInterval
      );
      setData(result);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [filters.dateFrom, filters.dateTo, currency, billingInterval]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}

/**
 * Hook for fetching health status
 */
export function useHealth() {
  const [data, setData] = useState<HealthStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const result = await analyticsApi.getHealth();
      setData(result);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    // Poll every 60 seconds
    const interval = setInterval(fetchData, 60000);
    return () => clearInterval(interval);
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}

/**
 * Hook for fetching filter options
 */
export function useFilterOptions() {
  const [products, setProducts] = useState<SelectOption[]>([]);
  const [prices, setPrices] = useState<SelectOption[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchProducts = useCallback(async () => {
    try {
      const result = await analyticsApi.getProducts();
      setProducts(result);
    } catch (err) {
      console.error('Failed to fetch products:', err);
    }
  }, []);

  const fetchPrices = useCallback(async (productId?: string) => {
    try {
      const result = await analyticsApi.getPrices(productId);
      setPrices(result);
    } catch (err) {
      console.error('Failed to fetch prices:', err);
    }
  }, []);

  useEffect(() => {
    Promise.all([fetchProducts(), fetchPrices()]).finally(() => {
      setLoading(false);
    });
  }, [fetchProducts, fetchPrices]);

  return { products, prices, loading, fetchPrices };
}

/**
 * Hook for fetching one-time payments
 */
export function useOneTimePayments(filters: AnalyticsFilters) {
  const [data, setData] = useState<OneTimePaymentsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await analyticsApi.getOneTimePayments(
        filters.dateFrom,
        filters.dateTo,
        filters.currency
      );
      setData(result);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [filters.dateFrom, filters.dateTo, filters.currency]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}

/**
 * Combined hook for all dashboard data
 */
export function useDashboard() {
  const { filters, updateFilter, resetFilters } = useFilters();
  const summary = useSummary(filters);
  const health = useHealth();
  const filterOptions = useFilterOptions();

  const refetchAll = useCallback(() => {
    summary.refetch();
    health.refetch();
  }, [summary, health]);

  return {
    filters,
    updateFilter,
    resetFilters,
    summary,
    health,
    filterOptions,
    refetchAll,
  };
}
