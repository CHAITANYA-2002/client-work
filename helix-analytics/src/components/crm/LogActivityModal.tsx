import { useState, useEffect } from 'react';
import type { ActivityType, ActivityAttachment } from '../../types';
import { createContactActivity, uploadFile } from '../../api/crm';

interface LogActivityModalProps {
  open: boolean;
  contactId: number;
  onClose: () => void;
  onCreated: () => void;
  /** Pre-fill subject when opening from email thread */
  initialSubject?: string;
  /** Pre-fill description */
  initialDescription?: string;
  /** Pre-fill type */
  initialType?: ActivityType;
}

const ACTIVITY_TYPE_OPTIONS: { value: ActivityType; label: string }[] = [
  { value: 'call', label: 'Call' },
  { value: 'email', label: 'Email' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'meeting', label: 'Meeting' },
  { value: 'note', label: 'Note' },
  { value: 'chat', label: 'Chat' },
  { value: 'demo', label: 'Demo' },
  { value: 'other', label: 'Other' },
];

function formatDatetimeLocal(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function LogActivityModal({ open, contactId, onClose, onCreated, initialSubject, initialDescription, initialType }: LogActivityModalProps) {
  const [type, setType] = useState<ActivityType>('call');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [occurredAt, setOccurredAt] = useState('');
  const [attachments, setAttachments] = useState<ActivityAttachment[]>([]);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) {
      setType('call');
      setSubject('');
      setDescription('');
      setOccurredAt('');
      setAttachments([]);
      setLoading(false);
      setError('');
    } else {
      setOccurredAt(formatDatetimeLocal(new Date()));
      // Pre-fill from props when opening
      if (initialSubject) setSubject(initialSubject);
      if (initialDescription) setDescription(initialDescription);
      if (initialType) setType(initialType);
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData.items;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith('image/')) {
        e.preventDefault();
        const file = item.getAsFile();
        if (!file) continue;
        setUploadingImage(true);
        try {
          const result = await uploadFile(file);
          setAttachments(prev => [...prev, result]);
        } catch {
          setError('Failed to upload image');
        } finally {
          setUploadingImage(false);
        }
        break;
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      await createContactActivity(contactId, {
        type,
        subject: subject || undefined,
        description: description || undefined,
        occurred_at: occurredAt ? new Date(occurredAt).toISOString() : undefined,
        attachments: attachments.length > 0 ? attachments : undefined,
      });
      onCreated();
      onClose();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Failed to log activity';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const inputClass = 'w-full px-3 py-2 border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent';

  return (
    <>
      <div className="fixed inset-0 bg-black/40 z-50" onClick={onClose} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div
          className="bg-white dark:bg-neutral-800 rounded-xl shadow-xl w-full max-w-md p-6"
          onClick={(e) => e.stopPropagation()}
        >
          <h3 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100 mb-4">Log Activity</h3>

          {error && (
            <div className="mb-4 rounded-lg bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                Type <span className="text-rose-500">*</span>
              </label>
              <select value={type} onChange={(e) => setType(e.target.value as ActivityType)} className={inputClass}>
                {ACTIVITY_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">Subject</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className={inputClass}
                placeholder="Activity subject"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">Description</label>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                onPaste={handlePaste}
                className={inputClass}
                placeholder="Describe the activity... (paste screenshots with Ctrl+V)"
              />
              {uploadingImage && <p className="text-xs text-neutral-500 mt-1">Uploading image...</p>}
              {attachments.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-2">
                  {attachments.map((att, i) => (
                    <div key={i} className="relative group">
                      <img src={att.url} alt={att.original_name} className="w-16 h-16 object-cover rounded-lg border border-neutral-200 dark:border-neutral-600" />
                      <button
                        type="button"
                        onClick={() => setAttachments(prev => prev.filter((_, j) => j !== i))}
                        className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-rose-500 text-white rounded-full text-xs flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        &times;
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">Date & Time</label>
              <input
                type="datetime-local"
                value={occurredAt}
                onChange={(e) => setOccurredAt(e.target.value)}
                className={inputClass}
              />
            </div>

            <div className="flex gap-2 pt-4">
              <button
                type="submit"
                disabled={loading}
                className="flex-1 py-2 bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 rounded-lg text-sm font-medium hover:bg-neutral-800 dark:hover:bg-neutral-200 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? 'Logging...' : 'Log Activity'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-neutral-100 dark:bg-neutral-700 text-neutral-700 dark:text-neutral-300 rounded-lg text-sm font-medium hover:bg-neutral-200 dark:hover:bg-neutral-600"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
