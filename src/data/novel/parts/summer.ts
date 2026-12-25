/** 夏日篇正文：单独成块，只有进入夏日篇阅读页才加载 */
const RAW = import.meta.glob('../chapters/summer-*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

export default RAW
