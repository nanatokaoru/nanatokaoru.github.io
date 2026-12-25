import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import StripReader from '../StripReader.vue'

class FakeImage {
  static instances: FakeImage[] = []

  _src = ''
  decoding = ''
  fetchPriority = ''
  listeners: Record<string, Array<() => void>> = {}
  decode = vi.fn().mockResolvedValue(undefined)

  constructor() {
    FakeImage.instances.push(this)
  }

  addEventListener(type: string, fn: () => void) {
    ;(this.listeners[type] ??= []).push(fn)
  }

  removeEventListener() {}

  set src(value: string) {
    this._src = value
  }

  get src() {
    return this._src
  }
}

function mountReader(pages: string[], viewport: { width: number; height: number }, extra: Record<string, unknown> = {}) {
  const wrapper = mount(StripReader, {
    props: { pages, direction: 'ltr', snapMode: 'page', ...extra },
    attachTo: document.body,
  })
  const el = wrapper.find('.strip').element as HTMLElement
  Object.defineProperty(el, 'clientWidth', { value: viewport.width, configurable: true })
  Object.defineProperty(el, 'clientHeight', { value: viewport.height, configurable: true })
  return wrapper
}

async function reopen(wrapper: { vm: { place: (i: number) => void } }) {
  wrapper.vm.place(0)
  await nextTick()
}

afterEach(() => {
  FakeImage.instances.length = 0
  vi.unstubAllGlobals()
})

describe('StripReader', () => {
  it('ArrowRight advances +1 in LTR page mode', async () => {
    const wrapper = mount(StripReader, {
      props: {
        pages: ['/a.jpg', '/b.jpg', '/c.jpg'],
        direction: 'ltr',
        snapMode: 'page',
      },
      attachTo: document.body,
    })
    await nextTick()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }))
    await nextTick()
    expect(wrapper.emitted('index-change')?.at(-1)?.[0]).toBe(1)
    wrapper.unmount()
  })

  it('RTL left clicks keep moving forward', async () => {
    const wrapper = mount(StripReader, {
      props: {
        pages: ['/a.jpg', '/b.jpg', '/c.jpg', '/d.jpg'],
        direction: 'rtl',
        snapMode: 'page',
      },
      attachTo: document.body,
    })
    await nextTick()
    const reader = wrapper.vm as unknown as { slide: (visual: 'left' | 'right') => void }
    reader.slide('left')
    reader.slide('left')
    reader.slide('left')
    await nextTick()
    const indexes = wrapper.emitted('index-change')!.map((event) => event[0])
    expect(indexes.slice(-3)).toEqual([1, 2, 3])
    wrapper.unmount()
  })

  it('replaces a failed page with a gray note', async () => {
    const wrapper = mount(StripReader, {
      props: { pages: ['/missing.jpg', '/ok.jpg'], direction: 'ltr', snapMode: 'page' },
      attachTo: document.body,
    })
    await nextTick()
    await wrapper.findAll('img')[0].trigger('error')
    expect(wrapper.text()).toContain('这一页没有找到')
    expect(wrapper.findAll('img')).toHaveLength(1)
    wrapper.unmount()
  })

  it('wide viewport attaches a forward src window beyond the visible page', async () => {
    vi.stubGlobal('Image', FakeImage)
    const pages = Array.from({ length: 12 }, (_, i) => `/image/p${i}.jpg`)
    const wrapper = mountReader(pages, { width: 1440, height: 900 })
    await reopen(wrapper)

    const imgs = wrapper.findAll('img')
    // 桌面：可见 1 页（jsdom 量不到真实宽度）+ 前向 2，后向被钳到起点
    expect(imgs.length).toBeGreaterThanOrEqual(3)
    // 前向格子在近窗内，走高优先级
    for (const img of imgs) {
      expect(['high', 'low']).toContain(img.attributes('fetchpriority'))
    }
    wrapper.unmount()
  })

  it('narrow viewport shrinks the src window to current + one ahead', async () => {
    vi.stubGlobal('Image', FakeImage)
    const pages = Array.from({ length: 12 }, (_, i) => `/image/p${i}.jpg`)
    const wrapper = mountReader(pages, { width: 390, height: 844 })
    await reopen(wrapper)

    const imgs = wrapper.findAll('img')
    // 窄屏：前向 1、后向 1，起点处只挂当前页 + 前一页
    expect(imgs.length).toBe(2)
    wrapper.unmount()
  })

  it('prefetch holds the warm image reference, marks it low priority and decodes after load', async () => {
    vi.stubGlobal('Image', FakeImage)
    const pages = Array.from({ length: 6 }, (_, i) => `/image/p${i}.jpg`)
    const wrapper = mountReader(pages, { width: 1440, height: 900 })
    await nextTick()

    const reader = wrapper.vm as unknown as { prefetch: (urls: string[]) => void }
    reader.prefetch(['/image/warm-one.jpg'])
    await nextTick()

    const warm = FakeImage.instances.find((img) => img.src.includes('warm-one.jpg'))
    expect(warm).toBeTruthy()
    expect(warm?.fetchPriority).toBe('low')
    expect(FakeImage.instances.length).toBeGreaterThan(0)

    warm?.listeners.load?.[0]()
    await Promise.resolve()
    expect(warm?.decode).toHaveBeenCalled()
    wrapper.unmount()
  })

  it('skips prefetch under saveData / slow network', async () => {
    vi.stubGlobal('Image', FakeImage)
    Object.defineProperty(navigator, 'connection', {
      value: { saveData: true, effectiveType: '4g' },
      configurable: true,
    })
    const pages = Array.from({ length: 6 }, (_, i) => `/image/p${i}.jpg`)
    const wrapper = mountReader(pages, { width: 1440, height: 900 })
    await nextTick()

    const reader = wrapper.vm as unknown as { prefetch: (urls: string[]) => void }
    reader.prefetch(['/image/skip.jpg'])
    await nextTick()

    expect(FakeImage.instances.some((img) => img.src.includes('skip.jpg'))).toBe(false)
    wrapper.unmount()
  })
})
