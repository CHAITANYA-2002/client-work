import { useState, useEffect, useCallback, useRef } from 'react';
import {
  getContactDetail,
  getContactSubscriptions,
  getContactInvoices,
  getContactActivities,
  getContactTasks,
  getContactTriggers,
  getContactChats,
  getContactCases,
  getCaseDetail,
  getDailyOpsStats as fetchDailyOpsStats,
  getTriggerMasters,
  getCaseJourneySteps,
} from '../api/crm';
import type {
  ContactDetail,
  ContactSubscription,
  ContactInvoice,
  CrmActivity,
  CrmTask,
  CrmCaseTrigger,
  CrmCase,
  CaseTriggerMaster,
  DailyOpsStats,
  CustomerChat,
  CrmTaskStatus,
  PaginationMeta,
  CaseJourneyStep,
} from '../types';

// ========== useContactDetail ==========

export function useContactDetail(contactId: number) {
  const [data, setData] = useState<ContactDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const fetchCounterRef = useRef(0);

  const fetch = useCallback(async () => {
    const fetchId = ++fetchCounterRef.current;
    setLoading(true);
    setError(null);
    try {
      const result = await getContactDetail(contactId);
      if (fetchCounterRef.current === fetchId) {
        setData(result);
      }
    } catch (err) {
      if (fetchCounterRef.current === fetchId) {
        setError(err instanceof Error ? err.message : 'Failed to load contact');
      }
    } finally {
      if (fetchCounterRef.current === fetchId) {
        setLoading(false);
      }
    }
  }, [contactId]);

  useEffect(() => { fetch(); }, [fetch]);

  return { data, loading, error, refetch: fetch };
}

// ========== useContactSubscriptions ==========

export function useContactSubscriptions(contactId: number) {
  const [data, setData] = useState<ContactSubscription[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getContactSubscriptions(contactId);
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load subscriptions');
    } finally {
      setLoading(false);
    }
  }, [contactId]);

  useEffect(() => { fetch(); }, [fetch]);

  return { data, loading, error, refetch: fetch };
}

// ========== useContactInvoices ==========

export function useContactInvoices(contactId: number) {
  const [data, setData] = useState<ContactInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pagination, setPagination] = useState<PaginationMeta>({ page: 1, page_size: 25, total_count: 0, total_pages: 0 });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const fetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getContactInvoices(contactId, page, pageSize);
      setData(result.data);
      setPagination(result.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load invoices');
    } finally {
      setLoading(false);
    }
  }, [contactId, page, pageSize]);

  useEffect(() => { fetch(); }, [fetch]);

  const handleSetPageSize = useCallback((size: number) => {
    setPageSize(size);
    setPage(1);
  }, []);

  return { data, loading, error, pagination, page, pageSize, setPage, setPageSize: handleSetPageSize, refetch: fetch };
}

// ========== useContactActivities ==========

export function useContactActivities(contactId: number) {
  const [data, setData] = useState<CrmActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pagination, setPagination] = useState<PaginationMeta>({ page: 1, page_size: 25, total_count: 0, total_pages: 0 });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const fetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getContactActivities(contactId, page, pageSize);
      setData(result.data);
      setPagination(result.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load activities');
    } finally {
      setLoading(false);
    }
  }, [contactId, page, pageSize]);

  useEffect(() => { fetch(); }, [fetch]);

  const handleSetPageSize = useCallback((size: number) => {
    setPageSize(size);
    setPage(1);
  }, []);

  return { data, loading, error, pagination, page, pageSize, setPage, setPageSize: handleSetPageSize, refetch: fetch };
}

// ========== useContactTasks ==========

export function useContactTasks(contactId: number, statusFilter?: CrmTaskStatus) {
  const [data, setData] = useState<CrmTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getContactTasks(contactId, statusFilter);
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tasks');
    } finally {
      setLoading(false);
    }
  }, [contactId, statusFilter]);

  useEffect(() => { fetch(); }, [fetch]);

  return { data, loading, error, refetch: fetch };
}

// ========== useContactChats ==========

export function useContactChats(contactId: number) {
  const [data, setData] = useState<CustomerChat[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pagination, setPagination] = useState<PaginationMeta>({ page: 1, page_size: 25, total_count: 0, total_pages: 0 });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const fetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getContactChats(contactId, page, pageSize);
      setData(result.data);
      setPagination(result.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load chats');
    } finally {
      setLoading(false);
    }
  }, [contactId, page, pageSize]);

  useEffect(() => { fetch(); }, [fetch]);

  const handleSetPageSize = useCallback((size: number) => {
    setPageSize(size);
    setPage(1);
  }, []);

  return { data, loading, error, pagination, page, pageSize, setPage, setPageSize: handleSetPageSize, refetch: fetch };
}

// ========== useContactTriggers ==========

export function useContactTriggers(contactId: number, includeResolved?: boolean) {
  const [data, setData] = useState<CrmCaseTrigger[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getContactTriggers(contactId, includeResolved);
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load case triggers');
    } finally {
      setLoading(false);
    }
  }, [contactId, includeResolved]);

  useEffect(() => { fetch(); }, [fetch]);

  return { data, loading, error, refetch: fetch };
}

// ========== useTriggerMasters ==========

export function useTriggerMasters() {
  const [data, setData] = useState<CaseTriggerMaster[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getTriggerMasters();
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load trigger masters');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetch(); }, [fetch]);

  return { data, loading, error, refetch: fetch };
}

// ========== useContactCases ==========

export function useContactCases(contactId: number) {
  const [data, setData] = useState<CrmCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getContactCases(contactId);
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load cases');
    } finally {
      setLoading(false);
    }
  }, [contactId]);

  useEffect(() => { fetch(); }, [fetch]);

  return { data, loading, error, refetch: fetch };
}

// ========== useCaseDetail ==========

export function useCaseDetail(caseId: number | null) {
  const [data, setData] = useState<CrmCase | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fetchCounterRef = useRef(0);

  const fetch = useCallback(async () => {
    if (!caseId) { setData(null); return; }
    const fetchId = ++fetchCounterRef.current;
    setLoading(true);
    setError(null);
    try {
      const result = await getCaseDetail(caseId);
      if (fetchCounterRef.current === fetchId) setData(result);
    } catch (err) {
      if (fetchCounterRef.current === fetchId) {
        setError(err instanceof Error ? err.message : 'Failed to load case');
      }
    } finally {
      if (fetchCounterRef.current === fetchId) setLoading(false);
    }
  }, [caseId]);

  useEffect(() => { fetch(); }, [fetch]);

  return { data, loading, error, refetch: fetch };
}

// ========== useDailyOpsStats ==========

export function useDailyOpsStats(currency?: string) {
  const [data, setData] = useState<DailyOpsStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchDailyOpsStats(currency);
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load stats');
    } finally {
      setLoading(false);
    }
  }, [currency]);

  useEffect(() => { fetch(); }, [fetch]);

  return { data, loading, error, refetch: fetch };
}

// ========== useCaseJourney ==========

export function useCaseJourney(caseId: number | null) {
  const [data, setData] = useState<CaseJourneyStep[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetch = useCallback(async () => {
    if (!caseId) { setData([]); return; }
    setLoading(true);
    setError(null);
    try {
      const result = await getCaseJourneySteps(caseId);
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load journey steps');
    } finally {
      setLoading(false);
    }
  }, [caseId]);

  useEffect(() => { fetch(); }, [fetch]);

  return { data, loading, error, refetch: fetch };
}
