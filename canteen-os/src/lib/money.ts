/** Paise to "₹1,234" (or "₹1,234.50" when there are paise). */
export function rupees(paise: number, opts: { decimals?: boolean } = {}) {
  const value = paise / 100
  const decimals = opts.decimals ?? !Number.isInteger(value)
  return `₹${value.toLocaleString('en-IN', { minimumFractionDigits: decimals ? 2 : 0, maximumFractionDigits: decimals ? 2 : 0 })}`
}

/** Compact for charts and tiles: ₹1.2L, ₹45k. */
export function rupeesShort(paise: number) {
  const r = paise / 100
  if (r >= 1e7) return `₹${(r / 1e7).toFixed(1)}Cr`
  if (r >= 1e5) return `₹${(r / 1e5).toFixed(1)}L`
  if (r >= 1e3) return `₹${(r / 1e3).toFixed(1)}k`
  return `₹${Math.round(r)}`
}

/** Prices include GST. Split a GST-inclusive total into taxable value + CGST + SGST. */
export function gstSplit(total: number, gstPercent: number) {
  const taxable = Math.round((total * 100) / (100 + gstPercent))
  const tax = total - taxable
  const cgst = Math.floor(tax / 2)
  return { taxable, cgst, sgst: tax - cgst, tax }
}
