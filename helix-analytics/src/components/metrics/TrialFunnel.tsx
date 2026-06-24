import { useState } from 'react';

interface TrialFunnelProps {
  data: {
    trials_started: number;
    currently_in_trial: number;
    converted: number;
    churned_during_trial: number;
    conversion_rate: number;
  } | null;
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
        <div className="absolute z-50 w-72 p-3 text-sm text-neutral-700 bg-white border border-primary-200 rounded-xl shadow-lg -top-2 left-full ml-2">
          <div className="absolute w-2 h-2 bg-white border-l border-b border-primary-200 transform rotate-45 -left-1 top-4"></div>
          {text}
        </div>
      )}
    </div>
  );
}

export function TrialFunnel({
  data,
  loading = false,
  title = 'Trial Funnel',
  tooltip = 'Visualizes your free trial pipeline: trials started, currently active trials, successful conversions to paid, and trials that churned.',
}: TrialFunnelProps) {
  if (loading) {
    return (
      <div className="h-64 flex items-center justify-center">
        <div className="flex items-center gap-3">
          <div className="w-6 h-6 border-2 border-primary-400 border-t-transparent rounded-full animate-spin"></div>
          <span className="text-neutral-500">Loading funnel...</span>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="h-64 flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-primary-100 flex items-center justify-center">
            <svg className="w-8 h-8 text-primary-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <p className="text-neutral-500">No trial data available</p>
        </div>
      </div>
    );
  }

  const stages = [
    { label: 'Started', value: data.trials_started, color: 'bg-primary-400', textColor: 'text-primary-700' },
    { label: 'In Trial', value: data.currently_in_trial, color: 'bg-blue-400', textColor: 'text-blue-700' },
    { label: 'Converted', value: data.converted, color: 'bg-emerald-400', textColor: 'text-emerald-700' },
    { label: 'Churned', value: data.churned_during_trial, color: 'bg-rose-400', textColor: 'text-rose-700' },
  ];

  const maxValue = Math.max(...stages.map(s => s.value), 1);

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center">
          <h3 className="text-lg font-semibold text-neutral-900">{title}</h3>
          <InfoTooltip text={tooltip} />
        </div>
        <div className="flex items-center gap-2 px-3 py-1.5 bg-emerald-100 rounded-xl">
          <span className="text-sm text-emerald-700">Conversion Rate</span>
          <span className="text-lg font-bold text-emerald-700">
            {data.conversion_rate.toFixed(1)}%
          </span>
        </div>
      </div>

      <div className="space-y-4">
        {stages.map((stage) => (
          <div key={stage.label} className="flex items-center gap-4">
            <div className="w-20 text-sm font-medium text-neutral-600">{stage.label}</div>
            <div className="flex-1 h-10 bg-neutral-100 rounded-xl overflow-hidden">
              <div
                className={`h-full ${stage.color} rounded-xl flex items-center justify-end pr-3 transition-all duration-700`}
                style={{ width: `${Math.max((stage.value / maxValue) * 100, 10)}%` }}
              >
                <span className="text-sm font-bold text-white drop-shadow">
                  {stage.value}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Funnel visualization */}
      <div className="mt-6 pt-6 border-t border-neutral-100">
        <div className="flex justify-between items-end h-24">
          {stages.map((stage, index) => (
            <div key={stage.label} className="flex flex-col items-center flex-1">
              <div
                className={`w-full mx-1 ${stage.color} rounded-t-lg transition-all duration-700`}
                style={{ 
                  height: `${Math.max((stage.value / maxValue) * 100, 15)}%`,
                  opacity: 0.8 + (index * 0.05)
                }}
              />
              <p className={`mt-2 text-xs font-medium ${stage.textColor}`}>{stage.label}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
