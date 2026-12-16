import { invoke } from '@tauri-apps/api/core'
import { PARSE_API_BASE_URL } from './apiConfig'
import { decryptApiResponse, encryptApiRequest } from './parseTransport'
import { parseApiJson } from './apiJson'

export { PARSE_API_BASE_URL }

export function hasParseSession(user) {
  return /^[A-Za-z0-9_-]{40,128}$/.test(user?.apiSessionToken || '')
}

export function parseSessionHeaders(userId) {
  for (const storage of [window.localStorage, window.sessionStorage]) {
    try {
      const user = JSON.parse(storage.getItem('clipfetch.auth.user') || 'null')
      if (Number(user?.id) === Number(userId) && hasParseSession(user)) {
        return { Authorization: `Bearer ${user.apiSessionToken}` }
      }
    } catch { /* Ignore an unavailable or invalid stored session. */ }
  }
  return {}
}

// Native requests also work when PHP's OPTIONS response does not advertise
// the encrypted transport header. Browser previews use standard fetch.
export async function parseApiFetch(url, { signal, method = 'GET', headers = {}, body } = {}) {
  if (signal?.aborted) throw new DOMException('请求已取消', 'AbortError')
  const request = await encryptApiRequest(url, { method, headers, body })
  if (signal?.aborted) throw new DOMException('请求已取消', 'AbortError')
  if (!('__TAURI_INTERNALS__' in window)) {
    const response = await fetch(request.url, { signal, method, headers: { 'Content-Type': 'application/json', 'X-CS-Encrypted': '1' }, body: request.body })
    const data = parseApiJson(await decryptApiResponse(await response.text(), request))
    return new Response(JSON.stringify(data), { status: response.status, headers: { 'Content-Type': 'application/json' } })
  }

  let abortRequest
  const cancelled = new Promise((_, reject) => {
    abortRequest = () => reject(new DOMException('请求已取消', 'AbortError'))
    signal?.addEventListener('abort', abortRequest, { once: true })
  })
  try {
    const result = await Promise.race([
      invoke('request_parse_api', { url: request.url, method, body: request.body ?? null }),
      cancelled,
    ])
    const data = parseApiJson(await decryptApiResponse(result.body, request))
    return new Response(JSON.stringify(data), { status: result.status, headers: { 'Content-Type': 'application/json' } })
  } finally {
    signal?.removeEventListener('abort', abortRequest)
  }
}
