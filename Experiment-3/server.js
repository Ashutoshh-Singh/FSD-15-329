'use strict';

const http = require('http');

const DEFAULT_HEADERS = {
  'X-Powered-By': 'Node.js-HTTP',
  'X-Experiment': 'Experiment-3',
  'Cache-Control': 'no-store',
};

/**
 * Sends an HTTP response with explicit status code, headers, and optional body.
 * @param {http.IncomingMessage} req
 * @param {http.ServerResponse} res
 * @param {number} statusCode
 * @param {string} contentType
 * @param {string} body
 */
function sendResponse(req, res, statusCode, contentType, body) {
  const payload = body;
  const headers = {
    ...DEFAULT_HEADERS,
    'Content-Type': contentType,
    'Content-Length': Buffer.byteLength(payload, 'utf8'),
  };

  res.writeHead(statusCode, headers);
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  res.end(payload);
}

/**
 * Creates a basic HTTP server using `http.createServer()`.
 * @returns {http.Server}
 */
function createHttpServer() {
  return http.createServer((req, res) => {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const method = (req.method || 'GET').toUpperCase();

    if (method !== 'GET' && method !== 'HEAD') {
      sendResponse(
        req,
        res,
        405,
        'text/plain; charset=utf-8',
        `Method ${method} Not Allowed`
      );
      return;
    }

    if (reqUrl.pathname === '/') {
      sendResponse(req, res, 200, 'text/plain; charset=utf-8', 'Hello World');
      return;
    }

    if (reqUrl.pathname === '/inspect') {
      const responseHeaders = {
        ...DEFAULT_HEADERS,
        'Content-Type': 'application/json; charset=utf-8',
      };
      const jsonBody = JSON.stringify(
        {
          message: 'Hello World',
          statusCode: 200,
          method,
          path: reqUrl.pathname,
          requestHeaders: req.headers,
          responseHeaders,
        },
        null,
        2
      );
      sendResponse(req, res, 200, 'application/json; charset=utf-8', jsonBody);
      return;
    }

    sendResponse(req, res, 404, 'text/plain; charset=utf-8', 'Not Found');
  });
}

/**
 * Starts the HTTP server on the given port and host.
 * @param {number} [port=Number(process.env.PORT) || 3000]
 * @param {string} [host=process.env.HOST || '127.0.0.1']
 * @returns {http.Server}
 */
function startServer(port = Number(process.env.PORT) || 3000, host = process.env.HOST || '127.0.0.1') {
  const server = createHttpServer();
  server.listen(port, host, () => {
    const address = server.address();
    const activePort = typeof address === 'object' && address ? address.port : port;
    console.log(`HTTP server listening at http://${host}:${activePort}/`);
    console.log('Routes: GET / ("Hello World") | GET /inspect (status + headers JSON)');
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
  DEFAULT_HEADERS,
  createHttpServer,
  startServer,
};
