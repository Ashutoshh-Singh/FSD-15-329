'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const { createApiServer } = require('./server');

/**
 * Helper to make JSON HTTP requests against the test server.
 * @param {number} port
 * @param {string} method
 * @param {string} path
 * @param {any} [body]
 */
function request(port, method, path, body = undefined) {
  return new Promise((resolve, reject) => {
    const rawBody =
      body === undefined ? null : typeof body === 'string' ? body : JSON.stringify(body);
    const headers = {};
    if (rawBody !== null) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = String(Buffer.byteLength(rawBody, 'utf8'));
    }

    const req = http.request(
      { hostname: '127.0.0.1', port, method, path, headers },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            json: JSON.parse(text),
          });
        });
      }
    );

    req.on('error', reject);
    if (rawBody !== null) {
      req.write(rawBody);
    }
    req.end();
  });
}

test('GET, POST, PUT, and DELETE routes handle items and error cases properly', async () => {
  const server = createApiServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    const { port } = server.address();

    // GET /
    const root = await request(port, 'GET', '/');
    assert.equal(root.statusCode, 200);
    assert.ok(Array.isArray(root.json.endpoints));

    // GET /items
    const listBefore = await request(port, 'GET', '/items');
    assert.equal(listBefore.statusCode, 200);
    assert.equal(listBefore.json.count, 2);

    // GET /items/:id
    const single = await request(port, 'GET', '/items/1');
    assert.equal(single.statusCode, 200);
    assert.equal(single.json.id, '1');

    // POST /items
    const created = await request(port, 'POST', '/items', {
      title: 'Test POST route',
      description: 'Verify creation',
      completed: false,
    });
    assert.equal(created.statusCode, 201);
    assert.equal(created.headers.location, '/items/3');
    assert.equal(created.json.id, '3');
    assert.equal(created.json.title, 'Test POST route');

    // PUT /items/:id
    const updated = await request(port, 'PUT', '/items/3', {
      title: 'Updated via PUT',
      description: 'Replaced resource',
      completed: true,
    });
    assert.equal(updated.statusCode, 200);
    assert.equal(updated.json.title, 'Updated via PUT');
    assert.equal(updated.json.completed, true);

    const verifyPut = await request(port, 'GET', '/items/3');
    assert.equal(verifyPut.statusCode, 200);
    assert.equal(verifyPut.json.title, 'Updated via PUT');

    // DELETE /items/:id
    const removed = await request(port, 'DELETE', '/items/3');
    assert.equal(removed.statusCode, 200);
    assert.equal(removed.json.deleted, true);
    assert.equal(removed.json.item.id, '3');

    const afterDelete = await request(port, 'GET', '/items/3');
    assert.equal(afterDelete.statusCode, 404);

    // Validation & HTTP status checks (400, 404, 405)
    const malformedJson = await request(port, 'POST', '/items', '{bad-json');
    assert.equal(malformedJson.statusCode, 400);

    const missingTitle = await request(port, 'PUT', '/items/1', { title: '   ' });
    assert.equal(missingTitle.statusCode, 400);

    const missingRoute = await request(port, 'GET', '/unknown');
    assert.equal(missingRoute.statusCode, 404);

    const methodNotAllowed = await request(port, 'DELETE', '/items');
    assert.equal(methodNotAllowed.statusCode, 405);
    assert.equal(methodNotAllowed.headers.allow, 'GET, POST');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
