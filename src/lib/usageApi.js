import { PARSE_API_BASE_URL, parseApiFetch, parseSessionHeaders } from './parseService'

const REQUEST_TIMEOUT = 12000

export class UsageApiError extends Error {
  constructor(message, details = {}) {
    super(message)
    this.name = 'UsageApiError'
    this.details = details
  }
}

async function requestUsage(userId, action, { signal, type } = {}) {
  const numericUserId = Number(userId)
  if (!Number.isInteger(numericUserId) || numericUserId <= 0) {
    throw new UsageApiError('登录信息无效，请退出后重新登录')
  }

  if (signal?.aborted) throw new DOMException('请求已取消', 'AbortError')
  const controller = new AbortController()
  const abortFromCaller = () => controller.abort()
  signal?.addEventListener('abort', abortFromCaller, { once: true })
  const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT)
  const params = new URLSearchParams({ action, user_id: String(numericUserId) })
  if (type) params.set('type', type)

  try {
    const isWrite = action === 'add'
    const response = await parseApiFetch(`${PARSE_API_BASE_URL}/user_usage.php${isWrite ? '' : `?${params}`}`, {
      method: isWrite ? 'POST' : 'GET',
      headers: { ...parseSessionHeaders(userId), ...(isWrite ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
      body: isWrite ? params.toString() : undefined,
      cache: 'no-store',
      signal: controller.signal,
    })
    const payload = await response.json().catch(() => {
      throw new UsageApiError('额度服务返回了无法识别的数据')
    })

    if (!response.ok || !payload?.success || !payload?.data) {
      throw new UsageApiError(payload?.message || `获取今日额度失败（${response.status}）`, payload)
    }

    return payload.data
  } catch (error) {
    if (error instanceof UsageApiError) throw error
    if (error?.name === 'AbortError') {
      if (signal?.aborted) throw error
      throw new UsageApiError('获取今日额度超时，请稍后重试')
    }
    throw new UsageApiError('无法连接额度服务，请检查网络后重试')
  } finally {
    window.clearTimeout(timeout)
    signal?.removeEventListener('abort', abortFromCaller)
  }
}

function quotaNumber(value) {
  if (value === null || value === undefined || value === '' || !Number.isInteger(Number(value)) || Number(value) < -1) {
    throw new UsageApiError('额度数据不完整，请刷新重试')
  }
  return Number(value)
}

export async function getUserUsage(userId, options = {}) {
  const data = await requestUsage(userId, 'get', options)
  const parseLimit = quotaNumber(data.parse_limit)
  const downloadLimit = quotaNumber(data.download_limit)
  const parseUsed = Math.max(0, quotaNumber(data.parse_used))
  const downloadUsed = Math.max(0, quotaNumber(data.download_used))
  return {
    isVip: [true, 1, '1'].includes(data.is_vip),
    parseUsed,
    parseLimit,
    parseRemaining: parseLimit === -1 ? -1 : Math.max(0, parseLimit - parseUsed),
    downloadUsed,
    downloadLimit,
    downloadRemaining: downloadLimit === -1 ? -1 : Math.max(0, downloadLimit - downloadUsed),
  }
}

export async function checkDownloadAllowance(userId, options = {}) {
  const data = await requestUsage(userId, 'check', { ...options, type: 'download' })
  if (![true, 1, '1'].includes(data.allowed)) {
    throw new UsageApiError(data.message || '今日下载额度已用完，请明日再试或前往会员中心查看权益', data)
  }
}

// 解析接口已经在服务端计次；这里只记录成功完成的一次下载操作。
export async function recordDownloadUsage(userId, options = {}) {
  return requestUsage(userId, 'add', { ...options, type: 'download' })
}
