import type { CrmActivity, ActivityType } from '../../types';

const TYPE_COLORS: Record<ActivityType, string> = {
  call: 'bg-green-500',
  email: 'bg-blue-500',
  whatsapp: 'bg-green-600',
  meeting: 'bg-purple-500',
  note: 'bg-neutral-500',
  chat: 'bg-cyan-500',
  demo: 'bg-primary-500',
  other: 'bg-neutral-400',
};

const TYPE_LABELS: Record<ActivityType, string> = {
  call: 'Call',
  email: 'Email',
  whatsapp: 'WhatsApp',
  meeting: 'Meeting',
  note: 'Note',
  chat: 'Chat',
  demo: 'Demo',
  other: 'Other',
};

interface ActivityTimelineProps {
  activities: CrmActivity[];
  onEdit?: (activity: CrmActivity) => void;
  onDelete?: (activity: CrmActivity) => void;
}

export default function ActivityTimeline({ activities, onEdit, onDelete }: ActivityTimelineProps) {
  if (activities.length === 0) {
    return (
      <div className="text-center py-8 text-neutral-400 dark:text-neutral-500">
        <p className="text-sm">No activities logged yet</p>
      </div>
    );
  }

  return (
    <div className="space-y-0">
      {activities.map((activity, idx) => (
        <div key={activity.id} className="flex gap-3 group/activity">
          {/* Timeline line + dot */}
          <div className="flex flex-col items-center">
            <div className={`w-3 h-3 rounded-full ${TYPE_COLORS[activity.type]} flex-shrink-0 mt-1.5`} />
            {idx < activities.length - 1 && <div className="w-px flex-1 bg-neutral-200 dark:bg-neutral-700 my-1" />}
          </div>

          {/* Content */}
          <div className="pb-4 flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400 bg-neutral-100 dark:bg-neutral-700 px-1.5 py-0.5 rounded">
                {TYPE_LABELS[activity.type]}
              </span>
              {activity.subject && (
                <span className="text-sm font-medium text-neutral-900 dark:text-neutral-100 truncate">{activity.subject}</span>
              )}

              {/* Edit / Delete buttons (hover) */}
              {(onEdit || onDelete) && (
                <div className="ml-auto flex items-center gap-1 opacity-0 group-hover/activity:opacity-100 transition-opacity">
                  {onEdit && (
                    <button
                      type="button"
                      onClick={() => onEdit(activity)}
                      className="p-1 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300"
                      title="Edit activity"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                      </svg>
                    </button>
                  )}
                  {onDelete && (
                    <button
                      type="button"
                      onClick={() => onDelete(activity)}
                      className="p-1 text-neutral-400 hover:text-rose-500 dark:hover:text-rose-400"
                      title="Delete activity"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  )}
                </div>
              )}
            </div>
            {activity.description && (
              <p className="text-sm text-neutral-600 dark:text-neutral-300 mt-1 whitespace-pre-wrap">{activity.description}</p>
            )}

            {/* Attachment thumbnails */}
            {activity.attachments && activity.attachments.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-2">
                {activity.attachments.map((att, i) => (
                  <a
                    key={i}
                    href={att.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block w-16 h-16 rounded-lg overflow-hidden border border-neutral-200 dark:border-neutral-600 hover:border-primary-400 transition-colors"
                  >
                    <img
                      src={att.url}
                      alt={att.original_name}
                      className="w-full h-full object-cover"
                    />
                  </a>
                ))}
              </div>
            )}

            <div className="flex items-center gap-2 mt-1 text-xs text-neutral-400 dark:text-neutral-500">
              <span>{activity.created_by_name}</span>
              <span>&middot;</span>
              <span>
                {new Date(activity.occurred_at).toLocaleDateString('en-US', {
                  month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
                })}
              </span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
