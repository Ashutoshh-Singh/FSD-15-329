'use strict';

const path = require('path');
const {
  loadDotEnv,
  connectStudentDb,
  listCollectionNames,
  insertStudents,
  getStudents,
} = require('./db');

const SAMPLE_STUDENTS = [
  { rollNo: '101', name: 'Aarav Sharma', course: 'B.Tech CSE', semester: 5, cgpa: 8.9 },
  { rollNo: '102', name: 'Priya Nair', course: 'B.Tech CSE', semester: 5, cgpa: 9.2 },
  { rollNo: '103', name: 'Rohan Verma', course: 'B.Tech IT', semester: 3, cgpa: 8.4 },
];

const BINARY_CACHE_DIR = path.join(__dirname, '.mongodb-binaries');

/**
 * Resolves a MongoDB connection URI: uses `MONGO_URI`, then local 27017, then embedded MongoMemoryServer.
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

  // Try default local MongoDB first with a short timeout.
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
    // Fall back to mongodb-memory-server when no local MongoDB server is running.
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

/**
 * Connects to `studentDB`, creates `students` collection, seeds sample documents if empty, and displays results.
 * @param {{ uri?: string }} [options]
 */
async function runExperiment(options = {}) {
  console.log('=== Experiment 7: MongoDB studentDB & students Collection ===\n');

  const target = await resolveConnectionTarget(options);
  console.log(`Connection source : ${target.source}`);

  let client;
  try {
    const connection = await connectStudentDb(target.uri);
    client = connection.client;

    console.log(`Database          : ${connection.dbName}`);
    console.log(
      `Collection        : ${connection.collectionName} (${connection.collectionCreated ? 'created' : 'already existed'})`
    );

    const existingCount = await connection.students.countDocuments();
    if (existingCount === 0) {
      const insertedCount = await insertStudents(connection.students, SAMPLE_STUDENTS);
      console.log(`Inserted docs     : ${insertedCount}`);
    } else {
      console.log(`Existing docs     : ${existingCount} (skipped re-seeding)`);
    }

    const collections = await listCollectionNames(connection.db);
    const allStudents = await getStudents(connection.students);

    console.log(`Collections in DB : [${collections.join(', ')}]`);
    console.log('\nDocuments in studentDB.students:');
    console.log(JSON.stringify(allStudents, null, 2));

    return {
      dbName: connection.dbName,
      collectionName: connection.collectionName,
      collections,
      students: allStudents,
      source: target.source,
    };
  } finally {
    if (client) {
      await client.close();
    }
    await target.stop();
  }
}

if (require.main === module) {
  runExperiment().catch((err) => {
    console.error('MongoDB Experiment 7 Error:', err.message);
    process.exitCode = 1;
  });
}

module.exports = {
  SAMPLE_STUDENTS,
  BINARY_CACHE_DIR,
  resolveConnectionTarget,
  runExperiment,
};
