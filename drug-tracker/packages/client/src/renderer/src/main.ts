import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import './shared/styles/global.css'

async function bootstrap() {
  const app = createApp(App)
  const pinia = createPinia()

  // 1. 先挂载 Pinia（Store 需要 Pinia 实例）
  app.use(pinia)

  // 2. 加载本地 Token（必须在 Router 挂载之前完成）
  const { useAuthStore } = await import('./stores/auth')
  const authStore = useAuthStore()
  await authStore.loadFromStorage()

  // 3. 版本校验 (FR-601) — 非阻塞，3秒超时后静默放行
  const { useVersionStore } = await import('./stores/version')
  const versionStore = useVersionStore()
  await versionStore.checkVersion()

  // 4. 再挂载 Router（beforeEach 此时能拿到真实 auth 状态）
  const { default: router } = await import('./router')
  app.use(router)

  // 5. 挂载应用
  app.mount('#app')
}

bootstrap()
