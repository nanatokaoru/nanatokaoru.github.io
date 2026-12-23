# 逐话文稿续写计划

一话一份 `src/data/novel/chapters/<part>-<三位话号>.md`，体例见 `novel-syntax.md`。

## 现状（用 `node scripts/novel-status.mjs` 复查）

| 篇 | 话数 | 已写 | 依据文本 |
| --- | --- | --- | --- |
| 本篇 main | 160 | 20（话 1–20） | `奈奈与薰_OCR/out2/*.txt` 的「## 第N话」分节 |
| 夏日篇 summer | 45 | 0 | **无 OCR**，只有图片 |
| 高校篇 school | 31 | 0 | **无 OCR**，只有图片 |

## 续写流程（每批 8–10 话）

1. 取原文：`out2\[甘詰留太] 奈奈與薫的SM日記 - Vol.NN.txt`，PowerShell 用 `-LiteralPath` 读，`[regex]::Split($t,'(?m)^## ')` 按「## 第N话」切段。
2. 对照 `src/data/book1-chapters.json` 的 `num / chapterName` 确认话号与标题，注意 OCR 中 Vol.02 缺 16、Vol.03 缺 20/24。
3. 按 `novel-syntax.md` 写 900–2200 字：第三人称、双视角交替、每话落在一个具体场景、亲密场景停在门口。
4. 一批写完跑 `npm run build` + `node node_modules/vitest/vitest.mjs run`，再一次性推送（Git Data API，父提交动态取）。
5. 推送后等 GitHub Actions 跑完，再回读 `/novel/main/<N>` 与 `/part/main` 的徽标数量确认上线。

## 待办

- 话 21–160（本篇）：按卷顺序推进，每批 8–10 话。
- 夏日篇 45 话 / 高校篇 31 话：没有文本底本，只有图像。若要写，需要先定「以分镜可见的情节为限、不补原作没有的对白」的规则，否则无法保证「贴合原著」。
