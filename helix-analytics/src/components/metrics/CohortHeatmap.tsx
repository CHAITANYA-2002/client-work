import { useState } from 'react';
import type { CohortData, CohortRow } from '../../types';

interface CohortHeatmapProps {
  data: CohortData | null;
  loading?: boolean;
  title?: string;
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
        <div className="absolute z-50 w-80 p-3 text-sm text-neutral-700 bg-white border border-primary-200 rounded-xl shadow-lg -top-2 left-full ml-2">
          <div className="absolute w-2 h-2 bg-white border-l border-b border-primary-200 transform rotate-45 -left-1 top-4"></div>
          {text}
        </div>
      )}
    </div>
  );
}

export function CohortHeatmap({
  data,
  loading = false,
  title = 'Cohort Retention',
  tooltip = 'Shows retention rates for groups of customers who started at the same time. Green = high retention, Red = low retention.',
}: CohortHeatmapProps) {
  if (loading) {
    return (
      <div className="h-64 flex items-center justify-center">
        <div className="flex items-center gap-3">
          <div className="w-6 h-6 border-2 border-primary-400 border-t-transparent rounded-full animate-spin"></div>
          <span className="text-neutral-500">Loading cohorts...</span>
        </div>
      </div>
    );
  }

  if (!data || !data.cohorts || data.cohorts.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-primary-100 flex items-center justify-center">
            <svg className="w-8 h-8 text-primary-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
          </div>
          <p className="text-neutral-500">No cohort data available yet</p>
          <p className="text-xs text-neutral-400 mt-1">Check back after more subscription history</p>
        </div>
      </div>
    );
  }

  const getRetentionColor = (value: number) => {
    if (value >= 80) return 'bg-emerald-500 text-white';
    if (value >= 60) return 'bg-emerald-400 text-white';
    if (value >= 40) return 'bg-primary-400 text-neutral-900';
    if (value >= 20) return 'bg-orange-400 text-white';
    return 'bg-rose-400 text-white';
  };

  const formatWeek = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  const periods = data.periods || ['M0', 'M1', 'M2', 'M3', 'M4', 'M5', 'M6'];

  return (
    <div>
      <div className="flex items-center mb-6">
        <h3 className="text-lg font-semibold text-neutral-900">{title}</h3>
        <InfoTooltip text={tooltip} />
      </div>
      
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr>
              <th className="text-left text-xs font-medium text-neutral-500 pb-3 pr-4">Cohort</th>
              <th className="text-center text-xs font-medium text-neutral-500 pb-3 px-2">Size</th>
              {periods.map((period: string, index: number) => (
                <th key={period} className="text-center text-xs font-medium text-neutral-500 pb-3 px-2">
                  M{index}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.cohorts.slice(0, 8).map((cohort: CohortRow) => (
              <tr key={cohort.cohort_week} className="group">
                <td className="py-1.5 pr-4">
                  <span className="text-sm font-medium text-neutral-700 whitespace-nowrap">
                    {formatWeek(cohort.cohort_week)}
                  </span>
                </td>
                <td className="py-1.5 px-2 text-center">
                  <span className="inline-flex items-center justify-center w-10 h-8 bg-neutral-100 rounded-lg text-sm font-medium text-neutral-700">
                    {cohort.cohort_size || cohort.trial_started}
                  </span>
                </td>
                {(cohort.retention || []).map((value: number, colIndex: number) => (
                  <td key={colIndex} className="py-1.5 px-1">
                    {value !== null && value !== undefined ? (
                      <div
                        className={`w-12 h-8 rounded-lg flex items-center justify-center text-xs font-bold transition-transform group-hover:scale-105 ${getRetentionColor(value)}`}
                      >
                        {value.toFixed(0)}%
                      </div>
                    ) : (
                      <div className="w-12 h-8 rounded-lg bg-neutral-50 flex items-center justify-center">
                        <span className="text-neutral-300">—</span>
                      </div>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Legend */}
      <div className="mt-6 pt-4 border-t border-neutral-100">
        <div className="flex items-center justify-center gap-4">
          <span className="text-xs text-neutral-500">Retention:</span>
          <div className="flex items-center gap-2">
            <div className="w-6 h-4 rounded bg-rose-400"></div>
            <span className="text-xs text-neutral-500">0-20%</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-6 h-4 rounded bg-orange-400"></div>
            <span className="text-xs text-neutral-500">20-40%</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-6 h-4 rounded bg-primary-400"></div>
            <span className="text-xs text-neutral-500">40-60%</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-6 h-4 rounded bg-emerald-400"></div>
            <span className="text-xs text-neutral-500">60-80%</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-6 h-4 rounded bg-emerald-500"></div>
            <span className="text-xs text-neutral-500">80%+</span>
          </div>
        </div>
      </div>
    </div>
  );
}
