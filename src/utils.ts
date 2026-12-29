import { readFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { resolve, sep } from 'node:path'
import type { Readable } from 'node:stream'
import mime from 'mime/lite'

export class PayloadTooLargeError extends Error {}

export function getBody(this: Readable, maxBodySize: number) {
  return new Promise<Buffer>((resolve, reject) => {
    if (this.readableEnded) {
      reject(new Error('Body already read'))
      return
    }

    if (this.destroyed) {
      reject(new Error('Connection closed'))
      return
    }

    const data: Buffer[] = []
    let size = 0

    this.on('data', (chunk) => {
      size += chunk.length
      if (size > maxBodySize) {
        reject(new PayloadTooLargeError('Payload too large'))
        return
      }
      data.push(chunk)
    })

    this.on('error', (error) => {
      reject(error)
    })

    this.on('close', () => {
      reject(new Error('Connection closed'))
    })

    this.on('end', () => {
      resolve(Buffer.concat(data))
    })
  })
}

export async function getStringBody(this: Readable, maxBodySize: number) {
  const body = await getBody.call(this, maxBodySize)
  return body.toString()
}

export async function getJsonBody(this: Readable, maxBodySize: number) {
  const body = await getStringBody.call(this, maxBodySize)
  return JSON.parse(body)
}

export async function getUrlEncodedBody(this: Readable, maxBodySize: number) {
  const body = await getStringBody.call(this, maxBodySize)
  return Object.fromEntries(new URLSearchParams(body).entries())
}

export function sendJson(this: ServerResponse, obj: unknown) {
  if (!this.hasHeader('content-type')) {
    this.setHeader('content-type', 'application/json')
  }
  this.end(JSON.stringify(obj))
}

export function sendText(this: ServerResponse, text: string) {
  if (!this.hasHeader('content-type')) {
    this.setHeader('content-type', 'text/plain; charset=utf-8')
  }
  this.end(text)
}

export function sendHtml(this: ServerResponse, html: string) {
  if (!this.hasHeader('content-type')) {
    this.setHeader('content-type', 'text/html; charset=utf-8')
  }
  this.end(html)
}

export function redirect(this: ServerResponse, location: string, statusCode = 302) {
  this.setHeader('location', location)
  this.statusCode = statusCode
  this.end()
}

export function serveStatic(root = 'public') {
  const rootPath = resolve(root)

  return async (req: IncomingMessage, res: ServerResponse) => {
    try {
      const [pathname] = (req.url ?? '/').split('?')
      const filePath = resolve(rootPath, decodeURIComponent(pathname).replace('/', '') || 'index.html')
      const isOutsideRoot = !filePath.startsWith(rootPath + sep)
      const isHidden = filePath
        .slice(rootPath.length)
        .split(sep)
        .some((part) => part.startsWith('.'))
      if (isOutsideRoot || isHidden) {
        res.statusCode = 404
        res.end()
        return
      }

      const content = await readFile(filePath)
      res.setHeader('content-type', mime.getType(filePath) || 'application/octet-stream')
      res.end(content)
    } catch {
      res.statusCode = 404
      res.end()
    }
  }
}
