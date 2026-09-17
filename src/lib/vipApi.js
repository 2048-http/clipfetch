import { API_BASE_URL } from './authApi'

const REQUEST_TIMEOUT = 15000

export class VipApiError extends Error {
  constructor(message, details = {}) {
    super(message)
    this.name = 'VipApiError'
    this.details = details
  }
}

async function requestVip(endpoint, { method = 'GET', body, signal } = {}) {
  const controller = new AbortController()
  const abortFromCaller = () => controller.abort()
  signal?.addEventListener('abort', abortFromCaller, { once: true })
  const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT)

  try {
    const response = await fetch(`${API_BASE_URL}/${endpoint}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    })
    const text = await response.text()
    let payload
    try {
      payload = JSON.parse(text)
    } catch {
      throw new VipApiError('会员服务返回了无法识别的数据')
    }
    if (!response.ok || !payload?.success) {
      throw new VipApiError(payload?.message || `会员服务异常（${response.status}）`, payload)
    }
    return payload.data ?? {}
  } catch (error) {
    if (error instanceof VipApiError) throw error
    if (error?.name === 'AbortError') {
      if (signal?.aborted) throw error
      throw new VipApiError('连接会员服务超时，请稍后重试')
    }
    throw new VipApiError('无法连接会员服务，请检查网络后重试')
  } finally {
    window.clearTimeout(timeout)
    signal?.removeEventListener('abort', abortFromCaller)
  }
}

function withUserId(endpoint, userId) {
  const query = new URLSearchParams({ user_id: String(Number(userId) || 0) })
  return `${endpoint}${endpoint.includes('?') ? '&' : '?'}${query.toString()}`
}

export async function getVipPlans({ signal } = {}) {
  const data = await requestVip('vip.php?action=plans', { signal })
  return Array.isArray(data) ? data : []
}

export async function getVipInfo(userId, { signal } = {}) {
  return requestVip(withUserId('vip.php?action=info', userId), { signal })
}

export async function getVipRecords(userId, { signal } = {}) {
  const data = await requestVip(withUserId('vip.php?action=records', userId), { signal })
  return Array.isArray(data) ? data : []
}

export async function purchaseVipWithPoints({ userId, planId, signal } = {}) {
  return requestVip('vip.php?action=purchase', {
    method: 'POST',
    body: { user_id: Number(userId), plan_id: Number(planId), pay_type: 'points' },
    signal,
  })
}

export async function createVipOrder({ userId, planId, orderNo, payType = 'alipay', couponId = 0, signal } = {}) {
  return requestVip('vip.php?action=create_order', {
    method: 'POST',
    body: {
      user_id: Number(userId),
      plan_id: Number(planId),
      order_no: orderNo,
      pay_type: payType,
      coupon_id: Number(couponId) || 0,
    },
    signal,
  })
}

export async function createAlipayPayment({ orderNo, amount, title = 'VIP会员', userId = 0, signal } = {}) {
  const data = await requestVip('payment/alipay.php?action=create_qr', {
    method: 'POST',
    body: {
      order_no: orderNo,
      amount: Number(amount) || 0,
      title,
      user_id: Number(userId) || 0,
    },
    signal,
  })

  if (data.pay_type !== 'embedded_qr') {
    throw new VipApiError('支付宝返回的不是官方嵌入式收银台，请更新服务器接口后重试', data)
  }

  const payUrl = typeof data.pay_url === 'string' ? data.pay_url.trim() : ''
  if (!payUrl) throw new VipApiError('支付宝没有返回官方收银台地址，请稍后重试', data)

  let parsedUrl
  try {
    parsedUrl = new URL(payUrl)
  } catch {
    throw new VipApiError('支付宝收银台地址无效，请稍后重试', data)
  }

  const allowedHosts = new Set(['openapi.alipay.com', 'openapi-sandbox.dl.alipaydev.com'])
  const method = parsedUrl.searchParams.get('method')
  const signedBizContent = parsedUrl.searchParams.get('biz_content')
  let bizContent
  try {
    bizContent = signedBizContent ? JSON.parse(signedBizContent) : null
  } catch {
    bizContent = null
  }

  if (
    parsedUrl.protocol !== 'https:'
    || !allowedHosts.has(parsedUrl.hostname)
    || parsedUrl.pathname !== '/gateway.do'
    || method !== 'alipay.trade.page.pay'
    || String(bizContent?.qr_pay_mode) !== '4'
    || (orderNo && bizContent?.out_trade_no !== orderNo)
  ) {
    throw new VipApiError('支付宝没有返回可嵌入的官方付款码，请更新服务器接口后重试', data)
  }

  return {
    ...data,
    pay_type: 'embedded_qr',
    pay_url: parsedUrl.href,
    countdown: Math.max(0, Number(data.countdown) || 0),
  }
}

export async function queryAlipayPayment({ orderNo, signal } = {}) {
  return requestVip(`payment/alipay.php?action=query&order_no=${encodeURIComponent(orderNo || '')}`, { signal })
}

export async function cancelVipOrder({ userId, orderNo, signal } = {}) {
  return requestVip('vip.php?action=cancel_order', {
    method: 'POST',
    body: { user_id: Number(userId), order_no: orderNo },
    signal,
  })
}

export async function notifyWechatPaid({ userId, planId, signal } = {}) {
  return requestVip('notify_wechat_paid.php', {
    method: 'POST',
    body: { user_id: Number(userId), plan_id: Number(planId) },
    signal,
  })
}
