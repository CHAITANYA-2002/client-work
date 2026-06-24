import { useState } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import type { TimeSeriesData } from '../../types';

interface RevenueChartProps {
  data: TimeSeriesData | null;
  loading?: boolean;
  title?: string;
  currency?: string;
  color?: string;
  tooltip?: string;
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
        <div className="absolute z-50 w-72 p-3 text-sm text-neutral-700 bg-white border border-primary-200 rounded-xl shadow-lg -top-2 left-full ml-2">
          <div className="absolute w-2 h-2 bg-white border-l border-b border-primary-200 transform rotate-45 -left-1 top-4"></div>
          {text}
        </div>
      )}
    </div>
  );
}

export function RevenueChart({
  data,
  loading = false,
  title = 'Revenue Over Time',
  currency = 'USD',
  tooltip = 'Total revenue collected from paid invoices over time. This includes subscription payments, one-time charges, and any additional invoice items.',
}: RevenueChartProps) {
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

  if (!data || !data.data || data.data.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-primary-100 flex items-center justify-center">
            <svg className="w-8 h-8 text-primary-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
          </div>
          <p className="text-neutral-500">No revenue data available</p>
        </div>
      </div>
    );
  }

  const chartData = data.data.map((item) => ({
    date: new Date(item.date).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    }),
    value: item.value / 100,
  }));

  const formatValue = (value: number) => {
    const symbol = currency === 'INR' ? '₹' : '$';
    return `${symbol}${value.toLocaleString()}`;
  };

  return (
    <div>
      {title && (
        <div className="flex items-center mb-4">
          <h3 className="text-lg font-semibold text-neutral-900">{title}</h3>
          <InfoTooltip text={tooltip} />
        </div>
      )}
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--theme-400)" stopOpacity={0.3} />
                <stop offset="95%" stopColor="var(--theme-400)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" vertical={false} />
            <XAxis
              dataKey="date"
              tick={{ fill: '#737373', fontSize: 12 }}
              tickLine={false}
              axisLine={{ stroke: '#e5e5e5' }}
            />
            <YAxis
              tick={{ fill: '#737373', fontSize: 12 }}
              tickLine={false}
              axisLine={false}
              tickFormatter={(value) => formatValue(value)}
            />
            <Tooltip
              formatter={(value: number) => [formatValue(value), 'Revenue']}
              contentStyle={{
                backgroundColor: 'rgba(255, 255, 255, 0.95)',
                border: '1px solid var(--theme-200)',
                borderRadius: '12px',
                boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
              }}
              labelStyle={{ color: '#525252', fontWeight: 500 }}
            />
            <Area
              type="monotone"
              dataKey="value"
              stroke="var(--theme-500)"
              strokeWidth={3}
              fill="url(#colorRevenue)"
              dot={false}
              activeDot={{ r: 6, fill: 'var(--theme-500)', stroke: '#fff', strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
