import type { CohortData, CohortRow } from '../../types';

interface RevenueRetentionHeatmapProps {
  data: CohortData | null;
  loading?: boolean;
}

function getRetentionColor(value: number): string {
  if (value >= 90) return 'bg-sky-600 text-white';
  if (value >= 80) return 'bg-sky-500 text-white';
  if (value >= 70) return 'bg-sky-400 text-white';
  if (value >= 60) return 'bg-sky-300 text-sky-900';
  if (value >= 50) return 'bg-sky-200 text-sky-800';
  if (value >= 40) return 'bg-sky-100 text-sky-700';
  if (value >= 20) return 'bg-sky-50 text-sky-600';
  return 'bg-neutral-50 text-neutral-400';
}

export function RevenueRetentionHeatmap({
  data,
  loading = false,
}: RevenueRetentionHeatmapProps) {
  if (loading) {
    return (
      <div className="card-light p-5 h-full">
        <div className="animate-pulse">
          <div className="h-4 bg-neutral-200 rounded w-40 mb-4"></div>
          <div className="space-y-2">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-6 bg-neutral-100 rounded"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!data || !data.cohorts || data.cohorts.length === 0) {
    return (
      <div className="card-light p-5 h-full flex items-center justify-center">
        <p className="text-sm text-neutral-400">No retention data available</p>
      </div>
    );
  }

  const periods = data.periods || Array.from({ length: 13 }, (_, i) => `${i}`);

  return (
    <div className="card-light p-5 h-full">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-medium text-neutral-500">Revenue retention</h3>
        <span className="text-xs text-neutral-400">Last 12 months</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr>
              {periods.map((_, index: number) => (
                <th
                  key={index}
                  className="text-center text-[10px] font-medium text-neutral-400 pb-2 px-0.5 w-10"
                >
                  {index + 1}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.cohorts.slice(0, 12).map((cohort: CohortRow) => (
              <tr key={cohort.cohort_week}>
                {(cohort.retention || []).map((value: number, colIndex: number) => (
                  <td key={colIndex} className="py-0.5 px-0.5">
                    {value !== null && value !== undefined && value > 0 ? (
                      <div
                        className={`h-6 rounded flex items-center justify-center text-[10px] font-semibold ${getRetentionColor(value)}`}
                        title={`${value.toFixed(0)}% retention`}
                      />
                    ) : (
                      <div className="h-6 rounded bg-white" />
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* View all link */}
      <div className="mt-3 text-right">
        <span className="text-xs text-neutral-400">View all</span>
      </div>
    </div>
  );
}
