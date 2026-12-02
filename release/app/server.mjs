import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { exec } from 'node:child_process'

const root = fileURLToPath(new URL('.', import.meta.url))
const port = Number(process.env.PORT || 8080)

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
}

/** 解析请求路径，保证不越出站点根目录 */
function resolvePath(pathname) {
  const clean = normalize(decodeURIComponent(pathname)).replace(/^([/\\])+/, '')
  const file = join(root, clean)
  return file.startsWith(root) ? file : root
}

const server = createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, `http://localhost:${port}`)
    let file = resolvePath(pathname)
    let info = await stat(file).catch(() => null)

    if (!info || info.isDirectory()) {
      const indexPath = join(file, 'index.html')
      info = await stat(indexPath).catch(() => null)
      if (info) file = indexPath
    }

    // 单页应用回退：找不到的路径一律返回 index.html
    if (!info) {
      file = join(root, 'index.html')
      info = await stat(file)
    }

    const body = await readFile(file)
    res.writeHead(200, {
      'Content-Type': MIME[extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    })
    res.end(body)
  } catch {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('服务器读取文件失败')
  }
})

server.listen(port, () => {
  const url = `http://localhost:${port}/teacher-phrases`
  console.log(`VocabMaster 已启动：${url}`)
  console.log('关闭此窗口即可停止服务。')
  if (process.platform === 'win32' && process.env.NO_OPEN !== '1') {
    exec(`start "" "${url}"`)
  }
})
