'use strict';

const express = require('express');
const { connectStudentDb, resolveConnectionTarget } = require('./db');
const { createStudentsRouter } = require('./routes/students');

/**
 * Creates the Express application wired with `/students` REST routes.
 * @param {import('mongodb').Collection} studentsCollection
 * @returns {import('express').Express}
 */
function createApp(studentsCollection) {
  const app = express();

  app.use(express.json());

  // Handle malformed JSON payloads cleanly as 400 JSON instead of Express HTML errors.
  app.use((err, _req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      res.status(400).json({ error: 'Invalid JSON request body' });
      return;
    }
    next(err);
  });

  app.get('/', (_req, res) => {
    res.json({
      service: 'Experiment 9 Students REST API (Express + MongoDB)',
      endpoints: [
        'POST /students',
        'GET /students',
        'GET /students/:id',
        'PUT /students/:id',
        'DELETE /students/:id',
      ],
    });
  });

  app.use('/students', createStudentsRouter(studentsCollection));

  app.use((req, res) => {
    res.status(404).json({ error: `Route ${req.method} ${req.path} not found` });
  });

  app.use((err, _req, res, _next) => {
    console.error('Unhandled server error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  });

  return app;
}

/**
 * Connects to MongoDB and starts the Express REST API server.
 * @param {{ port?: number, host?: string, uri?: string }} [options]
 */
async function startServer(options = {}) {
  const port = options.port ?? (Number(process.env.PORT) || 3000);
  const host = options.host || process.env.HOST || '127.0.0.1';

  const target = await resolveConnectionTarget({ uri: options.uri });
  const { client, students } = await connectStudentDb(target.uri);
  const app = createApp(students);

  const server = await new Promise((resolve) => {
    const srv = app.listen(port, host, () => resolve(srv));
  });

  const address = server.address();
  const activePort = typeof address === 'object' && address ? address.port : port;
  console.log(`Students REST API running at http://${host}:${activePort}/students`);
  console.log(`MongoDB connection source: ${target.source}`);

  const closeAll = async () => {
    await new Promise((resolve) => server.close(resolve));
    await client.close();
    await target.stop();
  };

  const shutdown = () => {
    closeAll().finally(() => process.exit(0));
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);

  return { server, client, closeAll };
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err.message);
    process.exitCode = 1;
  });
}

module.exports = {
  createApp,
  startServer,
};
