import { createRouter, createWebHistory } from 'vue-router'
import { isAxiosError } from 'axios'
import HomeView from '@/views/HomeView.vue'
import { api, apiStatus } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import type { Role } from '@/types'

// Extra information a route can carry, read by the guard below.
declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean // must be logged in
    roles?: Role[] // must have one of these roles
    guestOnly?: boolean // login/register: only when logged out
  }
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'home', component: HomeView },
    { path: '/rooms', name: 'rooms', component: () => import('@/views/RoomTypesView.vue') },
    {
      path: '/rooms/:id',
      name: 'room-detail',
      component: () => import('@/views/RoomDetailView.vue'),
      props: true, // passes :id to the page as a prop
    },
    {
      path: '/my-bookings',
      name: 'my-bookings',
      component: () => import('@/views/MyBookingsView.vue'),
      meta: { requiresAuth: true, roles: ['GUEST'] },
    },
    {
      path: '/staff/bookings',
      name: 'staff-bookings',
      component: () => import('@/views/StaffBookingsView.vue'),
      meta: { requiresAuth: true, roles: ['RECEPTIONIST', 'MANAGER'] },
    },
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/LoginView.vue'),
      meta: { guestOnly: true },
    },
    {
      path: '/register',
      name: 'register',
      component: () => import('@/views/RegisterView.vue'),
      meta: { guestOnly: true },
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('@/views/NotFoundView.vue'),
    },
  ],
  scrollBehavior: () => ({ top: 0 }),
})

// Route guard: runs before every page change.
// It only decides what the UI SHOWS. The real protection is the API's guards.
router.beforeEach(async (to) => {
  const auth = useAuthStore()
  await auth.ensureLoaded() // first time only: GET /auth/me

  if (to.meta.requiresAuth && !auth.isLoggedIn) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }
  if (to.meta.roles && !auth.hasRole(...to.meta.roles)) {
    return { name: 'home' } // logged in, but this page is not for this role
  }
  if (to.meta.guestOnly && auth.isLoggedIn) {
    return { name: 'home' }
  }
})

// If the login cookie expires while the app is open, the next API call gets 401:
// forget the user and go to the login page (then come back).
api.interceptors.response.use(undefined, (error: unknown) => {
  const authCall = isAxiosError(error) && error.config?.url?.startsWith('/auth/')
  if (apiStatus(error) === 401 && !authCall) {
    useAuthStore().clear()
    const current = router.currentRoute.value
    if (current.name !== 'login') {
      void router.push({ name: 'login', query: { redirect: current.fullPath } })
    }
  }
  return Promise.reject(error)
})

export default router
