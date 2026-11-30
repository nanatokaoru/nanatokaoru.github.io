import fs from 'node:fs'
import path from 'node:path'
import type { Connect, Plugin } from 'vite'
import { applyChapterEdits, type ChapterEdit } from './chapterEdits'
import { applyDualMark, type DualItem } from './dualSpreads'
import { characterPortraitImage, characterSheetImage, normalizeWorldCast, worldMapImage } from './worldCast'

interface StoredChapter {
  leftImageUrl?: string
  chapterName?: string
  num?: number
  pages?: string[]
}

const FILES: Record<string, string> = {
  main: 'src/data/book1-chapters.json',
  summer: 'src/data/book2-chapters.json',
  school: 'src/data/book3-chapters.json',
}

const DUAL_FILES: Record<string, string> = {
  main: 'src/data/book1-dual-pictures.json',
  summer: 'src/data/book2-dual-pictures.json',
  school: 'src/data/book3-dual-pictures.json',
}

function readBody(req: Connect.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => chunks.push(chunk))
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

export function chapterConfigPlugin(): Plugin {
  return {
    name: 'chapter-config',
    configureServer(server) {
      server.middlewares.use('/__config/chapters', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 404
          res.end()
          return
        }
        void (async () => {
          try {
            const body = JSON.parse(await readBody(req)) as {
              part?: string
              chapters?: ChapterEdit[]
            }
            const rel = body.part ? FILES[body.part] : undefined
            if (!rel || !Array.isArray(body.chapters)) throw new Error('请求无效')
            const full = path.resolve(server.config.root, rel)
            const current = JSON.parse(fs.readFileSync(full, 'utf8')) as StoredChapter[]
            if (!Array.isArray(current)) throw new Error('章节文件格式不对')
            const next = applyChapterEdits(current, body.chapters)
            fs.writeFileSync(full, `${JSON.stringify(next, null, 2)}\n`)
            res.setHeader('content-type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ ok: true }))
          } catch (error) {
            res.statusCode = 400
            res.setHeader('content-type', 'application/json; charset=utf-8')
            res.end(
              JSON.stringify({
                ok: false,
                error: error instanceof Error ? error.message : '保存失败',
              }),
            )
          }
        })()
      })

      server.middlewares.use('/__config/dual', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 404
          res.end()
          return
        }
        void (async () => {
          try {
            const body = JSON.parse(await readBody(req)) as {
              part?: string
              leftImageUrl?: string
              rightImageUrl?: string
              marked?: boolean
            }
            const rel = body.part ? DUAL_FILES[body.part] : undefined
            if (!rel || typeof body.leftImageUrl !== 'string' || typeof body.rightImageUrl !== 'string') {
              throw new Error('请求无效')
            }
            if (!body.leftImageUrl.startsWith('/image/') || !body.rightImageUrl.startsWith('/image/')) {
              throw new Error('页面路径无效')
            }
            const full = path.resolve(server.config.root, rel)
            const current = JSON.parse(fs.readFileSync(full, 'utf8')) as DualItem[]
            if (!Array.isArray(current)) throw new Error('双页图文件格式不对')
            const next = applyDualMark(
              current,
              { leftImageUrl: body.leftImageUrl, rightImageUrl: body.rightImageUrl },
              Boolean(body.marked),
            )
            fs.writeFileSync(full, `${JSON.stringify(next, null, 2)}\n`)
            server.ws.send({
              type: 'custom',
              event: 'dual:updated',
              data: { part: body.part, items: next },
            })
            res.setHeader('content-type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ ok: true, marked: Boolean(body.marked), count: next.length }))
          } catch (error) {
            res.statusCode = 400
            res.setHeader('content-type', 'application/json; charset=utf-8')
            res.end(
              JSON.stringify({
                ok: false,
                error: error instanceof Error ? error.message : '保存失败',
              }),
            )
          }
        })()
      })

      server.middlewares.use('/__config/world-sheet', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 404
          res.end()
          return
        }
        void (async () => {
          try {
            const body = JSON.parse(await readBody(req)) as {
              id?: string
              slot?: number
              remove?: boolean
              data?: string
              fileName?: string
            }
            const id = body.id ?? ''
            if (!/^[a-z][a-z0-9-]*$/.test(id)) throw new Error('角色编号无效')
            const dir = path.resolve(server.config.root, 'public/characters')
            fs.mkdirSync(dir, { recursive: true })
            if (body.remove) {
              if (body.fileName) {
                const base = path.basename(body.fileName)
                if (!base.startsWith(`${id}.`) && !base.startsWith(`${id}-sheet-`)) {
                  throw new Error('文件名无效')
                }
                if (!/\.(png|jpg|webp)$/.test(base)) throw new Error('文件名无效')
                const target = path.join(dir, base)
                if (fs.existsSync(target)) fs.unlinkSync(target)
              } else {
                for (const ext of ['png', 'jpg', 'webp']) {
                  const file = path.join(dir, `${id}.${ext}`)
                  if (fs.existsSync(file)) fs.unlinkSync(file)
                }
              }
              res.setHeader('content-type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ ok: true }))
              return
            }
            const slot = body.slot
            const image = characterSheetImage(id, body.data ?? '', slot)
            const siblings =
              slot != null
                ? ['png', 'jpg', 'webp'].map((ext) => path.join(dir, `${id}-sheet-${slot}.${ext}`))
                : ['png', 'jpg', 'webp'].map((ext) => path.join(dir, `${id}.${ext}`))
            for (const file of siblings) {
              if (path.basename(file) !== image.fileName && fs.existsSync(file)) fs.unlinkSync(file)
            }
            fs.writeFileSync(path.join(dir, image.fileName), image.bytes)
            res.setHeader('content-type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ ok: true, sheet: `/characters/${image.fileName}` }))
          } catch (error) {
            res.statusCode = 400
            res.setHeader('content-type', 'application/json; charset=utf-8')
            res.end(
              JSON.stringify({
                ok: false,
                error: error instanceof Error ? error.message : '保存失败',
              }),
            )
          }
        })()
      })

      server.middlewares.use('/__config/world-portrait', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 404
          res.end()
          return
        }
        void (async () => {
          try {
            const body = JSON.parse(await readBody(req)) as { id?: string; remove?: boolean; data?: string }
            const id = body.id ?? ''
            if (!/^[a-z][a-z0-9-]*$/.test(id)) throw new Error('角色编号无效')
            const dir = path.resolve(server.config.root, 'public/characters')
            fs.mkdirSync(dir, { recursive: true })
            const siblings = ['png', 'jpg', 'webp'].map((ext) => path.join(dir, `${id}-card.${ext}`))
            if (body.remove) {
              for (const file of siblings) if (fs.existsSync(file)) fs.unlinkSync(file)
              res.setHeader('content-type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ ok: true }))
              return
            }
            const image = characterPortraitImage(id, body.data ?? '')
            for (const file of siblings) {
              if (path.basename(file) !== image.fileName && fs.existsSync(file)) fs.unlinkSync(file)
            }
            fs.writeFileSync(path.join(dir, image.fileName), image.bytes)
            res.setHeader('content-type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ ok: true, portrait: `/characters/${image.fileName}` }))
          } catch (error) {
            res.statusCode = 400
            res.setHeader('content-type', 'application/json; charset=utf-8')
            res.end(
              JSON.stringify({
                ok: false,
                error: error instanceof Error ? error.message : '保存失败',
              }),
            )
          }
        })()
      })

      server.middlewares.use('/__config/world-map', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 404
          res.end()
          return
        }
        void (async () => {
          try {
            const body = JSON.parse(await readBody(req)) as { data?: string }
            const image = worldMapImage(body.data ?? '')
            const dir = path.resolve(server.config.root, 'public')
            const siblings = ['png', 'jpg', 'webp'].map((ext) => path.join(dir, `world-map.${ext}`))
            for (const file of siblings) {
              if (path.basename(file) !== image.fileName && fs.existsSync(file)) fs.unlinkSync(file)
            }
            fs.writeFileSync(path.join(dir, image.fileName), image.bytes)
            res.setHeader('content-type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ ok: true, map: `/${image.fileName}` }))
          } catch (error) {
            res.statusCode = 400
            res.setHeader('content-type', 'application/json; charset=utf-8')
            res.end(
              JSON.stringify({
                ok: false,
                error: error instanceof Error ? error.message : '保存失败',
              }),
            )
          }
        })()
      })

      server.middlewares.use('/__config/world', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 404
          res.end()
          return
        }
        void (async () => {
          try {
            const next = normalizeWorldCast(JSON.parse(await readBody(req)))
            const full = path.resolve(server.config.root, 'src/data/world-cast.json')
            fs.writeFileSync(full, `${JSON.stringify(next, null, 2)}\n`)
            res.setHeader('content-type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ ok: true }))
          } catch (error) {
            res.statusCode = 400
            res.setHeader('content-type', 'application/json; charset=utf-8')
            res.end(
              JSON.stringify({
                ok: false,
                error: error instanceof Error ? error.message : '保存失败',
              }),
            )
          }
        })()
      })
    },
  }
}
