import { API_BASE_URL } from './authApi'
import packageJson from '../../package.json'

export const APP_VERSION = packageJson.version

// 构建号由正式打包时手动递增，避免普通开发改动触发线上更新提示。
export const APP_BUILD_NUMBER = Number(packageJson.buildNumber) || 0
export const APP_VERSION_CODE = APP_BUILD_NUMBER

export class UpdateApiError extends Error {
  constructor(message, details = {}) {
    super(message)
    this.name = 'UpdateApiError'
    this.details = details
  }
}

export async function checkForUpdates({ signal, userId = 0 } = {}) {
  const endpoint = new URL(`${API_BASE_URL}/check_win_update.php`)
  endpoint.searchParams.set('version_code', String(APP_VERSION_CODE))
  endpoint.searchParams.set('app_name', 'ClipFetch')
  endpoint.searchParams.set('platform', 'windows')
  if (userId) endpoint.searchParams.set('user_id', String(userId))

  let response
  try {
    response = await fetch(endpoint, { signal, headers: { Accept: 'application/json' } })
  } catch (error) {
    if (error?.name === 'AbortError') throw error
    throw new UpdateApiError('无法连接更新服务')
  }

  const data = await response.json().catch(() => {
    throw new UpdateApiError('更新服务返回了无法识别的数据')
  })
  if (!response.ok || Number(data.code) !== 200) {
    throw new UpdateApiError(data.message || `更新服务异常（${response.status}）`, data)
  }

  const payload = data.data && typeof data.data === 'object' ? data.data : {}
  return {
    hasUpdate: Boolean(payload.has_update),
    versionCode: Number(payload.version_code) || 0,
    versionName: String(payload.version_name || ''),
    updateContent: String(payload.update_content || ''),
    isForce: Boolean(payload.is_force),
    downloadUrl: String(payload.download_url || ''),
    fileSize: Number(payload.file_size) || 0,
    createdAt: String(payload.created_at || ''),
  }
}

