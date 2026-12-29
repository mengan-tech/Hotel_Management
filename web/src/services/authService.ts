import { api, apiStatus } from './api'
import type { LoginInput, RegisterInput, User } from '@/types'

// The token is in an httpOnly cookie that JavaScript cannot read.
// The browser sends it automatically; Vue only ever sees the user.
export const authService = {
  /** Returns the user, or null when the email/password is wrong (401). */
  async login(credentials: LoginInput): Promise<User | null> {
    try {
      const { data } = await api.post<User>('/auth/login', credentials)
      return data
    } catch (e) {
      if (apiStatus(e) === 401) return null
      throw e
    }
  },

  /** Creates a GUEST account; the API logs it in (sets the cookie). 409 = email taken. */
  async register(input: RegisterInput): Promise<User | 'email-taken'> {
    try {
      const { data } = await api.post<User>('/auth/register', input)
      return data
    } catch (e) {
      if (apiStatus(e) === 409) return 'email-taken'
      throw e
    }
  },

  async logout(): Promise<void> {
    await api.post('/auth/logout')
  },

  /** Who is logged in? null when there is no valid cookie (401). */
  async me(): Promise<User | null> {
    try {
      const { data } = await api.get<User>('/auth/me')
      return data
    } catch (e) {
      if (apiStatus(e) === 401) return null
      throw e
    }
  },
}
