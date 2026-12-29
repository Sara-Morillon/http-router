# @saramorillon/http-router

A small router for the native Node.js HTTP server, written in TypeScript and distributed as an ES module.

## Installation

```sh
pnpm add @saramorillon/http-router
```

## Quick start

```ts
import { createServer } from 'node:http'
import { PayloadTooLargeError, Router } from '@saramorillon/http-router'

const router = new Router()

router.get('/users/:id', (req, res) => {
  res.json({ id: req.params.id })
})

const server = createServer(async (req, res) => {
  try {
    await router.listen(req, res)
  } catch (error) {
    console.error(error)
    if (!res.headersSent) {
      res.statusCode = error instanceof PayloadTooLargeError ? 413 : 500
    }
    res.end()
  }
})

server.listen(3000)
```

> [!WARNING]
> Always wrap `router.listen` in a `try/catch`. The router does not handle the errors thrown by your listeners: it rejects the promise returned by `listen`. If nothing catches that rejection, Node.js stops the process by default, so a single request with an invalid JSON body can take the server down.

## Routing

`get`, `post`, `put`, `patch` and `delete` take a path and one or more listeners. `use` takes listeners only, and runs them for every method and path. All of them can be chained.

```ts
router
  .use(logRequest)
  .get('/users', listUsers)
  .post('/users', requireAdmin, createUser)
  .get('*', notFoundPage)
```

- Routes and middlewares run in the order they are declared. A middleware does not run for a matching route declared before it.
- The router stops at the first matching route.
- `:name` matches exactly one non-empty path segment.
- `*` is a catch-all, not a pattern: `/files/*` does not work. It is tried after everything else, wherever it is declared.
- If nothing matches, the router responds with an empty 404.
- `HEAD` requests use the `get` routes. Node.js does not send the body, so your listeners do not need to handle them separately.
- `OPTIONS` has no dedicated method. Handle it in a middleware if you need it.

### Listeners

A listener receives the native `req` and `res`, and may be asynchronous. Once a listener has ended the response, the following ones do not run. This is how a middleware blocks a request:

```ts
router.use((req, res) => {
  if (!isAuthenticated(req)) {
    res.statusCode = 401
    res.end()
  }
})
```

There is no `next()` function, so two rules apply:

- **Wait for the response to be complete before returning.** Otherwise the router moves on and may respond in your place. To send a stream, use `pipeline` rather than `pipe`:

  ```ts
  import { createReadStream } from 'node:fs'
  import { pipeline } from 'node:stream/promises'

  router.get('/video', async (req, res) => {
    await pipeline(createReadStream('video.mp4'), res)
  })
  ```

- **One of the listeners of a matching route must respond.** If none does, the request is left without a response.

## Request

| Property | Description |
| --- | --- |
| `req.method` | HTTP method, in **lower case** |
| `req.params` | Route parameters |
| `req.query` | Query string, as a `URLSearchParams` |
| `req.body.raw()` | Body as a `Buffer` |
| `req.body.text()` | Body as a string |
| `req.body.json()` | Body parsed as JSON, typed `unknown` |
| `req.body.encoded()` | URL-encoded body as an object, typed `unknown`. If a key is repeated, the last value wins |

Route parameters are URL-decoded: `/users/a%20b` gives `a b`. If the encoding is invalid (`/users/%`), the route does not match. Only parameters are decoded: the fixed parts of a path are compared with the URL as it was sent.

Parameters are user input. They can be `..` or contain slashes: `/files/..%2Fsecret` gives `../secret`. Validate them before using them, especially to build a file path.

### Reading the body

The body can only be read once. The `req.body` methods reject when:

- the body is larger than `maxBodySize`, with a `PayloadTooLargeError`;
- the body has already been read, or the connection was closed;
- the body is not valid JSON, for `json()`.

After a `PayloadTooLargeError`, do not read the body again: the result could be truncated.

## Response

| Method | Description |
| --- | --- |
| `res.json(value)` | Sends `value` as JSON |
| `res.text(text)` | Sends plain text |
| `res.html(html)` | Sends HTML. The content is not escaped |
| `res.redirect(location, status?)` | Redirects, with status 302 by default |

`json`, `text` and `html` set the `content-type` header, unless you have already set it. `text` and `html` declare the UTF-8 charset.

For a permanent redirect, pass 301: `res.redirect('/new-page', 301)`. Browsers can cache it, so use it only if the redirect will not change.

## Options

| Option | Default | Description |
| --- | --- | --- |
| `maxBodySize` | `'1m'` | Maximum body size: a number followed by `k`, `m` or `g` (powers of 1000) |

```ts
const router = new Router({ maxBodySize: '10m' })
```

The constructor throws if the value is invalid.

## Static files

`serveStatic(root)` serves the files of a folder, `public` by default. Declare it on the catch-all route:

```ts
import { Router, serveStatic } from '@saramorillon/http-router'

const router = new Router()
router.get('/api/users', listUsers)
router.get('*', serveStatic('public'))
```

Do not pass it to `use`: it responds with a 404 when a file does not exist, so the routes declared after it would never run.

- `/` serves `index.html`. Subfolders have no index file.
- Files and folders whose name starts with a dot are never served, including `.well-known`.
- Symbolic links are followed, even when they point outside the folder.
- Each file is loaded in memory and sent without cache headers. For large files or heavy traffic, use a reverse proxy or a CDN.

## License

MIT
