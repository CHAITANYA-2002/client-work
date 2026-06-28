// Lightweight client-side CSV export — no deps. Triggers a browser download.

export interface CsvColumn<T> {
  key: keyof T | string;
  label: string;
  /** Optional value transformer (e.g. format currency / dates). */
  format?: (row: T) => string | number | null | undefined;
}

function escapeCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const s = String(value);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function exportToCsv<T>(
  filename: string,
  rows: T[],
  columns: CsvColumn<T>[],
): void {
  const header = columns.map((c) => escapeCell(c.label)).join(',');
  const body = rows.map((row) =>
    columns
      .map((c) => escapeCell(c.format ? c.format(row) : (row as Record<string, unknown>)[c.key as string]))
      .join(','),
  );
  // BOM so Excel reads UTF-8 correctly.
  const csv = '﻿' + [header, ...body].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** Convenience: a date-stamped filename like `helix-customers-2026-06-25.csv`. */
export function stampedFilename(base: string): string {
  return `helix-${base}-${new Date().toISOString().slice(0, 10)}.csv`;
}
