import { describe, it, expect } from 'vitest'
import { getPartMeta } from '../catalog'
import { listGallery, resolveGalleryRead } from '../gallery'

describe('gallery', () => {
  it('lists each kind with the counts catalog-meta promises', () => {
    const meta = getPartMeta('main')
    expect(listGallery('main', 'covers')).toHaveLength(meta.counts.covers)
    expect(listGallery('main', 'pictures')).toHaveLength(meta.counts.pictures)
    expect(listGallery('main', 'dual')).toHaveLength(meta.counts.dual)
  })

  it('resolves a covers item to one display image and the list length', () => {
    const r = resolveGalleryRead('main', 'covers', '0', '本篇')
    expect(r?.pages).toHaveLength(1)
    expect(r?.galleryLength).toBe(18)
    expect(r?.galleryIndex).toBe(0)
  })

  it('resolves a dual spread to left+right pages in dual mode', () => {
    const r = resolveGalleryRead('main', 'dual', '0', '本篇')
    expect(r?.mode).toBe('dual')
    expect(r?.pages).toHaveLength(2)
    expect(r?.galleryIndex).toBe(0)
  })

  it('returns null past the end of a list', () => {
    expect(resolveGalleryRead('main', 'covers', '18', '本篇')).toBeNull()
  })
})
