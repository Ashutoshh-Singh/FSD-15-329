'use strict';

const express = require('express');
const { graphqlHTTP } = require('express-graphql');
const { schema, createRootValue } = require('./schema');

/**
 * Creates the Express application wired with `express-graphql` at `/graphql`.
 * @returns {import('express').Express}
 */
function createApp() {
  const app = express();
  const rootValue = createRootValue();

  app.get('/', (_req, res) => {
    res.json({
      service: 'Experiment 4 GraphQL API',
      graphqlEndpoint: '/graphql',
      graphiql: true,
    });
  });

  app.use(
    '/graphql',
    graphqlHTTP({
      schema,
      rootValue,
      graphiql: true,
    })
  );

  return app;
}

/**
 * Starts the Express GraphQL server on the specified port and host.
 * @param {number} [port=Number(process.env.PORT) || 4000]
 * @param {string} [host=process.env.HOST || '127.0.0.1']
 * @returns {import('http').Server}
 */
function startServer(port = Number(process.env.PORT) || 4000, host = process.env.HOST || '127.0.0.1') {
  const app = createApp();
  const server = app.listen(port, host, () => {
    const address = server.address();
    const activePort = typeof address === 'object' && address ? address.port : port;
    console.log(`GraphQL server running at http://${host}:${activePort}/graphql`);
    console.log(`GraphiQL IDE enabled at http://${host}:${activePort}/graphql`);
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
  createApp,
  startServer,
};
