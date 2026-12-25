/// <reference types="vite/client" />

declare module 'virtual:novel-manifest' {
  const entries: {
    part: string
    num: number
    volume: number
    title: string
    chars: number
  }[]
  export default entries
}
