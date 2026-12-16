import { PARSE_API_BASE_URL, parseApiFetch, parseSessionHeaders } from './parseService'
import { normalizeMediaGallery, normalizeMediaUrl } from './mediaUrls'

const PARSE_TIMEOUT = 180_000
const PARSE_ENGINE_ENDPOINTS = {
  v1: 'parse_video.php',
  v2: 'parse_video_v2.php',
  crawler: 'parse_video_crawler.php',
  qsy: 'parse_qsy.php',
  cyapi: 'parse_video_cyapi.php',
}

const PLATFORM_ENDPOINTS = {
  x: 'parse_x.php',
  instagram: 'parse_instagram.php',
  threads: 'parse_threads.php',
  youtube: 'parse_youtube.php',
  facebook: 'parse_facebook.php',
  tiktok: 'parse_tiktok.php',
  bilibili: 'parse_bilibili.php',
  wechatChannels: 'parse_wechat_channels.php',
}

export class VideoParseApiError extends Error {
  constructor(message, details = {}) {
    super(message)
    this.name = 'VideoParseApiError'
    this.details = details
  }
}

export function extractShareUrls(value) {
  const text = String(value || '').trim()
  const matches = text.match(/https?:\/\/[^\s<>"']+/gi) || []
  const urls = matches
    .map((item) => item.replace(/[，。！？、；：）】》”’),.;:!?]+$/u, ''))
    .filter(Boolean)
  return [...new Set(urls)]
}

export function extractShareUrl(value) {
  return extractShareUrls(value)[0] || ''
}

function normalizeResult(data, sourceUrl) {
  const type = String(data?.type || data?.media_type || '').toLowerCase()
  const { images, liveVideos } = normalizeMediaGallery(data)
  const isImage = ['image', 'images', 'live', 'live_photo', 'gallery'].includes(type) || (!data?.video_url && !data?.url && !data?.download_url && images.length > 0)
  const proxyUrl = isImage ? '' : normalizeMediaUrl(data?.proxy_url)
  const videoUrl = isImage ? '' : normalizeMediaUrl(data?.video_url) || normalizeMediaUrl(data?.url) || proxyUrl || normalizeMediaUrl(data?.download_url)
  const downloadUrl = isImage ? '' : normalizeMediaUrl(data?.download_url) || videoUrl
  const playbackUrls = [...new Set([videoUrl, proxyUrl, downloadUrl].filter(Boolean))]
  const thumbnail = normalizeMediaUrl(data?.cover) || normalizeMediaUrl(data?.cover_proxy) || normalizeMediaUrl(data?.cover_image) || images[0] || ''
  const width = Math.max(0, Number(data?.download_width) || 0)
  const height = Math.max(0, Number(data?.download_height) || 0)
  const recordId = Number(data?.parse_record_id)
  const hasRecordId = Number.isInteger(recordId) && recordId > 0

  if (isImage && !images.length) throw new VideoParseApiError('解析成功，但接口没有返回可用图片')
  if (!isImage && !videoUrl && !downloadUrl) throw new VideoParseApiError('解析成功，但接口没有返回可用视频')

  return {
    id: hasRecordId ? recordId : Date.now(),
    title: String(data?.title || data?.desc || '').trim() || '未命名内容',
    description: String(data?.desc || data?.content || '').trim(),
    platform: String(data?.platform || '').trim() || '未知平台',
    author: String(data?.author || '').trim(),
    avatarUrl: normalizeMediaUrl(data?.avatar) || normalizeMediaUrl(data?.avatar_proxy),
    time: '刚刚',
    createdAt: new Date().toISOString(),
    status: 'ready',
    thumbnail,
    sourceUrl,
    videoUrl,
    downloadUrl,
    proxyUrl,
    playbackUrls,
    liveVideoUrl: liveVideos.find(Boolean) || '',
    liveVideos,
    images,
    mediaType: isImage ? 'image' : 'video',
    hasLivePhotos: liveVideos.some(Boolean),
    musicUrl: normalizeMediaUrl(data?.music) || normalizeMediaUrl(data?.music_url),
    parseTime: Math.max(0, Number(data?.parse_time) || 0),
    resolution: width && height ? `${width} × ${height}` : '',
    stats: data?.stats && typeof data.stats === 'object' ? data.stats : {},
    tokensBalance: Number.isFinite(Number(data?.tokens_balance)) ? Number(data.tokens_balance) : null,
    tokensConsumed: Math.max(0, Number(data?.tokens_consumed) || 0),
    ossAsync: Boolean(data?.oss_async),
    isRemote: hasRecordId,
  }
}

function safeEndpoint(value) {
  return typeof value === 'string' && value.length <= 128 && !value.startsWith('/') && !value.includes('..') && /^[A-Za-z0-9_./-]+\.php$/.test(value)
}

function endpointForUrl(sourceUrl, engine, engines) {
  const endpointForKey = (key) => {
    const configured = engines.find((item) => item.key === key)
    if (configured && !configured.accessible) throw new VideoParseApiError(configured.ban_reason || (configured.vip_only ? '该解析接口仅限会员使用' : '该解析接口已停用'))
    if (safeEndpoint(configured?.endpoint)) return configured.endpoint
    const endpoint = PARSE_ENGINE_ENDPOINTS[key] || PLATFORM_ENDPOINTS[key]
    if (!endpoint) throw new VideoParseApiError('解析接口无效，请重新选择接口引擎')
    return endpoint
  }
  if (engine && engine !== 'auto') return endpointForKey(engine)
  let host
  try {
    host = new URL(sourceUrl).hostname.toLowerCase().replace(/^www\./, '')
  } catch {
    return endpointForKey('v1')
  }
  const matches = (...domains) => domains.some((domain) => host === domain || host.endsWith(`.${domain}`))
  if (matches('x.com', 'twitter.com', 'fxtwitter.com', 'vxtwitter.com')) return endpointForKey('x')
  if (matches('instagram.com', 'instagr.am')) return endpointForKey('instagram')
  if (matches('threads.net', 'threads.com')) return endpointForKey('threads')
  if (matches('youtube.com', 'youtu.be')) return endpointForKey('youtube')
  if (matches('facebook.com', 'fb.watch', 'fb.com')) return endpointForKey('facebook')
  if (matches('tiktok.com')) return endpointForKey('tiktok')
  if (matches('bilibili.com', 'b23.tv', 'bili2233.cn', 'biliurl.cn')) return endpointForKey('bilibili')
  if (matches('channels.weixin.qq.com', 'finder.video.qq.com') || (matches('weixin.qq.com') && /^\/sph(?:\/|$)/i.test(new URL(sourceUrl).pathname))) return endpointForKey('wechatChannels')
  return endpointForKey('v1')
}

export async function getParseEngines(userId, { signal } = {}) {
  const response = await parseApiFetch(`${PARSE_API_BASE_URL}/get_parse_apis.php?user_id=${encodeURIComponent(userId)}`, { signal, headers: parseSessionHeaders(userId) })
  const payload = await response.json()
  if (!response.ok || Number(payload?.code) !== 200 || !Array.isArray(payload.data)) {
    throw new VideoParseApiError(payload?.message || payload?.msg || '获取接口引擎失败')
  }
  return payload.data.filter((engine) => engine?.key && (safeEndpoint(engine.endpoint) || Object.hasOwn(PARSE_ENGINE_ENDPOINTS, engine.key) || Object.hasOwn(PLATFORM_ENDPOINTS, engine.key))).map((engine) => ({
    key: engine.key,
    endpoint: safeEndpoint(engine.endpoint) ? engine.endpoint : PARSE_ENGINE_ENDPOINTS[engine.key] || PLATFORM_ENDPOINTS[engine.key],
    name: String(engine.name || engine.key),
    description: String(engine.description || ''),
    enabled: engine.enabled === true,
    vip_only: engine.vip_only === true,
    banned: engine.banned === true,
    ban_reason: String(engine.ban_reason || ''),
    accessible: engine.accessible === true,
  }))
}

export async function parseVideoLink(userId, value, { signal, engine = 'auto', engines = [] } = {}) {
  const numericUserId = Number(userId)
  const sourceUrl = extractShareUrl(value)
  if (!Number.isInteger(numericUserId) || numericUserId <= 0) {
    throw new VideoParseApiError('登录信息无效，请退出后重新登录')
  }
  if (!sourceUrl) throw new VideoParseApiError('没有识别到有效链接，请重新粘贴分享内容')
  try {
    const parsed = new URL(sourceUrl)
    if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('invalid protocol')
  } catch {
    throw new VideoParseApiError('链接格式不正确，请重新复制分享链接')
  }

  if (signal?.aborted) throw new DOMException('请求已取消', 'AbortError')
  const sessionHeaders = parseSessionHeaders(userId)
  if (!sessionHeaders.Authorization) throw new VideoParseApiError('缺少解析登录凭证，请退出后使用账号密码重新登录')
  const controller = new AbortController()
  const abortFromCaller = () => controller.abort()
  signal?.addEventListener('abort', abortFromCaller, { once: true })
  const timeout = window.setTimeout(() => controller.abort(), PARSE_TIMEOUT)

  try {
    const response = await parseApiFetch(`${PARSE_API_BASE_URL}/${endpointForUrl(sourceUrl, engine, engines)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...sessionHeaders },
      body: JSON.stringify({ user_id: numericUserId, url: sourceUrl }),
      signal: controller.signal,
    })
    const text = await response.text()
    let payload
    try {
      payload = JSON.parse(text)
    } catch {
      throw new VideoParseApiError('解析服务返回了无法识别的数据')
    }
    if (!response.ok || !payload?.success || !payload?.data) {
      throw new VideoParseApiError(payload?.message || `解析服务异常（${response.status}）`, payload)
    }
    return normalizeResult(payload.data, sourceUrl)
  } catch (error) {
    if (error instanceof VideoParseApiError) throw error
    if (error?.name === 'AbortError') {
      if (signal?.aborted) throw error
      throw new VideoParseApiError('解析等待时间过长，请稍后重试或更换链接')
    }
    throw new VideoParseApiError('无法连接解析服务，请检查网络后重试')
  } finally {
    window.clearTimeout(timeout)
    signal?.removeEventListener('abort', abortFromCaller)
  }
}
