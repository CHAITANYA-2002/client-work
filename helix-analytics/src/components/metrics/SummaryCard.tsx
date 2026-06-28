import React, { useId, useState } from 'react';

interface SparkPoint { value: number }

interface SummaryCardProps {
  title: string;
  value: string | number;
  change?: number;
  changeLabel?: string;
  format?: 'currency' | 'percentage' | 'number';
  currency?: string;
  loading?: boolean;
  tooltip?: string;
  series?: SparkPoint[];
  accent?: string;
}

function Tooltip({ text, children }: { text: string; children: React.ReactNode }) {
  const [show, setShow] = useState(false);

  return (
    <div className="relative inline-block">
      <div
        onMouseEnter={() => setShow(true)}
        onMouseLeave={() => setShow(false)}
        className="cursor-help"
      >
        {children}
      </div>
      {show && (
        <div className="absolute z-50 w-64 p-3 text-sm text-neutral-700 dark:text-neutral-200 bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl shadow-lg top-full mt-2 left-1/2 -translate-x-1/2">
          <div className="absolute w-2 h-2 bg-white dark:bg-neutral-800 border-t border-l border-neutral-200 dark:border-neutral-700 transform rotate-45 -top-1 left-1/2 -translate-x-1/2"></div>
          {text}
        </div>
      )}
    </div>
  );
}

// Lightweight inline SVG sparkline with a soft gradient fill.
function Sparkline({ data, color }: { data: number[]; color: string }) {
  const gid = useId().replace(/:/g, '');
  if (data.length < 2) return null;
  const w = 100;
  const h = 28;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const pts = data.map((v, i) => {
    const x = (i / (data.length - 1)) * w;
    const y = h - 2 - ((v - min) / span) * (h - 4);
    return [x, y] as const;
  });
  const line = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = `0,${h} ${line} ${w},${h}`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="w-full h-7" aria-hidden="true">
      <defs>
        <linearGradient id={`sp-${gid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={area} fill={`url(#sp-${gid})`} />
      <polyline points={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="2.4" fill={color} />
    </svg>
  );
}

export function SummaryCard({
  title,
  value,
  change,
  changeLabel = 'vs last period',
  format = 'number',
  currency = 'USD',
  loading = false,
  tooltip,
  series,
  accent = '#6366f1',
}: SummaryCardProps) {
  const formatValue = () => {
    if (loading) return '...';

    if (format === 'currency') {
      const numValue = typeof value === 'string' ? parseFloat(value) : value;
      const symbol = currency === 'INR' ? '₹' : '$';
      return `${symbol}${(numValue / 100).toLocaleString(undefined, {
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      })}`;
    }

    if (format === 'percentage') {
      const numValue = typeof value === 'string' ? parseFloat(value) : value;
      return `${numValue.toFixed(2)}%`;
    }

    return typeof value === 'number' ? value.toLocaleString() : value;
  };

  const formatChange = () => {
    if (change === undefined) return null;
    const isPositive = change > 0;
    const isNegative = change < 0;
    return (
      <span
        className={`inline-flex items-center gap-0.5 text-xs font-semibold px-1.5 py-0.5 rounded-md ${
          isPositive
            ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30'
            : isNegative
            ? 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-900/30'
            : 'text-neutral-500 bg-neutral-100 dark:bg-neutral-800'
        }`}
      >
        <span aria-hidden="true">{isPositive ? '▲' : isNegative ? '▼' : '–'}</span>
        {Math.abs(change).toFixed(1)}%
        <span className="font-normal text-neutral-400 dark:text-neutral-500 ml-1 hidden xl:inline">{changeLabel}</span>
      </span>
    );
  };

  const sparkValues = series && series.length > 1 ? series.map((p) => p.value) : null;
  // Colour the sparkline by trend when we know it; otherwise the metric accent.
  const sparkColor = change !== undefined ? (change >= 0 ? '#10b981' : '#f43f5e') : accent;

  return (
    <div className="card-light p-5 stat-card overflow-hidden">
      <div className="flex items-start justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-1">
            <p className="text-sm font-medium text-neutral-500 dark:text-neutral-400">{title}</p>
            {tooltip && (
              <Tooltip text={tooltip}>
                <svg className="w-4 h-4 text-neutral-400 hover:text-neutral-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </Tooltip>
            )}
          </div>
          <p className={`mt-2 text-2xl font-bold text-neutral-900 dark:text-neutral-100 tabular-nums ${loading ? 'animate-pulse-soft' : ''}`}>
            {formatValue()}
          </p>
          <div className="mt-2">{formatChange()}</div>
        </div>
      </div>
      {sparkValues && !loading && (
        <div className="mt-3 -mb-1">
          <Sparkline data={sparkValues} color={sparkColor} />
        </div>
      )}
    </div>
  );
}
