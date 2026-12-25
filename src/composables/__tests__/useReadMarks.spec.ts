import { beforeEach, describe, expect, it } from 'vitest'
import { passReadThreshold, useReadMarks } from '../useReadMarks'

const KEY = 'nanatokaoru.readmarks'

describe('useReadMarks', () => {
  beforeEach(() => localStorage.clear())

  it('starts empty and cannot read before marking', () => {
    const marks = useReadMarks()
    expect(marks.readCount('main')).toBe(0)
    expect(marks.isRead('main', 3)).toBe(false)
    expect(marks.pageOf('main', 3)).toBeNull()
  })

  it('marks a chapter read once and keeps the set sorted', () => {
    const marks = useReadMarks()
    marks.markRead('main', 5)
    marks.markRead('main', 2)
    marks.markRead('main', 5)
    expect(marks.isRead('main', 5)).toBe(true)
    expect([...marks.readSet('main')]).toEqual([2, 5])
    expect(marks.readCount('main')).toBe(2)
    // 分篇互不影响
    expect(marks.isRead('summer', 5)).toBe(false)
  })

  it('remembers the page of each chapter separately from the part', () => {
    const marks = useReadMarks()
    marks.savePage('main', 7, 12)
    marks.savePage('main', 8, 3)
    expect(marks.pageOf('main', 7)).toBe(12)
    expect(marks.pageOf('main', 8)).toBe(3)
    expect(marks.pageOf('summer', 7)).toBeNull()
  })

  it('drops out-of-range input instead of storing it', () => {
    const marks = useReadMarks()
    marks.markRead('main', 0)
    marks.markRead('main', 501)
    marks.savePage('main', 3, 0)
    marks.savePage('main', 3, 10000)
    expect(marks.readCount('main')).toBe(0)
    expect(marks.pageOf('main', 3)).toBeNull()
  })

  it('survives a broken stored value', () => {
    localStorage.setItem(KEY, '{')
    const marks = useReadMarks()
    expect(marks.readCount('main')).toBe(0)
    marks.markRead('main', 1)
    expect(marks.isRead('main', 1)).toBe(true)
  })

  it('clears one part without touching others', () => {
    const marks = useReadMarks()
    marks.markRead('main', 1)
    marks.markRead('summer', 1)
    marks.clear('main')
    expect(marks.readCount('main')).toBe(0)
    expect(marks.isRead('summer', 1)).toBe(true)
  })
})

describe('passReadThreshold', () => {
  it('counts a chapter read at 80% of its pages', () => {
    expect(passReadThreshold(8, 10)).toBe(true)
    expect(passReadThreshold(7, 10)).toBe(false)
    expect(passReadThreshold(4, 5)).toBe(true)
    // 单页话翻到第 1 页就算读完
    expect(passReadThreshold(1, 1)).toBe(true)
  })

  it('rejects nonsense totals', () => {
    expect(passReadThreshold(0, 10)).toBe(false)
    expect(passReadThreshold(3, 0)).toBe(false)
  })
})
