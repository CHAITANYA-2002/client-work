import type { CrmCaseTrigger } from '../../types';

const ACCENT_COLORS = {
  info: 'bg-blue-400',
  warning: 'bg-amber-400',
  critical: 'bg-rose-500',
};

const DOT_COLORS = {
  info: 'bg-blue-400',
  warning: 'bg-amber-400',
  critical: 'bg-rose-500',
};

function timeAgo(dateStr: string): string {
  const now = new Date();
  const date = new Date(dateStr);
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  const diffMonths = Math.floor(diffDays / 30);
  return `${diffMonths}mo ago`;
}

interface CaseTriggerCardProps {
  trigger: CrmCaseTrigger;
  onResolve?: (triggerId: number) => void;
}

export default function CaseTriggerCard({ trigger, onResolve }: CaseTriggerCardProps) {
  return (
    <div className="flex rounded-lg overflow-hidden bg-white dark:bg-neutral-800 shadow-sm border border-neutral-100 dark:border-neutral-700">
      <div className={`w-1 flex-shrink-0 ${ACCENT_COLORS[trigger.severity]}`} />
      <div className="flex-1 flex items-start justify-between gap-3 px-3 py-2.5">
        <div className="flex items-start gap-2 min-w-0">
          <div className={`w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0 ${DOT_COLORS[trigger.severity]}`} />
          <div className="min-w-0">
            <p className="text-sm font-medium text-neutral-800 dark:text-neutral-200">{trigger.title}</p>
            {trigger.description && (
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 line-clamp-1">{trigger.description}</p>
            )}
            <p className="text-xs text-neutral-400 dark:text-neutral-500 mt-1">{timeAgo(trigger.detected_at)}</p>
          </div>
        </div>
        {onResolve && !trigger.resolved && (
          <button
            onClick={() => onResolve(trigger.id)}
            className="text-xs text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 transition-colors flex-shrink-0 mt-0.5"
          >
            Resolve
          </button>
        )}
      </div>
    </div>
  );
}
