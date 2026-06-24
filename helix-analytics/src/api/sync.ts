import api from './analytics';
import type { ApiResponse } from '../types';

// ── Types ──────────────────────────────────────────────────────────────

export interface SyncStatusEntry {
  entity_type: string;
  last_sync_at: string | null;
  records_synced: number;
  sync_duration_ms: number;
  status: string;
  error_message: string | null;
  updated_at: string;
}

export interface ReconciliationEntry {
  run_date: string;
  entity_type: string;
  stripe_count: number;
  local_count: number;
  discrepancy: number;
  fixes_applied: number;
  status: string;
  duration_ms: number;
}

export interface SyncHistory {
  sync_status: SyncStatusEntry[];
  reconciliation: ReconciliationEntry[];
}

// ── API functions ──────────────────────────────────────────────────────

/**
 * Get current sync status for all entity types
 */
export async function getSyncStatus(): Promise<SyncStatusEntry[]> {
  const response = await api.get<ApiResponse<SyncStatusEntry[]>>('/api/sync/status');

  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to fetch sync status');
  }

  return response.data.data;
}

/**
 * Get sync history (sync status + reconciliation log)
 */
export async function getSyncHistory(days: number = 30): Promise<SyncHistory> {
  const params = new URLSearchParams();
  params.append('days', days.toString());

  const response = await api.get<ApiResponse<SyncHistory>>(
    `/api/sync/history?${params}`
  );

  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to fetch sync history');
  }

  return response.data.data;
}
