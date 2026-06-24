import { useState, useEffect } from 'react';
import type { User } from '../../types';
import { createCase } from '../../api/crm';
import { getUsers } from '../../api/auth';
import { useTriggerMasters } from '../../hooks/useCrm';

interface CreateCaseModalProps {
  open: boolean;
  contactId: number;
  onClose: () => void;
  onCreated: () => void;
}

export default function CreateCaseModal({ open, contactId, onClose, onCreated }: CreateCaseModalProps) {
  const [triggerMasterId, setTriggerMasterId] = useState<number | ''>('');
  const [assignedTo, setAssignedTo] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const { data: triggerMasters } = useTriggerMasters();

  useEffect(() => {
    if (open) {
      getUsers().then(setUsers).catch(() => {});
    }
  }, [open]);

  useEffect(() => {
    if (!open) {
      setTriggerMasterId('');
      setAssignedTo('');
      setNotes('');
      setLoading(false);
      setError('');
    }
  }, [open]);

  if (!open) return null;

  const canSubmit = triggerMasterId !== '' && !loading;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (triggerMasterId === '') return;
    setLoading(true);
    setError('');

    try {
      await createCase({
        contact_id: contactId,
        trigger_master_id: triggerMasterId as number,
        assigned_to: assignedTo ? Number(assignedTo) : undefined,
        notes: notes || undefined,
      });
      onCreated();
      onClose();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to create case';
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
          className="bg-white dark:bg-neutral-800 rounded-xl shadow-xl w-full max-w-md p-6 max-h-[90vh] overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
        >
          <h3 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100 mb-4">Open Case</h3>

          {error && (
            <div className="mb-4 rounded-lg bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                Trigger Type <span className="text-rose-500">*</span>
              </label>
              <select
                value={triggerMasterId}
                onChange={(e) => setTriggerMasterId(e.target.value ? Number(e.target.value) : '')}
                className={inputClass}
              >
                <option value="">Select a trigger type...</option>
                {triggerMasters.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                Assignee
              </label>
              <select
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
                className={inputClass}
              >
                <option value="">Unassigned</option>
                {users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                Notes
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className={inputClass}
                placeholder="Initial notes about this case..."
              />
            </div>

            <div className="flex gap-2 pt-4">
              <button
                type="submit"
                disabled={!canSubmit}
                className="flex-1 py-2 bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 rounded-lg text-sm font-medium hover:bg-neutral-800 dark:hover:bg-neutral-200 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? 'Creating...' : 'Open Case'}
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
