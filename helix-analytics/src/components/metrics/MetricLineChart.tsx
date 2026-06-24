import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import type { TimeSeriesPoint } from '../../types';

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

export function MetricLineChart({
  title,
  value,
  percentChange,
  previousValue,
  data,
  comparisonData,
  loading = false,
  formatValue,
  color = '#7c3aed',
  height = 160,
}: MetricLineChartProps) {
  if (loading) {
    return (
      <div className="card-light p-5 h-full">
        <div className="animate-pulse">
          <div className="h-4 bg-neutral-200 rounded w-32 mb-3"></div>
          <div className="h-8 bg-neutral-200 rounded w-24 mb-2"></div>
          <div className="h-3 bg-neutral-200 rounded w-20 mb-4"></div>
          <div className="h-32 bg-neutral-100 rounded"></div>
        </div>
      </div>
    );
  }

  // Merge primary + comparison data by index for chart overlay
  const chartData = data.map((point, i) => {
    const formatted = new Date(point.date).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
    return {
      date: formatted,
      value: point.value,
      comparison: comparisonData?.[i]?.value ?? undefined,
    };
  });

  const defaultFormatValue = (v: number) => v.toLocaleString();
  const formatter = formatValue || defaultFormatValue;

  return (
    <div className="card-light p-5 h-full flex flex-col">
      {/* Header */}
      <div className="mb-1">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium text-neutral-500">{title}</h3>
        </div>
        <div className="flex items-baseline gap-2 mt-1">
          <span className="text-2xl font-bold text-neutral-900">{value}</span>
          {percentChange !== undefined && (
            <span
              className={`text-sm font-semibold ${
                percentChange > 0
                  ? 'text-emerald-600'
                  : percentChange < 0
                  ? 'text-rose-600'
                  : 'text-neutral-500'
              }`}
            >
              {percentChange > 0 ? '+' : ''}
              {percentChange.toFixed(2)}%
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
            <LineChart data={chartData} margin={{ top: 5, right: 5, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f5f5f5" vertical={false} />
              <XAxis
                dataKey="date"
                tick={{ fill: '#a3a3a3', fontSize: 10 }}
                tickLine={false}
                axisLine={false}
                interval="preserveStartEnd"
              />
              <YAxis
                tick={{ fill: '#a3a3a3', fontSize: 10 }}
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
                formatter={(v: number, name: string) => [
                  formatter(v),
                  name === 'comparison' ? 'Previous' : title,
                ]}
                contentStyle={{
                  backgroundColor: 'rgba(255, 255, 255, 0.95)',
                  border: '1px solid #e5e5e5',
                  borderRadius: '8px',
                  fontSize: '12px',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
                }}
              />
              {/* Comparison line (dotted gray) */}
              {comparisonData && (
                <Line
                  type="monotone"
                  dataKey="comparison"
                  stroke="#d4d4d4"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={false}
                  activeDot={false}
                />
              )}
              {/* Primary line */}
              <Line
                type="monotone"
                dataKey="value"
                stroke={color}
                strokeWidth={2.5}
                dot={false}
                activeDot={{ r: 4, fill: color, stroke: '#fff', strokeWidth: 2 }}
              />
            </LineChart>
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
