# UI 规范（改样式前必读）

设计变量全在 `src/assets/base.css` 的 `:root`，容器与通用类在 `src/assets/main.css`。**新增页面先复用这些 token 与类，不要另起一套颜色/圆角/阴影。**

## 1. Token

| 变量 | 值 | 用途 |
| --- | --- | --- |
| `--color-bg` | `#fff7f9` | 页面底色 |
| `--color-surface` | `#ffffff` | 卡片面 |
| `--color-frame` | `#f6eef1` | 浅粉分隔块、胶囊底 |
| `--color-accent` | `#b03d6e` | 强调色（标题线、链接、按钮） |
| `--color-accent-soft` | `#d45d8d` | 次级强调 |
| `--color-text` | `#3b2a33` | 正文 |
| `--color-muted` | `#7a5a68` | 说明文字 |
| `--radius-xs` / `--radius-sm` | `4px` / `6px` | 角标、内嵌小图与小方块 |
| `--radius-md` | `8px` | 按钮、输入、缩略图 |
| `--radius-lg` | `12px` | 卡片、面板（含旧 `--radius-card`） |
| `--radius-xl` | `16px` | 浮层、弹窗、对话气泡 |
| `--radius-pill` / `--radius-circle` | `999px` / `50%` | 胶囊控件、正圆图标按钮 |
| `--ctl-h` | `44px` | 主控件高度：主按钮、输入框、分页跳转、整块点击热区 |
| `--ctl-h-compact` | `36px` | 次控件高度：编辑面板里的输入与标签页、角落小胶囊 |
| `--shadow-card` | `0 4px 16px rgba(59,42,51,.08)` | 卡片投影 |
| `--font-display` | Noto Serif SC 等系统宋 | 标题（`.display-title`） |
| `--font-body` | Noto Sans SC 等系统黑 | 正文 |
| `--motion-duration` / `--motion-ease` | `.28s` / `cubic-bezier(.22,1,.36,1)` | 所有过渡；`prefers-reduced-motion` 下自动归零 |

正文规格：桌面 15px / 行高 1.85，移动 14.5px / 1.8；阅读栏最宽 860px（`WorldArticleView` 的 `.article-page`）。

控件高度只有两档，组件里别再写 `min-height: 40px` 这类像素值：主控件用 `var(--ctl-h)`（触控 44px 红线），编辑面板这类密集区的输入与标签页用 `var(--ctl-h-compact)`。同一容器内所有可点控件必须落同一档，混用会被直接判为「形状不统一」。卡片类的高度下限（如卷册卡 132px）不是控件，按版面需要单独定，并写注释说明。

## 2. 断点

只有两个断点，别再加：

- `@media (max-width: 800px)`：世界观页多列布局降列（地点组、文章网格改 1 列；角色网格改 `minmax(148px, 1fr)` 两列），关系图滑动提示出现。
- `@media (max-width: 720px)`：正文与组件级微调（字号、内边距、资料栏小图 88px、看板娘 132×184）。
- `@media (max-width: 800px)` 里统一把 `input / select / textarea` 的字号提到 16px（`!important` 压过组件类名）：iOS Safari 聚焦小于 16px 的输入框会整页放大且不缩回，搜索框一点就把内容顶出视界。

### 2.1 `type="search"` 输入框必须归零原生外观

`<input type="search">` 在 iOS 上有原生的 searchfield 外观：聚焦时会在输入框四周画一圈**方角**高亮，不跟随外层胶囊圆角，而且**只写 `outline: none` 压不住**。凡是 `type="search"` 的输入框都要带上：

```css
appearance: none;
-webkit-appearance: none;
border: 0;
border-radius: inherit;   /* 圆角交给外层容器 */
box-shadow: none;
```

同时把 `::-webkit-search-decoration` / `::-webkit-search-results-button` / `::-webkit-search-results-decoration` 一起 `display: none`。聚焦态只由容器 `.field:focus-within` 画圆角光圈。现状：`SearchView.vue` 的 `.field-input`、`NovelView.vue` 的 `.toc-input`。

## 3. 卡片网格（人物卡 / 文章卡 / 书目卡）

- **行内等高**：网格默认 `stretch`，卡片 `height:100%`，文字块 `flex:1`。不要为了「紧凑」改成 `align-items:start`，那会让同一行卡片高低不齐。
- **比例框不用 `aspect-ratio`**：缩略图框用 `height:0; padding-bottom:140%`（3 : 4.2）撑比例，图 `position:absolute; inset:8px; width/height:calc(100% - 16px); object-fit:contain`。iOS Safari 在「flex 容器 + 空内容」时会把 `aspect-ratio` 当没写，骨架期框塌掉、图片按原图比例撑高，整页卡片高低乱跳；`padding-bottom` 算出来的高度和图片有没有加载无关。参考 `ChapterCard.vue`、`PartCard.vue`。
- 卡片在 flex 行容器（`.chapter-anchor`）里必须写 `width:100%`，否则比例框没有内容宽度，卡片会缩成内容宽。
- **图片不贴边**：缩略图/立绘用 `top/left` 内缩 + `calc(100% - 2*inset)` + 圆角（桌面 12px / 移动 8px），不要 `inset:0` 满幅铺满。
- **空占位**：没有素材时用与真图同尺寸、同圆角的字母块（`PortraitMonogram`，大写首字母 + 一道细线），档案字段缺失统一写 `BLANK`（「档案未写」）；不要用虚线框 + 「待补充」，看着像坏图。
- 卡片悬停只做 `translateY(-2px)` + 阴影加深，不加缩放。
- **可选信息也要占位**：同类卡片里只有部分卡片会出现的行（如「已读 55 / 160 话」）必须常驻占位，没有内容时 `visibility: hidden`，否则同一排卡片高度会差一行。

## 4. 排版规则

- 卡片标题 15px + `text-wrap: pretty`；**不要** `balance`。
- 同一行卡片的标题区高度必须固定（如章节卡 `.name { height: 2.7em }` 固定两行 + `line-clamp: 2`）：标题有一行的也有两行的，靠内容撑高会让整行卡片底边参差不齐。
- 中文长标题默认 `word-break: auto-phrase` 贪心排满；标题尾部年份括号加 `.title-year { white-space: nowrap }`。
- 文章页 h1 例外：**不含冒号**的单句标题才加 `is-balanced`（`text-wrap: balance`），避免末行只剩两三个字；含冒号的「栏目：人名」标题必须贪心，否则 balance 会从人名中间断开。
- 阅读栏宽 `.article-page { max-width: 720px }`（正文约 640px，一行 40 字上下），不要再放宽。
- 禁止用 JS 逐字测量行盒来控折行，一律纯 CSS。
- 目录锚点跳转的标题要 `scroll-margin-top: 18px`。

## 5. 关系图

- 容器 `.diagram-scroll` 横向滚动，`svg` 最小 720px；窄屏必须显示 `.diagram-hint` 那句滑动提示。
- 点选节点后，无关的边与标签降到 16–18% 不透明度（`.relation-diagram.is-focused`），相关边 2px 强调色。

## 6. 看板娘

- `src/components/Live2dWidget.vue`，尺寸走 `--live2d-width/height`（300×430，移动 132×184）。
- 会挡正文／立绘的路由（`read`、`world-article`、`world`）必须写进 `src/live2d/config.ts` 的 `hiddenRoutes`。世界观页 1060px 内容列在中宽屏上只剩约 180px 右侧留白，300px 宽的看板娘一定会压住第 5 张角色卡。
- 移动端滚动时渐隐到 0.28，停 700ms 恢复；`pointer-events` 只在形象本体上开启。

## 7. 阅读器（`StripReader.vue`）

- **三段半径，别只留一段**：`NEAR_RADIUS = 2` 决定哪些格子挂 `<img>`（真正下大图）；`THUMB_RADIUS = 4` 决定哪些格子铺 LQIP 垫底图；`WARM_AHEAD = 4` 只按方向预热字节（`new Image()`，不进 DOM）。格子底色是 `#120e10`，垫底图铺得不够远就会在翻页一瞬间看到「黑屏加载」。弱网 / 省流量（`navigator.connection.saveData`、`2g`）跳过字节预热。
- LQIP 路径由 `backdrop()` 从 `/image/a/b/6.jpg` 推导 `/thumbs/lqip/a/b/6.webp`，与 `scripts/make_lqip.py` 一一对应；不在 `/image/` 下的地址不垫底。
- 出网地址一律走 `renderSrc()`（`imageUrl()` 套 `VITE_IMAGE_BASE`），`shownSrc()` 保留目录里的 `/image/...` 原样给垫底图和宽高比表查；`onShownLoad` 比对 `src` 属性时要比 `imageUrl(src)`，否则配了图片基址后每张图都会被当成「过期的 load」丢掉。

## 8. 手机状态栏与安全区

- `index.html` 已有 `viewport-fit=cover` + `env(safe-area-inset-*)` 全套；新增吸顶栏、底部悬浮控件时，padding/margin 必须带 `env(safe-area-inset-top|bottom)`，否则在主屏 PWA 和横屏下会被刘海、状态栏、小白条压住。
- **网站自身无法让普通浏览器标签页进入沉浸式**——状态栏由宿主 App/系统画。能做的只有三件：`theme-color` 给 Android 工具栏取色（已跟随纸面主题）、`manifest.display: standalone` 让「添加到主屏」整屏运行、iOS 主屏下 `apple-mobile-web-app-status-bar-style` 决定状态栏是否透明。
- 该 meta 由 `index.html` 里的开机脚本按主题切换：深色 `black-translucent`（真沉浸，内容压到状态栏下，正文吃 `safe-area-inset-top`），浅色 `default`。不要写死 `black-translucent`——它的状态栏文字是白的，浅色纸面上会白字压白底。

## 9. 自查

改完在 1440 / 390 两个宽度各看一次：行是否等高、图是否贴边、文字是否被右下看板娘压住、横向是否溢出。

## 10. 竖排连续滚动（`layout: 'vertical'`）

- 偏好存 `nanatokaoru.reader.layout`（`paged` / `vertical`，默认 `paged`），由 `useReaderPrefs().layout` + `setLayout()` 提供，阅读设置面板里是「翻页 / 竖排」分段；切到竖排时方向按钮置灰（竖排没有左右）。
- 竖向是**连续滚动，不做整页吸附**：`.strip.layout-vertical` 用 `flex-direction: column` + `overflow-y: auto`、`touch-action: pan-y`、`overscroll-behavior-y: contain`（防安卓在页顶下拉刷新）、`scroll-snap-type: none`；格子 `border: 0; border-radius: 0; width: 100%`，高度 = 容器宽 ÷ 该页宽高比。
- 竖排格子宽度必须读 `viewportWidth` 这个 ref（由 `ResizeObserver` 写到），不能直接读 `scroller.clientWidth`——后者不是响应式依赖，转屏后高度不会重算。
- 页码由滚动反推：`logicalIndexFromScroll()` 取「页中心 ≤ 视口中线」的最后一格；`scrollToLogicalIndex()` 落到 `child.offsetTop`。方向键、`nudge()`、左右分区点击在竖排下一律不翻页，中间分区仍开合 chrome。
- 章末接缝：`detectVerticalEdge()`（`EDGE_PX = 120`）在贴近上下边界时各触发一次 `emit('edge', ±1)`，下一话由 `prepareStrip('append')` 拼在后面，滚动位置保持不变，用户顺着往下滚就进下一话。
- 竖排是单页顺序流：`snapMode` 在竖排下强制 `page`，页码分母按单页算（`source=dual` 的对开口径不适用）。
