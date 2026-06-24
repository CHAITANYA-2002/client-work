import api from '../services/api';
import type { ApiResponse, LiveChatSummary } from '../types';

/**
 * Get aggregated live chat analytics (reads from DB, sub-100ms)
 */
export async function getLiveChatSummary(
  dateFrom?: Date | null,
  dateTo?: Date | null,
  granularity: 'daily' | 'weekly' | 'monthly' = 'daily'
): Promise<LiveChatSummary> {
  const params = new URLSearchParams();
  if (dateFrom) params.append('date_from', dateFrom.toISOString().split('T')[0]);
  if (dateTo) params.append('date_to', dateTo.toISOString().split('T')[0]);
  params.append('granularity', granularity);

  const response = await api.get<ApiResponse<LiveChatSummary>>(
    `/live-chat/summary?${params}`
  );

  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to fetch live chat analytics');
  }

  return response.data.data;
}

/**
 * Trigger an incremental SalesIQ sync (chats + feedbacks)
 */
export async function triggerSalesIQSync(): Promise<{ chats: number; feedbacks: number; failures: string[] }> {
  const response = await api.post('/sync/salesiq');
  return response.data.data;
}

/**
 * Trigger a full SalesIQ backfill (fire-and-forget)
 */
export async function triggerSalesIQBackfill(days: number = 365): Promise<void> {
  await api.post(`/sync/salesiq-backfill?days=${days}`);
}
