'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const { createApp, PAGES_DIR } = require('./server');

/**
 * Performs an HTTP GET request against the local Express test server.
 * @param {number} port
 * @param {string} reqPath
 */
function get(port, reqPath) {
  return new Promise((resolve, reject) => {
    http
      .get({ hostname: '127.0.0.1', port, path: reqPath }, (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      })
      .on('error', reject);
  });
}

test('Express server serves separate HTML files via fs for /, /about, /contact, and 404', async () => {
  const app = createApp();
  const server = await new Promise((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });

  try {
    const { port } = server.address();

    const routes = [
      { path: '/', file: 'index.html', expectedStatus: 200, text: 'Welcome to Home Page' },
      { path: '/about', file: 'about.html', expectedStatus: 200, text: 'About Us' },
      { path: '/contact', file: 'contact.html', expectedStatus: 200, text: 'Contact Page' },
      { path: '/unknown-page', file: '404.html', expectedStatus: 404, text: '404 — Page Not Found' },
    ];

    for (const route of routes) {
      const res = await get(port, route.path);
      const expectedHtml = fs.readFileSync(path.join(PAGES_DIR, route.file), 'utf8');

      assert.equal(res.statusCode, route.expectedStatus);
      assert.match(res.headers['content-type'], /^text\/html/);
      assert.equal(res.body, expectedHtml);
      assert.ok(res.body.includes(route.text));
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
