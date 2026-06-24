import React, { useState } from 'react';

interface SummaryCardProps {
  title: string;
  value: string | number;
  change?: number;
  changeLabel?: string;
  format?: 'currency' | 'percentage' | 'number';
  currency?: string;
  loading?: boolean;
  tooltip?: string;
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

export function SummaryCard({
  title,
  value,
  change,
  changeLabel = 'vs last period',
  format = 'number',
  currency = 'USD',
  loading = false,
  tooltip,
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
        className={`text-sm font-medium ${
          isPositive ? 'text-emerald-500' : isNegative ? 'text-rose-500' : 'text-neutral-400'
        }`}
      >
        {isPositive ? '+' : ''}
        {change.toFixed(1)}% {changeLabel}
      </span>
    );
  };

  return (
    <div className="card-light p-5 stat-card">
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-1">
            <p className="text-sm font-medium text-neutral-500">{title}</p>
            {tooltip && (
              <Tooltip text={tooltip}>
                <svg className="w-4 h-4 text-neutral-400 hover:text-neutral-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </Tooltip>
            )}
          </div>
          <p
            className={`mt-2 text-2xl font-bold text-neutral-900 dark:text-neutral-100 ${
              loading ? 'animate-pulse-soft' : ''
            }`}
          >
            {formatValue()}
          </p>
          <div className="mt-2">{formatChange()}</div>
        </div>
      </div>
    </div>
  );
}

