/** 高校篇正文：单独成块，只有进入高校篇阅读页才加载 */
const RAW = import.meta.glob('../chapters/school-*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

export default RAW
