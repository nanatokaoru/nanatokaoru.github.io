import fs from 'node:fs'
import path from 'node:path'
import type { Plugin } from 'vite'
import { parseChapterSource } from './novel/meta'

const VIRTUAL_ID = 'virtual:novel-manifest'
const RESOLVED_ID = `\0${VIRTUAL_ID}`

export interface NovelManifestEntry {
  part: string
  num: number
  volume: number
  title: string
  chars: number
}

/**
 * 把「有哪些话、各属第几卷、标题、字数」这一层信息交给前端，正文按篇章动态加载。
 * 清单每次启动/构建时从 chapters 目录现扫 front matter，不落盘，改稿加稿都不会漏。
 */
export function novelManifestPlugin(): Plugin {
  let root = process.cwd()

  const chaptersDir = () => path.resolve(root, 'src/data/novel/chapters')

  const read = (): NovelManifestEntry[] => {
    const dir = chaptersDir()
    if (!fs.existsSync(dir)) return []
    return fs
      .readdirSync(dir)
      .flatMap((file) => {
        const matched = file.match(/^([a-z]+)-(\d+)\.md$/)
        if (!matched) return []
        const { meta } = parseChapterSource(fs.readFileSync(path.join(dir, file), 'utf8'))
        return [
          {
            part: matched[1],
            num: Number(matched[2]),
            volume: meta.volume,
            title: meta.title,
            chars: meta.chars,
          },
        ]
      })
      .sort((a, b) => a.num - b.num)
  }

  return {
    name: 'novel-manifest',
    configResolved(config) {
      root = config.root
    },
    resolveId(id) {
      if (id === VIRTUAL_ID) return RESOLVED_ID
      return null
    },
    load(id) {
      if (id !== RESOLVED_ID) return null
      return `export default ${JSON.stringify(read())}`
    },
    configureServer(server) {
      const dir = chaptersDir()
      if (!fs.existsSync(dir)) return
      server.watcher.add(dir)
      const refresh = (file: string) => {
        if (path.dirname(file) !== dir) return
        const mod = server.moduleGraph.getModuleById(RESOLVED_ID)
        if (mod) server.moduleGraph.invalidateModule(mod)
        server.ws.send({ type: 'full-reload' })
      }
      server.watcher.on('add', refresh)
      server.watcher.on('unlink', refresh)
      server.watcher.on('change', refresh)
    },
  }
}
