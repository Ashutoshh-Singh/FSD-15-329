'use strict';

const fs = require('fs');
const path = require('path');
const { MongoClient } = require('mongodb');

const DEFAULT_DB_NAME = 'studentDB';
const DEFAULT_COLLECTION_NAME = 'students';

/**
 * Loads key=value pairs from `.env` if present without overriding existing env vars.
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
 * Ensures the given collection exists in `db` and returns its Collection handle.
 * @param {import('mongodb').Db} db
 * @param {string} [collectionName]
 */
async function ensureCollection(db, collectionName = DEFAULT_COLLECTION_NAME) {
  const existing = await db.listCollections({ name: collectionName }).toArray();
  const created = existing.length === 0;
  if (created) {
    await db.createCollection(collectionName);
  }
  return {
    collection: db.collection(collectionName),
    created,
  };
}

/**
 * Connects to MongoDB, selects `studentDB`, and ensures the `students` collection exists.
 * @param {string} uri
 * @param {{ dbName?: string, collectionName?: string, serverSelectionTimeoutMS?: number }} [options]
 */
async function connectStudentDb(uri, options = {}) {
  const dbName = options.dbName || process.env.DB_NAME || DEFAULT_DB_NAME;
  const collectionName =
    options.collectionName || process.env.COLLECTION_NAME || DEFAULT_COLLECTION_NAME;
  const serverSelectionTimeoutMS = options.serverSelectionTimeoutMS ?? 5000;

  const client = new MongoClient(uri, { serverSelectionTimeoutMS });
  await client.connect();

  const db = client.db(dbName);
  const { collection: students, created } = await ensureCollection(db, collectionName);

  return {
    client,
    db,
    dbName,
    collectionName,
    collectionCreated: created,
    students,
  };
}

/**
 * Lists all collection names inside `db`.
 * @param {import('mongodb').Db} db
 * @returns {Promise<string[]>}
 */
async function listCollectionNames(db) {
  const collections = await db.listCollections().toArray();
  return collections.map((col) => col.name);
}

/**
 * Inserts one or more student documents into `students`.
 * @param {import('mongodb').Collection} students
 * @param {Array<Record<string, any>>} records
 */
async function insertStudents(students, records) {
  const result = await students.insertMany(records);
  return result.insertedCount;
}

/**
 * Queries student documents matching `filter`.
 * @param {import('mongodb').Collection} students
 * @param {Record<string, any>} [filter]
 */
async function getStudents(students, filter = {}) {
  return students.find(filter).toArray();
}

module.exports = {
  DEFAULT_DB_NAME,
  DEFAULT_COLLECTION_NAME,
  loadDotEnv,
  ensureCollection,
  connectStudentDb,
  listCollectionNames,
  insertStudents,
  getStudents,
};
