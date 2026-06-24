import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { getThemeSetting, updateThemeSetting as apiUpdateTheme } from '../api/settings';
import type { ThemePreset, ThemeShades } from '../types';

// ─── Preset shade maps ──────────────────────────────────────────────

const PRESET_SHADES: Record<ThemePreset, ThemeShades> = {
  amber: {
    50: '#fefce8', 100: '#fef9c3', 200: '#fef08a', 300: '#fde047',
    400: '#facc15', 500: '#eab308', 600: '#ca8a04', 700: '#a16207',
    800: '#854d0e', 900: '#713f12',
  },
  blue: {
    50: '#eff6ff', 100: '#dbeafe', 200: '#bfdbfe', 300: '#93c5fd',
    400: '#60a5fa', 500: '#3b82f6', 600: '#2563eb', 700: '#1d4ed8',
    800: '#1e40af', 900: '#1e3a8a',
  },
  emerald: {
    50: '#ecfdf5', 100: '#d1fae5', 200: '#a7f3d0', 300: '#6ee7b7',
    400: '#34d399', 500: '#10b981', 600: '#059669', 700: '#047857',
    800: '#065f46', 900: '#064e3b',
  },
  rose: {
    50: '#fff1f2', 100: '#ffe4e6', 200: '#fecdd3', 300: '#fda4af',
    400: '#fb7185', 500: '#f43f5e', 600: '#e11d48', 700: '#be123c',
    800: '#9f1239', 900: '#881337',
  },
  violet: {
    50: '#f5f3ff', 100: '#ede9fe', 200: '#ddd6fe', 300: '#c4b5fd',
    400: '#a78bfa', 500: '#8b5cf6', 600: '#7c3aed', 700: '#6d28d9',
    800: '#5b21b6', 900: '#4c1d95',
  },
  cyan: {
    50: '#ecfeff', 100: '#cffafe', 200: '#a5f3fc', 300: '#67e8f9',
    400: '#22d3ee', 500: '#06b6d4', 600: '#0891b2', 700: '#0e7490',
    800: '#155e75', 900: '#164e63',
  },
  indigo: {
    50: '#eef2ff', 100: '#e0e7ff', 200: '#c7d2fe', 300: '#a5b4fc',
    400: '#818cf8', 500: '#6366f1', 600: '#4f46e5', 700: '#4338ca',
    800: '#3730a3', 900: '#312e81',
  },
  orange: {
    50: '#fff7ed', 100: '#ffedd5', 200: '#fed7aa', 300: '#fdba74',
    400: '#fb923c', 500: '#f97316', 600: '#ea580c', 700: '#c2410c',
    800: '#9a3412', 900: '#7c2d12',
  },
};

// ─── HSL-based palette generation for custom hex codes ──────────────

function hexToHSL(hex: string): { h: number; s: number; l: number } {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;

  if (max === min) return { h: 0, s: 0, l };

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;

  return { h: h * 360, s, l };
}

function hslToHex(h: number, s: number, l: number): string {
  const hue2rgb = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };

  if (s === 0) {
    const val = Math.round(l * 255);
    return `#${val.toString(16).padStart(2, '0').repeat(3)}`;
  }

  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hN = h / 360;

  const r = Math.round(hue2rgb(p, q, hN + 1 / 3) * 255);
  const g = Math.round(hue2rgb(p, q, hN) * 255);
  const b = Math.round(hue2rgb(p, q, hN - 1 / 3) * 255);

  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function generateShadesFromHex(hex: string): ThemeShades {
  const { h, s } = hexToHSL(hex);
  // Generate shades from very light (50) to very dark (900)
  const lightnesses = [0.97, 0.93, 0.86, 0.76, 0.64, 0.53, 0.43, 0.35, 0.28, 0.22];
  const saturations = [0.8, 0.85, 0.9, 0.92, 1.0, 1.0, 0.95, 0.9, 0.85, 0.8];
  const keys = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900] as const;

  const shades = {} as ThemeShades;
  keys.forEach((key, i) => {
    shades[key] = hslToHex(h, s * saturations[i], lightnesses[i]);
  });
  return shades;
}

// ─── Resolve theme string → shades ──────────────────────────────────

export function resolveThemeShades(theme: string): ThemeShades {
  if (theme in PRESET_SHADES) {
    return PRESET_SHADES[theme as ThemePreset];
  }
  if (/^#[0-9a-fA-F]{6}$/.test(theme)) {
    return generateShadesFromHex(theme);
  }
  return PRESET_SHADES.indigo;
}

// ─── Apply CSS vars ─────────────────────────────────────────────────

const SHADE_KEYS: Array<keyof ThemeShades> = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900];

function applyThemeVars(shades: ThemeShades) {
  const root = document.documentElement;
  SHADE_KEYS.forEach((key) => {
    root.style.setProperty(`--theme-${key}`, shades[key]);
  });
}

// ─── Dark mode helpers ──────────────────────────────────────────────

const DARK_MODE_KEY = 'helix_dark_mode';

function getInitialDarkMode(): boolean {
  const stored = localStorage.getItem(DARK_MODE_KEY);
  if (stored !== null) return stored === 'true';
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function applyDarkMode(isDark: boolean) {
  if (isDark) {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
}

// ─── Context ────────────────────────────────────────────────────────

interface ThemeContextValue {
  theme: string;
  setTheme: (theme: string) => Promise<void>;
  shades: ThemeShades;
  presets: ThemePreset[];
  presetShades: Record<ThemePreset, ThemeShades>;
  isDark: boolean;
  toggleDarkMode: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const THEME_PRESETS_LIST: ThemePreset[] = ['indigo', 'violet', 'blue', 'cyan', 'emerald', 'rose', 'amber', 'orange'];
const STORAGE_KEY = 'helix_theme';

export function ThemeProvider({ children }: { children: ReactNode }) {
  // Initialize from localStorage cache immediately to avoid FOUC
  const cached = localStorage.getItem(STORAGE_KEY) || 'indigo';
  const [theme, setThemeState] = useState(cached);
  const [shades, setShades] = useState<ThemeShades>(() => {
    const s = resolveThemeShades(cached);
    applyThemeVars(s);
    return s;
  });

  // Dark mode state
  const [isDark, setIsDark] = useState(getInitialDarkMode);

  // Ensure dark class is applied on mount
  useEffect(() => {
    applyDarkMode(isDark);
  }, [isDark]);

  // Fetch from API on mount
  useEffect(() => {
    getThemeSetting()
      .then((serverTheme) => {
        if (serverTheme && serverTheme !== theme) {
          setThemeState(serverTheme);
          const s = resolveThemeShades(serverTheme);
          setShades(s);
          applyThemeVars(s);
          localStorage.setItem(STORAGE_KEY, serverTheme);
        }
      })
      .catch(() => {
        // Silently fall back to cached/default
      });
    // Only run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setTheme = useCallback(async (newTheme: string) => {
    // Optimistic update
    setThemeState(newTheme);
    const s = resolveThemeShades(newTheme);
    setShades(s);
    applyThemeVars(s);
    localStorage.setItem(STORAGE_KEY, newTheme);

    // Persist to server
    await apiUpdateTheme(newTheme);
  }, []);

  const toggleDarkMode = useCallback(() => {
    setIsDark((prev) => {
      const next = !prev;
      localStorage.setItem(DARK_MODE_KEY, String(next));
      applyDarkMode(next);
      return next;
    });
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, shades, presets: THEME_PRESETS_LIST, presetShades: PRESET_SHADES, isDark, toggleDarkMode }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within a ThemeProvider');
  return ctx;
}

export { PRESET_SHADES };
