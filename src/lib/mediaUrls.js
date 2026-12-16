import { PARSE_API_BASE_URL } from './apiConfig'

export function normalizeMediaUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return ''
  try {
    const url = new URL(value.trim(), `${PARSE_API_BASE_URL}/`)
    return ['http:', 'https:'].includes(url.protocol) ? url.href : ''
  } catch {
    return ''
  }
}

export function normalizeMediaUrls(value, preserveEmpty = false) {
  let items = value
  if (typeof items === 'string') {
    if (!items.trim()) return []
    try { items = JSON.parse(items) } catch { items = [items] }
  }
  if (!Array.isArray(items)) items = [items]
  const urls = items.map((item) => {
    if (typeof item === 'string') return normalizeMediaUrl(item)
    if (!item || typeof item !== 'object') return ''
    for (const key of ['url', 'video_url', 'live_url', 'src', 'image', 'image_url', 'cover', 'url_list']) {
      const url = normalizeMediaUrls(item[key]).find(Boolean)
      if (url) return url
    }
    return ''
  })
  return preserveEmpty ? urls : urls.filter(Boolean)
}

export function normalizeMediaGallery(data) {
  const imageLists = [data?.images, data?.images_proxy, data?.images_origin].map((value) => normalizeMediaUrls(value, true))
  const liveLists = [data?.images_live, data?.live_video_url, data?.images_live_proxy, data?.live_video_url_proxy, data?.images_live_origin, data?.live_video_url_origin]
    .map((value) => normalizeMediaUrls(value, true))
  const images = []
  const liveVideos = []
  // Drop unusable images and their matching live clips together.
  for (let index = 0; index < Math.max(0, ...imageLists.map((list) => list.length)); index += 1) {
    const image = imageLists.map((list) => list[index]).find(Boolean)
    if (!image) continue
    images.push(image)
    liveVideos.push(liveLists.map((list) => list[index]).find(Boolean) || '')
  }
  return { images, liveVideos }
}
