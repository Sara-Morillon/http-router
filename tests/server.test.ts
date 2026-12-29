import { once } from 'node:events'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { Router } from '../src/router.js'

describe('listen', () => {
  let server: Server

  async function startServer(router: Router) {
    server = createServer((req, res) => router.listen(req, res))
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const { port } = server.address() as AddressInfo
    return `http://127.0.0.1:${port}`
  }

  afterEach(() => {
    server.close()
    server.closeAllConnections()
  })

  it('should not call route if middleware ends response', async () => {
    const listener = vi.fn()

    const router = new Router()
    router.use((_req, res) => res.text('toto'))
    router.get('/', listener)

    const url = await startServer(router)
    const res = await fetch(url)

    expect(await res.text()).toBe('toto')
    expect(listener).not.toHaveBeenCalled()
  })

  it('should not call next listener if route listener ends response', async () => {
    const listener = vi.fn()

    const router = new Router()
    router.get('/', (_req, res) => res.text('toto'), listener)

    const url = await startServer(router)
    const res = await fetch(url)

    expect(await res.text()).toBe('toto')
    expect(listener).not.toHaveBeenCalled()
  })

  it('should not call next listener if catch all route listener ends response', async () => {
    const listener = vi.fn()

    const router = new Router()
    router.get('*', (_req, res) => res.text('toto'), listener)

    const url = await startServer(router)
    const res = await fetch(url)

    expect(await res.text()).toBe('toto')
    expect(listener).not.toHaveBeenCalled()
  })

  it('should read request body', async () => {
    const router = new Router()
    router.post('/', async (req, res) => res.json(await req.body.json()))

    const url = await startServer(router)
    const res = await fetch(url, { method: 'POST', body: '{"toto":"titi"}' })

    expect(await res.json()).toEqual({ toto: 'titi' })
  })

  it('should keep connection open if request body is too large', async () => {
    const router = new Router({ maxBodySize: '1k' })
    router.post('/', async (req, res) => {
      await req.body.text().catch(() => res.text('toto'))
    })

    const url = await startServer(router)
    const res = await fetch(url, { method: 'POST', body: 'a'.repeat(1001) })

    expect(await res.text()).toBe('toto')
  })

  it('should call get route with HEAD method', async () => {
    const router = new Router()
    router.get('/', (_req, res) => res.text('toto'))

    const url = await startServer(router)
    const res = await fetch(url, { method: 'HEAD' })

    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('text/plain; charset=utf-8')
  })
})
