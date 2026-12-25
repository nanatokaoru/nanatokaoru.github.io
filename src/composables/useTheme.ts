import { computed, ref, watch } from 'vue'

/**
 * 纸面主题：跟随系统 / 浅色 / 深色。
 *
 * 全站配色靠 base.css 的 CSS 变量下发，深色那套挂在 html[data-theme='dark'] 上，
 * 所以切换只需要改根元素的属性，不用动任何组件样式。
 * 首屏那段内联脚本（index.html）会在绘制前先落一次属性，避免深色系统下闪白。
 */
export type ThemePref = 'auto' | 'light' | 'dark'

const THEME_KEY = 'nanatokaoru.theme'
const DARK_QUERY = '(prefers-color-scheme: dark)'

function readPref(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_KEY)
    return v === 'light' || v === 'dark' ? v : 'auto'
  } catch {
    return 'auto'
  }
}

const systemDark = ref(
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(DARK_QUERY).matches
    : false,
)

const pref = ref<ThemePref>(readPref())
const resolved = computed<'light' | 'dark'>(() =>
  pref.value === 'auto' ? (systemDark.value ? 'dark' : 'light') : pref.value,
)

let mediaBound = false

/** 手机浏览器地址栏/状态栏的取色：浅色用品牌品红，深色用页面底色，别在深色下留一条亮粉 */
const BAR_COLOR = { light: '#b03d6e', dark: '#161014' } as const

function apply(theme: 'light' | 'dark') {
  document.documentElement.dataset.theme = theme
  // 让浏览器原生控件（滚动条、输入框）跟着换配色
  document.documentElement.style.colorScheme = theme
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (meta) meta.content = BAR_COLOR[theme]
}

function bindMedia() {
  if (mediaBound || typeof window === 'undefined') return
  if (typeof window.matchMedia !== 'function') return
  mediaBound = true
  const media = window.matchMedia(DARK_QUERY)
  const onChange = (event: MediaQueryListEvent) => {
    systemDark.value = event.matches
  }
  if (typeof media.addEventListener === 'function') media.addEventListener('change', onChange)
  else if (typeof media.addListener === 'function') media.addListener(onChange)
}

/** 在挂载前调用一次：把存下来的偏好落到 <html> 上 */
export function initTheme() {
  bindMedia()
  apply(resolved.value)
  watch(resolved, (theme) => apply(theme), { flush: 'sync' })
}

export function useTheme() {
  function setThemePref(next: ThemePref) {
    pref.value = next
    try {
      if (next === 'auto') localStorage.removeItem(THEME_KEY)
      else localStorage.setItem(THEME_KEY, next)
    } catch {
      /* 隐私模式写不进去就只在本次生效 */
    }
  }

  return { themePref: pref, resolvedTheme: resolved, setThemePref }
}
