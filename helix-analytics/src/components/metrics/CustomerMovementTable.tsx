import type { CustomerMovementEntry } from '../../types';

interface Column {
  key: string;
  label: string;
  align?: 'left' | 'right';
  render: (entry: CustomerMovementEntry) => React.ReactNode;
}

interface CustomerMovementTableProps {
  title: string;
  subtitle: string;
  customers: CustomerMovementEntry[];
  columns: Column[];
  loading: boolean;
  accentColor: 'emerald' | 'rose' | 'amber' | 'neutral';
  emptyMessage?: string;
}

const accentStyles = {
  emerald: {
    badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400',
    dot: 'bg-emerald-500',
    header: 'text-emerald-700 dark:text-emerald-400',
  },
  rose: {
    badge: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-400',
    dot: 'bg-rose-500',
    header: 'text-rose-700 dark:text-rose-400',
  },
  amber: {
    badge: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400',
    dot: 'bg-amber-500',
    header: 'text-amber-700 dark:text-amber-400',
  },
  neutral: {
    badge: 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400',
    dot: 'bg-neutral-400',
    header: 'text-neutral-600 dark:text-neutral-400',
  },
};

function SkeletonRows() {
  return (
    <>
      {[...Array(3)].map((_, i) => (
        <tr key={i}>
          <td className="px-4 py-3" colSpan={4}>
            <div className="h-4 bg-neutral-200 dark:bg-neutral-700 rounded animate-pulse" style={{ width: `${70 - i * 15}%` }} />
          </td>
        </tr>
      ))}
    </>
  );
}

export function CustomerMovementTable({
  title,
  subtitle,
  customers,
  columns,
  loading,
  accentColor,
  emptyMessage = 'No customers in this category',
}: CustomerMovementTableProps) {
  const accent = accentStyles[accentColor];

  return (
    <div className="card-light overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 border-b border-neutral-100 dark:border-neutral-800 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className={`w-2 h-2 rounded-full ${accent.dot}`} />
          <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">{title}</h3>
          <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${accent.badge}`}>
            {loading ? '...' : customers.length}
          </span>
        </div>
        {!loading && (
          <span className={`text-xs font-medium ${accent.header}`}>{subtitle}</span>
        )}
      </div>

      {/* Table */}
      <div className="overflow-x-auto max-h-80 overflow-y-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-neutral-50/95 dark:bg-neutral-800/95 backdrop-blur-sm">
            <tr>
              {columns.map(col => (
                <th
                  key={col.key}
                  className={`px-4 py-2.5 text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wider ${
                    col.align === 'right' ? 'text-right' : 'text-left'
                  }`}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {loading ? (
              <SkeletonRows />
            ) : customers.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-8 text-center text-sm text-neutral-400 dark:text-neutral-500"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              customers.map((customer, idx) => (
                <tr
                  key={`${customer.email}-${idx}`}
                  className="hover:bg-neutral-50 dark:hover:bg-neutral-800/50 transition-colors"
                >
                  {columns.map(col => (
                    <td
                      key={col.key}
                      className={`px-4 py-2.5 ${col.align === 'right' ? 'text-right' : 'text-left'}`}
                    >
                      {col.render(customer)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
