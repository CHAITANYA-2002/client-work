import { useMemo } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LabelList,
} from 'recharts';
import type { TrialFunnelMonth } from '../../types';
import { useTheme } from '../../context/ThemeContext';

interface Props {
  data: TrialFunnelMonth[];
  loading: boolean;
}

const COLORS = {
  converted: '#10b981',   // emerald-500
  canceled: '#f43f5e',    // rose-500
  still_trialing: '#f59e0b', // amber-500
};

function formatMonth(ym: string): string {
  const [year, month] = ym.split('-');
  const date = new Date(Number(year), Number(month) - 1);
  return date.toLocaleDateString('en-US', { month: 'short' });
}

function SkeletonBars() {
  return (
    <div className="flex items-end gap-6 h-[220px] px-8 pt-8 pb-2">
      {[0.4, 0.7, 0.5, 0.85, 0.8, 0.6].map((h, i) => (
        <div key={i} className="flex-1 flex flex-col justify-end">
          <div
            className="bg-neutral-200 dark:bg-neutral-700 rounded-t animate-pulse"
            style={{ height: `${h * 100}%` }}
          />
        </div>
      ))}
    </div>
  );
}

// Custom tooltip
function FunnelTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null;
  const d = payload[0]?.payload;
  if (!d) return null;

  return (
    <div className="bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl shadow-lg p-3 text-sm">
      <p className="font-semibold text-neutral-900 dark:text-neutral-100 mb-1.5">
        {formatMonth(d.month)} — {d.total_trials} trials
      </p>
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
          <span className="text-neutral-600 dark:text-neutral-400">Converted:</span>
          <span className="font-medium text-neutral-900 dark:text-neutral-100 ml-auto tabular-nums">
            {d.converted}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" />
          <span className="text-neutral-600 dark:text-neutral-400">Canceled:</span>
          <span className="font-medium text-neutral-900 dark:text-neutral-100 ml-auto tabular-nums">
            {d.canceled}
          </span>
        </div>
        {d.still_trialing > 0 && (
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" />
            <span className="text-neutral-600 dark:text-neutral-400">Still trialing:</span>
            <span className="font-medium text-neutral-900 dark:text-neutral-100 ml-auto tabular-nums">
              {d.still_trialing}
            </span>
          </div>
        )}
      </div>
      <div className="mt-2 pt-1.5 border-t border-neutral-100 dark:border-neutral-700">
        <span className="text-neutral-500 dark:text-neutral-400">Conversion rate: </span>
        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
          {d.conversion_rate}%
        </span>
      </div>
    </div>
  );
}

// Render conversion rate on top of bars
function ConversionLabel(props: any) {
  const { x, y, width, index, data } = props;
  if (!data?.[index]) return null;
  const rate = data[index].conversion_rate;
  return (
    <text
      x={x + width / 2}
      y={y - 8}
      textAnchor="middle"
      className="text-[11px] font-medium fill-neutral-500 dark:fill-neutral-400"
    >
      {rate}%
    </text>
  );
}

export function TrialFunnelChart({ data, loading }: Props) {
  const { isDark } = useTheme();
  const gridColor = isDark ? '#2c2935' : '#f1f1f4';
  const tickColor = isDark ? '#7e7c86' : '#6b7280';

  // Compute overall stats
  const stats = useMemo(() => {
    if (!data.length) return null;
    const total = data.reduce((s, d) => s + d.total_trials, 0);
    const converted = data.reduce((s, d) => s + d.converted, 0);
    const rate = total > 0 ? Math.round((converted / total) * 1000) / 10 : 0;
    return { total, converted, rate };
  }, [data]);

  const chartData = useMemo(
    () => data.map((d) => ({ ...d, monthLabel: formatMonth(d.month) })),
    [data]
  );

  return (
    <div className="card-light p-5">
      {/* Header */}
      <div className="flex items-start justify-between mb-4">
        <div>
          <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
            Trial Funnel
          </h3>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            Last 6 months — new trials &amp; conversion outcomes
          </p>
        </div>
        {stats && !loading && (
          <div className="text-right">
            <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {stats.rate}%
            </div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400">
              {stats.converted}/{stats.total} converted
            </div>
          </div>
        )}
      </div>

      {/* Legend */}
      <div className="flex items-center gap-4 mb-4">
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
          <span className="text-xs text-neutral-500 dark:text-neutral-400">Converted</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" />
          <span className="text-xs text-neutral-500 dark:text-neutral-400">Canceled</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" />
          <span className="text-xs text-neutral-500 dark:text-neutral-400">Still Trialing</span>
        </div>
      </div>

      {/* Chart */}
      {loading ? (
        <SkeletonBars />
      ) : data.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-[220px] text-neutral-400 dark:text-neutral-500">
          <svg className="w-10 h-10 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
          <span className="text-sm">No trial data available</span>
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={chartData} margin={{ top: 20, right: 8, left: -12, bottom: 0 }} barCategoryGap="28%">
            <defs>
              {(['converted', 'canceled', 'still_trialing'] as const).map((k) => (
                <linearGradient key={k} id={`tf-${k}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={COLORS[k]} stopOpacity={1} />
                  <stop offset="100%" stopColor={COLORS[k]} stopOpacity={0.7} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridColor} />
            <XAxis
              dataKey="monthLabel"
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 12, fill: tickColor }}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 12, fill: tickColor }}
              allowDecimals={false}
            />
            <Tooltip content={<FunnelTooltip />} cursor={{ fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)' }} />
            <Bar dataKey="converted" stackId="a" fill="url(#tf-converted)" />
            <Bar dataKey="canceled" stackId="a" fill="url(#tf-canceled)" />
            <Bar dataKey="still_trialing" stackId="a" fill="url(#tf-still_trialing)" radius={[5, 5, 0, 0]} animationDuration={800} animationEasing="ease-out">
              <LabelList
                content={(props: any) => <ConversionLabel {...props} data={chartData} />}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
