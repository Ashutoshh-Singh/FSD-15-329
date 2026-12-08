'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const { createHttpServer } = require('./server');

/**
 * Helper to perform an HTTP request against a local server instance.
 * @param {number} port
 * @param {string} path
 * @param {string} [method='GET']
 * @returns {Promise<{ statusCode: number, headers: http.IncomingHttpHeaders, body: string }>}
 */
function request(port, path, method = 'GET') {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { hostname: '127.0.0.1', port, path, method },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      }
    );
    req.on('error', reject);
    req.end();
  });
}

test('HTTP server responds with Hello World, headers, and status codes', async () => {
  const server = createHttpServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    const { port } = server.address();

    // 1. GET / -> 200 "Hello World" + custom/standard headers
    const home = await request(port, '/');
    assert.equal(home.statusCode, 200);
    assert.equal(home.body, 'Hello World');
    assert.equal(home.headers['content-type'], 'text/plain; charset=utf-8');
    assert.equal(home.headers['content-length'], String(Buffer.byteLength('Hello World')));
    assert.equal(home.headers['x-powered-by'], 'Node.js-HTTP');
    assert.equal(home.headers['x-experiment'], 'Experiment-3');
    assert.equal(home.headers['cache-control'], 'no-store');

    // 2. GET /inspect -> 200 JSON payload containing statusCode & headers
    const inspect = await request(port, '/inspect');
    assert.equal(inspect.statusCode, 200);
    assert.equal(inspect.headers['content-type'], 'application/json; charset=utf-8');
    assert.equal(inspect.headers['x-experiment'], 'Experiment-3');
    const json = JSON.parse(inspect.body);
    assert.equal(json.message, 'Hello World');
    assert.equal(json.statusCode, 200);
    assert.equal(json.responseHeaders['X-Experiment'], 'Experiment-3');

    // 3. HEAD / -> 200 with headers and empty body
    const head = await request(port, '/', 'HEAD');
    assert.equal(head.statusCode, 200);
    assert.equal(head.body, '');
    assert.equal(head.headers['content-length'], String(Buffer.byteLength('Hello World')));

    // 4. Unknown route -> 404
    const notFound = await request(port, '/missing');
    assert.equal(notFound.statusCode, 404);
    assert.equal(notFound.body, 'Not Found');

    // 5. Disallowed method -> 405
    const badMethod = await request(port, '/', 'POST');
    assert.equal(badMethod.statusCode, 405);
    assert.equal(badMethod.body, 'Method POST Not Allowed');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
