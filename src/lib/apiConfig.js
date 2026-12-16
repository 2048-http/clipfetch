export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'https://xiaofi.cn/Q-api').replace(/\/+$/, '')

// ClearShadow's PHP API is deployed separately from the desktop account API.
export const PARSE_API_BASE_URL = (import.meta.env.VITE_PARSE_API_BASE_URL || `${new URL(API_BASE_URL).origin}/api`).replace(/\/+$/, '')
