import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import MissingNotice from '../components/MissingNotice.vue'

function pageTransitionMs() {
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--motion-duration').trim()
  const ms = raw.endsWith('ms') ? Number.parseFloat(raw) : Number.parseFloat(raw) * 1000
  return Number.isFinite(ms) ? ms : 280
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  scrollBehavior(to, from, savedPosition) {
    if (to.path === from.path) return false
    if (!savedPosition) return { top: 0, left: 0 }
    // Wait until the leaving page is gone so the restored page has its real height.
    const wait = pageTransitionMs() + 40
    return new Promise((resolve) => {
      setTimeout(() => resolve(savedPosition), wait)
    })
  },
  routes: [
    {
      path: '/',
      name: 'home',
      // 首页同步 import 会把 catalog、缩略图表一起塞进入口包，别的页面跟着付
      component: () => import('../views/HomeView.vue'),
    },
    {
      path: '/part/:part',
      name: 'part',
      component: () => import('../views/PartView.vue'),
    },
    {
      path: '/part/:part/gallery/:kind',
      name: 'gallery',
      component: () => import('../views/GalleryView.vue'),
    },
    {
      path: '/world',
      name: 'world',
      component: () => import('../views/WorldView.vue'),
    },
    {
      path: '/world/article/:slug',
      name: 'world-article',
      component: () => import('../views/WorldArticleView.vue'),
    },
    {
      path: '/read',
      name: 'read',
      component: () => import('../views/ReadView.vue'),
    },
    {
      path: '/novel',
      name: 'novel-index',
      component: () => import('../views/NovelIndexView.vue'),
    },
    {
      path: '/novel/:part/:id',
      name: 'novel',
      component: () => import('../views/NovelView.vue'),
    },
    {
      // 搜索页只用一份 63KB 的静态索引，单独成路由，不塞进任何既有页面
      path: '/search',
      name: 'search',
      component: () => import('../views/SearchView.vue'),
    },
    ...(import.meta.env.DEV
      ? [
          {
            path: '/config',
            name: 'config',
            component: () => import('../views/ConfigView.vue'),
          } satisfies RouteRecordRaw,
          {
            path: '/world/edit',
            name: 'world-edit',
            component: () => import('../views/WorldEditView.vue'),
          } satisfies RouteRecordRaw,
        ]
      : []),
    {
      path: '/:pathMatch(.*)*',
      name: 'missing',
      component: MissingNotice,
    },
  ],
})

if ('scrollRestoration' in history) {
  history.scrollRestoration = 'manual'
}

export default router
