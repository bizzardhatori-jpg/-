import { createRouter, createWebHistory } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'
import AdminLayout from '@/layout/index.vue'
import { useUserStore } from '@/store/modules/user'

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    component: AdminLayout,
    redirect: '/dashboard',
    children: [
      {
        path: 'dashboard',
        name: 'Dashboard',
        component: () => import('@/views/dashboard/DashboardView.vue'),
        meta: { title: '数据看板' }
      },
      {
        path: 'cdk',
        name: 'Cdk',
        redirect: '/cdk/list',
        meta: { title: '卡密车间' },
        children: [
          {
            path: 'list',
            name: 'CdkList',
            component: () => import('@/views/cdk/CdkListView.vue'),
            meta: { title: '卡密查询' }
          },
          {
            path: 'generate',
            name: 'CdkGenerate',
            component: () => import('@/views/cdk/CdkGenerateView.vue'),
            meta: { title: '卡密生成' }
          }
        ]
      },
      {
        path: 'users',
        name: 'Users',
        component: () => import('@/views/users/UserListView.vue'),
        meta: { title: '用户风控' }
      },
      {
        path: 'rooms',
        name: 'Rooms',
        component: () => import('@/views/rooms/RoomListView.vue'),
        meta: { title: '房间管理', hidden: true }
      },
      {
        path: 'drugs',
        name: 'Drugs',
        component: () => import('@/views/drugs/DrugDictView.vue'),
        meta: { title: '药品字典' }
      },
      {
        path: 'audit',
        name: 'Audit',
        component: () => import('@/views/audit/AuditLogView.vue'),
        meta: { title: '审计日志' }
      }
    ]
  },
  {
    path: '/login',
    name: 'Login',
    component: () => import('@/views/login/LoginView.vue'),
    meta: { title: '登录' }
  }
]

export const router = createRouter({
  history: createWebHistory(),
  routes
})

router.beforeEach((to, _from, next) => {
  const userStore = useUserStore()

  if (to.path === '/login') {
    if (userStore.isLoggedIn) {
      next('/dashboard')
    } else {
      next()
    }
  } else {
    if (!userStore.isLoggedIn) {
      next('/login')
    } else {
      next()
    }
  }
})

export default router
