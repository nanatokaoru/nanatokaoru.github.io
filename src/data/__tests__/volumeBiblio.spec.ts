import { describe, expect, it } from 'vitest'
import { SERIES_BIBLIO, seriesBiblio, volumeBiblio, volumeSummary } from '../volumeBiblio'

describe('单行本书目', () => {
  it('keeps 18 / 5 / 5 volumes per series', () => {
    expect(SERIES_BIBLIO.main.volumes).toHaveLength(18)
    expect(SERIES_BIBLIO.summer.volumes).toHaveLength(5)
    expect(SERIES_BIBLIO.school.volumes).toHaveLength(5)
  })

  it('numbers volumes from 1 without gaps', () => {
    for (const series of Object.values(SERIES_BIBLIO)) {
      expect(series.volumes.map((v) => v.volume)).toEqual(
        Array.from({ length: series.volumes.length }, (_, i) => i + 1),
      )
    }
  })

  it('uses unique 13-digit ISBNs and ISO release dates', () => {
    const isbns = Object.values(SERIES_BIBLIO).flatMap((s) => s.volumes.map((v) => v.isbn))
    expect(new Set(isbns).size).toBe(isbns.length)
    for (const isbn of isbns) expect(isbn).toMatch(/^\d{13}$/)
    for (const series of Object.values(SERIES_BIBLIO)) {
      for (const volume of series.volumes) expect(volume.release).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      const sorted = series.volumes.every(
        (volume, i) => i === 0 || series.volumes[i - 1]!.release < volume.release,
      )
      expect(sorted).toBe(true)
    }
  })

  it('keeps the site blurbs for the main series and summaries for the rest', () => {
    expect(Object.keys(SERIES_BIBLIO.main.summaries)).toHaveLength(0)
    expect(Object.keys(SERIES_BIBLIO.summer.summaries)).toHaveLength(5)
    expect(Object.keys(SERIES_BIBLIO.school.summaries)).toHaveLength(5)
    expect(volumeSummary('summer', 1)?.title).toContain('乡村暑假')
    expect(volumeSummary('school', 5)?.paragraphs.join()).toContain('毕业式')
  })

  it('looks up a single volume', () => {
    expect(volumeBiblio('main', 18)?.isbn).toBe('9784592146896')
    expect(seriesBiblio('school').title).toContain('Last Year')
    expect(volumeBiblio('main', 19)).toBeUndefined()
    expect(volumeSummary('main', 1)).toBeUndefined()
  })
})
