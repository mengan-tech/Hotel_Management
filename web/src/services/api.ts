import axios from 'axios'

// API address comes from VITE_API_BASE_URL (see .env / .env.example)

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  timeout: 5000,
})
