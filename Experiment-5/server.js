'use strict';

const http = require('http');

const MAX_BODY_BYTES = 1024 * 1024; // 1 MB limit

/**
 * Custom HTTP error with an associated status code.
 */
class HttpError extends Error {
  /**
   * @param {number} statusCode
   * @param {string} message
   */
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

/**
 * Sends a JSON HTTP response with status code and optional extra headers.
 * @param {http.ServerResponse} res
 * @param {number} statusCode
 * @param {any} data
 * @param {Record<string, string>} [extraHeaders]
 */
function sendJson(res, statusCode, data, extraHeaders = {}) {
  const payload = JSON.stringify(data, null, 2);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload, 'utf8'),
    'X-Experiment': 'Experiment-5',
    ...extraHeaders,
  });
  res.end(payload);
}

/**
 * Reads and parses a JSON request body safely within `MAX_BODY_BYTES`.
 * @param {http.IncomingMessage} req
 * @returns {Promise<Record<string, any>>}
 */
function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;

    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        req.destroy();
        reject(new HttpError(413, 'Request body too large'));
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(new HttpError(400, 'Request body must be a JSON object'));
          return;
        }
        resolve(parsed);
      } catch {
        reject(new HttpError(400, 'Invalid JSON body'));
      }
    });

    req.on('error', (err) => reject(err));
  });
}

/**
 * Validates item payload fields for POST and PUT requests.
 * @param {Record<string, any>} body
 */
function parseItemPayload(body) {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!title) {
    throw new HttpError(400, 'Field "title" must be a non-empty string');
  }
  return {
    title,
    description: typeof body.description === 'string' ? body.description.trim() : '',
    completed: Boolean(body.completed),
  };
}

/**
 * Creates a table of GET, POST, PUT, and DELETE routes backed by an isolated store.
 */
function createRoutes() {
  let nextId = 3;
  const items = [
    { id: '1', title: 'Setup HTTP Server', description: 'Use core http module', completed: true },
    { id: '2', title: 'Add REST Routes', description: 'Support GET, POST, PUT, DELETE', completed: false },
  ];

  const findItemIndex = (id) => items.findIndex((item) => item.id === id);

  return [
    {
      pattern: /^\/$/,
      paramNames: [],
      handlers: {
        GET: (_req, res) => {
          sendJson(res, 200, {
            service: 'Experiment 5 Node.js REST API',
            endpoints: [
              'GET /items',
              'GET /items/:id',
              'POST /items',
              'PUT /items/:id',
              'DELETE /items/:id',
            ],
          });
        },
      },
    },
    {
      pattern: /^\/items$/,
      paramNames: [],
      handlers: {
        GET: (_req, res) => {
          sendJson(res, 200, { count: items.length, items });
        },
        POST: async (req, res) => {
          const body = await readJsonBody(req);
          const data = parseItemPayload(body);
          const created = { id: String(nextId), ...data };
          nextId += 1;
          items.push(created);
          sendJson(res, 201, created, { Location: `/items/${created.id}` });
        },
      },
    },
    {
      pattern: /^\/items\/([^/]+)$/,
      paramNames: ['id'],
      handlers: {
        GET: (_req, res, params) => {
          const idx = findItemIndex(params.id);
          if (idx === -1) throw new HttpError(404, `Item "${params.id}" not found`);
          sendJson(res, 200, items[idx]);
        },
        PUT: async (req, res, params) => {
          const idx = findItemIndex(params.id);
          if (idx === -1) throw new HttpError(404, `Item "${params.id}" not found`);
          const body = await readJsonBody(req);
          const data = parseItemPayload(body);
          items[idx] = { id: params.id, ...data };
          sendJson(res, 200, items[idx]);
        },
        DELETE: (_req, res, params) => {
          const idx = findItemIndex(params.id);
          if (idx === -1) throw new HttpError(404, `Item "${params.id}" not found`);
          const [removed] = items.splice(idx, 1);
          sendJson(res, 200, { deleted: true, item: removed });
        },
      },
    },
  ];
}

/**
 * Matches a URL pathname against the route table and dispatches the HTTP method handler.
 * @returns {http.Server}
 */
function createApiServer() {
  const routes = createRoutes();

  return http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const pathname = reqUrl.pathname;
      const method = (req.method || 'GET').toUpperCase();

      for (const route of routes) {
        const match = pathname.match(route.pattern);
        if (!match) continue;

        const handler = route.handlers[method];
        if (!handler) {
          const allowed = Object.keys(route.handlers).join(', ');
          sendJson(
            res,
            405,
            { error: `Method ${method} not allowed for ${pathname}` },
            { Allow: allowed }
          );
          return;
        }

        const params = {};
        route.paramNames.forEach((name, index) => {
          params[name] = decodeURIComponent(match[index + 1]);
        });

        await handler(req, res, params);
        return;
      }

      sendJson(res, 404, { error: `Route ${method} ${pathname} not found` });
    } catch (err) {
      if (err instanceof HttpError) {
        sendJson(res, err.statusCode, { error: err.message });
        return;
      }
      sendJson(res, 500, { error: 'Internal Server Error' });
    }
  });
}

/**
 * Starts the HTTP API server on the given port and host.
 * @param {number} [port=Number(process.env.PORT) || 5000]
 * @param {string} [host=process.env.HOST || '127.0.0.1']
 * @returns {http.Server}
 */
function startServer(port = Number(process.env.PORT) || 5000, host = process.env.HOST || '127.0.0.1') {
  const server = createApiServer();
  server.listen(port, host, () => {
    const address = server.address();
    const activePort = typeof address === 'object' && address ? address.port : port;
    console.log(`REST API server running at http://${host}:${activePort}/`);
    console.log('Routes: GET /items | GET /items/:id | POST /items | PUT /items/:id | DELETE /items/:id');
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);

  return server;
}

if (require.main === module) {
  startServer();
}

module.exports = {
  HttpError,
  createApiServer,
  startServer,
};
