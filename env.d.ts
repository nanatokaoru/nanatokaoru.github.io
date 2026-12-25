/// <reference types="vite/client" />

declare module 'virtual:novel-manifest' {
  const entries: { part: string; num: number }[]
  export default entries
}
