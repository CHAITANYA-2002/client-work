import { useState, useEffect, useCallback } from 'react';
import { getSyncStatus, getSyncHistory } from '../api/sync';
import type { SyncStatusEntry, SyncHistory } from '../api/sync';

/**
 * Hook for fetching current sync status
 */
export function useSyncStatus() {
  const [data, setData] = useState<SyncStatusEntry[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getSyncStatus();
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

/**
 * Hook for fetching sync history (status + reconciliation)
 */
export function useSyncHistory(days: number = 30) {
  const [data, setData] = useState<SyncHistory | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getSyncHistory(days);
      setData(result);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}
