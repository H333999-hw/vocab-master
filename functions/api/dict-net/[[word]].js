// Cloudflare Pages Function
// 代理 Dictionary.net，规避浏览器 CORS 并在服务端抓取 HTML
// 路由：/api/dict-net/:word -> https://www.dictionary.net/zh/dictionary/:word
export async function onRequest(context) {
  const { params } = context
  const segments = Array.isArray(params.word) ? params.word : [params.word]
  const rawWord = segments.filter(Boolean).join('/').trim()

  if (!rawWord) {
    return new Response('Not found', { status: 404 })
  }

  const word = encodeURIComponent(rawWord.toLowerCase())
  const target = `https://www.dictionary.net/zh/dictionary/${word}`

  try {
    const upstream = await fetch(target, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
        Accept: 'text/html,application/xhtml+xml',
      },
      signal: AbortSignal.timeout(8000),
    })

    const html = await upstream.text()
    return new Response(html, {
      status: upstream.status,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, max-age=86400',
      },
    })
  } catch (error) {
    return new Response(
      JSON.stringify({ error: 'upstream fetch failed', detail: String(error) }),
      { status: 502, headers: { 'Content-Type': 'application/json' } }
    )
  }
}
