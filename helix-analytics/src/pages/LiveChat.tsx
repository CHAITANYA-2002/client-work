import { useState } from 'react';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  LineChart, Line,
} from 'recharts';
import { useLiveChatAnalytics } from '../hooks/useLiveChat';
import type { LiveChatOperator } from '../types';

type Granularity = 'daily' | 'weekly' | 'monthly';
type OperatorSortField = 'name' | 'total_chats' | 'answered_chats' | 'missed_chats' | 'missed_rate' | 'avg_response_seconds' | 'avg_chat_duration_seconds';
type SortDirection = 'asc' | 'desc';

function formatDuration(seconds: number | null): string {
  if (seconds === null || seconds === undefined) return '-';
  const s = Math.round(seconds);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`;
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
}

function formatPct(value: number): string {
  return `${value.toFixed(1)}%`;
}

export default function LiveChat() {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const [dateFrom, setDateFrom] = useState<Date | null>(thirtyDaysAgo);
  const [dateTo, setDateTo] = useState<Date | null>(new Date());
  const [granularity, setGranularity] = useState<Granularity>('daily');
  const [opSortField, setOpSortField] = useState<OperatorSortField>('total_chats');
  const [opSortDir, setOpSortDir] = useState<SortDirection>('desc');

  const { data, loading, error, refetch } = useLiveChatAnalytics(dateFrom, dateTo, granularity);

  const isNotConfigured = error?.includes('not configured') || error?.includes('503');

  const handleOpSort = (field: OperatorSortField) => {
    if (opSortField === field) {
      setOpSortDir(opSortDir === 'asc' ? 'desc' : 'asc');
    } else {
      setOpSortField(field);
      setOpSortDir('desc');
    }
  };

  const sortedOperators = data?.operators
    ? [...data.operators].sort((a, b) => {
        const aVal = a[opSortField];
        const bVal = b[opSortField];
        if (aVal === null || aVal === undefined) return 1;
        if (bVal === null || bVal === undefined) return -1;
        if (typeof aVal === 'string' && typeof bVal === 'string') {
          return opSortDir === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
        }
        return opSortDir === 'asc'
          ? (aVal as number) - (bVal as number)
          : (bVal as number) - (aVal as number);
      })
    : [];

  const OpSortIcon = ({ field }: { field: OperatorSortField }) => {
    if (opSortField !== field) {
      return (
        <svg className="w-3.5 h-3.5 text-neutral-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4" />
        </svg>
      );
    }
    return opSortDir === 'asc' ? (
      <svg className="w-3.5 h-3.5 text-primary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
      </svg>
    ) : (
      <svg className="w-3.5 h-3.5 text-primary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
      </svg>
    );
  };

  // Not configured state
  if (!loading && isNotConfigured) {
    return (
      <div className="p-6">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-neutral-900">Live Chat Analytics</h1>
        </div>
        <div className="card-light p-8 text-center">
          <svg className="w-16 h-16 text-neutral-300 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
          </svg>
          <h2 className="text-lg font-semibold text-neutral-700 mb-2">Live Chat Analytics Not Configured</h2>
          <p className="text-neutral-500 max-w-md mx-auto">
            Zoho SalesIQ credentials are not set up yet. Add your Zoho Client ID, Client Secret, Refresh Token, and Screen Name to the server environment variables to enable this feature.
          </p>
        </div>
      </div>
    );
  }

  // Loading state (initial)
  if (loading && !data) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-primary-400 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-neutral-600">Loading live chat analytics...</p>
        </div>
      </div>
    );
  }

  // Error state (non-config)
  if (error && !data && !isNotConfigured) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-600 mb-4">{error}</p>
          <button onClick={refetch} className="px-4 py-2 bg-primary-500 text-white rounded-lg">
            Retry
          </button>
        </div>
      </div>
    );
  }

  const volume = data?.volume;
  const responseTimes = data?.response_times;
  const feedback = data?.feedback;

  return (
    <div className="p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">Live Chat Analytics</h1>
          <p className="text-neutral-600 mt-1">Zoho SalesIQ chat performance metrics</p>
        </div>
        <div className="flex items-center gap-3">
          {/* Date Range */}
          <div className="flex items-center gap-2 bg-white border border-neutral-200 rounded-lg px-3 py-1.5">
            <DatePicker
              selected={dateFrom}
              onChange={(date: Date | null) => setDateFrom(date)}
              selectsStart
              startDate={dateFrom}
              endDate={dateTo}
              maxDate={dateTo || undefined}
              placeholderText="From"
              className="w-28 text-sm focus:outline-none"
              dateFormat="MMM d, yyyy"
            />
            <span className="text-neutral-400">-</span>
            <DatePicker
              selected={dateTo}
              onChange={(date: Date | null) => setDateTo(date)}
              selectsEnd
              startDate={dateFrom}
              endDate={dateTo}
              minDate={dateFrom || undefined}
              placeholderText="To"
              className="w-28 text-sm focus:outline-none"
              dateFormat="MMM d, yyyy"
            />
          </div>
          {/* Granularity Toggle */}
          <div className="flex bg-neutral-100 rounded-lg p-0.5">
            {(['daily', 'weekly', 'monthly'] as Granularity[]).map((g) => (
              <button
                key={g}
                onClick={() => setGranularity(g)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  granularity === g
                    ? 'bg-white text-neutral-900 shadow-sm'
                    : 'text-neutral-500 hover:text-neutral-700'
                }`}
              >
                {g.charAt(0).toUpperCase() + g.slice(1)}
              </button>
            ))}
          </div>
          {/* Loading indicator */}
          {loading && (
            <div className="w-5 h-5 border-2 border-primary-400 border-t-transparent rounded-full animate-spin"></div>
          )}
        </div>
      </div>

      {/* ── Volume Section ────────────────────────────────────── */}
      <div className="grid grid-cols-4 gap-4 mb-6">
        <div className="card-light p-4">
          <p className="text-xs text-neutral-500 uppercase tracking-wide">Total Chats</p>
          <p className="text-2xl font-bold text-neutral-900 mt-1">{volume?.total_chats ?? 0}</p>
        </div>
        <div className="card-light p-4">
          <p className="text-xs text-neutral-500 uppercase tracking-wide">Answered</p>
          <p className="text-2xl font-bold text-emerald-600 mt-1">{volume?.answered_chats ?? 0}</p>
          {volume && volume.total_chats > 0 && (
            <p className="text-xs text-neutral-400 mt-0.5">
              {formatPct((volume.answered_chats / volume.total_chats) * 100)}
            </p>
          )}
        </div>
        <div className="card-light p-4">
          <p className="text-xs text-neutral-500 uppercase tracking-wide">Missed</p>
          <p className="text-2xl font-bold text-rose-600 mt-1">{volume?.missed_chats ?? 0}</p>
          {volume && volume.total_chats > 0 && (
            <p className="text-xs text-neutral-400 mt-0.5">
              {formatPct((volume.missed_chats / volume.total_chats) * 100)}
            </p>
          )}
        </div>
        <div className="card-light p-4">
          <p className="text-xs text-neutral-500 uppercase tracking-wide">Leave Messages</p>
          <p className="text-2xl font-bold text-primary-600 mt-1">{volume?.leave_messages ?? 0}</p>
        </div>
      </div>

      {/* Volume Chart */}
      {volume && volume.by_period.length > 0 && (
        <div className="card-light p-5 mb-6">
          <h3 className="text-sm font-semibold text-neutral-700 mb-4">Chat Volume Over Time</h3>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={volume.by_period}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" />
              <XAxis dataKey="period" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="answered" name="Answered" fill="#10b981" stackId="a" />
              <Bar dataKey="missed" name="Missed" fill="#f43f5e" stackId="a" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* ── Response Times Section ────────────────────────────── */}
      <div className="grid grid-cols-4 gap-4 mb-6">
        <div className="card-light p-4">
          <p className="text-xs text-neutral-500 uppercase tracking-wide">Avg First Response</p>
          <p className="text-2xl font-bold text-neutral-900 mt-1">
            {formatDuration(responseTimes?.avg_first_response_seconds ?? null)}
          </p>
        </div>
        <div className="card-light p-4">
          <p className="text-xs text-neutral-500 uppercase tracking-wide">Median First Response</p>
          <p className="text-2xl font-bold text-neutral-900 mt-1">
            {formatDuration(responseTimes?.median_first_response_seconds ?? null)}
          </p>
        </div>
        <div className="card-light p-4">
          <p className="text-xs text-neutral-500 uppercase tracking-wide">Avg Wait Duration</p>
          <p className="text-2xl font-bold text-neutral-900 mt-1">
            {formatDuration(responseTimes?.avg_wait_duration_seconds ?? null)}
          </p>
        </div>
        <div className="card-light p-4">
          <p className="text-xs text-neutral-500 uppercase tracking-wide">Avg Chat Duration</p>
          <p className="text-2xl font-bold text-neutral-900 mt-1">
            {formatDuration(responseTimes?.avg_chat_duration_seconds ?? null)}
          </p>
        </div>
      </div>

      {/* Response Times Chart */}
      {responseTimes && responseTimes.by_period.length > 0 && (
        <div className="card-light p-5 mb-6">
          <h3 className="text-sm font-semibold text-neutral-700 mb-4">Response Times Over Time (seconds)</h3>
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={responseTimes.by_period}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" />
              <XAxis dataKey="period" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(value: number) => formatDuration(value)} />
              <Legend />
              <Line type="monotone" dataKey="avg_first_response_seconds" name="First Response" stroke="#f59e0b" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="avg_wait_duration_seconds" name="Wait Duration" stroke="#6366f1" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="avg_chat_duration_seconds" name="Chat Duration" stroke="#10b981" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* ── Operator Performance Section ──────────────────────── */}
      {sortedOperators.length > 0 && (
        <div className="card-light overflow-hidden mb-6">
          <div className="p-4 border-b border-neutral-200">
            <h3 className="text-sm font-semibold text-neutral-700">Operator Performance</h3>
          </div>
          <table className="w-full border-collapse border border-neutral-300">
            <thead>
              <tr className="bg-neutral-100 border-b border-neutral-300">
                {([
                  { field: 'name' as OperatorSortField, label: 'Operator', align: 'left' },
                  { field: 'total_chats' as OperatorSortField, label: 'Total', align: 'right' },
                  { field: 'answered_chats' as OperatorSortField, label: 'Answered', align: 'right' },
                  { field: 'missed_chats' as OperatorSortField, label: 'Missed', align: 'right' },
                  { field: 'missed_rate' as OperatorSortField, label: 'Miss Rate', align: 'right' },
                  { field: 'avg_response_seconds' as OperatorSortField, label: 'Avg Response', align: 'right' },
                  { field: 'avg_chat_duration_seconds' as OperatorSortField, label: 'Avg Duration', align: 'right' },
                ]).map(({ field, label, align }) => (
                  <th
                    key={field}
                    className={`border border-neutral-300 px-4 py-3 text-xs font-semibold text-neutral-600 uppercase tracking-wider cursor-pointer hover:bg-neutral-200 text-${align}`}
                    onClick={() => handleOpSort(field)}
                  >
                    <div className={`flex items-center gap-1.5 ${align === 'right' ? 'justify-end' : ''}`}>
                      {label}
                      <OpSortIcon field={field} />
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sortedOperators.map((op: LiveChatOperator) => (
                <tr key={op.id} className="even:bg-neutral-50/70 hover:bg-primary-50 transition-colors">
                  <td className="border border-neutral-200 px-4 py-3">
                    <div>
                      <span className="font-medium text-neutral-900">{op.name}</span>
                      {op.email && (
                        <div className="text-xs text-neutral-500">{op.email}</div>
                      )}
                    </div>
                  </td>
                  <td className="border border-neutral-200 px-4 py-3 text-right font-semibold text-neutral-900">
                    {op.total_chats}
                  </td>
                  <td className="border border-neutral-200 px-4 py-3 text-right text-emerald-600 font-medium">
                    {op.answered_chats}
                  </td>
                  <td className="border border-neutral-200 px-4 py-3 text-right text-rose-600 font-medium">
                    {op.missed_chats}
                  </td>
                  <td className="border border-neutral-200 px-4 py-3 text-right">
                    <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${
                      op.missed_rate > 20 ? 'bg-rose-100 text-rose-700' :
                      op.missed_rate > 10 ? 'bg-primary-100 text-primary-700' :
                      'bg-emerald-100 text-emerald-700'
                    }`}>
                      {formatPct(op.missed_rate)}
                    </span>
                  </td>
                  <td className="border border-neutral-200 px-4 py-3 text-right text-neutral-700">
                    {formatDuration(op.avg_response_seconds)}
                  </td>
                  <td className="border border-neutral-200 px-4 py-3 text-right text-neutral-700">
                    {formatDuration(op.avg_chat_duration_seconds)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Feedback Section ──────────────────────────────────── */}
      {feedback && feedback.total_feedbacks > 0 && (
        <div className="grid grid-cols-2 gap-6 mb-6">
          {/* Rating Distribution */}
          <div className="card-light p-5">
            <h3 className="text-sm font-semibold text-neutral-700 mb-4">Feedback Ratings</h3>
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <span className="text-lg">Happy</span>
                <div className="flex-1 bg-neutral-100 rounded-full h-5 overflow-hidden">
                  <div
                    className="bg-emerald-500 h-full rounded-full transition-all"
                    style={{ width: `${feedback.happy_pct}%` }}
                  />
                </div>
                <span className="text-sm font-semibold text-neutral-700 w-16 text-right">
                  {feedback.happy} ({formatPct(feedback.happy_pct)})
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-lg">Neutral</span>
                <div className="flex-1 bg-neutral-100 rounded-full h-5 overflow-hidden">
                  <div
                    className="bg-primary-500 h-full rounded-full transition-all"
                    style={{ width: `${feedback.neutral_pct}%` }}
                  />
                </div>
                <span className="text-sm font-semibold text-neutral-700 w-16 text-right">
                  {feedback.neutral} ({formatPct(feedback.neutral_pct)})
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-lg">Sad</span>
                <div className="flex-1 bg-neutral-100 rounded-full h-5 overflow-hidden">
                  <div
                    className="bg-rose-500 h-full rounded-full transition-all"
                    style={{ width: `${feedback.sad_pct}%` }}
                  />
                </div>
                <span className="text-sm font-semibold text-neutral-700 w-16 text-right">
                  {feedback.sad} ({formatPct(feedback.sad_pct)})
                </span>
              </div>
            </div>
            <p className="text-xs text-neutral-400 mt-3">{feedback.total_feedbacks} total feedbacks</p>
          </div>

          {/* Recent Comments */}
          <div className="card-light p-5">
            <h3 className="text-sm font-semibold text-neutral-700 mb-4">Recent Comments</h3>
            {feedback.recent_comments.length > 0 ? (
              <div className="space-y-3 max-h-64 overflow-y-auto">
                {feedback.recent_comments.map((comment, i) => (
                  <div key={i} className="flex gap-3 text-sm">
                    <span className="flex-shrink-0">
                      {comment.rating === 'happy' ? (
                        <span className="inline-flex w-6 h-6 items-center justify-center bg-emerald-100 rounded-full text-xs">+</span>
                      ) : comment.rating === 'sad' ? (
                        <span className="inline-flex w-6 h-6 items-center justify-center bg-rose-100 rounded-full text-xs">-</span>
                      ) : (
                        <span className="inline-flex w-6 h-6 items-center justify-center bg-primary-100 rounded-full text-xs">~</span>
                      )}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-neutral-700">&quot;{comment.feedback}&quot;</p>
                      <p className="text-xs text-neutral-400 mt-0.5">
                        {comment.visitor_name || 'Visitor'}
                        {comment.attender_name && ` to ${comment.attender_name}`}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-neutral-400 text-sm">No comments yet</p>
            )}
          </div>
        </div>
      )}

      {/* ── Footer Meta ───────────────────────────────────────── */}
      {data?.meta && (
        <div className="text-xs text-neutral-400 text-right">
          Query: {data.meta.fetch_duration_ms}ms
          {data.meta.last_sync && (
            <> · Last synced: {new Date(data.meta.last_sync).toLocaleString('en-US', {
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}</>
          )}
        </div>
      )}
    </div>
  );
}
