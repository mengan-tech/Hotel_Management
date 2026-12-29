import axios, { isAxiosError } from 'axios'

// Every API call goes through this one axios instance.
// '/api' is forwarded to NestJS by the Vite proxy (dev) or Nginx (M5).
export const api = axios.create({
  baseURL: '/api',
  timeout: 10000,
  withCredentials: true, // send the httpOnly login cookie
})

/** The error text from the API ({ statusCode, message, error }) as one string. */
export function apiMessage(error: unknown, fallback = 'Something went wrong. Try again.'): string {
  if (isAxiosError(error)) {
    const message: unknown = error.response?.data?.message
    if (Array.isArray(message)) return message.join(' ')
    if (typeof message === 'string') return message
    if (!error.response) return "Couldn't reach the server. Check your connection."
  }
  return fallback
}

/** The HTTP status of a failed call (401, 409 ...), or undefined if the server was not reached. */
export function apiStatus(error: unknown): number | undefined {
  return isAxiosError(error) ? error.response?.status : undefined
}
