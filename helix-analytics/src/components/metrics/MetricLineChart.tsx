import {
  AreaChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import type { TimeSeriesPoint } from '../../types';
import { useTheme } from '../../context/ThemeContext';

interface MetricLineChartProps {
  title: string;
  value: string;
  percentChange?: number;
  previousValue?: string;
  data: TimeSeriesPoint[];
  comparisonData?: TimeSeriesPoint[];
  loading?: boolean;
  formatValue?: (value: number) => string;
  color?: string;
  height?: number;
  valuePrefix?: string;
}

interface TooltipPayloadItem {
  value: number;
  dataKey: string;
  color: string;
}

// Branded, theme-aware tooltip shared by every metric chart.
function ChartTooltip({
  active,
  payload,
  label,
  isDark,
  formatter,
  title,
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string;
  isDark: boolean;
  formatter: (v: number) => string;
  title: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div
      style={{
        background: isDark ? 'rgba(27,24,36,0.96)' : 'rgba(255,255,255,0.98)',
        border: `1px solid ${isDark ? '#3a3645' : '#ececf3'}`,
        borderRadius: 12,
        padding: '10px 12px',
        boxShadow: isDark ? '0 10px 30px rgba(0,0,0,0.5)' : '0 10px 30px rgba(2,6,23,0.12)',
        backdropFilter: 'blur(8px)',
      }}
    >
      <p style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase', color: isDark ? '#918f96' : '#9ca3af', marginBottom: 6 }}>
        {label}
      </p>
      {payload.map((p) => (
        <div key={p.dataKey} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
          <span style={{ width: 8, height: 8, borderRadius: 999, background: p.color, display: 'inline-block' }} />
          <span style={{ color: isDark ? '#bbb9bf' : '#6b7280', minWidth: 64 }}>
            {p.dataKey === 'comparison' ? 'Previous' : title}
          </span>
          <span style={{ marginLeft: 'auto', fontWeight: 700, color: isDark ? '#f3f4f6' : '#111827' }}>
            {formatter(p.value)}
          </span>
        </div>
      ))}
    </div>
  );
}

export function MetricLineChart({
  title,
  value,
  percentChange,
  previousValue,
  data,
  comparisonData,
  loading = false,
  formatValue,
  color = '#6366f1',
  height = 160,
}: MetricLineChartProps) {
  const { isDark } = useTheme();

  if (loading) {
    return (
      <div className="card-light p-5 h-full">
        <div className="animate-pulse">
          <div className="h-4 bg-neutral-200 dark:bg-neutral-700 rounded w-32 mb-3"></div>
          <div className="h-8 bg-neutral-200 dark:bg-neutral-700 rounded w-24 mb-2"></div>
          <div className="h-3 bg-neutral-200 dark:bg-neutral-700 rounded w-20 mb-4"></div>
          <div className="h-32 bg-neutral-100 dark:bg-neutral-800 rounded"></div>
        </div>
      </div>
    );
  }

  const chartData = data.map((point, i) => ({
    date: new Date(point.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    value: point.value,
    comparison: comparisonData?.[i]?.value ?? undefined,
  }));

  const formatter = formatValue || ((v: number) => v.toLocaleString());
  const gridColor = isDark ? '#2c2935' : '#f1f1f4';
  const tickColor = isDark ? '#7e7c86' : '#a3a3a3';
  const gradId = `grad-${title.replace(/[^a-zA-Z0-9]/g, '')}`;

  return (
    <div className="card-light p-5 h-full flex flex-col transition-shadow hover:shadow-card">
      {/* Header */}
      <div className="mb-1">
        <h3 className="text-sm font-medium text-neutral-500 dark:text-neutral-400">{title}</h3>
        <div className="flex items-baseline gap-2 mt-1">
          <span className="text-2xl font-bold text-neutral-900 dark:text-neutral-100 tabular-nums">{value}</span>
          {percentChange !== undefined && (
            <span
              className={`inline-flex items-center gap-0.5 text-xs font-semibold px-1.5 py-0.5 rounded-md ${
                percentChange > 0
                  ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30'
                  : percentChange < 0
                  ? 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-900/30'
                  : 'text-neutral-500 bg-neutral-100 dark:bg-neutral-800'
              }`}
            >
              <span aria-hidden="true">{percentChange > 0 ? '▲' : percentChange < 0 ? '▼' : '–'}</span>
              {Math.abs(percentChange).toFixed(1)}%
            </span>
          )}
        </div>
        {previousValue && (
          <p className="text-xs text-neutral-400 mt-0.5">{previousValue} previous period</p>
        )}
      </div>

      {/* Chart */}
      <div className="flex-1 mt-3" style={{ minHeight: height }}>
        {chartData.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity={0.32} />
                  <stop offset="100%" stopColor={color} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis
                dataKey="date"
                tick={{ fill: tickColor, fontSize: 10 }}
                tickLine={false}
                axisLine={false}
                interval="preserveStartEnd"
                minTickGap={24}
              />
              <YAxis
                tick={{ fill: tickColor, fontSize: 10 }}
                tickLine={false}
                axisLine={false}
                width={45}
                tickFormatter={(v) => {
                  if (v >= 1000000) return `${(v / 1000000).toFixed(1)}M`;
                  if (v >= 1000) return `${(v / 1000).toFixed(0)}K`;
                  return v.toString();
                }}
              />
              <Tooltip
                cursor={{ stroke: color, strokeWidth: 1, strokeDasharray: '4 4', strokeOpacity: 0.5 }}
                content={<ChartTooltip isDark={isDark} formatter={formatter} title={title} />}
              />
              {comparisonData && (
                <Line
                  type="monotone"
                  dataKey="comparison"
                  stroke={isDark ? '#5a5763' : '#cfcfd6'}
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  dot={false}
                  activeDot={false}
                  isAnimationActive={false}
                />
              )}
              <Area
                type="monotone"
                dataKey="value"
                stroke={color}
                strokeWidth={2.5}
                fill={`url(#${gradId})`}
                dot={false}
                activeDot={{ r: 5, fill: color, stroke: isDark ? '#1b1824' : '#fff', strokeWidth: 2 }}
                animationDuration={900}
                animationEasing="ease-out"
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-full flex items-center justify-center">
            <p className="text-sm text-neutral-400">No data available</p>
          </div>
        )}
      </div>
    </div>
  );
}
