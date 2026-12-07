import { describe, expect, it } from 'vitest'
import { gstSplit, rupees } from './money'

describe('gstSplit', () => {
  it('splits a GST-inclusive total into taxable value and equal halves', () => {
    const s = gstSplit(14500, 5)
    expect(s.taxable + s.cgst + s.sgst).toBe(14500)
    expect(s.taxable).toBe(13810)
    expect(Math.abs(s.cgst - s.sgst)).toBeLessThanOrEqual(1)
  })
  it('handles zero GST', () => {
    expect(gstSplit(5000, 0)).toEqual({ taxable: 5000, cgst: 0, sgst: 0, tax: 0 })
  })
})

describe('rupees', () => {
  it('formats in Indian grouping', () => {
    expect(rupees(12345600)).toBe('₹1,23,456')
    expect(rupees(13810)).toBe('₹138.10')
  })
})
