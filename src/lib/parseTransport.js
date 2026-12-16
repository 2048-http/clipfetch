import { parseApiJson } from './apiJson'

// Public transport key distributed with the ClearShadow app (not a secret).
const SERVER_PUBLIC_KEY = import.meta.env.VITE_PARSE_API_PUBLIC_KEY || 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE5lmEURpbpE5FgWdBPRNEsY/h9mkJcJjEwNQpGQWWVxrXsJmAJ3cwxg4w7mYb1yTvj10QVtJ4C4mB+150atC2uA=='
const KEY_ID = 'v1'
const encoder = new TextEncoder()
const decoder = new TextDecoder()

function encode64(bytes) {
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function decode64(value) {
  return Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), (char) => char.charCodeAt(0))
}

function aad(timestamp, requestId, direction) {
  return encoder.encode(`1\n${KEY_ID}\n${timestamp}\n${requestId}\n${direction}`)
}

export async function encryptApiRequest(url, { method = 'GET', headers = {}, body } = {}, publicKey = SERVER_PUBLIC_KEY) {
  const server = await crypto.subtle.importKey('spki', decode64(publicKey), { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
  const secret = await crypto.subtle.deriveBits({ name: 'ECDH', public: server }, pair.privateKey, 256)
  const keyMaterial = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits'])
  const keys = new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: encoder.encode('ClearShadow API transport v1') }, keyMaterial, 512))
  const requestKey = await crypto.subtle.importKey('raw', keys.slice(0, 32), 'AES-GCM', false, ['encrypt'])
  const responseKey = await crypto.subtle.importKey('raw', keys.slice(32), 'AES-GCM', false, ['decrypt'])
  keys.fill(0)
  new Uint8Array(secret).fill(0)
  const target = new URL(url)
  const query = Object.fromEntries(target.searchParams)
  const kind = method === 'GET' ? 'query' : headers['Content-Type'] === 'application/x-www-form-urlencoded' ? 'form' : 'json'
  const payload = kind === 'query' ? query : kind === 'form' ? Object.fromEntries(new URLSearchParams(body)) : body || '{}'
  const wrapper = { kind, payload, ...(kind !== 'query' ? { query } : {}), ...(headers.Authorization ? { authorization: headers.Authorization } : {}) }
  const timestamp = Math.floor(Date.now() / 1000)
  const requestId = crypto.randomUUID()
  const nonce = crypto.getRandomValues(new Uint8Array(12))
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce, additionalData: aad(timestamp, requestId, 'request'), tagLength: 128 }, requestKey, encoder.encode(JSON.stringify(wrapper))))
  const envelope = JSON.stringify({ v: 1, kid: KEY_ID, ts: timestamp, rid: requestId,
    epk: encode64(new Uint8Array(await crypto.subtle.exportKey('spki', pair.publicKey))), nonce: encode64(nonce),
    ciphertext: encode64(sealed.slice(0, -16)), tag: encode64(sealed.slice(-16)),
  })
  target.search = ''
  if (method === 'GET') target.searchParams.set('__cs', encode64(encoder.encode(envelope)))
  return { url: target.href, body: method === 'GET' ? undefined : envelope, requestId, responseKey }
}

export async function decryptApiResponse(text, request) {
  const envelope = parseApiJson(text)
  if (envelope?.success === false || (envelope?.code && Number(envelope.code) >= 400)) return text
  if (envelope?.v !== 1 || envelope?.kid !== KEY_ID || envelope?.rid !== request.requestId || !Number.isInteger(envelope?.ts) || Math.abs(Date.now() / 1000 - envelope.ts) > 120) {
    throw new Error('解析服务的安全响应无效或已过期')
  }
  const nonce = decode64(envelope.nonce)
  const tag = decode64(envelope.tag)
  if (nonce.length !== 12 || tag.length !== 16) throw new Error('解析服务的安全响应格式无效')
  const ciphertext = decode64(envelope.ciphertext)
  const sealed = new Uint8Array(ciphertext.length + tag.length)
  sealed.set(ciphertext)
  sealed.set(tag, ciphertext.length)
  return decoder.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce, additionalData: aad(envelope.ts, request.requestId, 'response'), tagLength: 128 }, request.responseKey, sealed))
}
