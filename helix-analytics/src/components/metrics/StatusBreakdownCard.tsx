interface StatusItem {
  label: string;
  amount: number;
  color: string;
  count?: number;
}

interface StatusBreakdownCardProps {
  title: string;
  items: StatusItem[];
  loading?: boolean;
  formatAmount: (amount: number) => string;
}

export function StatusBreakdownCard({
  title,
  items,
  loading = false,
  formatAmount,
}: StatusBreakdownCardProps) {
  if (loading) {
    return (
      <div className="card-light p-5 h-full">
        <div className="animate-pulse">
          <div className="h-4 bg-neutral-200 dark:bg-neutral-700 rounded w-24 mb-4"></div>
          <div className="h-4 bg-neutral-200 dark:bg-neutral-700 rounded-full w-full mb-6"></div>
          <div className="space-y-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex justify-between">
                <div className="h-3 bg-neutral-200 dark:bg-neutral-700 rounded w-20"></div>
                <div className="h-3 bg-neutral-200 dark:bg-neutral-700 rounded w-16"></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const total = items.reduce((sum, item) => sum + Math.abs(item.amount), 0);

  return (
    <div className="card-light p-5 h-full flex flex-col">
      {/* Title */}
      <h3 className="text-sm font-medium text-neutral-500 mb-4">{title}</h3>

      {/* Stacked Bar */}
      {total > 0 && (
        <div className="flex h-3 rounded-full overflow-hidden mb-5">
          {items
            .filter((item) => item.amount > 0)
            .map((item, i) => {
              const width = (Math.abs(item.amount) / total) * 100;
              return (
                <div
                  key={i}
                  className={`${item.color} transition-all`}
                  style={{ width: `${Math.max(width, 1)}%` }}
                  title={`${item.label}: ${formatAmount(item.amount)}`}
                />
              );
            })}
        </div>
      )}

      {/* Status List */}
      <div className="space-y-3 flex-1">
        {items.map((item, i) => (
          <div key={i} className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className={`w-2.5 h-2.5 rounded-full ${item.color}`}></div>
              <span className="text-sm text-neutral-700 dark:text-neutral-300">{item.label}</span>
            </div>
            <span className="text-sm font-medium text-neutral-900 dark:text-neutral-100 tabular-nums">
              {formatAmount(item.amount)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
