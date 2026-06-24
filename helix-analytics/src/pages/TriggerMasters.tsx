import { useState, useCallback, useEffect, FormEvent } from 'react';
import { useTriggerMasters } from '../hooks/useCrm';
import {
  createTriggerMaster,
  updateTriggerMaster,
  deleteTriggerMaster,
  getCaseResolutions,
  createCaseResolutionApi,
  updateCaseResolutionApi,
  deleteCaseResolutionApi,
} from '../api/crm';
import type { CaseTriggerMaster, CaseTriggerSeverity, CaseResolution } from '../types';

// ─── Helpers ──────────────────────────────────────────────────────

function severityBadge(severity: CaseTriggerSeverity) {
  const map = {
    info: 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-800',
    warning: 'bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800',
    critical: 'bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-800',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${map[severity]}`}>
      {severity}
    </span>
  );
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

const categoryColor: Record<string, string> = {
  converted: 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400',
  retained: 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400',
  won_back: 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400',
  resolved: 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400',
  lost: 'bg-rose-100 dark:bg-rose-900/30 text-rose-700 dark:text-rose-400',
  churned: 'bg-rose-100 dark:bg-rose-900/30 text-rose-700 dark:text-rose-400',
  no_action: 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400',
};

// ─── Resolutions Modal ────────────────────────────────────────────

interface ResolutionsModalProps {
  trigger: CaseTriggerMaster;
  onClose: () => void;
}

function ResolutionsModal({ trigger, onClose }: ResolutionsModalProps) {
  const [resolutions, setResolutions] = useState<CaseResolution[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Add form
  const [newCategory, setNewCategory] = useState('');
  const [newSub, setNewSub] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [saving, setSaving] = useState(false);

  // Inline edit
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editSort, setEditSort] = useState(0);

  const fetchResolutions = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getCaseResolutions(trigger.id);
      setResolutions(data);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load resolutions');
    } finally {
      setLoading(false);
    }
  }, [trigger.id]);

  useEffect(() => {
    fetchResolutions();
  }, [fetchResolutions]);

  // Group by category, preserving order
  const groupedByCategory = resolutions.reduce<Record<string, CaseResolution[]>>((acc, r) => {
    if (!acc[r.category]) acc[r.category] = [];
    acc[r.category].push(r);
    return acc;
  }, {});
  const categoryNames = Object.keys(groupedByCategory);

  const existingCategories = [...new Set(resolutions.map((r) => r.category))];

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!newCategory.trim() || !newSub.trim() || !newLabel.trim()) return;
    setSaving(true);
    setError('');
    try {
      const maxSort = Math.max(0, ...resolutions.filter((r) => r.category === newCategory.trim()).map((r) => r.sort_order));
      await createCaseResolutionApi({
        trigger_master_id: trigger.id,
        category: slugify(newCategory),
        sub_category: slugify(newSub),
        label: newLabel.trim(),
        sort_order: maxSort + 1,
      });
      setNewCategory('');
      setNewSub('');
      setNewLabel('');
      fetchResolutions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create resolution');
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (r: CaseResolution) => {
    setEditingId(r.id);
    setEditLabel(r.label);
    setEditSort(r.sort_order);
  };

  const saveEdit = async () => {
    if (!editingId) return;
    try {
      await updateCaseResolutionApi(editingId, { label: editLabel, sort_order: editSort });
      setEditingId(null);
      fetchResolutions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update resolution');
    }
  };

  const toggleActive = async (r: CaseResolution) => {
    try {
      await updateCaseResolutionApi(r.id, { is_active: !r.is_active });
      fetchResolutions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to toggle resolution');
    }
  };

  const handleDelete = async (r: CaseResolution) => {
    if (!confirm(`Delete resolution "${r.label}"?\n\nIf this resolution is used by any existing cases, it will be deactivated instead of deleted.`)) return;
    try {
      await deleteCaseResolutionApi(r.id);
      fetchResolutions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete resolution');
    }
  };

  return (
    <>
      <div className="fixed inset-0 bg-black/40 z-50" onClick={onClose} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div
          className="bg-white dark:bg-neutral-900 rounded-xl shadow-xl w-full max-w-3xl max-h-[85vh] flex flex-col border border-transparent dark:border-neutral-800"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between p-5 border-b border-neutral-100 dark:border-neutral-800">
            <div>
              <h3 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100">
                Manage Resolutions
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                Trigger: <span className="font-medium text-neutral-700 dark:text-neutral-300">{trigger.name}</span>
              </p>
            </div>
            <button
              onClick={onClose}
              className="p-1 rounded text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
              aria-label="Close"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-5">
            {error && (
              <div className="mb-4 p-2.5 bg-rose-50 dark:bg-rose-900/30 border border-rose-200 dark:border-rose-800 rounded-lg text-sm text-rose-700 dark:text-rose-400">
                {error}
              </div>
            )}

            {loading ? (
              <div className="flex items-center justify-center py-10">
                <div className="w-6 h-6 border-2 border-neutral-300 dark:border-neutral-600 border-t-neutral-600 dark:border-t-neutral-300 rounded-full animate-spin" />
              </div>
            ) : (
              <>
                {/* Existing resolutions grouped by category */}
                {categoryNames.length === 0 ? (
                  <p className="text-sm text-neutral-400 text-center py-8">No resolutions defined yet.</p>
                ) : (
                  <div className="space-y-5 mb-6">
                    {categoryNames.map((cat) => (
                      <div key={cat}>
                        <div className="flex items-center gap-2 mb-2">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-xs font-semibold capitalize ${
                              categoryColor[cat] || 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300'
                            }`}
                          >
                            {cat.replace(/_/g, ' ')}
                          </span>
                          <span className="text-xs text-neutral-400">{groupedByCategory[cat].length} options</span>
                        </div>
                        <div className="border border-neutral-200 dark:border-neutral-700 rounded-lg overflow-hidden">
                          <table className="w-full text-sm">
                            <thead>
                              <tr className="bg-neutral-50 dark:bg-neutral-800/50 text-[11px] font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">
                                <th className="text-left px-3 py-2">Sub-category</th>
                                <th className="text-left px-3 py-2">Label</th>
                                <th className="text-left px-3 py-2 w-16">Sort</th>
                                <th className="text-left px-3 py-2 w-20">Active</th>
                                <th className="text-right px-3 py-2 w-20">Actions</th>
                              </tr>
                            </thead>
                            <tbody>
                              {groupedByCategory[cat].map((r) => (
                                <tr key={r.id} className="border-t border-neutral-100 dark:border-neutral-800">
                                  <td className="px-3 py-2">
                                    <code className="text-xs text-neutral-600 dark:text-neutral-400 font-mono">{r.sub_category}</code>
                                  </td>
                                  <td className="px-3 py-2">
                                    {editingId === r.id ? (
                                      <input
                                        type="text"
                                        value={editLabel}
                                        onChange={(e) => setEditLabel(e.target.value)}
                                        className="w-full px-2 py-1 border border-neutral-300 dark:border-neutral-700 rounded text-sm bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100"
                                      />
                                    ) : (
                                      <span className={r.is_active ? 'text-neutral-900 dark:text-neutral-100' : 'text-neutral-400 dark:text-neutral-500 line-through'}>
                                        {r.label}
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-3 py-2">
                                    {editingId === r.id ? (
                                      <input
                                        type="number"
                                        value={editSort}
                                        onChange={(e) => setEditSort(parseInt(e.target.value, 10) || 0)}
                                        className="w-14 px-2 py-1 border border-neutral-300 dark:border-neutral-700 rounded text-sm bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100"
                                      />
                                    ) : (
                                      <span className="text-xs text-neutral-500 dark:text-neutral-400">{r.sort_order}</span>
                                    )}
                                  </td>
                                  <td className="px-3 py-2">
                                    <button
                                      onClick={() => toggleActive(r)}
                                      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                                        r.is_active ? 'bg-emerald-500' : 'bg-neutral-300 dark:bg-neutral-700'
                                      }`}
                                    >
                                      <span
                                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                                          r.is_active ? 'translate-x-5' : 'translate-x-1'
                                        }`}
                                      />
                                    </button>
                                  </td>
                                  <td className="px-3 py-2 text-right">
                                    {editingId === r.id ? (
                                      <div className="flex items-center justify-end gap-1">
                                        <button
                                          onClick={saveEdit}
                                          className="p-1 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 rounded"
                                          title="Save"
                                        >
                                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                          </svg>
                                        </button>
                                        <button
                                          onClick={() => setEditingId(null)}
                                          className="p-1 text-neutral-400 hover:text-neutral-600 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded"
                                          title="Cancel"
                                        >
                                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                          </svg>
                                        </button>
                                      </div>
                                    ) : (
                                      <div className="flex items-center justify-end gap-1">
                                        <button
                                          onClick={() => startEdit(r)}
                                          className="p-1 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded"
                                          title="Edit"
                                        >
                                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                          </svg>
                                        </button>
                                        <button
                                          onClick={() => handleDelete(r)}
                                          className="p-1 text-neutral-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/30 rounded"
                                          title="Delete"
                                        >
                                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                          </svg>
                                        </button>
                                      </div>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Add new resolution form */}
                <form onSubmit={handleCreate} className="border-t border-neutral-200 dark:border-neutral-800 pt-5">
                  <h4 className="text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-3">Add Resolution</h4>
                  <div className="grid grid-cols-3 gap-2 mb-3">
                    <div>
                      <label className="block text-xs text-neutral-500 dark:text-neutral-400 mb-1">Category</label>
                      <input
                        type="text"
                        value={newCategory}
                        onChange={(e) => setNewCategory(e.target.value)}
                        list={`categories-${trigger.id}`}
                        placeholder="e.g. lost"
                        className="w-full px-2.5 py-1.5 border border-neutral-300 dark:border-neutral-700 rounded-lg text-sm bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100"
                      />
                      <datalist id={`categories-${trigger.id}`}>
                        {existingCategories.map((c) => (
                          <option key={c} value={c} />
                        ))}
                      </datalist>
                    </div>
                    <div>
                      <label className="block text-xs text-neutral-500 dark:text-neutral-400 mb-1">Sub-category</label>
                      <input
                        type="text"
                        value={newSub}
                        onChange={(e) => setNewSub(e.target.value)}
                        placeholder="e.g. no_response"
                        className="w-full px-2.5 py-1.5 border border-neutral-300 dark:border-neutral-700 rounded-lg text-sm bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-neutral-500 dark:text-neutral-400 mb-1">Label</label>
                      <input
                        type="text"
                        value={newLabel}
                        onChange={(e) => setNewLabel(e.target.value)}
                        placeholder="e.g. No response"
                        className="w-full px-2.5 py-1.5 border border-neutral-300 dark:border-neutral-700 rounded-lg text-sm bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={saving || !newCategory.trim() || !newSub.trim() || !newLabel.trim()}
                    className="px-4 py-2 bg-primary-500 text-white rounded-lg text-sm font-medium hover:bg-primary-600 disabled:opacity-50 transition-colors"
                  >
                    {saving ? 'Adding...' : 'Add Resolution'}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

// ─── Trigger Form Modal ───────────────────────────────────────────

interface TriggerFormProps {
  trigger?: CaseTriggerMaster | null;
  onClose: () => void;
  onSaved: () => void;
}

function TriggerFormModal({ trigger, onClose, onSaved }: TriggerFormProps) {
  const isEdit = !!trigger;
  const [name, setName] = useState(trigger?.name || '');
  const [slug, setSlug] = useState(trigger?.slug || '');
  const [severity, setSeverity] = useState<CaseTriggerSeverity>(trigger?.severity || 'info');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [autoSlug, setAutoSlug] = useState(!isEdit);

  const handleNameChange = (val: string) => {
    setName(val);
    if (autoSlug) setSlug(slugify(val));
  };

  const handleSubmit = useCallback(async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setError('');

    try {
      if (isEdit && trigger) {
        await updateTriggerMaster(trigger.id, { name: name.trim(), severity });
      } else {
        await createTriggerMaster({
          name: name.trim(),
          slug: slug.trim() || slugify(name),
          severity,
        });
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save trigger');
    } finally {
      setSaving(false);
    }
  }, [name, slug, severity, isEdit, trigger, onSaved]);

  return (
    <>
      <div className="fixed inset-0 bg-black/40 z-50" onClick={onClose} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div
          className="bg-white dark:bg-neutral-900 rounded-xl shadow-xl w-full max-w-lg p-6 border border-transparent dark:border-neutral-800"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between mb-5">
            <h3 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100">
              {isEdit ? 'Edit Trigger' : 'New Trigger'}
            </h3>
            <button
              onClick={onClose}
              className="p-1 rounded text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
              aria-label="Close"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {error && (
            <div className="mb-4 p-2.5 bg-rose-50 dark:bg-rose-900/30 border border-rose-200 dark:border-rose-800 rounded-lg text-sm text-rose-700 dark:text-rose-400">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Name */}
            <div>
              <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                required
                placeholder="e.g. Payment Overdue"
                className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded-lg text-sm bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent placeholder-neutral-400 dark:placeholder-neutral-500"
              />
            </div>

            {/* Slug */}
            <div>
              <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">Slug</label>
              <input
                type="text"
                value={slug}
                onChange={(e) => { setSlug(e.target.value); setAutoSlug(false); }}
                required
                disabled={isEdit}
                placeholder="payment_overdue"
                className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded-lg text-sm bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent placeholder-neutral-400 dark:placeholder-neutral-500 disabled:opacity-50 disabled:cursor-not-allowed font-mono"
              />
              {isEdit && <p className="mt-1 text-xs text-neutral-400">Slug cannot be changed after creation</p>}
            </div>

            {/* Severity */}
            <div>
              <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">Severity</label>
              <div className="flex gap-2">
                {(['info', 'warning', 'critical'] as CaseTriggerSeverity[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSeverity(s)}
                    className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium border transition-colors ${
                      severity === s
                        ? s === 'info'
                          ? 'bg-blue-50 dark:bg-blue-900/30 border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-400'
                          : s === 'warning'
                          ? 'bg-amber-50 dark:bg-amber-900/30 border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-400'
                          : 'bg-rose-50 dark:bg-rose-900/30 border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-400'
                        : 'border-neutral-200 dark:border-neutral-700 text-neutral-500 dark:text-neutral-400 hover:border-neutral-300 dark:hover:border-neutral-600'
                    }`}
                  >
                    {s.charAt(0).toUpperCase() + s.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            {isEdit && (
              <div className="p-3 bg-neutral-50 dark:bg-neutral-800/50 rounded-lg text-xs text-neutral-500 dark:text-neutral-400">
                Manage resolutions from the main table — click the "Resolutions" button on this trigger's row.
              </div>
            )}

            {/* Actions */}
            <div className="flex gap-2 pt-2">
              <button
                type="submit"
                disabled={saving || !name.trim()}
                className="flex-1 py-2.5 bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 rounded-lg text-sm font-medium hover:bg-neutral-800 dark:hover:bg-neutral-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {saving ? 'Saving...' : isEdit ? 'Update Trigger' : 'Create Trigger'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-lg text-sm font-medium hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors"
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

// ─── Delete Confirm Modal ─────────────────────────────────────────

interface DeleteConfirmProps {
  trigger: CaseTriggerMaster;
  onClose: () => void;
  onDeleted: () => void;
}

function DeleteConfirmModal({ trigger, onClose, onDeleted }: DeleteConfirmProps) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  const handleDelete = useCallback(async () => {
    setDeleting(true);
    setError('');
    try {
      await deleteTriggerMaster(trigger.id);
      onDeleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete trigger');
    } finally {
      setDeleting(false);
    }
  }, [trigger.id, onDeleted]);

  return (
    <>
      <div className="fixed inset-0 bg-black/40 z-50" onClick={onClose} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div
          className="bg-white dark:bg-neutral-900 rounded-xl shadow-xl w-full max-w-sm p-6 border border-transparent dark:border-neutral-800"
          onClick={(e) => e.stopPropagation()}
        >
          <h3 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100 mb-2">Delete Trigger</h3>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mb-4">
            Are you sure you want to delete <span className="font-medium text-neutral-900 dark:text-neutral-100">{trigger.name}</span>?
            This cannot be undone.
          </p>

          {error && (
            <div className="mb-4 p-2.5 bg-rose-50 dark:bg-rose-900/30 border border-rose-200 dark:border-rose-800 rounded-lg text-sm text-rose-700 dark:text-rose-400">
              {error}
            </div>
          )}

          <div className="flex gap-2">
            <button onClick={handleDelete} disabled={deleting} className="flex-1 py-2.5 bg-rose-600 text-white rounded-lg text-sm font-medium hover:bg-rose-700 transition-colors disabled:opacity-50">
              {deleting ? 'Deleting...' : 'Delete'}
            </button>
            <button onClick={onClose} className="px-4 py-2.5 bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-lg text-sm font-medium hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors">
              Cancel
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

// ─── Page ─────────────────────────────────────────────────────────

export default function TriggerMasters() {
  const { data: triggers, loading, error, refetch } = useTriggerMasters();
  const [showForm, setShowForm] = useState(false);
  const [editTrigger, setEditTrigger] = useState<CaseTriggerMaster | null>(null);
  const [deletingTrigger, setDeletingTrigger] = useState<CaseTriggerMaster | null>(null);
  const [resolutionsTrigger, setResolutionsTrigger] = useState<CaseTriggerMaster | null>(null);

  const handleOpenCreate = () => {
    setEditTrigger(null);
    setShowForm(true);
  };

  const handleOpenEdit = (t: CaseTriggerMaster) => {
    setEditTrigger(t);
    setShowForm(true);
  };

  const handleSaved = () => {
    setShowForm(false);
    setEditTrigger(null);
    refetch();
  };

  const handleDeleted = () => {
    setDeletingTrigger(null);
    refetch();
  };

  const systemTriggers = triggers.filter((t) => t.is_system);
  const customTriggers = triggers.filter((t) => !t.is_system);

  const renderTriggerRow = (t: CaseTriggerMaster, isSystem: boolean) => (
    <tr key={t.id} className="border-b border-neutral-50 dark:border-neutral-800/50 last:border-0 hover:bg-neutral-50/50 dark:hover:bg-neutral-800/30 transition-colors">
      <td className="px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-neutral-900 dark:text-neutral-100">{t.name}</span>
          {isSystem && (
            <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-neutral-100 dark:bg-neutral-800 text-neutral-500 dark:text-neutral-400 uppercase tracking-wide">
              System
            </span>
          )}
        </div>
      </td>
      <td className="px-4 py-3">
        <code className="text-xs text-neutral-500 dark:text-neutral-400 bg-neutral-100 dark:bg-neutral-800 px-1.5 py-0.5 rounded font-mono">
          {t.slug}
        </code>
      </td>
      <td className="px-4 py-3">{severityBadge(t.severity)}</td>
      <td className="px-4 py-3">
        <button
          onClick={() => setResolutionsTrigger(t)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:border-primary-300 dark:hover:border-primary-700 hover:text-primary-600 dark:hover:text-primary-400 hover:bg-primary-50 dark:hover:bg-primary-900/20 transition-colors"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
          Manage Resolutions
        </button>
      </td>
      <td className="px-4 py-3 text-right">
        <div className="flex items-center justify-end gap-1">
          <button
            onClick={() => handleOpenEdit(t)}
            className="p-1.5 rounded text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
            title="Edit"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
            </svg>
          </button>
          {!isSystem && (
            <button
              onClick={() => setDeletingTrigger(t)}
              className="p-1.5 rounded text-neutral-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/30 transition-colors"
              title="Delete"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </button>
          )}
        </div>
      </td>
    </tr>
  );

  const renderTable = (list: CaseTriggerMaster[], isSystem: boolean) => (
    <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden">
      <table className="w-full">
        <thead>
          <tr className="border-b border-neutral-100 dark:border-neutral-800">
            <th className="text-left px-4 py-3 text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">Name</th>
            <th className="text-left px-4 py-3 text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">Slug</th>
            <th className="text-left px-4 py-3 text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">Severity</th>
            <th className="text-left px-4 py-3 text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">Resolutions</th>
            <th className="text-right px-4 py-3 text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wider w-24">Actions</th>
          </tr>
        </thead>
        <tbody>
          {list.map((t) => renderTriggerRow(t, isSystem))}
          {list.length === 0 && (
            <tr>
              <td colSpan={5} className="px-4 py-12 text-center">
                <div className="text-neutral-400 dark:text-neutral-500">
                  <p className="text-sm">{isSystem ? 'No system triggers found' : 'No custom triggers yet'}</p>
                </div>
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="px-6 py-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-semibold text-neutral-900 dark:text-neutral-100">Trigger Masters</h1>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            Manage case trigger types and their resolution options.
          </p>
        </div>
        <button
          onClick={handleOpenCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 rounded-lg text-sm font-medium hover:bg-neutral-800 dark:hover:bg-neutral-200 transition-colors"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          New Trigger
        </button>
      </div>

      {loading && (
        <div className="flex items-center justify-center py-20">
          <div className="w-8 h-8 border-3 border-neutral-300 dark:border-neutral-600 border-t-neutral-600 dark:border-t-neutral-300 rounded-full animate-spin" />
        </div>
      )}

      {error && !loading && (
        <div className="p-4 bg-rose-50 dark:bg-rose-900/30 border border-rose-200 dark:border-rose-800 rounded-xl text-sm text-rose-700 dark:text-rose-400">
          {error}
        </div>
      )}

      {!loading && !error && (
        <div className="space-y-8">
          <section>
            <h2 className="text-sm font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wider mb-3">
              System Triggers ({systemTriggers.length})
            </h2>
            {renderTable(systemTriggers, true)}
          </section>

          <section>
            <h2 className="text-sm font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wider mb-3">
              Custom Triggers ({customTriggers.length})
            </h2>
            {renderTable(customTriggers, false)}
          </section>
        </div>
      )}

      {showForm && (
        <TriggerFormModal
          trigger={editTrigger}
          onClose={() => { setShowForm(false); setEditTrigger(null); }}
          onSaved={handleSaved}
        />
      )}

      {deletingTrigger && (
        <DeleteConfirmModal
          trigger={deletingTrigger}
          onClose={() => setDeletingTrigger(null)}
          onDeleted={handleDeleted}
        />
      )}

      {resolutionsTrigger && (
        <ResolutionsModal
          trigger={resolutionsTrigger}
          onClose={() => setResolutionsTrigger(null)}
        />
      )}
    </div>
  );
}
