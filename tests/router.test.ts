import { Router } from '../src/router.js'
import { mockReq, mockRes } from './mocks.js'

describe('parseMaxBodySize', () => {
  it('should return default size', () => {
    const router = new Router()
    expect(router['parseMaxBodySize']({})).toBe(1_000_000)
  })

  it('should return size in kilobytes', () => {
    const router = new Router()
    expect(router['parseMaxBodySize']({ maxBodySize: '5k' })).toBe(5_000)
  })

  it('should return size in megabytes', () => {
    const router = new Router()
    expect(router['parseMaxBodySize']({ maxBodySize: '5m' })).toBe(5_000_000)
  })

  it('should return size in gigabytes', () => {
    const router = new Router()
    expect(router['parseMaxBodySize']({ maxBodySize: '5g' })).toBe(5_000_000_000)
  })

  it('should return decimal size', () => {
    const router = new Router()
    expect(router['parseMaxBodySize']({ maxBodySize: '1.5m' })).toBe(1_500_000)
  })

  it('should throw an error if unit is invalid', () => {
    const router = new Router()
    expect(() => router['parseMaxBodySize']({ maxBodySize: '1mb' as never })).toThrow('Invalid maxBodySize "1mb"')
  })

  it('should throw an error if value is missing', () => {
    const router = new Router()
    expect(() => router['parseMaxBodySize']({ maxBodySize: 'm' as never })).toThrow('Invalid maxBodySize "m"')
  })

  it('should throw an error if value is negative', () => {
    const router = new Router()
    expect(() => router['parseMaxBodySize']({ maxBodySize: '-1m' })).toThrow('Invalid maxBodySize "-1m"')
  })
})

describe('use', () => {
  it('should add listener to routes', () => {
    const listener = vi.fn()

    const router = new Router()
    router.use(listener)

    expect(router['_routes']).toEqual([listener])
  })
})

describe('get', () => {
  it('should add listener to routes', () => {
    const listener = vi.fn()

    const router = new Router()
    router.get('/', listener)

    expect(router['_routes']).toEqual([{ method: 'get', path: '/', listeners: [listener] }])
  })
})

describe('post', () => {
  it('should add listener to routes', () => {
    const listener = vi.fn()

    const router = new Router()
    router.post('/', listener)

    expect(router['_routes']).toEqual([{ method: 'post', path: '/', listeners: [listener] }])
  })
})

describe('put', () => {
  it('should add listener to routes', () => {
    const listener = vi.fn()

    const router = new Router()
    router.put('/', listener)

    expect(router['_routes']).toEqual([{ method: 'put', path: '/', listeners: [listener] }])
  })
})

describe('patch', () => {
  it('should add listener to routes', () => {
    const listener = vi.fn()

    const router = new Router()
    router.patch('/', listener)

    expect(router['_routes']).toEqual([{ method: 'patch', path: '/', listeners: [listener] }])
  })
})

describe('delete', () => {
  it('should add listener to routes', () => {
    const listener = vi.fn()

    const router = new Router()
    router.delete('/', listener)

    expect(router['_routes']).toEqual([{ method: 'delete', path: '/', listeners: [listener] }])
  })
})

describe('listen', () => {
  it('should add res helpers', async () => {
    const req = mockReq({ method: undefined })
    const res = mockRes()

    const router = new Router()
    await router.listen(req, res)

    expect(res.json).toEqual(expect.any(Function))
    expect(res.text).toEqual(expect.any(Function))
    expect(res.html).toEqual(expect.any(Function))
    expect(res.redirect).toEqual(expect.any(Function))
  })

  it('should return 404 error if method is not defined', async () => {
    const req = mockReq({ method: undefined })
    const res = mockRes()

    const router = new Router()
    await router.listen(req, res)

    expect(res.statusCode).toBe(404)
    expect(res.end).toHaveBeenCalled()
  })

  it('should return 404 error if url is not defined', async () => {
    const req = mockReq({ url: undefined })
    const res = mockRes()

    const router = new Router()
    await router.listen(req, res)

    expect(res.statusCode).toBe(404)
    expect(res.end).toHaveBeenCalled()
  })

  it('should add req.body helpers', async () => {
    const req = mockReq()
    const res = mockRes()

    const router = new Router()
    await router.listen(req, res)

    expect(req.body.raw).toEqual(expect.any(Function))
    expect(req.body.text).toEqual(expect.any(Function))
    expect(req.body.json).toEqual(expect.any(Function))
    expect(req.body.encoded).toEqual(expect.any(Function))
  })

  it('should set request method to lower case', async () => {
    const req = mockReq()
    const res = mockRes()

    const router = new Router()
    await router.listen(req, res)

    expect(req.method).toBe('get')
  })

  it('should set request query params', async () => {
    const req = mockReq({ url: '/test?param=value' })
    const res = mockRes()

    const router = new Router()
    await router.listen(req, res)

    expect(req.query).toEqual(new URLSearchParams({ param: 'value' }))
  })

  it('should set request query params with question mark in value', async () => {
    const req = mockReq({ url: '/test?param=value1?value2' })
    const res = mockRes()

    const router = new Router()
    await router.listen(req, res)

    expect(req.query).toEqual(new URLSearchParams({ param: 'value1?value2' }))
  })

  it('should init request params', async () => {
    const req = mockReq()
    const res = mockRes()

    const router = new Router()
    await router.listen(req, res)

    expect(req.params).toEqual({})
  })

  it('should call first matching route', async () => {
    const req = mockReq()
    const res = mockRes()

    const listener1 = vi.fn()
    const listener2 = vi.fn()
    const listener3 = vi.fn()

    const router = new Router()
    router.post('/', listener1)
    router.get('/', listener2)
    router.get('/', listener3)
    await router.listen(req, res)

    expect(listener1).not.toHaveBeenCalled()
    expect(listener2).toHaveBeenCalledWith(req, res)
    expect(listener3).not.toHaveBeenCalled()
  })

  it('should call matching get route with HEAD method', async () => {
    const req = mockReq({ method: 'HEAD' })
    const res = mockRes()

    const listener = vi.fn()

    const router = new Router()
    router.get('/', listener)
    await router.listen(req, res)

    expect(listener).toHaveBeenCalledWith(req, res)
  })

  it('should not call matching route without params', async () => {
    const req = mockReq()
    const res = mockRes()

    const listener = vi.fn()

    const router = new Router()
    router.get('/:path', listener)
    await router.listen(req, res)

    expect(listener).not.toHaveBeenCalled()
  })

  it('should call matching route with params', async () => {
    const req = mockReq({ url: '/test' })
    const res = mockRes()

    const listener = vi.fn()

    const router = new Router()
    router.get('/:path', listener)
    await router.listen(req, res)

    expect(listener).toHaveBeenCalledWith(req, res)
  })

  it('should set request params', async () => {
    const req = mockReq({ url: '/test' })
    const res = mockRes()

    const router = new Router()
    router.get('/:path', vi.fn())
    await router.listen(req, res)

    expect(req.params).toEqual({ path: 'test' })
  })

  it('should call all middlewares before route', async () => {
    const req = mockReq()
    const res = mockRes()

    const listener1 = vi.fn()
    const listener2 = vi.fn()

    const router = new Router()
    router.use(listener1)
    router.get('/', listener2)
    await router.listen(req, res)

    expect(listener1).toHaveBeenCalledWith(req, res)
    expect(listener2).toHaveBeenCalledWith(req, res)
  })

  it('should not call middlewares after route', async () => {
    const req = mockReq()
    const res = mockRes()

    const listener1 = vi.fn()
    const listener2 = vi.fn()

    const router = new Router()
    router.get('/', listener1)
    router.use(listener2)
    await router.listen(req, res)

    expect(listener1).toHaveBeenCalledWith(req, res)
    expect(listener2).not.toHaveBeenCalled()
  })

  it('should call catch all route', async () => {
    const req = mockReq()
    const res = mockRes()

    const listener = vi.fn()

    const router = new Router()
    router.get('*', listener)
    await router.listen(req, res)

    expect(listener).toHaveBeenCalledWith(req, res)
  })

  it('should call catch all get route with HEAD method', async () => {
    const req = mockReq({ method: 'HEAD' })
    const res = mockRes()

    const listener = vi.fn()

    const router = new Router()
    router.get('*', listener)
    await router.listen(req, res)

    expect(listener).toHaveBeenCalledWith(req, res)
  })

  it('should not call catch all route before matching route', async () => {
    const req = mockReq()
    const res = mockRes()

    const listener1 = vi.fn()
    const listener2 = vi.fn()

    const router = new Router()
    router.get('*', listener1)
    router.get('/', listener2)
    await router.listen(req, res)

    expect(listener1).not.toHaveBeenCalled()
    expect(listener2).toHaveBeenCalledWith(req, res)
  })

  it('should return 404 error if route does not exist', async () => {
    const req = mockReq()
    const res = mockRes()

    const router = new Router()
    await router.listen(req, res)

    expect(res.statusCode).toBe(404)
    expect(res.end).toHaveBeenCalled()
  })

  it('should return 404 error if url is a double slash', async () => {
    const req = mockReq({ url: '//' })
    const res = mockRes()

    const router = new Router()
    await router.listen(req, res)

    expect(res.statusCode).toBe(404)
    expect(res.end).toHaveBeenCalled()
  })

  it('should throw an error if listener fails', async () => {
    const req = mockReq()
    const res = mockRes()

    const listener = vi.fn().mockRejectedValue(new Error('Listener error'))

    const router = new Router()
    router.get('/', listener)

    await expect(router.listen(req, res)).rejects.toThrow('Listener error')
  })
})

describe('matchRoute', () => {
  it('should return undefined if routes have different lengths', () => {
    const router = new Router()
    expect(router['matchRoute']('', '/')).toBeUndefined()
  })

  it('should return undefined if routes do not match', () => {
    const router = new Router()
    expect(router['matchRoute']('/1', '/2')).toBeUndefined()
  })

  it('should return undefined if routes match without params', () => {
    const router = new Router()
    expect(router['matchRoute']('/:id', '/')).toBeUndefined()
  })

  it('should return empty params if route match without params', () => {
    const router = new Router()
    expect(router['matchRoute']('/1', '/1')).toEqual({})
  })

  it('should return params', () => {
    const router = new Router()
    expect(router['matchRoute']('/:id', '/1')).toEqual({ id: '1' })
  })

  it('should return decoded params', () => {
    const router = new Router()
    expect(router['matchRoute']('/:id', '/1%20%2F%202')).toEqual({ id: '1 / 2' })
  })

  it('should return undefined if params are not correctly encoded', () => {
    const router = new Router()
    expect(router['matchRoute']('/:id', '/%')).toBeUndefined()
  })
})

describe('matchMethod', () => {
  it('should return true if methods match', () => {
    const router = new Router()
    expect(router['matchMethod']('post', 'post')).toBe(true)
  })

  it('should return true if request method is head and route method is get', () => {
    const router = new Router()
    expect(router['matchMethod']('get', 'head')).toBe(true)
  })

  it('should return false if request method is head and route method is not get', () => {
    const router = new Router()
    expect(router['matchMethod']('post', 'head')).toBe(false)
  })

  it('should return false if methods do not match', () => {
    const router = new Router()
    expect(router['matchMethod']('get', 'post')).toBe(false)
  })
})
