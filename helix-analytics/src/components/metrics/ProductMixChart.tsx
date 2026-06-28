import { useState } from 'react';
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import type { BreakdownData } from '../../types';
import { useTheme } from '../../context/ThemeContext';

interface ProductMixChartProps {
  data: BreakdownData | null;
  loading?: boolean;
  title?: string;
  currency?: string;
  infoTooltip?: string;
}

function InfoTooltip({ text }: { text: string }) {
  const [show, setShow] = useState(false);

  return (
    <div className="relative inline-block ml-2">
      <div
        onMouseEnter={() => setShow(true)}
        onMouseLeave={() => setShow(false)}
        className="cursor-help"
      >
        <svg className="w-4 h-4 text-neutral-400 hover:text-neutral-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      </div>
      {show && (
        <div className="absolute z-50 w-72 p-3 text-sm text-neutral-700 dark:text-neutral-200 bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl shadow-lg -top-2 left-full ml-2">
          <div className="absolute w-2 h-2 bg-white dark:bg-neutral-800 border-l border-b border-neutral-200 dark:border-neutral-700 transform rotate-45 -left-1 top-4"></div>
          {text}
        </div>
      )}
    </div>
  );
}

const PALETTE = ['#6366f1', '#10b981', '#3b82f6', '#8b5cf6', '#f43f5e', '#06b6d4', '#f97316'];

export function ProductMixChart({
  data,
  loading = false,
  title = 'Revenue by Product',
  currency = 'USD',
  infoTooltip = 'Breakdown of your Monthly Recurring Revenue by product. Shows which products contribute most to your revenue.',
}: ProductMixChartProps) {
  const { isDark } = useTheme();

  if (loading) {
    return (
      <div className="h-64 flex items-center justify-center">
        <div className="flex items-center gap-3">
          <div className="w-6 h-6 border-2 border-primary-400 border-t-transparent rounded-full animate-spin"></div>
          <span className="text-neutral-500">Loading chart...</span>
        </div>
      </div>
    );
  }

  if (!data || !data.items || data.items.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center">
            <svg className="w-8 h-8 text-primary-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 3.055A9.001 9.001 0 1020.945 13H11V3.055z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20.488 9H15V3.512A9.025 9.025 0 0120.488 9z" />
            </svg>
          </div>
          <p className="text-neutral-500 dark:text-neutral-400">No product data available</p>
        </div>
      </div>
    );
  }

  const chartData = data.items.map((item) => ({
    name: item.label,
    value: parseFloat(String(item.value)) / 100,
    count: item.count,
  }));

  const total = chartData.reduce((sum, item) => sum + item.value, 0);

  const formatValue = (value: number) => {
    const symbol = currency === 'INR' ? '₹' : '$';
    return `${symbol}${value.toLocaleString()}`;
  };

  return (
    <div>
      <div className="flex items-center mb-4">
        <h3 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100">{title}</h3>
        <InfoTooltip text={infoTooltip} />
      </div>

      <div className="flex items-center gap-6">
        {/* Pie Chart */}
        <div className="w-48 h-48 relative">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={chartData}
                cx="50%"
                cy="50%"
                innerRadius={50}
                outerRadius={75}
                paddingAngle={3}
                dataKey="value"
                strokeWidth={0}
                animationDuration={700}
              >
                {chartData.map((_, index) => (
                  <Cell key={`cell-${index}`} fill={PALETTE[index % PALETTE.length]} />
                ))}
              </Pie>
              <Tooltip
                formatter={(value: number) => [formatValue(value), 'MRR']}
                contentStyle={{
                  backgroundColor: isDark ? 'rgba(27,24,36,0.96)' : 'rgba(255,255,255,0.98)',
                  border: `1px solid ${isDark ? '#3a3645' : '#ececf3'}`,
                  borderRadius: '12px',
                  boxShadow: isDark ? '0 10px 30px rgba(0,0,0,0.5)' : '0 6px 16px rgba(2,6,23,0.1)',
                }}
                itemStyle={{ color: isDark ? '#f3f4f6' : '#111827' }}
                labelStyle={{ color: isDark ? '#918f96' : '#6b7280' }}
              />
            </PieChart>
          </ResponsiveContainer>
          {/* Center text */}
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="text-xs text-neutral-500 dark:text-neutral-400">Total</span>
            <span className="text-lg font-bold text-neutral-900 dark:text-neutral-100">{formatValue(total)}</span>
          </div>
        </div>

        {/* Legend */}
        <div className="flex-1 space-y-3">
          {chartData.map((item, index) => {
            const percentage = total > 0 ? ((item.value / total) * 100).toFixed(0) : 0;
            return (
              <div key={item.name} className="flex items-center gap-3">
                <div
                  className="w-3 h-3 rounded-full flex-shrink-0"
                  style={{ backgroundColor: PALETTE[index % PALETTE.length] }}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-neutral-700 dark:text-neutral-300 truncate">
                      {item.name}
                    </span>
                    <span className="text-sm font-bold text-neutral-900 dark:text-neutral-100 ml-2">
                      {percentage}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between mt-0.5">
                    <span className="text-xs text-neutral-500 dark:text-neutral-400">
                      {item.count} subscribers
                    </span>
                    <span className="text-xs text-neutral-500 dark:text-neutral-400">
                      {formatValue(item.value)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
