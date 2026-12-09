import { describe, expect, it } from 'vitest'
import { parseLang, translate } from './i18n'

describe('translate', () => {
  it('returns English unchanged', () => {
    expect(translate('en', 'Place order')).toBe('Place order')
  })

  it('returns Hindi when a translation exists', () => {
    expect(translate('hi', 'Place order')).toBe('ऑर्डर करें')
  })

  it('falls back to English for a string with no Hindi yet', () => {
    expect(translate('hi', 'Some brand new label')).toBe('Some brand new label')
  })

  it('fills placeholders in both languages', () => {
    expect(translate('en', 'Only {n} left', { n: 3 })).toBe('Only 3 left')
    expect(translate('hi', 'Only {n} left', { n: 3 })).toBe('सिर्फ़ 3 बचे')
  })

  it('leaves unknown placeholders visible instead of dropping them', () => {
    expect(translate('en', 'Pay {amount}', {})).toBe('Pay {amount}')
  })
})

describe('parseLang', () => {
  it('accepts only hi, defaulting to English', () => {
    expect(parseLang('hi')).toBe('hi')
    expect(parseLang('fr')).toBe('en')
    expect(parseLang(undefined)).toBe('en')
  })
})
