/**
 * 看板娘（Live2D）的运行参数。
 *
 * 模型文件放在 public/live2d/nanakaoru/，由 Vite 原样拷贝到部署产物里，
 * 路径以站点根目录为基准，因此模型地址写成 /live2d/... 即可。
 */
export interface Live2dReaction {
  /** 气泡里说的话 */
  text: string
  /** 表情名，对应 model3.json 里 Expressions 的 Name */
  expression?: string
  /** 动作组名，对应 model3.json 里 Motions 的分组 */
  motion?: string
}

export const live2dConfig = {
  /** 模型描述文件的路径 */
  modelUrl: '/live2d/nanakaoru/nanakaoru.model3.json',

  /** 呼吸、待机动作的组名 */
  idleMotionGroup: 'Idle',

  /** 这些路由下不显示看板娘（阅读页铺满视口；文章页、世界观页正文与立绘优先，别挡内容） */
  hiddenRoutes: ['read', 'world-article', 'world', 'novel', 'novel-index'] as string[],

  /** 展示尺寸（CSS 像素），窄屏会在样式里等比缩小 */
  width: 300,
  height: 430,

  /** 模型画布是正方形、四边留白，放大一点人物才不至于显小 */
  zoom: 1.3,

  /** 自动说话与说话的停留时长（毫秒），设为 0 可关闭自动说话 */
  idleTalkInterval: 26000,
  bubbleDuration: 7200,

  /** 点一下看板娘时的随机反应 */
  reactions: [
    { text: '嗯？想找哪一话，我帮你翻～', expression: '微笑', motion: 'Nod' },
    { text: '别戳啦，头发会乱的。', expression: '害羞', motion: 'Shake' },
    { text: '按「话」或按「卷」都能找到章节哦。', expression: '微笑', motion: 'Nod' },
    { text: '这幅画……你看得有点久了呢。', expression: '生气', motion: 'Shake' },
    { text: '图片可以点开放大，细节都在里面。', expression: '惊讶', motion: 'Nod' },
    { text: '呜……被发现了。', expression: '阴沉', motion: 'Shake' },
    { text: '日文版和中文版，阅读页里可以切换。', expression: '微笑', motion: 'Talk' },
  ] as Live2dReaction[],

  /** 自己待着时随机说的话 */
  idleLines: [
    '欢迎来到奈奈与薰的档案馆。',
    '不知道从哪看起？先翻「本篇」吧。',
    '看到一半可以按「回到顶部」慢慢挑章节。',
    '夜深了，看一会儿就去休息吧。',
    '书架上的封面都能点开看大图。',
  ] as string[],
} as const

export type Live2dConfig = typeof live2dConfig
