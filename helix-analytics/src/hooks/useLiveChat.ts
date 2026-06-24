import { useState, useEffect, useCallback } from 'react';
import { getLiveChatSummary } from '../api/liveChat';
import type { LiveChatSummary } from '../types';

export function useLiveChatAnalytics(
  dateFrom: Date | null,
  dateTo: Date | null,
  granularity: 'daily' | 'weekly' | 'monthly' = 'daily'
) {
  const [data, setData] = useState<LiveChatSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getLiveChatSummary(dateFrom, dateTo, granularity);
      setData(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to fetch live chat analytics';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [dateFrom?.getTime(), dateTo?.getTime(), granularity]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}
