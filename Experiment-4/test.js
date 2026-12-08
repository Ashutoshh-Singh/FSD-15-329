'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const { createApp } = require('./server');

/**
 * Sends an HTTP request to the local test server.
 * @param {number} port
 * @param {string} path
 * @param {{ method?: string, headers?: Record<string, string>, body?: string }} [options]
 */
function httpRequest(port, path, options = {}) {
  const { method = 'GET', headers = {}, body = null } = options;
  return new Promise((resolve, reject) => {
    const req = http.request(
      { hostname: '127.0.0.1', port, path, method, headers },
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
    if (body !== null) {
      req.write(body);
    }
    req.end();
  });
}

/**
 * Executes a GraphQL operation via POST /graphql.
 * @param {number} port
 * @param {string} query
 * @param {Record<string, any>} [variables]
 */
async function graphqlRequest(port, query, variables = {}) {
  const payload = JSON.stringify({ query, variables });
  const res = await httpRequest(port, '/graphql', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': String(Buffer.byteLength(payload)),
    },
    body: payload,
  });
  return {
    statusCode: res.statusCode,
    json: JSON.parse(res.body),
  };
}

test('GraphQL API serves info endpoint, GraphiQL, queries, mutations, and errors', async () => {
  const app = createApp();
  const server = await new Promise((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });

  try {
    const { port } = server.address();

    // 1. Root info endpoint
    const rootRes = await httpRequest(port, '/');
    assert.equal(rootRes.statusCode, 200);
    const rootJson = JSON.parse(rootRes.body);
    assert.equal(rootJson.graphqlEndpoint, '/graphql');
    assert.equal(rootJson.graphiql, true);

    // 2. GraphiQL HTML on GET /graphql
    const graphiqlRes = await httpRequest(port, '/graphql', {
      headers: { Accept: 'text/html' },
    });
    assert.equal(graphiqlRes.statusCode, 200);
    assert.match(graphiqlRes.body, /GraphiQL/i);

    // 3. Query hello + status + items
    const helloDefault = await graphqlRequest(port, '{ hello status { ok service } }');
    assert.equal(helloDefault.statusCode, 200);
    assert.equal(helloDefault.json.data.hello, 'Hello, World!');
    assert.equal(helloDefault.json.data.status.ok, true);

    const helloNamed = await graphqlRequest(
      port,
      'query Greet($name: String) { hello(name: $name) }',
      { name: 'Ashutosh' }
    );
    assert.equal(helloNamed.statusCode, 200);
    assert.equal(helloNamed.json.data.hello, 'Hello, Ashutosh!');

    const initialItems = await graphqlRequest(port, '{ items { id title completed } }');
    assert.equal(initialItems.json.data.items.length, 2);

    // 4. Mutation: createItem -> toggleItem -> item -> deleteItem
    const created = await graphqlRequest(
      port,
      'mutation Add($title: String!) { createItem(title: $title) { id title completed } }',
      { title: 'Verify GraphQL mutations' }
    );
    assert.equal(created.statusCode, 200);
    const newItem = created.json.data.createItem;
    assert.equal(newItem.id, '3');
    assert.equal(newItem.completed, false);

    const toggled = await graphqlRequest(
      port,
      'mutation Toggle($id: ID!) { toggleItem(id: $id) { id completed } }',
      { id: '3' }
    );
    assert.equal(toggled.json.data.toggleItem.completed, true);

    const deleted = await graphqlRequest(
      port,
      'mutation Del($id: ID!) { deleteItem(id: $id) }',
      { id: '3' }
    );
    assert.equal(deleted.json.data.deleteItem, true);

    const afterDelete = await graphqlRequest(port, '{ item(id: "3") { id } }');
    assert.equal(afterDelete.json.data.item, null);

    // 5. Validation & syntax error handling
    const emptyTitle = await graphqlRequest(
      port,
      'mutation { createItem(title: "   ") { id } }'
    );
    assert.ok(Array.isArray(emptyTitle.json.errors));
    assert.match(emptyTitle.json.errors[0].message, /non-empty/);

    const syntaxError = await graphqlRequest(port, '{ invalidQuery(');
    assert.equal(syntaxError.statusCode, 400);
    assert.ok(Array.isArray(syntaxError.json.errors));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
