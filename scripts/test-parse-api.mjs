import assert from 'node:assert/strict'
import { createCipheriv, createDecipheriv, createPublicKey, diffieHellman, generateKeyPairSync, hkdfSync, randomBytes, webcrypto } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import vm from 'node:vm'

// Load the actual Vite modules with an isolated test environment. The fake
// server uses Node/OpenSSL primitives independently of the WebCrypto client.
async function harness({ native = false } = {}) {
  const server = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
  const publicKey = server.publicKey.export({ type: 'spki', format: 'der' }).toString('base64')
  const storage = new Map()
  const calls = []
  const seenIds = new Set()
  let transform = (response) => response
  let handle = () => ({ success: true, data: { video_url: 'https://cdn.example/video.mp4', type: 'video' } })
  const sessionToken = 'a'.repeat(43)
  const session = { id: 7, name: 'demo', apiSessionToken: sessionToken }
  storage.set('clipfetch.auth.user', JSON.stringify(session))
  const localStorage = { getItem: (key) => storage.get(key) ?? null }
  const aad = (ts, id, direction) => Buffer.from(`1\nv1\n${ts}\n${id}\n${direction}`)

  async function serve(url, options = {}) {
    const target = new URL(url)
    if (target.pathname.startsWith('/Q-api/')) {
      return { status: 200, body: JSON.stringify(await handle({ path: target.pathname, payload: JSON.parse(options.body) })) }
    }
    const packed = target.searchParams.get('__cs')
    const envelope = JSON.parse(packed ? Buffer.from(packed, 'base64url').toString() : options.body)
    assert.equal(envelope.v, 1)
    assert.equal(envelope.kid, 'v1')
    assert.ok(Math.abs(Date.now() / 1000 - envelope.ts) <= 120)
    assert.ok(!seenIds.has(envelope.rid), 'every request must have a unique replay ID')
    seenIds.add(envelope.rid)
    const peer = createPublicKey({ key: Buffer.from(envelope.epk, 'base64url'), type: 'spki', format: 'der' })
    const shared = diffieHellman({ privateKey: server.privateKey, publicKey: peer })
    const keys = Buffer.from(hkdfSync('sha256', shared, Buffer.alloc(0), 'ClearShadow API transport v1', 64))
    const decipher = createDecipheriv('aes-256-gcm', keys.subarray(0, 32), Buffer.from(envelope.nonce, 'base64url'))
    decipher.setAAD(aad(envelope.ts, envelope.rid, 'request'))
    decipher.setAuthTag(Buffer.from(envelope.tag, 'base64url'))
    const wrapper = JSON.parse(Buffer.concat([decipher.update(Buffer.from(envelope.ciphertext, 'base64url')), decipher.final()]).toString())
    const payload = wrapper.kind === 'json' ? JSON.parse(wrapper.payload) : wrapper.payload
    const call = { path: target.pathname, payload, wrapper, wire: options.body || packed }
    calls.push(call)
    const result = await handle(call)
    const timestamp = Math.floor(Date.now() / 1000)
    const nonce = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', keys.subarray(32), nonce)
    cipher.setAAD(aad(timestamp, envelope.rid, 'response'))
    const ciphertext = Buffer.concat([cipher.update(result.plaintext ?? JSON.stringify(result.payload || result)), cipher.final()])
    return { status: Number.isInteger(result.status) ? result.status : 200, body: JSON.stringify(transform({ v: 1, kid: 'v1', ts: timestamp, rid: envelope.rid,
      nonce: nonce.toString('base64url'), ciphertext: ciphertext.toString('base64url'), tag: cipher.getAuthTag().toString('base64url') })) }
  }

  const context = vm.createContext({ console, URL, URLSearchParams, TextEncoder, TextDecoder, Uint8Array, Response, DOMException, AbortController, atob, btoa,
    crypto: webcrypto, window: { localStorage, sessionStorage: { getItem: () => null }, setTimeout, clearTimeout, ...(native ? { __TAURI_INTERNALS__: {} } : {}) },
    fetch: async (url, options) => {
      if (options?.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
      const response = await serve(url, options)
      return new Response(response.body, { status: response.status })
    },
  })
  const cache = new Map()
  async function load(url) {
    const key = url.href
    if (cache.has(key)) return cache.get(key)
    const module = new vm.SourceTextModule(await readFile(url, 'utf8'), { context, identifier: key,
      initializeImportMeta(meta) { meta.env = { VITE_PARSE_API_PUBLIC_KEY: publicKey } },
    })
    cache.set(key, module)
    await module.link(async (specifier, parent) => {
      if (specifier === '@tauri-apps/api/core') {
        return new vm.SyntheticModule(['invoke'], function () {
          this.setExport('invoke', async (command, args) => {
            assert.equal(command, 'request_parse_api')
            assert.deepEqual(Object.keys(args).sort(), ['body', 'method', 'url'])
            return serve(args.url, args)
          })
        }, { context })
      }
      return load(new URL(specifier.endsWith('.js') ? specifier : `${specifier}.js`, parent.identifier))
    })
    return module
  }
  async function api(name) {
    const module = await load(new URL(`../src/lib/${name}.js`, import.meta.url))
    if (module.status !== 'evaluated') await module.evaluate()
    return module.namespace
  }
  return { api, calls, sessionToken, session, storage, handle: (handler) => { handle = handler }, alter: (handler) => { transform = handler } }
}

test('desktop login obtains the API bearer session through encrypted login', async () => {
  const app = await harness()
  app.handle(({ path, payload }) => {
    if (path === '/Q-api/desktop_login_api.php') return { success: true, user: { id: 7, username: 'demo' } }
    assert.equal(path, '/api/login_api.php')
    assert.deepEqual(payload, { login_type: 'username', username: 'demo', password: 'test-password' })
    return { success: true, user: { id: 7, username: 'demo', session_token: app.sessionToken } }
  })
  const user = await (await app.api('authApi')).loginWithPassword('demo', 'test-password')
  assert.equal(user.apiSessionToken, app.sessionToken)
  assert.ok(!app.calls[0].wire.includes('test-password'))
})

test('automatic platform routes, explicit engines, and server endpoints use authenticated encrypted requests', async () => {
  const app = await harness({ native: true })
  const api = await app.api('videoParseApi')
  const routes = [
    ['https://x.com/u/status/1', 'parse_x.php'], ['https://vxtwitter.com/u/status/1', 'parse_x.php'],
    ['https://instagram.com/p/1', 'parse_instagram.php'], ['https://threads.com/@u/post/1', 'parse_threads.php'],
    ['https://youtu.be/demo', 'parse_youtube.php'], ['https://fb.watch/demo', 'parse_facebook.php'],
    ['https://vm.tiktok.com/demo', 'parse_tiktok.php'], ['https://b23.tv/demo', 'parse_bilibili.php'],
    ['https://weixin.qq.com/sph/demo', 'parse_wechat_channels.php'], ['https://finder.video.qq.com/demo', 'parse_wechat_channels.php'],
    ['https://channels.weixin.qq.com/demo', 'parse_wechat_channels.php'], ['https://v.douyin.com/demo', 'parse_video.php'],
    ['https://xiaohongshu.com/explore/demo', 'parse_video.php'], ['https://eviltwitter.com/demo', 'parse_video.php'],
  ]
  for (const [url, endpoint] of routes) {
    await api.parseVideoLink(7, `分享内容 ${url}。`)
    const call = app.calls.at(-1)
    assert.equal(call.path, `/api/${endpoint}`)
    assert.equal(call.wrapper.authorization, `Bearer ${app.sessionToken}`)
    assert.equal(call.payload.url, url)
    assert.equal(call.payload.user_id, 7)
    assert.ok(!call.wire.includes(app.sessionToken))
  }
  await api.parseVideoLink(7, 'https://youtu.be/demo', { engine: 'v2', engines: [{ key: 'v2', accessible: true, endpoint: 'v2/custom.php' }] })
  assert.equal(app.calls.at(-1).path, '/api/v2/custom.php')
  await api.parseVideoLink(7, 'https://youtu.be/demo', { engine: 'tiktok' })
  assert.equal(app.calls.at(-1).path, '/api/parse_tiktok.php')
  await assert.rejects(api.parseVideoLink(7, 'https://youtu.be/demo', { engine: 'youtube', engines: [{ key: 'youtube', accessible: false, ban_reason: '已受限' }] }), /已受限/)
  app.handle(() => ({ code: 200, data: [
    { key: 'v1', enabled: true, accessible: true }, { key: 'tiktok', enabled: true, accessible: true },
    { key: 'custom', endpoint: 'v2/custom.php', accessible: true }, { key: 'bad', endpoint: 'https://other.example/steal.php' },
  ] }))
  const engines = await api.getParseEngines(7)
  assert.deepEqual(Array.from(engines, (engine) => engine.key), ['v1', 'tiktok', 'custom'])
})

test('playback, highest-quality downloads, signed proxy URLs, and aligned live images survive mapping', async () => {
  const app = await harness()
  const api = await app.api('videoParseApi')
  app.handle(() => ({ success: true, data: { type: 'video', video_url: '/media/play.mp4?token=play', download_url: '/media/hd.mp4?token=download', proxy_url: '/api/video_proxy.php?session=keep', download_width: 1920, download_height: 1080, music_url: '/media/music.mp3' } }))
  const video = await api.parseVideoLink(7, 'https://b23.tv/demo')
  assert.equal(video.videoUrl, 'https://xiaofi.cn/media/play.mp4?token=play')
  assert.equal(video.downloadUrl, 'https://xiaofi.cn/media/hd.mp4?token=download')
  assert.equal(video.proxyUrl, 'https://xiaofi.cn/api/video_proxy.php?session=keep')
  assert.equal(video.resolution, '1920 × 1080')
  assert.equal(video.musicUrl, 'https://xiaofi.cn/media/music.mp3')
  app.handle(() => ({ success: true, data: { type: 'images', images: ['/a.jpg', 'javascript:bad', '/c.jpg'], images_live: ['', '/b.mp4', '/c.mp4'], parse_record_id: 31 } }))
  const image = await api.parseVideoLink(7, 'https://xiaohongshu.com/demo')
  assert.deepEqual(Array.from(image.images), ['https://xiaofi.cn/a.jpg', 'https://xiaofi.cn/c.jpg'])
  assert.deepEqual(Array.from(image.liveVideos), ['', 'https://xiaofi.cn/c.mp4'])
  assert.equal(image.isRemote, true)
  assert.equal(image.id, 31)
})

test('history uses supplied proxies; new favorites resolve real IDs; quota writes retain form semantics', async () => {
  const app = await harness({ native: true })
  app.handle(({ path, payload, wrapper }) => {
    assert.equal(wrapper.authorization, `Bearer ${app.sessionToken}`)
    if (path === '/api/get_parse_records.php') return { success: true, data: { list: [{ id: 31, video_url: '/media/original.mp4', proxy_url: '/media/signed.mp4?token=keep', media_type: 'video', status: 'success' }] } }
    if (path === '/api/parse_qsy_status.php') {
      assert.equal(wrapper.kind, 'form')
      assert.equal(payload.url, 'https://v.douyin.com/demo')
      return { success: true, data: { record_id: 31 } }
    }
    if (path === '/api/favorites.php') {
      assert.equal(payload.record_id, 31)
      assert.equal(payload.action, 'add')
      return { success: true }
    }
    assert.equal(path, '/api/user_usage.php')
    assert.equal(wrapper.kind, 'form')
    assert.equal(payload.action, 'add')
    assert.equal(payload.type, 'download')
    return { success: true, data: {} }
  })
  const records = await (await app.api('parseRecordsApi')).getParseRecords(7)
  assert.equal(records.items[0].proxyUrl, 'https://xiaofi.cn/media/signed.mp4?token=keep')
  const saved = await (await app.api('favoritesApi')).addFavorite(7, { sourceUrl: 'https://v.douyin.com/demo', isRemote: false })
  assert.equal(saved.recordId, 31)
  await (await app.api('usageApi')).recordDownloadUsage(7)
})

test('missing API credentials, cancellation, and server authentication errors are reported', async () => {
  const app = await harness()
  const api = await app.api('videoParseApi')
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(api.parseVideoLink(7, 'https://youtu.be/demo', { signal: controller.signal }), { name: 'AbortError' })
  app.storage.clear()
  await assert.rejects(api.parseVideoLink(7, 'https://youtu.be/demo'), /登录凭证/)
  app.storage.set('clipfetch.auth.user', JSON.stringify(app.session))
  app.handle(() => ({ status: 401, payload: { success: false, message: '登录凭证已过期' } }))
  await assert.rejects(api.parseVideoLink(7, 'https://youtu.be/demo'), /登录凭证已过期/)
})

test('encrypted responses reject replayed IDs, expired timestamps, and tampered authentication tags', async () => {
  const app = await harness()
  const api = await app.api('parseService')
  for (const alter of [
    (response) => ({ ...response, rid: '00000000-0000-4000-8000-000000000000' }),
    (response) => ({ ...response, ts: response.ts - 300 }),
    (response) => ({ ...response, tag: Buffer.alloc(16).toString('base64url') }),
  ]) {
    app.alter(alter)
    await assert.rejects(api.parseApiFetch('https://xiaofi.cn/api/get_parse_apis.php'))
  }
})

test('QR generation uses encrypted Windows form metadata and tolerates PHP deprecation output', async () => {
  const app = await harness({ native: true })
  const qrToken = 'b'.repeat(64)
  app.handle(({ path, payload, wrapper }) => {
    assert.equal(path, '/api/qr_login_generate.php')
    assert.equal(wrapper.kind, 'form')
    assert.equal(payload.platform, 'windows')
    assert.equal(payload.device, 'ClipFetch Windows')
    return { plaintext: '<br />\n<b>Deprecated</b>: Function curl_close() is deprecated in /api/qr_login_generate.php on line 39<br />\n'
      + JSON.stringify({ success: true, data: { token: qrToken, qrcode_content: `https://xiaofi.cn/qr-login?token=${qrToken}&platform=windows`, expires_in: 300 } }) }
  })
  const api = await app.api('authApi')
  const session = await api.createQrLoginSession()
  assert.equal(session.token, qrToken)
  assert.equal(session.content, qrToken)
  assert.equal(session.content.length, 64)
  assert.equal(session.expiresIn, 300)
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(api.createQrLoginSession({ signal: controller.signal }), { name: 'AbortError' })
  assert.equal(app.calls.length, 1)
})

test('QR stays a raw token even when server metadata includes IP, avoiding the installed App URL regression', async () => {
  const app = await harness()
  const api = await app.api('authApi')
  const token = 'b'.repeat(64)
  const content = new URL('https://xiaofi.cn/qr-login')
  content.search = new URLSearchParams({ token, platform: 'windows', device: 'ClipFetch Windows', ip: '117.139.207.241', location: '中国 广东 深圳' }).toString()
  content.hash = 'ignored'
  app.handle(() => ({ success: true, data: { token, qrcode_content: content.href, expires_in: 300 } }))
  const session = await api.createQrLoginSession()
  assert.equal(session.content, token)
  assert.equal(session.content, session.token)
  assert.match(session.content, /^[a-f0-9]{64}$/)
  content.search = new URLSearchParams({ token, ip: '2001:db8::1', device: 'ClipFetch & Windows', location: 'A&B #1 + 区域', ignored: 'remove me' }).toString()
  app.handle(() => ({ success: true, data: { token, qrcode_content: content.href } }))
  const ipv6 = await api.createQrLoginSession()
  assert.equal(ipv6.content, token)
  for (const invalidContent of [
    `https://xiaofi.cn/qr-login?token=${'c'.repeat(64)}`,
    `https://xiaofi.cn/qr-login?token=${token}&token=${token}`,
    'https://xiaofi.cn/qr-login?platform=windows',
    'invalid URL',
  ]) {
    app.handle(() => ({ success: true, data: { token, qrcode_content: invalidContent } }))
    await assert.rejects(api.createQrLoginSession(), /二维码.*(不一致|无效)/)
  }
})

test('QR polling handles states and accepts only actual API sessions after confirmation', async () => {
  const app = await harness()
  const api = await app.api('authApi')
  const qrToken = 'b'.repeat(64)
  for (const status of ['pending', 'scanned', 'expired', 'cancelled']) {
    app.handle(({ path, wrapper, payload }) => {
      assert.equal(path, '/api/qr_login_check.php')
      assert.equal(wrapper.kind, 'query')
      assert.equal(payload.token, qrToken)
      return { success: true, status }
    })
    const result = await api.checkQrLoginSession(qrToken)
    assert.equal(result.status, status)
    assert.equal(result.user, null)
  }
  app.handle(() => ({ success: true, status: 'confirmed', token: 'c'.repeat(64), user: { id: 7, username: 'demo' } }))
  await assert.rejects(api.checkQrLoginSession(qrToken), /扫码已确认.*未签发解析凭证/)
  app.handle(() => ({ success: true, status: 'confirmed', user: { id: 7, username: 'demo', session_token: app.sessionToken } }))
  const result = await api.checkQrLoginSession(qrToken)
  assert.equal(result.user.apiSessionToken, app.sessionToken)
  assert.equal(result.user.id, 7)
})

test('diagnostic JSON recovery preserves content and rejects HTML or truncated responses', async () => {
  const app = await harness()
  const { parseApiJson } = await app.api('apiJson')
  const body = { success: true, data: { title: '<b>Deprecated</b>: this is user content', text: 'line one\nline two' } }
  const prefix = '<br />\n<b>Deprecated</b>: Function curl_close() is deprecated<br />\n'
  assert.equal(JSON.stringify(parseApiJson(prefix + JSON.stringify(body))), JSON.stringify(body))
  assert.equal(JSON.stringify(parseApiJson('\uFEFF' + JSON.stringify(body))), JSON.stringify(body))
  assert.throws(() => parseApiJson('<html><body>502 Bad Gateway</body></html>'))
  assert.throws(() => parseApiJson('<html>unrelated</html>\n' + JSON.stringify(body)))
  assert.throws(() => parseApiJson(prefix + '{"success":true'))
})
