'use strict';

const fs = require('fs');
const path = require('path');
const { MongoClient } = require('mongodb');

const DEFAULT_DB_NAME = 'studentDB';
const DEFAULT_COLLECTION_NAME = 'students';
const BINARY_CACHE_DIR = path.join(__dirname, '.mongodb-binaries');

/**
 * Loads `.env` key=value pairs if present without overriding existing env vars.
 * @param {string} [envPath]
 */
function loadDotEnv(envPath = path.join(__dirname, '.env')) {
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    const value = line.slice(eqIndex + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

/**
 * Connects to MongoDB, selects `studentDB`, and ensures `students` collection exists.
 * @param {string} uri
 * @param {{ serverSelectionTimeoutMS?: number }} [options]
 */
async function connectStudentDb(uri, options = {}) {
  const client = new MongoClient(uri, {
    serverSelectionTimeoutMS: options.serverSelectionTimeoutMS ?? 5000,
  });
  await client.connect();

  const dbName = process.env.DB_NAME || DEFAULT_DB_NAME;
  const collectionName = process.env.COLLECTION_NAME || DEFAULT_COLLECTION_NAME;
  const db = client.db(dbName);

  const existing = await db.listCollections({ name: collectionName }).toArray();
  if (existing.length === 0) {
    await db.createCollection(collectionName);
  }

  return {
    client,
    db,
    students: db.collection(collectionName),
  };
}

/**
 * Resolves `MONGO_URI`, local `127.0.0.1:27017`, or embedded `mongodb-memory-server`.
 * @param {{ uri?: string }} [options]
 */
async function resolveConnectionTarget(options = {}) {
  loadDotEnv();
  const explicitUri = options.uri || process.env.MONGO_URI;

  if (explicitUri) {
    return {
      uri: explicitUri,
      source: process.env.MONGO_URI ? 'MONGO_URI (.env / env)' : 'explicit option',
      stop: async () => {},
    };
  }

  const localUri = 'mongodb://127.0.0.1:27017';
  try {
    const probe = await connectStudentDb(localUri, { serverSelectionTimeoutMS: 1200 });
    await probe.client.close();
    return {
      uri: localUri,
      source: 'local mongod (127.0.0.1:27017)',
      stop: async () => {},
    };
  } catch {
    const { MongoMemoryServer } = require('mongodb-memory-server');
    const mongod = await MongoMemoryServer.create({
      binary: { downloadDir: BINARY_CACHE_DIR },
    });
    return {
      uri: mongod.getUri(),
      source: 'mongodb-memory-server (embedded mongod)',
      stop: () => mongod.stop(),
    };
  }
}

module.exports = {
  DEFAULT_DB_NAME,
  DEFAULT_COLLECTION_NAME,
  BINARY_CACHE_DIR,
  loadDotEnv,
  connectStudentDb,
  resolveConnectionTarget,
};
