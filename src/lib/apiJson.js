// Some PHP deployments prepend display_errors diagnostics to otherwise valid
// JSON. Accept a complete JSON suffix only when its prefix is PHP diagnostics;
// never remove text inside JSON strings or accept an arbitrary HTML error page.
export function parseApiJson(value) {
  const text = String(value).replace(/^\uFEFF/, '').trim()
  try {
    return JSON.parse(text)
  } catch (error) {
    const starts = [...text.matchAll(/(?:^|\r?\n)\s*(?=[{[])/g)]
    for (const match of starts) {
      const index = match.index + match[0].length
      if (!index) continue
      const prefix = text.slice(0, index)
      const plain = prefix.replace(/<\/?(?:br|b)\b[^>]*>/gi, '').trim()
      if (!/^(?:PHP\s+)?(?:Deprecated|Warning|Notice|Strict Standards):/i.test(plain) || /<[^>]+>/.test(plain)) continue
      try { return JSON.parse(text.slice(index)) } catch { /* Try the next line. */ }
    }
    throw error
  }
}
