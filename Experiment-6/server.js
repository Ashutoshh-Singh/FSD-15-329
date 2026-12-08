'use strict';

const express = require('express');
const fs = require('fs');
const path = require('path');

const PAGES_DIR = path.join(__dirname, 'pages');

const PAGE_ROUTES = {
  '/': 'index.html',
  '/about': 'about.html',
  '/contact': 'contact.html',
};

/**
 * Reads an HTML file via `fs.readFile` and sends it with the given status code.
 * @param {import('express').Response} res
 * @param {string} fileName
 * @param {number} [statusCode=200]
 */
function serveHtmlFile(res, fileName, statusCode = 200) {
  const filePath = path.join(PAGES_DIR, fileName);
  fs.readFile(filePath, 'utf8', (err, html) => {
    if (err) {
      res.status(500).type('text/plain; charset=utf-8').send('Failed to load HTML page');
      return;
    }
    res.status(statusCode).type('text/html; charset=utf-8').send(html);
  });
}

/**
 * Creates the Express application serving separate HTML pages for /, /about, and /contact.
 * @returns {import('express').Express}
 */
function createApp() {
  const app = express();

  for (const [routePath, fileName] of Object.entries(PAGE_ROUTES)) {
    app.get(routePath, (_req, res) => {
      serveHtmlFile(res, fileName, 200);
    });
  }

  app.use((_req, res) => {
    serveHtmlFile(res, '404.html', 404);
  });

  return app;
}

/**
 * Starts the Express server on the specified port and host.
 * @param {number} [port=Number(process.env.PORT) || 3000]
 * @param {string} [host=process.env.HOST || '127.0.0.1']
 * @returns {import('http').Server}
 */
function startServer(port = Number(process.env.PORT) || 3000, host = process.env.HOST || '127.0.0.1') {
  const app = createApp();
  const server = app.listen(port, host, () => {
    const address = server.address();
    const activePort = typeof address === 'object' && address ? address.port : port;
    console.log(`Express HTML server running at http://${host}:${activePort}/`);
    console.log('Routes: / (index.html) | /about (about.html) | /contact (contact.html)');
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
  PAGES_DIR,
  PAGE_ROUTES,
  serveHtmlFile,
  createApp,
  startServer,
};
