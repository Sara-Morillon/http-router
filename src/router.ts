import type { IncomingMessage, ServerResponse } from 'node:http'
import type { RouteListener } from './models.js'
import {
  getBody,
  getJsonBody,
  getStringBody,
  getUrlEncodedBody,
  redirect,
  sendHtml,
  sendJson,
  sendText,
} from './utils.js'

interface IRoute {
  method: string
  path: string
  listeners: RouteListener[]
}

interface IRouterOptions {
  maxBodySize?: `${number}${'k' | 'm' | 'g'}`
}

export class Router {
  private _routes: (IRoute | RouteListener)[] = []
  private _options: {
    maxBodySize: number
  }

  constructor(options: IRouterOptions = {}) {
    this._options = {
      maxBodySize: this.parseMaxBodySize(options),
    }
  }

  private parseMaxBodySize({ maxBodySize = '1m' }: IRouterOptions) {
    const match = /^(\d+(?:\.\d+)?)([kmg])$/.exec(maxBodySize)
    if (!match) {
      throw new Error(`Invalid maxBodySize "${maxBodySize}": expected a number followed by k, m or g`)
    }

    const [, value, unit] = match
    return Number(value) * (unit === 'k' ? 1_000 : unit === 'm' ? 1_000_000 : 1_000_000_000)
  }

  use(...listeners: RouteListener[]) {
    this._routes.push(...listeners)
    return this
  }

  get(path: string, ...listeners: RouteListener[]) {
    this._routes.push({ method: 'get', path, listeners })
    return this
  }

  post(path: string, ...listeners: RouteListener[]) {
    this._routes.push({ method: 'post', path, listeners })
    return this
  }

  put(path: string, ...listeners: RouteListener[]) {
    this._routes.push({ method: 'put', path, listeners })
    return this
  }

  patch(path: string, ...listeners: RouteListener[]) {
    this._routes.push({ method: 'patch', path, listeners })
    return this
  }

  delete(path: string, ...listeners: RouteListener[]) {
    this._routes.push({ method: 'delete', path, listeners })
    return this
  }

  async listen(req: IncomingMessage, res: ServerResponse) {
    res.json = sendJson.bind(res)
    res.text = sendText.bind(res)
    res.html = sendHtml.bind(res)
    res.redirect = redirect.bind(res)

    if (!req.method || !req.url) {
      res.statusCode = 404
      res.end()
      return
    }

    const reqMethod = req.method.toLowerCase()
    req.method = reqMethod
    req.body = {
      raw: getBody.bind(req, this._options.maxBodySize),
      text: getStringBody.bind(req, this._options.maxBodySize),
      json: getJsonBody.bind(req, this._options.maxBodySize),
      encoded: getUrlEncodedBody.bind(req, this._options.maxBodySize),
    }

    const [pathname, ...search] = req.url.split('?')
    req.query = new URLSearchParams(search.join('?'))
    req.params = {}

    for (const route of this._routes) {
      if (typeof route === 'function') {
        await route(req, res)
        if (res.writableEnded) {
          return
        }
        continue
      }

      if (!this.matchMethod(route.method, reqMethod)) {
        continue
      }

      const params = this.matchRoute(route.path, pathname)
      if (params) {
        for (const listener of route.listeners) {
          req.params = params
          await listener(req, res)
          if (res.writableEnded) {
            return
          }
        }
        return
      }
    }

    const catchAllRoute = this._routes.find(
      (route): route is IRoute =>
        typeof route !== 'function' && this.matchMethod(route.method, reqMethod) && route.path === '*',
    )
    if (catchAllRoute) {
      for (const listener of catchAllRoute.listeners) {
        await listener(req, res)
        if (res.writableEnded) {
          return
        }
      }
      return
    }

    res.statusCode = 404
    res.end()
  }

  private matchRoute(routePath: string, reqPath: string) {
    const routeParts = routePath.split('/')
    const reqParts = reqPath.split('/')

    if (routeParts.length !== reqParts.length) {
      return
    }

    const params: Record<string, string> = {}

    for (let i = 0; i < routeParts.length; i++) {
      if (routeParts[i].startsWith(':')) {
        const param = this.decodeParam(reqParts[i])
        if (!param) {
          return
        }

        params[routeParts[i].slice(1)] = param
        continue
      }

      if (routeParts[i] !== reqParts[i]) {
        return
      }
    }

    return params
  }

  private matchMethod(routeMethod: string, reqMethod: string) {
    if (reqMethod === routeMethod) {
      return true
    }

    if (reqMethod === 'head' && routeMethod === 'get') {
      return true
    }

    return false
  }

  private decodeParam(value: string) {
    try {
      return decodeURIComponent(value)
    } catch {
      return undefined
    }
  }
}
