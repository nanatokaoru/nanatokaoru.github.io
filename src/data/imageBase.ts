/**
 * 整页扫描图（`/image/**`）的基址。
 *
 * 默认同站 `/image`；图片将来拆到独立仓库、独立 Pages 站点时，构建时给
 * `VITE_IMAGE_BASE` 一个绝对地址就行，源码里的路径照样写 `/image/...`：
 *
 *   VITE_IMAGE_BASE=https://nanatokaoru.github.io/nk-image/image npm run build
 *
 * 缩略图（`/thumbs/**`）、立绘（`/characters/**`）、看板娘（`/live2d/**`）
 * 都还在主站，这里原样返回。函数是幂等的：已经是绝对地址的不会二次拼接。
 */
const RAW_BASE = import.meta.env.VITE_IMAGE_BASE || '/image'

export const IMAGE_BASE = RAW_BASE.replace(/\/+$/, '')

const IMAGE_PREFIX = '/image/'

export function imageUrl(url: string | undefined): string {
  if (!url) return ''
  if (!url.startsWith(IMAGE_PREFIX)) return url
  return IMAGE_BASE + url.slice('/image'.length)
}
