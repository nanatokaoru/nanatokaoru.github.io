import { describe, it, expect, beforeEach } from 'vitest'
import { useReaderPrefs } from '../useReaderPrefs'

describe('useReaderPrefs', () => {
  beforeEach(() => localStorage.clear())

  it('defaults to rtl and spread', () => {
    const p = useReaderPrefs()
    expect(p.direction.value).toBe('rtl')
    expect(p.dualSnap.value).toBe('spread')
  })

  it('persists direction toggle', () => {
    const a = useReaderPrefs()
    a.toggleDirection()
    expect(a.direction.value).toBe('ltr')
    const b = useReaderPrefs()
    expect(b.direction.value).toBe('ltr')
  })

  it('defaults to paged layout and persists vertical', () => {
    const a = useReaderPrefs()
    expect(a.layout.value).toBe('paged')
    a.setLayout('vertical')
    expect(a.layout.value).toBe('vertical')
    const b = useReaderPrefs()
    expect(b.layout.value).toBe('vertical')
  })

  it('ignores an unknown stored layout', () => {
    localStorage.setItem('nanatokaoru.reader.layout', 'diagonal')
    const p = useReaderPrefs()
    expect(p.layout.value).toBe('paged')
  })
})
