import type { CrmTask, TaskPriority } from '../../types';

const PRIORITY_STYLES: Record<TaskPriority, string> = {
  low: 'bg-neutral-100 text-neutral-600',
  medium: 'bg-blue-100 text-blue-700',
  high: 'bg-primary-100 text-primary-700',
  urgent: 'bg-rose-100 text-rose-700',
};

const TYPE_LABELS: Record<string, string> = {
  follow_up: 'Follow-up',
  technical: 'Technical',
  sales: 'Sales',
  support: 'Support',
  onboarding: 'Onboarding',
  other: 'Other',
};

interface TaskCardProps {
  task: CrmTask;
  onToggleComplete?: (taskId: number, completed: boolean) => void;
}

export default function TaskCard({ task, onToggleComplete }: TaskCardProps) {
  const isCompleted = task.status === 'completed' || task.status === 'canceled';
  const isOverdue = task.due_date && !isCompleted && new Date(task.due_date) < new Date();

  return (
    <div className={`p-3 rounded-lg border ${isCompleted ? 'border-neutral-200 bg-neutral-50' : isOverdue ? 'border-rose-200 bg-rose-50/30' : 'border-neutral-200 bg-white'}`}>
      <div className="flex items-start gap-3">
        {onToggleComplete && (
          <button
            onClick={() => onToggleComplete(task.id, !isCompleted)}
            className="mt-0.5 flex-shrink-0"
          >
            <div className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-colors ${
              isCompleted ? 'bg-emerald-500 border-emerald-500' : 'border-neutral-300 hover:border-neutral-400'
            }`}>
              {isCompleted && (
                <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                </svg>
              )}
            </div>
          </button>
        )}

        <div className="flex-1 min-w-0">
          <p className={`text-sm font-medium ${isCompleted ? 'text-neutral-400 line-through' : 'text-neutral-900'}`}>
            {task.title}
          </p>

          <div className="flex items-center gap-2 mt-1.5 flex-wrap">
            <span className="text-xs px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-500">
              {TYPE_LABELS[task.type] || task.type}
            </span>
            <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${PRIORITY_STYLES[task.priority]}`}>
              {task.priority}
            </span>
            {task.due_date && (
              <span className={`text-xs ${isOverdue ? 'text-rose-600 font-medium' : 'text-neutral-400'}`}>
                {isOverdue ? 'Overdue: ' : 'Due: '}
                {new Date(task.due_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
              </span>
            )}
            {task.assigned_to_name && (
              <span className="text-xs text-neutral-400">
                → {task.assigned_to_name}
              </span>
            )}
          </div>

          {task.description && (
            <p className="text-xs text-neutral-500 mt-1.5 line-clamp-2">{task.description}</p>
          )}
        </div>
      </div>
    </div>
  );
}
