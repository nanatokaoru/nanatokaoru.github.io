import { describe, expect, it } from 'vitest'
import { clampOffset, coverScale } from '../portraitCrop'

describe('portrait crop', () => {
  it('covers a portrait frame with the larger axis', () => {
    expect(coverScale(400, 200, 300, 400)).toBe(2)
    expect(coverScale(200, 400, 300, 400)).toBe(1.5)
  })

  it('keeps the image from sliding off the frame', () => {
    expect(clampOffset(20, 300, 600)).toBe(0)
    expect(clampOffset(-400, 300, 600)).toBe(-300)
    expect(clampOffset(-120, 300, 600)).toBe(-120)
  })
})
