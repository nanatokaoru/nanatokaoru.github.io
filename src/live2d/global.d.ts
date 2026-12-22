/**
 * index.html 里用 <script> 引入 Live2D Cubism Core，
 * 这里补一份全局声明，供组件判断核心是否就绪。
 */
declare global {
  interface Window {
    Live2DCubismCore?: unknown
  }
}

export {}
