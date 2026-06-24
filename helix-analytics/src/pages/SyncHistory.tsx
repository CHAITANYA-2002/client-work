import { useState, useCallback } from 'react';
import { useSyncStatus, useSyncHistory } from '../hooks/useSyncHistory';
import { triggerActiveSync } from '../api/analytics';

function formatISTDateTime(isoString: string | null): string {
  if (!isoString) return 'Never';
  return new Date(isoString).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

function formatDuration(ms: number): string {
  if (!ms) return '—';
  if (ms < 1000) return `${ms}ms`;
  const seconds = (ms / 1000).toFixed(1);
  if (ms < 60000) return `${seconds}s`;
  const minutes = Math.floor(ms / 60000);
  const remainingSeconds = ((ms % 60000) / 1000).toFixed(0);
  return `${minutes}m ${remainingSeconds}s`;
}

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    completed: 'bg-emerald-100 text-emerald-700',
    success: 'bg-emerald-100 text-emerald-700',
    in_progress: 'bg-primary-100 text-primary-700',
    partial: 'bg-primary-100 text-primary-700',
    failed: 'bg-rose-100 text-rose-700',
  };

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${colors[status] || 'bg-neutral-100 text-neutral-600'}`}>
      {status === 'completed' || status === 'success' ? '✓' : status === 'failed' ? '✗' : '●'}{' '}
      {status}
    </span>
  );
}

function formatEntityName(entity: string): string {
  return entity
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function SyncHistory() {
  const { data: syncStatus, loading: statusLoading, refetch: refetchStatus } = useSyncStatus();
  const { data: history, loading: historyLoading, refetch: refetchHistory } = useSyncHistory(30);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const handleSync = useCallback(async () => {
    setActionLoading('active');
    try {
      await triggerActiveSync();
      // Refresh data after sync
      refetchStatus();
      refetchHistory();
    } catch (err) {
      console.error('Sync failed:', err);
    } finally {
      setActionLoading(null);
    }
  }, [refetchStatus, refetchHistory]);

  return (
    <div className="p-6 space-y-6">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">Sync Status</h1>
          <p className="text-sm text-neutral-500 mt-1">
            Monitor Stripe data synchronization and reconciliation
          </p>
        </div>
        <button
          onClick={handleSync}
          disabled={actionLoading !== null}
          className="px-4 py-2 text-sm font-medium rounded-lg bg-neutral-100 text-neutral-700 hover:bg-neutral-200 transition-colors disabled:opacity-50"
        >
          {actionLoading === 'active' ? (
            <span className="flex items-center gap-2">
              <svg className="w-4 h-4 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              Syncing...
            </span>
          ) : (
            'Active Sync'
          )}
        </button>
      </div>

      {/* Sync Status Table */}
      <div className="bg-white rounded-xl border border-neutral-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-100">
          <h2 className="text-lg font-semibold text-neutral-900">Current Sync Status</h2>
          <p className="text-xs text-neutral-500 mt-0.5">Latest sync state per entity type</p>
        </div>

        {statusLoading ? (
          <div className="p-8 text-center">
            <div className="w-8 h-8 border-3 border-primary-400 border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
            <p className="text-sm text-neutral-500">Loading sync status...</p>
          </div>
        ) : !syncStatus || syncStatus.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm text-neutral-500">No sync data yet. Run a sync to get started.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse border border-neutral-300">
              <thead>
                <tr className="bg-neutral-100 border-b border-neutral-300 text-left text-xs font-semibold text-neutral-600 uppercase tracking-wider">
                  <th className="border border-neutral-300 px-4 py-3">Entity</th>
                  <th className="border border-neutral-300 px-4 py-3">Last Sync</th>
                  <th className="border border-neutral-300 px-4 py-3 text-right">Records</th>
                  <th className="border border-neutral-300 px-4 py-3 text-right">Duration</th>
                  <th className="border border-neutral-300 px-4 py-3">Status</th>
                  <th className="border border-neutral-300 px-4 py-3">Error</th>
                </tr>
              </thead>
              <tbody>
                {syncStatus.map((entry) => (
                  <tr key={entry.entity_type} className="even:bg-neutral-50/70 hover:bg-primary-50 transition-colors">
                    <td className="border border-neutral-200 px-4 py-3 text-sm font-medium text-neutral-900">
                      {formatEntityName(entry.entity_type)}
                    </td>
                    <td className="border border-neutral-200 px-4 py-3 text-sm text-neutral-600">
                      {formatISTDateTime(entry.last_sync_at)}
                    </td>
                    <td className="border border-neutral-200 px-4 py-3 text-sm text-neutral-600 text-right font-mono">
                      {entry.records_synced.toLocaleString()}
                    </td>
                    <td className="border border-neutral-200 px-4 py-3 text-sm text-neutral-600 text-right font-mono">
                      {formatDuration(entry.sync_duration_ms)}
                    </td>
                    <td className="border border-neutral-200 px-4 py-3">
                      <StatusBadge status={entry.status} />
                    </td>
                    <td className="border border-neutral-200 px-4 py-3 text-sm text-rose-600 max-w-[200px] truncate">
                      {entry.error_message || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Reconciliation History */}
      <div className="bg-white rounded-xl border border-neutral-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-100">
          <h2 className="text-lg font-semibold text-neutral-900">Reconciliation History</h2>
          <p className="text-xs text-neutral-500 mt-0.5">Daily comparison between Stripe and local database (last 30 days)</p>
        </div>

        {historyLoading ? (
          <div className="p-8 text-center">
            <div className="w-8 h-8 border-3 border-primary-400 border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
            <p className="text-sm text-neutral-500">Loading reconciliation history...</p>
          </div>
        ) : !history?.reconciliation || history.reconciliation.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm text-neutral-500">No reconciliation history yet. Daily reconciliation runs automatically.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse border border-neutral-300">
              <thead>
                <tr className="bg-neutral-100 border-b border-neutral-300 text-left text-xs font-semibold text-neutral-600 uppercase tracking-wider">
                  <th className="border border-neutral-300 px-4 py-3">Date</th>
                  <th className="border border-neutral-300 px-4 py-3">Entity</th>
                  <th className="border border-neutral-300 px-4 py-3 text-right">Stripe Count</th>
                  <th className="border border-neutral-300 px-4 py-3 text-right">Local Count</th>
                  <th className="border border-neutral-300 px-4 py-3 text-right">Discrepancy</th>
                  <th className="border border-neutral-300 px-4 py-3 text-right">Fixes</th>
                  <th className="border border-neutral-300 px-4 py-3 text-right">Duration</th>
                  <th className="border border-neutral-300 px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {history.reconciliation.map((entry, idx) => (
                  <tr key={`${entry.run_date}-${entry.entity_type}-${idx}`} className="even:bg-neutral-50/70 hover:bg-primary-50 transition-colors">
                    <td className="border border-neutral-200 px-4 py-3 text-sm text-neutral-600">
                      {new Date(entry.run_date).toLocaleDateString()}
                    </td>
                    <td className="border border-neutral-200 px-4 py-3 text-sm font-medium text-neutral-900">
                      {formatEntityName(entry.entity_type)}
                    </td>
                    <td className="border border-neutral-200 px-4 py-3 text-sm text-neutral-600 text-right font-mono">
                      {entry.stripe_count === -1 ? '—' : entry.stripe_count.toLocaleString()}
                    </td>
                    <td className="border border-neutral-200 px-4 py-3 text-sm text-neutral-600 text-right font-mono">
                      {entry.local_count.toLocaleString()}
                    </td>
                    <td className="border border-neutral-200 px-4 py-3 text-sm text-right font-mono">
                      <span className={entry.discrepancy > 0 ? 'text-primary-600 font-medium' : 'text-neutral-600'}>
                        {entry.discrepancy}
                      </span>
                    </td>
                    <td className="border border-neutral-200 px-4 py-3 text-sm text-right font-mono">
                      <span className={entry.fixes_applied > 0 ? 'text-blue-600 font-medium' : 'text-neutral-600'}>
                        {entry.fixes_applied}
                      </span>
                    </td>
                    <td className="border border-neutral-200 px-4 py-3 text-sm text-neutral-600 text-right font-mono">
                      {formatDuration(entry.duration_ms)}
                    </td>
                    <td className="border border-neutral-200 px-4 py-3">
                      <StatusBadge status={entry.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
