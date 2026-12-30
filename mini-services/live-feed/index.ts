import { createServer } from 'http'
import { Server } from 'socket.io'

/**
 * Socket.io сервіс live-подій Сало.fun (порт 3003, шлях '/' для Caddy).
 * Внутрішній HTTP-релей для Next.js API — на 127.0.0.1:3004.
 */

const socketHttpServer = createServer()

const io = new Server(socketHttpServer, {
  // DO NOT change the path, it is used by Caddy to forward the request to the correct port
  path: '/',
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
  pingTimeout: 60000,
  pingInterval: 25000,
})

function broadcastOnline() {
  io.emit('online', { count: io.engine.clientsCount })
}

io.on('connection', (socket) => {
  socket.emit('online', { count: io.engine.clientsCount })
  socket.on('disconnect', () => {
    broadcastOnline()
  })
})

setInterval(broadcastOnline, 5000)

const PORT = 3003
socketHttpServer.listen(PORT, () => {
  console.log(`[live-feed] Socket.io сервер запущено на порту ${PORT}`)
})

// ---- Внутрішній HTTP-релей (лише для серверних викликів Next.js) ----
const INTERNAL_PORT = 3004
const internalServer = createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')

  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    res.end()
    return
  }

  if (req.method === 'POST' && req.url?.startsWith('/internal/emit')) {
    let body = ''
    req.on('data', (chunk) => {
      body += chunk
    })
    req.on('end', () => {
      try {
        const { event, payload } = JSON.parse(body) as {
          event: string
          payload: unknown
        }
        if (!event) {
          res.writeHead(400, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ error: 'event required' }))
          return
        }
        io.emit(event, payload)
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ ok: true, clients: io.engine.clientsCount }))
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'bad json' }))
      }
    })
    return
  }

  if (req.method === 'GET' && req.url?.startsWith('/health')) {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ ok: true, clients: io.engine.clientsCount }))
    return
  }

  res.writeHead(404)
  res.end()
})

internalServer.listen(INTERNAL_PORT, '127.0.0.1', () => {
  console.log(`[live-feed] Внутрішній релей на порту ${INTERNAL_PORT}`)
})

process.on('SIGTERM', () => {
  socketHttpServer.close(() => process.exit(0))
  internalServer.close()
})
