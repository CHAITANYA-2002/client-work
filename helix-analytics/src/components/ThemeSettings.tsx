import { useState } from 'react';
import { useTheme, resolveThemeShades } from '../context/ThemeContext';
import type { ThemePreset, ThemeShades } from '../types';

interface ThemeSettingsProps {
  open: boolean;
  onClose: () => void;
}

const PRESET_LABELS: Record<ThemePreset, string> = {
  amber: 'Amber',
  blue: 'Blue',
  emerald: 'Emerald',
  rose: 'Rose',
  violet: 'Violet',
  cyan: 'Cyan',
  indigo: 'Indigo',
  orange: 'Orange',
};

export default function ThemeSettings({ open, onClose }: ThemeSettingsProps) {
  const { theme, setTheme, presets, presetShades } = useTheme();
  const [selected, setSelected] = useState(theme);
  const [customHex, setCustomHex] = useState(
    /^#[0-9a-fA-F]{6}$/.test(theme) ? theme : '#3b82f6'
  );
  const [isCustom, setIsCustom] = useState(
    !presets.includes(theme as ThemePreset) && /^#[0-9a-fA-F]{6}$/.test(theme)
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const previewShades: ThemeShades = isCustom
    ? resolveThemeShades(customHex)
    : resolveThemeShades(selected);

  const handleSave = async () => {
    setSaving(true);
    setError('');
    try {
      const value = isCustom ? customHex : selected;
      await setTheme(value);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save theme');
    } finally {
      setSaving(false);
    }
  };

  const isValidHex = /^#[0-9a-fA-F]{6}$/.test(customHex);

  return (
    <>
      <div className="fixed inset-0 bg-black/40 z-50" onClick={onClose} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div
          className="bg-white dark:bg-neutral-900 rounded-xl shadow-xl w-full max-w-md p-6 max-h-[90vh] overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
        >
          <h3 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100 mb-1">Theme Color</h3>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mb-5">Choose a color theme for the entire dashboard.</p>

          {error && (
            <div className="mb-4 rounded-lg bg-rose-50 dark:bg-rose-900/30 border border-rose-200 dark:border-rose-800 px-4 py-3 text-sm text-rose-700 dark:text-rose-400">
              {error}
            </div>
          )}

          {/* Preset grid */}
          <div className="grid grid-cols-4 gap-3 mb-4">
            {presets.map((preset) => {
              const shades = presetShades[preset];
              const isActive = !isCustom && selected === preset;
              return (
                <button
                  key={preset}
                  onClick={() => {
                    setSelected(preset);
                    setIsCustom(false);
                  }}
                  className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border-2 transition-all ${
                    isActive
                      ? 'border-neutral-900 dark:border-neutral-100 bg-neutral-50 dark:bg-neutral-800'
                      : 'border-neutral-200 dark:border-neutral-700 hover:border-neutral-300 dark:hover:border-neutral-600'
                  }`}
                >
                  <div
                    className="w-8 h-8 rounded-full shadow-sm"
                    style={{ backgroundColor: shades[400] }}
                  />
                  <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    {PRESET_LABELS[preset]}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Custom hex */}
          <div className="mb-5">
            <button
              onClick={() => setIsCustom(true)}
              className={`w-full flex items-center gap-3 p-3 rounded-xl border-2 transition-all ${
                isCustom
                  ? 'border-neutral-900 dark:border-neutral-100 bg-neutral-50 dark:bg-neutral-800'
                  : 'border-neutral-200 dark:border-neutral-700 hover:border-neutral-300 dark:hover:border-neutral-600'
              }`}
            >
              <div
                className="w-8 h-8 rounded-full shadow-sm border border-neutral-200 dark:border-neutral-700"
                style={{
                  background: isValidHex
                    ? `conic-gradient(from 0deg, ${customHex}, ${customHex}cc, ${customHex}66, ${customHex})`
                    : '#e5e5e5',
                }}
              />
              <span className="text-sm font-medium text-neutral-700 dark:text-neutral-300">Custom Color</span>
            </button>

            {isCustom && (
              <div className="mt-3 flex items-center gap-3 px-1">
                <input
                  type="color"
                  value={isValidHex ? customHex : '#3b82f6'}
                  onChange={(e) => setCustomHex(e.target.value)}
                  className="w-10 h-10 rounded-lg cursor-pointer border-0 p-0"
                />
                <input
                  type="text"
                  value={customHex}
                  onChange={(e) => setCustomHex(e.target.value)}
                  placeholder="#3b82f6"
                  maxLength={7}
                  className={`flex-1 px-3 py-2 border rounded-lg text-sm font-mono bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 ${
                    isValidHex
                      ? 'border-neutral-300 dark:border-neutral-700 focus:ring-primary-400'
                      : 'border-rose-300 dark:border-rose-700 focus:ring-rose-400'
                  }`}
                />
              </div>
            )}
          </div>

          {/* Preview strip */}
          <div className="mb-5">
            <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wide mb-2">Preview</p>
            <div className="flex rounded-xl overflow-hidden h-8">
              {([50, 100, 200, 300, 400, 500, 600, 700, 800, 900] as const).map((shade) => (
                <div
                  key={shade}
                  className="flex-1"
                  style={{ backgroundColor: previewShades[shade] }}
                  title={`${shade}: ${previewShades[shade]}`}
                />
              ))}
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-2">
            <button
              onClick={handleSave}
              disabled={saving || (isCustom && !isValidHex)}
              className="flex-1 py-2 bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 rounded-lg text-sm font-medium hover:bg-neutral-800 dark:hover:bg-neutral-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {saving ? 'Saving...' : 'Save Theme'}
            </button>
            <button
              onClick={onClose}
              className="px-4 py-2 bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-lg text-sm font-medium hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
