import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { authService } from '@/services/authService'
import type { LoginInput, RegisterInput, Role, User } from '@/types'

// Who is logged in. Global state: the navbar, the route guard,
// the booking card and the pages all need it -> it lives in a Pinia store.
//
// The token itself is in an httpOnly cookie that JavaScript CANNOT read
// (protection against XSS). So on start-up we ask the API: GET /auth/me.
export const useAuthStore = defineStore('auth', () => {
  const user = ref<User | null>(null)
  const isLoggedIn = computed(() => user.value !== null)
  const isStaff = computed(
    () => user.value?.role === 'RECEPTIONIST' || user.value?.role === 'MANAGER',
  )
  const hasRole = (...roles: Role[]) => !!user.value && roles.includes(user.value.role)

  // Ask the API once, the first time the router needs to know.
  let loading: Promise<void> | null = null
  function ensureLoaded(): Promise<void> {
    loading ??= authService
      .me()
      .then((me) => {
        user.value = me
      })
      .catch(() => {
        user.value = null // API down: behave as logged out
      })
    return loading
  }

  /** Returns false when the email/password is wrong. Throws if the server is down. */
  async function login(credentials: LoginInput): Promise<boolean> {
    user.value = await authService.login(credentials)
    return user.value !== null
  }

  /** Creates a guest account and logs it in. */
  async function register(input: RegisterInput): Promise<'ok' | 'email-taken'> {
    const result = await authService.register(input)
    if (result === 'email-taken') return result
    user.value = result
    return 'ok'
  }

  async function logout() {
    try {
      await authService.logout() // the API deletes the cookie
    } finally {
      user.value = null
    }
  }

  /** Called when the API says 401 (the cookie expired). */
  function clear() {
    user.value = null
  }

  return { user, isLoggedIn, isStaff, hasRole, ensureLoaded, login, register, logout, clear }
})
