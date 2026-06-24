import { useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTrialPipeline } from '../hooks/useDashboardMetrics';
import { useCurrency } from '../context/CurrencyContext';
import type { TrialPipelineRow, ActivationTrack, TrialOutcome } from '../types';

type Filter = 'all' | 'trialing' | 'converted' | 'churned' | 'past_due' | 'hot' | 'not_activated' | 'expiring_soon';
type SortKey = 'customer_name' | 'days_remaining' | 'total_api_calls' | 'plan_amount' | 'trial_day_number';

const ACTIVATION_BADGE: Record<ActivationTrack, { label: string; cls: string }> = {
  hot: { label: 'Hot Lead', cls: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300' },
  active: { label: 'Activated', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' },
  low: { label: 'Low Use', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' },
  none: { label: 'Not Activated', cls: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300' },
};

const API_BAR_COLORS: Record<ActivationTrack, string> = {
  hot: 'bg-violet-500',
  active: 'bg-emerald-500',
  low: 'bg-amber-500',
  none: 'bg-neutral-300 dark:bg-neutral-600',
};

const TRIAL_STATUS_BADGE: Record<TrialOutcome, { label: string; cls: string }> = {
  trialing: { label: 'Trialing', cls: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300' },
  converted: { label: 'Converted', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' },
  churned: { label: 'Churned', cls: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300' },
  past_due: { label: 'Past Due', cls: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300' },
};

function formatAmount(cents: number, currency: string | null): string {
  const amt = cents / 100;
  const sym = (currency || 'usd').toLowerCase() === 'inr' ? '₹' : '$';
  return `${sym}${amt.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function relativeDate(dateStr: string | null): { text: string; color: string } {
  if (!dateStr) return { text: '\u2014', color: 'text-neutral-300 dark:text-neutral-600' };
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const d = new Date(dateStr); d.setHours(0, 0, 0, 0);
  const diff = Math.round((today.getTime() - d.getTime()) / 86400000);
  if (diff === 0) return { text: 'Today', color: 'text-emerald-600 dark:text-emerald-400 font-medium' };
  if (diff === 1) return { text: '1d ago', color: 'text-neutral-700 dark:text-neutral-200' };
  if (diff <= 3) return { text: `${diff}d ago`, color: 'text-neutral-600 dark:text-neutral-300' };
  if (diff <= 7) return { text: `${diff}d ago`, color: 'text-amber-600 dark:text-amber-400' };
  return { text: `${diff}d ago`, color: 'text-rose-600 dark:text-rose-400' };
}

function followUpText(dateStr: string | null): { text: string; color: string } {
  if (!dateStr) return { text: '\u2014', color: 'text-neutral-300 dark:text-neutral-600' };
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const fup = new Date(dateStr); fup.setHours(0, 0, 0, 0);
  const diff = Math.round((fup.getTime() - today.getTime()) / 86400000);
  if (diff < 0) return { text: 'Overdue', color: 'text-rose-600 dark:text-rose-400 font-semibold' };
  if (diff === 0) return { text: 'Today', color: 'text-amber-600 dark:text-amber-400 font-medium' };
  if (diff === 1) return { text: 'Tomorrow', color: 'text-neutral-700 dark:text-neutral-200' };
  return { text: `In ${diff}d`, color: 'text-neutral-500 dark:text-neutral-400' };
}

export default function Trials() {
  const { data, loading, error, refetch } = useTrialPipeline();
  const { currencyLower } = useCurrency();
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('days_remaining');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const filter = (searchParams.get('filter') as Filter) || 'all';
  const setFilter = (f: Filter) => {
    const p = new URLSearchParams(searchParams);
    if (f === 'all') p.delete('filter'); else p.set('filter', f);
    setSearchParams(p, { replace: true });
  };

  // Currency-filtered pool
  const currencyTrials = useMemo(() => {
    if (!data) return [];
    return data.trials.filter(t => (t.currency || 'usd').toLowerCase() === currencyLower);
  }, [data, currencyLower]);

  const stats = useMemo(() => {
    const rows = currencyTrials;
    const trialingRows = rows.filter(r => r.trial_status === 'trialing');
    return {
      total_trials: rows.length,
      activated: trialingRows.filter(r => r.total_api_calls > 0).length,
      never_activated: trialingRows.filter(r => r.total_api_calls === 0).length,
      hot_leads: trialingRows.filter(r => r.activation_track === 'hot').length,
      expiring_soon: trialingRows.filter(r => r.days_remaining <= 3).length,
      trialing_count: trialingRows.length,
      converted_count: rows.filter(r => r.trial_status === 'converted').length,
      churned_count: rows.filter(r => r.trial_status === 'churned').length,
      past_due_count: rows.filter(r => r.trial_status === 'past_due').length,
    };
  }, [currencyTrials]);

  const maxCalls = useMemo(() => {
    return Math.max(1, ...currencyTrials.map(t => t.total_api_calls));
  }, [currencyTrials]);

  const filteredTrials = useMemo(() => {
    let result = [...currencyTrials];
    if (filter === 'trialing') result = result.filter(t => t.trial_status === 'trialing');
    if (filter === 'converted') result = result.filter(t => t.trial_status === 'converted');
    if (filter === 'churned') result = result.filter(t => t.trial_status === 'churned');
    if (filter === 'past_due') result = result.filter(t => t.trial_status === 'past_due');
    if (filter === 'hot') result = result.filter(t => t.activation_track === 'hot' && t.trial_status === 'trialing');
    if (filter === 'not_activated') result = result.filter(t => t.activation_track === 'none' && t.trial_status === 'trialing');
    if (filter === 'expiring_soon') result = result.filter(t => t.days_remaining <= 3 && t.trial_status === 'trialing');
    if (search) {
      const q = search.toLowerCase();
      result = result.filter(t =>
        (t.customer_name?.toLowerCase().includes(q)) ||
        (t.customer_email?.toLowerCase().includes(q)) ||
        (t.products?.toLowerCase().includes(q))
      );
    }
    return [...result].sort((a, b) => {
      let av: number | string = 0, bv: number | string = 0;
      switch (sortBy) {
        case 'customer_name': av = a.customer_name || ''; bv = b.customer_name || ''; break;
        case 'days_remaining': av = a.days_remaining; bv = b.days_remaining; break;
        case 'total_api_calls': av = a.total_api_calls; bv = b.total_api_calls; break;
        case 'plan_amount': av = a.plan_amount; bv = b.plan_amount; break;
        case 'trial_day_number': av = a.trial_day_number; bv = b.trial_day_number; break;
      }
      const cmp = typeof av === 'string' ? av.localeCompare(bv as string) : (av as number) - (bv as number);
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [currencyTrials, filter, search, sortBy, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (sortBy === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortBy(key); setSortDir('asc'); }
  };

  const sortIcon = (key: SortKey) => {
    if (sortBy !== key) return <span className="text-neutral-300 dark:text-neutral-600 ml-0.5">↕</span>;
    return <span className="text-primary-500 ml-0.5">{sortDir === 'asc' ? '↑' : '↓'}</span>;
  };

  const thClass = 'border border-neutral-200 dark:border-neutral-700 text-left px-2.5 py-1.5 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider cursor-pointer hover:bg-neutral-50 dark:hover:bg-neutral-700/50 whitespace-nowrap';
  const thClassRight = thClass.replace('text-left', 'text-right');
  const tdClass = 'border border-neutral-150 dark:border-neutral-700/50 px-2.5 py-1.5 text-xs';

  if (error) {
    return (
      <div className="p-4">
        <div className="card-light p-8 text-center">
          <p className="text-rose-600 dark:text-rose-400 mb-2">Failed to load trial pipeline</p>
          <button onClick={refetch} className="text-sm text-primary-500 hover:underline">Retry</button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4">
      {/* Row 1: Title + inline stats */}
      <div className="flex items-center gap-4 mb-2 flex-wrap">
        <h1 className="text-lg font-bold text-neutral-900 dark:text-neutral-100">Trial Pipeline</h1>
        {stats && (
          <div className="flex items-center gap-1 text-xs">
            <button onClick={() => setFilter('all')} className="px-1.5 py-0.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors">
              <span className="text-neutral-500">Total</span>{' '}
              <span className="font-bold text-neutral-900 dark:text-neutral-100">{stats.total_trials}</span>
            </button>
            <span className="text-neutral-300 dark:text-neutral-600">&middot;</span>
            <button onClick={() => setFilter('trialing')} className="px-1.5 py-0.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors">
              <span className="text-neutral-500">Trialing</span>{' '}
              <span className="font-bold text-blue-600 dark:text-blue-400">{stats.trialing_count}</span>
            </button>
            <span className="text-neutral-300 dark:text-neutral-600">&middot;</span>
            <button onClick={() => setFilter('converted')} className="px-1.5 py-0.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors">
              <span className="text-neutral-500">Converted</span>{' '}
              <span className="font-bold text-emerald-600 dark:text-emerald-400">{stats.converted_count}</span>
            </button>
            <span className="text-neutral-300 dark:text-neutral-600">&middot;</span>
            <button onClick={() => setFilter('churned')} className="px-1.5 py-0.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors">
              <span className="text-neutral-500">Churned</span>{' '}
              <span className="font-bold text-rose-600 dark:text-rose-400">{stats.churned_count}</span>
            </button>
            <span className="text-neutral-300 dark:text-neutral-600">&middot;</span>
            <button onClick={() => setFilter('past_due')} className="px-1.5 py-0.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors">
              <span className="text-neutral-500">Past Due</span>{' '}
              <span className="font-bold text-orange-600 dark:text-orange-400">{stats.past_due_count}</span>
            </button>
            <span className="text-neutral-300 dark:text-neutral-600">&middot;</span>
            <button onClick={() => setFilter('hot')} className="px-1.5 py-0.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors">
              <span className="text-neutral-500">Hot Leads</span>{' '}
              <span className="font-bold text-violet-600 dark:text-violet-400">{stats.hot_leads}</span>
            </button>
            <span className="text-neutral-300 dark:text-neutral-600">&middot;</span>
            <button onClick={() => setFilter('expiring_soon')} className="px-1.5 py-0.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors">
              <span className="text-neutral-500">Expiring Soon</span>{' '}
              <span className="font-bold text-orange-600 dark:text-orange-400">{stats.expiring_soon}</span>
            </button>
          </div>
        )}
        {loading && (
          <div className="w-4 h-4 border-2 border-primary-400 border-t-transparent rounded-full animate-spin"></div>
        )}
      </div>

      {/* Row 2: Search + filter pills */}
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="relative">
          <svg className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            placeholder="Search by customer or product..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 pr-4 py-1.5 border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 placeholder-neutral-400 dark:placeholder-neutral-500 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-400 w-72"
          />
        </div>
        <div className="flex items-center gap-1.5">
          {([
            ['all', 'All'],
            ['trialing', 'Trialing'],
            ['converted', 'Converted'],
            ['churned', 'Churned'],
            ['past_due', 'Past Due'],
            ['hot', 'Hot Leads'],
            ['not_activated', 'Not Activated'],
            ['expiring_soon', 'Expiring Soon'],
          ] as [Filter, string][]).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setFilter(key)}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                filter === key
                  ? 'bg-primary-400 text-white'
                  : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200 dark:hover:bg-neutral-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="card-light overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                <th className={thClass} onClick={() => toggleSort('customer_name')}>Customer {sortIcon('customer_name')}</th>
                <th className={thClass}>Status</th>
                <th className={thClass}>Products</th>
                <th className={thClassRight} onClick={() => toggleSort('plan_amount')}>Plan {sortIcon('plan_amount')}</th>
                <th className={thClass} onClick={() => toggleSort('trial_day_number')}>Trial Day {sortIcon('trial_day_number')}</th>
                <th className={thClass} onClick={() => toggleSort('days_remaining')}>Expires {sortIcon('days_remaining')}</th>
                <th className={thClass} onClick={() => toggleSort('total_api_calls')}>API Calls {sortIcon('total_api_calls')}</th>
                <th className={thClass}>Activation</th>
                <th className={thClass}>AI Insight</th>
                <th className={thClass}>Assigned</th>
                <th className={thClass}>Follow-ups</th>
                <th className={thClass}>Last Activity</th>
                <th className={thClass}>Next Follow-up</th>
              </tr>
            </thead>
            <tbody>
              {loading && !data ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    {Array.from({ length: 13 }).map((_, j) => (
                      <td key={j} className={tdClass}>
                        <div className="h-4 bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : filteredTrials.length === 0 ? (
                <tr>
                  <td colSpan={13} className="px-4 py-12 text-center text-neutral-500 dark:text-neutral-400">
                    {currencyTrials.length === 0
                      ? 'No trials right now'
                      : 'No trials match the current filter'}
                  </td>
                </tr>
              ) : (
                filteredTrials.map((t) => <TrialRow key={t.subscription_id} trial={t} maxCalls={maxCalls} />)
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function TrialRow({ trial: t, maxCalls }: { trial: TrialPipelineRow; maxCalls: number }) {
  const tdClass = 'border border-neutral-150 dark:border-neutral-700/50 px-2.5 py-1.5 text-xs cursor-pointer';
  const badge = ACTIVATION_BADGE[t.activation_track];
  const barColor = API_BAR_COLORS[t.activation_track];
  const fup = followUpText(t.case_follow_up_date);
  const lastAct = relativeDate(t.last_activity_date);
  const statusBadge = TRIAL_STATUS_BADGE[t.trial_status];
  const isEnded = t.trial_status !== 'trialing';

  const dayProgress = isEnded ? 100 : Math.min(100, (t.trial_day_number / Math.max(1, t.trial_total_days)) * 100);
  const dayBarColor = isEnded
    ? (t.trial_status === 'converted' ? 'bg-emerald-500' : t.trial_status === 'past_due' ? 'bg-orange-500' : 'bg-rose-500')
    : t.days_remaining <= 1 ? 'bg-rose-500' : t.days_remaining <= 3 ? 'bg-orange-500' : 'bg-primary-500';

  const expiresColor = t.days_remaining <= 1
    ? 'text-rose-600 dark:text-rose-400 font-semibold'
    : t.days_remaining <= 3
      ? 'text-orange-600 dark:text-orange-400 font-medium'
      : 'text-neutral-600 dark:text-neutral-400';

  return (
    <tr className="even:bg-neutral-50 dark:even:bg-neutral-800/50 hover:bg-amber-50/50 dark:hover:bg-neutral-700/40 transition-colors cursor-pointer" onClick={() => window.open(`/trials/${t.subscription_id}`, '_blank')}>
      {/* Customer */}
      <td className={tdClass}>
        <div className="text-neutral-900 dark:text-neutral-100 font-medium leading-tight">{t.customer_name || 'Unknown'}</div>
        <div className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate max-w-[180px]">{t.customer_email || '-'}</div>
      </td>

      {/* Status */}
      <td className={tdClass}>
        <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap ${statusBadge.cls}`}>
          {statusBadge.label}
        </span>
      </td>

      {/* Products */}
      <td className={tdClass}>
        <div className="max-w-[140px] truncate text-neutral-700 dark:text-neutral-300" title={t.products || '-'}>
          {t.products || '-'}
        </div>
      </td>

      {/* Plan */}
      <td className={`${tdClass} text-right whitespace-nowrap`}>
        <span className="font-medium text-neutral-900 dark:text-neutral-100">{formatAmount(t.plan_amount, t.currency)}</span>
        <span className="text-neutral-400 text-[10px]">/mo</span>
      </td>

      {/* Trial Day */}
      <td className={tdClass}>
        <div className="flex items-center gap-1.5">
          <div className="w-16 h-1.5 bg-neutral-200 dark:bg-neutral-700 rounded-full overflow-hidden">
            <div className={`h-full ${dayBarColor} rounded-full transition-all`} style={{ width: `${dayProgress}%` }} />
          </div>
          <span className="text-[10px] text-neutral-500 whitespace-nowrap">
            {isEnded ? `${t.trial_total_days}d` : `Day ${t.trial_day_number}/${t.trial_total_days}`}
          </span>
        </div>
      </td>

      {/* Expires */}
      <td className={`${tdClass} whitespace-nowrap`}>
        {t.trial_status === 'converted' ? (
          <>
            <div className="text-emerald-600 dark:text-emerald-400 font-medium">Converted</div>
            <div className="text-[10px] text-neutral-400">{formatDate(t.trial_end)}</div>
          </>
        ) : t.trial_status === 'past_due' ? (
          <>
            <div className="text-orange-600 dark:text-orange-400 font-medium">Past Due</div>
            <div className="text-[10px] text-neutral-400">{formatDate(t.trial_end)}</div>
          </>
        ) : t.trial_status === 'churned' ? (
          <>
            <div className="text-rose-600 dark:text-rose-400 font-medium">Churned</div>
            <div className="text-[10px] text-neutral-400">{formatDate(t.trial_end)}</div>
          </>
        ) : (
          <>
            <div className={expiresColor}>
              {t.days_remaining <= 0 ? 'Expired' : t.days_remaining === 1 ? 'Tomorrow' : `${t.days_remaining}d left`}
            </div>
            <div className="text-[10px] text-neutral-400">{formatDate(t.trial_end)}</div>
          </>
        )}
      </td>

      {/* API Calls */}
      <td className={tdClass}>
        <div className="flex items-center gap-1.5">
          <div className="w-14 h-2 bg-neutral-100 dark:bg-neutral-700 rounded overflow-hidden">
            <div className={`h-full ${barColor} rounded`} style={{ width: `${(t.total_api_calls / maxCalls) * 100}%` }} />
          </div>
          <span className="text-xs font-medium text-neutral-900 dark:text-neutral-100">{t.total_api_calls.toLocaleString()}</span>
          {t.calls_today > 0 && (
            <span className="text-[10px] text-neutral-400">({t.calls_today} today)</span>
          )}
        </div>
        {t.api_breakdown.length > 0 && (
          <div className="text-[10px] text-neutral-400 mt-0.5 truncate max-w-[180px]" title={t.api_breakdown.map(a => a.api_name).join(', ')}>
            {t.api_breakdown.slice(0, 2).map(a => a.api_name).join(', ')}
            {t.api_breakdown.length > 2 && ` +${t.api_breakdown.length - 2}`}
          </div>
        )}
      </td>

      {/* Activation */}
      <td className={tdClass}>
        <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap ${badge.cls}`}>
          {badge.label}
        </span>
      </td>

      {/* AI Insight */}
      <td className={`${tdClass} whitespace-nowrap`}>
        {t.ai_suggestion ? (
          <span title={t.ai_suggestion} className="cursor-help inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-violet-100 dark:bg-violet-900/40 text-violet-700 dark:text-violet-300 text-[10px] font-semibold">
            AI
          </span>
        ) : (
          <span className="text-neutral-300 dark:text-neutral-600">&mdash;</span>
        )}
      </td>

      {/* Assigned */}
      <td className={`${tdClass} whitespace-nowrap`}>
        {t.case_assigned_to_name || <span className="text-neutral-300 dark:text-neutral-600">&mdash;</span>}
      </td>

      {/* Follow-ups count */}
      <td className={`${tdClass} text-center whitespace-nowrap`}>
        {t.case_activity_count > 0 ? (
          <span className="font-medium text-neutral-900 dark:text-neutral-100">{t.case_activity_count}</span>
        ) : (
          <span className="font-medium text-rose-500 dark:text-rose-400">0</span>
        )}
      </td>

      {/* Last Activity */}
      <td className={`${tdClass} whitespace-nowrap`}>
        <span className={lastAct.color}>{lastAct.text}</span>
      </td>

      {/* Next Follow-up */}
      <td className={`${tdClass} whitespace-nowrap`}>
        <span className={fup.color}>{fup.text}</span>
      </td>
    </tr>
  );
}
