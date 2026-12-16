import { API_BASE_URL } from './apiConfig'
import { hasParseSession, PARSE_API_BASE_URL, parseApiFetch } from './parseService'

export { API_BASE_URL }

export function normalizeAvatarUrl(value) {
  const avatarUrl = typeof value === 'string' ? value.trim() : ''
  if (!avatarUrl) return ''
  try {
    return new URL(avatarUrl, `${new URL(API_BASE_URL).origin}/`).href
  } catch {
    return ''
  }
}

export class AuthApiError extends Error {
  constructor(message, details = {}) {
    super(message)
    this.name = 'AuthApiError'
    this.details = details
  }
}

function mapAuthUser(user) {
  return {
    id: user.id,
    uid: user.uid,
    name: user.username,
    email: user.email || '',
    phone: user.phone || '',
    avatarUrl: normalizeAvatarUrl(user.avatar_url),
    status: user.status,
    vipLevel: Number(user.vip_level || 0),
    vipExpire: user.vip_expire || user.vip_expire_time || null,
    qqOpenId: user.qq_openid || '',
    qqNickname: user.qq_nickname || '',
    apiSessionToken: user.session_token || '',
    apiSessionExpiresAt: user.session_expires_at || '',
  }
}

async function requestQrLogin(endpoint, { signal, ...options } = {}) {
  if (signal?.aborted) throw new DOMException('请求已取消', 'AbortError')
  const controller = new AbortController()
  const abortFromCaller = () => controller.abort()
  signal?.addEventListener('abort', abortFromCaller, { once: true })
  const timeout = window.setTimeout(() => controller.abort(), 15000)
  try {
    const response = await parseApiFetch(`${PARSE_API_BASE_URL}/${endpoint}`, { ...options, signal: controller.signal })
    const data = await response.json().catch(() => { throw new AuthApiError('扫码登录服务返回了无法识别的数据') })
    if (!response.ok || !data.success) throw new AuthApiError(data.message || '扫码登录服务异常')
    return data
  } catch (error) {
    if (error instanceof AuthApiError) throw error
    if (error?.name === 'AbortError') {
      if (signal?.aborted) throw error
      throw new AuthApiError('连接扫码登录服务超时')
    }
    throw new AuthApiError('无法连接扫码登录服务，请稍后重试')
  } finally {
    window.clearTimeout(timeout)
    signal?.removeEventListener('abort', abortFromCaller)
  }
}

export async function createQrLoginSession({ signal } = {}) {
  const data = await requestQrLogin('qr_login_generate.php', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ platform: 'windows', device: 'ClipFetch Windows' }).toString(),
    signal,
  })
  if (!data.data?.token || !data.data?.qrcode_content) throw new AuthApiError('扫码登录服务返回数据不完整')
  const token = String(data.data.token).trim()
  let content
  try {
    content = new URL(data.data.qrcode_content)
  } catch {
    throw new AuthApiError('扫码登录服务返回的二维码链接无效，请刷新重试')
  }
  if (!/^([a-f0-9]{64})$/i.test(token) || !['https:', 'http:'].includes(content.protocol)
    || content.searchParams.getAll('token').length !== 1 || content.searchParams.get('token') !== token) {
    throw new AuthApiError('二维码与登录会话不一致，请刷新重试')
  }
  // Keep the raw-token QR format verified with the user's installed App.
  // URL metadata has caused "二维码不存在" on that App even when independent
  // QR decoders recover the URL correctly. Confirmation metadata needs a
  // separate App/API path; do not switch QR formats based on returned IP.
  return {
    token,
    content: token,
    expiresIn: Number(data.data.expires_in) || 300,
  }
}

export async function checkQrLoginSession(token, { signal } = {}) {
  const data = await requestQrLogin(`qr_login_check.php?token=${encodeURIComponent(token)}`, { signal })
  if (!['pending', 'scanned', 'confirmed', 'expired', 'cancelled'].includes(data.status)) {
    throw new AuthApiError('扫码登录服务返回了未知状态，请刷新二维码')
  }
  if (data.status === 'confirmed' && !data.user) throw new AuthApiError('扫码登录服务未返回账号信息，请刷新二维码重试')
  if (data.status === 'confirmed' && data.user && !hasParseSession(mapAuthUser(data.user))) {
    throw new AuthApiError('扫码已确认，但服务端尚未签发解析凭证，暂时无法完成桌面端登录')
  }
  return {
    status: data.status,
    user: data.status === 'confirmed' && data.user ? { ...mapAuthUser(data.user), sessionToken: data.token || '' } : null,
  }
}

async function createParseSession(user, password, signal) {
  if (hasParseSession(user)) return user
  const response = await parseApiFetch(`${PARSE_API_BASE_URL}/login_api.php`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ login_type: 'username', username: user.name, password }),
    signal,
  })
  const data = await response.json().catch(() => { throw new AuthApiError('解析登录服务返回了无法识别的数据') })
  const parseUser = data?.user ? mapAuthUser(data.user) : null
  if (!response.ok || !data?.success || Number(parseUser?.id) !== Number(user.id) || !hasParseSession(parseUser)) {
    throw new AuthApiError(data?.message || '无法获取解析凭证，请稍后重新登录')
  }
  return { ...user, apiSessionToken: parseUser.apiSessionToken, apiSessionExpiresAt: parseUser.apiSessionExpiresAt }
}

export async function loginWithPassword(identifier, password, { type = 'username', code = '' } = {}) {
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 12000)

  const loginType = ['username', 'phone', 'email'].includes(type) ? type : 'username'
  const body = {
    login_type: loginType,
    password,
    [loginType]: identifier.trim(),
  }
  if (loginType === 'phone') body.phone_code = code.trim()
  if (loginType === 'email') body.email_code = code.trim()

  try {
    const response = await fetch(`${API_BASE_URL}/desktop_login_api.php`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    })

    const text = await response.text()
    let data
    try {
      data = JSON.parse(text)
    } catch {
      throw new AuthApiError('登录服务返回了无法识别的数据，请稍后重试')
    }

    if (!response.ok) {
      throw new AuthApiError(data.message || `登录服务异常（${response.status}）`)
    }

    if (!data.success || !data.user) {
      throw new AuthApiError(data.message || '用户名或密码错误', data)
    }

    return await createParseSession(mapAuthUser(data.user), password, controller.signal)
  } catch (error) {
    if (error instanceof AuthApiError) throw error
    if (error?.name === 'AbortError') throw new AuthApiError('连接登录服务超时，请检查网络后重试')
    throw new AuthApiError('无法连接登录服务，请检查网络后重试')
  } finally {
    window.clearTimeout(timeout)
  }
}

async function sendAuthCode(type, identifier, humanVerification, purpose) {
  if (!['phone', 'email'].includes(type)) throw new AuthApiError('不支持的验证码类型')
  if (!humanVerification) throw new AuthApiError('请先完成人机验证')

  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 15000)
  const endpoint = type === 'phone' ? 'desktop_send_sms_code.php' : 'desktop_send_email_code.php'

  try {
    const response = await fetch(`${API_BASE_URL}/${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        [type]: identifier.trim(),
        type: purpose,
        human_verification: humanVerification,
      }),
      signal: controller.signal,
    })
    const text = await response.text()
    let data
    try {
      data = JSON.parse(text)
    } catch {
      throw new AuthApiError('验证码服务返回了无法识别的数据')
    }

    if (!response.ok || Number(data.code) !== 200) {
      throw new AuthApiError(data.msg || data.message || `验证码服务异常（${response.status}）`, data)
    }
    return data.msg || '验证码已发送'
  } catch (error) {
    if (error instanceof AuthApiError) throw error
    if (error?.name === 'AbortError') throw new AuthApiError('验证码发送超时，请稍后重试')
    throw new AuthApiError('无法连接验证码服务，请检查网络后重试')
  } finally {
    window.clearTimeout(timeout)
  }
}

export function sendLoginCode(type, identifier, humanVerification) {
  return sendAuthCode(type, identifier, humanVerification, 'login')
}

export function sendRegisterCode(type, identifier, humanVerification) {
  return sendAuthCode(type, identifier, humanVerification, 'register')
}

export async function registerWithVerification({ type, username, identifier, code, password, confirmPassword }) {
  if (!['phone', 'email'].includes(type)) throw new AuthApiError('不支持的注册方式')
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 15000)

  try {
    const response = await fetch(`${API_BASE_URL}/desktop_register_api.php`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        register_type: type,
        username: username.trim(),
        [type]: identifier.trim(),
        code: code.trim(),
        password,
        confirm_password: confirmPassword,
      }),
      signal: controller.signal,
    })
    const text = await response.text()
    let data
    try {
      data = JSON.parse(text)
    } catch {
      throw new AuthApiError('注册服务返回了无法识别的数据')
    }

    if (!response.ok || !data.success || !data.user) {
      throw new AuthApiError(data.message || `注册服务异常（${response.status}）`, data)
    }
    return await createParseSession(mapAuthUser(data.user), password, controller.signal)
  } catch (error) {
    if (error instanceof AuthApiError) throw error
    if (error?.name === 'AbortError') throw new AuthApiError('注册请求超时，请稍后重试')
    throw new AuthApiError('无法连接注册服务，请检查网络后重试')
  } finally {
    window.clearTimeout(timeout)
  }
}
