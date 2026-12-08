'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { MongoMemoryServer } = require('mongodb-memory-server');

const { connectStudentDb, BINARY_CACHE_DIR } = require('./db');
const { createApp } = require('./server');

/**
 * Helper to execute JSON HTTP requests against the local Express test server.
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

test('Students REST API supports POST, GET, PUT, DELETE, and validation', async () => {
  const mongod = await MongoMemoryServer.create({
    binary: { downloadDir: BINARY_CACHE_DIR },
  });

  const { client, students } = await connectStudentDb(mongod.getUri());
  const app = createApp(students);
  const server = await new Promise((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });

  try {
    const { port } = server.address();

    // GET /
    const root = await request(port, 'GET', '/');
    assert.equal(root.statusCode, 200);
    assert.ok(root.json.endpoints.includes('POST /students'));

    // GET /students (initially empty)
    const emptyList = await request(port, 'GET', '/students');
    assert.equal(emptyList.statusCode, 200);
    assert.equal(emptyList.json.count, 0);
    assert.deepEqual(emptyList.json.students, []);

    // POST /students
    const created = await request(port, 'POST', '/students', {
      name: 'Aarav Sharma',
      age: 20,
      course: 'B.Tech CSE',
      rollNo: 'S101',
    });
    assert.equal(created.statusCode, 201);
    const studentId = created.json._id;
    assert.ok(studentId);
    assert.equal(created.headers.location, `/students/${studentId}`);
    assert.equal(created.json.name, 'Aarav Sharma');
    assert.equal(created.json.age, 20);

    // GET /students after insert
    const listAfterCreate = await request(port, 'GET', '/students');
    assert.equal(listAfterCreate.statusCode, 200);
    assert.equal(listAfterCreate.json.count, 1);
    assert.equal(listAfterCreate.json.students[0]._id, studentId);

    // PUT /students/:id
    const updated = await request(port, 'PUT', `/students/${studentId}`, {
      age: 21,
      course: 'B.Tech AI',
    });
    assert.equal(updated.statusCode, 200);
    assert.equal(updated.json.age, 21);
    assert.equal(updated.json.course, 'B.Tech AI');
    assert.equal(updated.json.name, 'Aarav Sharma');

    // GET /students/:id
    const fetched = await request(port, 'GET', `/students/${studentId}`);
    assert.equal(fetched.statusCode, 200);
    assert.equal(fetched.json.age, 21);

    // DELETE /students/:id
    const deleted = await request(port, 'DELETE', `/students/${studentId}`);
    assert.equal(deleted.statusCode, 200);
    assert.equal(deleted.json.deleted, true);
    assert.equal(deleted.json.student._id, studentId);

    // Confirm deleted -> 404
    const afterDelete = await request(port, 'GET', `/students/${studentId}`);
    assert.equal(afterDelete.statusCode, 404);

    // Validation & error cases
    assert.equal((await request(port, 'POST', '/students', '{bad-json')).statusCode, 400);
    assert.equal((await request(port, 'POST', '/students', { name: 'NoAge' })).statusCode, 400);
    assert.equal((await request(port, 'PUT', '/students/bad-id', { age: 22 })).statusCode, 400);
    assert.equal((await request(port, 'DELETE', '/students/bad-id')).statusCode, 400);
    assert.equal((await request(port, 'PUT', `/students/${studentId}`, { age: 22 })).statusCode, 404);
    assert.equal((await request(port, 'GET', '/unknown')).statusCode, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await client.close();
    await mongod.stop();
  }
});
