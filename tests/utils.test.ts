import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { PassThrough } from 'node:stream'
import {
  getBody,
  getJsonBody,
  getStringBody,
  getUrlEncodedBody,
  PayloadTooLargeError,
  redirect,
  sendHtml,
  sendJson,
  sendText,
  serveStatic,
} from '../src/utils.js'
import { mockReq, mockRes } from './mocks.js'

vi.mock(import('node:fs/promises'))

describe('getBody', () => {
  it('should return body as buffer', async () => {
    const stream = new PassThrough()
    stream.write('toto')
    stream.end()

    const result = await getBody.call(stream, 100)
    expect(result).toEqual(Buffer.from('toto'))
  })

  it('should return body if size is equal to max body size', async () => {
    const stream = new PassThrough()
    stream.write('toto')
    stream.end()

    const result = await getBody.call(stream, 4)
    expect(result).toEqual(Buffer.from('toto'))
  })

  it('should throw an error if size is greater than max body size', async () => {
    const stream = new PassThrough()
    stream.write('toto')
    stream.end()

    const result = getBody.call(stream, 3)
    await expect(result).rejects.toThrow(PayloadTooLargeError)
  })

  it('should throw an error if body is already read', async () => {
    const stream = new PassThrough()
    stream.write('toto')
    stream.end()
    await getBody.call(stream, 100)

    const result = getBody.call(stream, 100)
    await expect(result).rejects.toThrow('Body already read')
  })

  it('should throw an error if stream is already closed', async () => {
    const stream = new PassThrough()
    stream.destroy()

    const result = getBody.call(stream, 100)
    await expect(result).rejects.toThrow('Connection closed')
  })

  it('should throw an error if stream is closed before the end', async () => {
    const stream = new PassThrough()
    stream.write('toto')

    const result = getBody.call(stream, 100)
    stream.destroy()
    await expect(result).rejects.toThrow('Connection closed')
  })

  it('should throw an error if stream fails', async () => {
    const stream = new PassThrough()
    stream.write('toto')

    const result = getBody.call(stream, 100)
    stream.destroy(new Error('Stream error'))
    await expect(result).rejects.toThrow('Stream error')
  })
})

describe('getStringBody', () => {
  it('should return body as string', async () => {
    const stream = new PassThrough()
    stream.write('toto')
    stream.end()

    const result = await getStringBody.call(stream, 100)
    expect(result).toBe('toto')
  })
})

describe('getJsonBody', () => {
  it('should return JSON body', async () => {
    const stream = new PassThrough()
    stream.write('{')
    stream.write('"toto":')
    stream.write('"titi')
    stream.write('"')
    stream.write('}')
    stream.end()

    const result = await getJsonBody.call(stream, 100)
    expect(result).toEqual({ toto: 'titi' })
  })
})

describe('getUrlEncodedBody', () => {
  it('should return URL encoded body', async () => {
    const stream = new PassThrough()
    stream.write('to')
    stream.write('to=')
    stream.write('ti')
    stream.write('t')
    stream.write('i')
    stream.end()

    const result = await getUrlEncodedBody.call(stream, 100)
    expect(result).toEqual({ toto: 'titi' })
  })
})

describe('sendJson', () => {
  it('should set content-type header', () => {
    const res = mockRes()
    sendJson.call(res, { prop: 'value' })
    expect(res.setHeader).toHaveBeenCalledWith('content-type', 'application/json')
  })

  it('should not override content-type header', () => {
    const res = mockRes({ hasHeader: vi.fn().mockReturnValue(true) })
    sendJson.call(res, { prop: 'value' })
    expect(res.setHeader).not.toHaveBeenCalled()
  })

  it('should send stringified object', () => {
    const res = mockRes()
    sendJson.call(res, { prop: 'value' })
    expect(res.end).toHaveBeenCalledWith('{"prop":"value"}')
  })
})

describe('sendText', () => {
  it('should set content-type header', () => {
    const res = mockRes()
    sendText.call(res, 'value')
    expect(res.setHeader).toHaveBeenCalledWith('content-type', 'text/plain; charset=utf-8')
  })

  it('should not override content-type header', () => {
    const res = mockRes({ hasHeader: vi.fn().mockReturnValue(true) })
    sendText.call(res, 'value')
    expect(res.setHeader).not.toHaveBeenCalled()
  })

  it('should send text', () => {
    const res = mockRes()
    sendText.call(res, 'value')
    expect(res.end).toHaveBeenCalledWith('value')
  })
})

describe('sendHtml', () => {
  it('should set content-type header', () => {
    const res = mockRes()
    sendHtml.call(res, 'value')
    expect(res.setHeader).toHaveBeenCalledWith('content-type', 'text/html; charset=utf-8')
  })

  it('should not override content-type header', () => {
    const res = mockRes({ hasHeader: vi.fn().mockReturnValue(true) })
    sendHtml.call(res, 'value')
    expect(res.setHeader).not.toHaveBeenCalled()
  })

  it('should send html', () => {
    const res = mockRes()
    sendHtml.call(res, 'value')
    expect(res.end).toHaveBeenCalledWith('value')
  })
})

describe('redirect', () => {
  it('should set location header', () => {
    const res = mockRes()
    redirect.call(res, 'http://test.com')
    expect(res.setHeader).toHaveBeenCalledWith('location', 'http://test.com')
  })

  it('should use default status code', () => {
    const res = mockRes()
    redirect.call(res, 'http://test.com')
    expect(res.statusCode).toBe(302)
  })

  it('should set status code', () => {
    const res = mockRes()
    redirect.call(res, 'http://test.com', 301)
    expect(res.statusCode).toBe(301)
  })

  it('should end response', () => {
    const res = mockRes()
    redirect.call(res, 'http://test.com')
    expect(res.end).toHaveBeenCalled()
  })
})

describe('serveStatic', () => {
  beforeEach(() => {
    vi.mocked(readFile).mockResolvedValue('content')
  })

  it('should serve default index.html with default root', async () => {
    const req = mockReq()
    const res = mockRes()
    await serveStatic()(req, res)
    expect(readFile).toHaveBeenCalledWith(resolve('public', 'index.html'))
    expect(res.setHeader).toHaveBeenCalledWith('content-type', 'text/html')
    expect(res.end).toHaveBeenCalledWith('content')
  })

  it('should use custom root', async () => {
    const req = mockReq()
    const res = mockRes()
    await serveStatic('my_public_folder')(req, res)
    expect(readFile).toHaveBeenCalledWith(resolve('my_public_folder', 'index.html'))
    expect(res.setHeader).toHaveBeenCalledWith('content-type', 'text/html')
    expect(res.end).toHaveBeenCalledWith('content')
  })

  it('should serve requested file', async () => {
    const req = mockReq({ url: '/index.js' })
    const res = mockRes()
    await serveStatic()(req, res)
    expect(readFile).toHaveBeenCalledWith(resolve('public', 'index.js'))
    expect(res.setHeader).toHaveBeenCalledWith('content-type', 'text/javascript')
    expect(res.end).toHaveBeenCalledWith('content')
  })

  it('should serve default index.html if url is not defined', async () => {
    const req = mockReq({ url: undefined })
    const res = mockRes()
    await serveStatic()(req, res)
    expect(readFile).toHaveBeenCalledWith(resolve('public', 'index.html'))
    expect(res.setHeader).toHaveBeenCalledWith('content-type', 'text/html')
    expect(res.end).toHaveBeenCalledWith('content')
  })

  it('should serve requested file with query params', async () => {
    const req = mockReq({ url: '/index.js?param=value' })
    const res = mockRes()
    await serveStatic()(req, res)
    expect(readFile).toHaveBeenCalledWith(resolve('public', 'index.js'))
    expect(res.setHeader).toHaveBeenCalledWith('content-type', 'text/javascript')
    expect(res.end).toHaveBeenCalledWith('content')
  })

  it('should serve requested file with encoded url', async () => {
    const req = mockReq({ url: '/my%20index.js' })
    const res = mockRes()
    await serveStatic()(req, res)
    expect(readFile).toHaveBeenCalledWith(resolve('public', 'my index.js'))
    expect(res.setHeader).toHaveBeenCalledWith('content-type', 'text/javascript')
    expect(res.end).toHaveBeenCalledWith('content')
  })

  it('should serve requested file with default content-type', async () => {
    const req = mockReq({ url: '/index.unknown' })
    const res = mockRes()
    await serveStatic()(req, res)
    expect(readFile).toHaveBeenCalledWith(resolve('public', 'index.unknown'))
    expect(res.setHeader).toHaveBeenCalledWith('content-type', 'application/octet-stream')
    expect(res.end).toHaveBeenCalledWith('content')
  })

  it('should return a 404 error if file is outside root', async () => {
    const req = mockReq({ url: '/../index.js' })
    const res = mockRes()
    await serveStatic()(req, res)
    expect(readFile).not.toHaveBeenCalled()
    expect(res.statusCode).toBe(404)
    expect(res.end).toHaveBeenCalledWith()
  })

  it('should return a 404 error if file is outside root with encoded url', async () => {
    const req = mockReq({ url: '/%2e%2e%2findex.js' })
    const res = mockRes()
    await serveStatic()(req, res)
    expect(readFile).not.toHaveBeenCalled()
    expect(res.statusCode).toBe(404)
    expect(res.end).toHaveBeenCalledWith()
  })

  it('should return a 404 error if file path is absolute', async () => {
    const req = mockReq({ url: '//index.js' })
    const res = mockRes()
    await serveStatic()(req, res)
    expect(readFile).not.toHaveBeenCalled()
    expect(res.statusCode).toBe(404)
    expect(res.end).toHaveBeenCalledWith()
  })

  it('should return a 404 error if file is in a sibling folder with the same prefix as root', async () => {
    const req = mockReq({ url: '/../public_sibling/index.js' })
    const res = mockRes()
    await serveStatic()(req, res)
    expect(readFile).not.toHaveBeenCalled()
    expect(res.statusCode).toBe(404)
    expect(res.end).toHaveBeenCalledWith()
  })

  it('should return a 404 error if file is hidden', async () => {
    const req = mockReq({ url: '/.hidden_file' })
    const res = mockRes()
    await serveStatic()(req, res)
    expect(readFile).not.toHaveBeenCalled()
    expect(res.statusCode).toBe(404)
    expect(res.end).toHaveBeenCalledWith()
  })

  it('should return a 404 error if file is in a hidden folder', async () => {
    const req = mockReq({ url: '/not_hidden/.hidden/file' })
    const res = mockRes()
    await serveStatic()(req, res)
    expect(readFile).not.toHaveBeenCalled()
    expect(res.statusCode).toBe(404)
    expect(res.end).toHaveBeenCalledWith()
  })

  it('should return a 404 error if url is not correctly encoded', async () => {
    const req = mockReq({ url: '/%' })
    const res = mockRes()
    await serveStatic()(req, res)
    expect(readFile).not.toHaveBeenCalled()
    expect(res.statusCode).toBe(404)
    expect(res.end).toHaveBeenCalledWith()
  })

  it('should return a 404 error if file does not exist', async () => {
    vi.mocked(readFile).mockRejectedValue(new Error('Not found'))
    const req = mockReq({ url: '/index.js' })
    const res = mockRes()
    await serveStatic()(req, res)
    expect(res.statusCode).toBe(404)
    expect(res.end).toHaveBeenCalledWith()
  })
})
