import type { PartId } from '@/types/comic'

/** 单行本书目信息（以白泉社官方书目页为准，普通版 ISBN） */
export interface VolumeBiblio {
  volume: number
  release: string
  isbn: string
}

/** 逐卷简介：标题 + 段落（中文整理，不是日文原文逐字翻译） */
export interface VolumeSummary {
  title: string
  paragraphs: readonly string[]
}

export interface SeriesBiblio {
  part: PartId
  title: string
  author: string
  publisher: string
  imprint: string
  positioning: string
  note: string
  volumes: readonly VolumeBiblio[]
  /** 本篇沿用站内已有的单行本简介，此表只放夏日篇与高校篇 */
  summaries: Readonly<Record<number, VolumeSummary>>
}

const IMPRINT = 'ヤングアニマルコミックス'

export const SERIES_BIBLIO: Readonly<Record<PartId, SeriesBiblio>> = {
  main: {
    part: 'main',
    title: 'ナナとカオル（本篇）',
    author: '甘詰留太',
    publisher: '白泉社',
    imprint: IMPRINT,
    positioning: '高中主线：从秘密关系的开始，发展到面对距离、升学与未来。',
    note: '本篇第 1—18 卷都属于高中阶段，第 18 卷不是整个系列的时间终点。',
    volumes: [
      { volume: 1, release: '2008-11-28', isbn: '9784592145615' },
      { volume: 2, release: '2009-05-29', isbn: '9784592145622' },
      { volume: 3, release: '2010-01-29', isbn: '9784592145639' },
      { volume: 4, release: '2010-05-28', isbn: '9784592145646' },
      { volume: 5, release: '2010-10-29', isbn: '9784592145653' },
      { volume: 6, release: '2011-03-29', isbn: '9784592145660' },
      { volume: 7, release: '2011-10-28', isbn: '9784592145677' },
      { volume: 8, release: '2012-04-27', isbn: '9784592145684' },
      { volume: 9, release: '2012-09-28', isbn: '9784592145691' },
      { volume: 10, release: '2013-04-26', isbn: '9784592145707' },
      { volume: 11, release: '2013-07-29', isbn: '9784592146766' },
      { volume: 12, release: '2014-01-29', isbn: '9784592146773' },
      { volume: 13, release: '2014-08-29', isbn: '9784592146780' },
      { volume: 14, release: '2014-12-26', isbn: '9784592146797' },
      { volume: 15, release: '2015-04-28', isbn: '9784592146803' },
      { volume: 16, release: '2015-12-25', isbn: '9784592146841' },
      { volume: 17, release: '2016-04-28', isbn: '9784592146858' },
      { volume: 18, release: '2016-10-28', isbn: '9784592146896' },
    ],
    summaries: {},
  },
  summer: {
    part: 'summer',
    title: 'ナナとカオル Black Label',
    author: '甘詰留太',
    publisher: '白泉社',
    imprint: 'JETS COMICS / ヤングアニマルコミックス',
    positioning: '高三暑假篇：以乡村假期与成年人的关系作为镜像。',
    note: '《Black Label》是主线里一段独立的时间切片，出版顺序与故事时间顺序并不相同。',
    volumes: [
      { volume: 1, release: '2011-06-29', isbn: '9784592146919' },
      { volume: 2, release: '2012-05-29', isbn: '9784592146926' },
      { volume: 3, release: '2013-02-28', isbn: '9784592146933' },
      { volume: 4, release: '2013-12-27', isbn: '9784592146940' },
      { volume: 5, release: '2014-07-29', isbn: '9784592146957' },
    ],
    summaries: {
      1: {
        title: '乡村暑假篇的开始',
        paragraphs: [
          '《Black Label》以高三暑假为舞台，奈奈与薰来到乡村，接触到不同于日常相处的环境与关系模式。',
          '成年人之间的特殊关系，也开始进入两人的视野。',
        ],
      },
      2: {
        title: '真正的 SM 与橘的登场',
        paragraphs: [
          '乡村假期进入第二天，奈奈与薰亲眼见到成年人之间更成熟的 SM 关系。',
          '薰也与橘及更科相关的关系产生交集。',
        ],
      },
      3: {
        title: '双重关系与村庄祭典',
        paragraphs: [
          '乡村夜晚，两组人物分别展开各自的活动；之后奈奈与薰换上浴衣参加村庄祭典。',
          '成年人的爱情与年轻人的感情形成映照。',
        ],
      },
      4: {
        title: '不愿结束的暑假',
        paragraphs: [
          '乡村假期接近尾声，奈奈与薰原本准备返回东京，却又不愿结束这段相处。',
          '台风逼近，使返程与两人的计划出现变化。',
        ],
      },
      5: {
        title: '延长的一天与篇章收束',
        paragraphs: [
          '天气与行程的变化，让两人的乡村假期多出一天。',
          '奈奈与薰在这段延长的时间里面对彼此的感情，为《Black Label》画下句点。',
        ],
      },
    },
  },
  school: {
    part: 'school',
    title: 'ナナとカオル Last Year',
    author: '甘詰留太',
    publisher: '白泉社',
    imprint: IMPRINT,
    positioning: '本篇之后的连续后续：高三最后一年、升学与毕业。',
    note: '《Last Year》第 1 卷直接接续本篇第 18 卷结尾，不能把本篇第 18 卷当作整个故事的时间终点。',
    volumes: [
      { volume: 1, release: '2019-07-29', isbn: '9784592163510' },
      { volume: 2, release: '2019-11-29', isbn: '9784592163527' },
      { volume: 3, release: '2020-07-29', isbn: '9784592163534' },
      { volume: 4, release: '2021-03-29', isbn: '9784592163541' },
      { volume: 5, release: '2021-12-24', isbn: '9784592163558' },
    ],
    summaries: {
      1: {
        title: '18 岁与高三的一年',
        paragraphs: [
          '本篇第 18 卷结尾之后，故事继续展开。',
          '奈奈与薰进入高三，升学与未来的选择逐渐成为生活重心，两人的秘密「息抜き」仍然持续。',
        ],
      },
      2: {
        title: '夏季备考与秘密互动',
        paragraphs: [
          '升学备考在夏季逐渐加速，但两人仍会寻找属于彼此的「息抜き」。',
          '官方简介特别提到，奈奈似乎曾在夜间学校对薰做过某件恶作剧。',
        ],
      },
      3: {
        title: '秋季的不安与欲望',
        paragraphs: [
          '进入秋季，高三学生面对考试、未来与恋爱情感的多重不安。',
          '奈奈与薰继续通过「息抜き」寻找情绪的出口。',
        ],
      },
      4: {
        title: '希望超越「息抜き」的关系',
        paragraphs: [
          '考试只剩一个月，薰更加专注于学习；奈奈则烦恼于如何以超越「息抜き」的关系接近薰。',
          '两人之间出现微妙距离，故事迎来转折。',
        ],
      },
      5: {
        title: '考试、最后一次「息抜き」与毕业',
        paragraphs: [
          '考试季到来。奈奈受邀成为更科老师新作 SM 小说的模特，薰在旁见证。',
          '春天来临，两人迎来最后一次「息抜き」，并举行只属于两个人的毕业式。',
        ],
      },
    },
  },
}

export function seriesBiblio(part: PartId): SeriesBiblio {
  return SERIES_BIBLIO[part]
}

export function volumeBiblio(part: PartId, volume: number): VolumeBiblio | undefined {
  return SERIES_BIBLIO[part].volumes.find((item) => item.volume === volume)
}

export function volumeSummary(part: PartId, volume: number): VolumeSummary | undefined {
  return SERIES_BIBLIO[part].summaries[volume]
}
