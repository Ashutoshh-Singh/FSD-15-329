'use strict';

const path = require('path');
const {
  loadDotEnv,
  connectStudentsCollection,
  insertFiveStudents,
  findStudentsOlderThan,
  updateStudentAge,
  deleteOneStudent,
} = require('./operations');

const BINARY_CACHE_DIR = path.join(__dirname, '.mongodb-binaries');

/**
 * Resolves the MongoDB URI (`MONGO_URI`, local 127.0.0.1:27017, or mongodb-memory-server).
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
    const probe = await connectStudentsCollection(localUri, { serverSelectionTimeoutMS: 1200 });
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

/**
 * Executes the four Experiment 8 operations sequentially on `studentDB.students`.
 * @param {{ uri?: string, resetBeforeRun?: boolean }} [options]
 */
async function runExperiment(options = {}) {
  console.log('=== Experiment 8: MongoDB CRUD on studentDB.students ===\n');

  const target = await resolveConnectionTarget(options);
  console.log(`Connection source: ${target.source}\n`);

  let client;
  try {
    const connection = await connectStudentsCollection(target.uri);
    client = connection.client;
    const { students } = connection;

    if (options.resetBeforeRun !== false) {
      await students.deleteMany({ rollNo: { $in: ['S101', 'S102', 'S103', 'S104', 'S105'] } });
    }

    // 1. Insert 5 student records
    const insertedCount = await insertFiveStudents(students);
    console.log(`1) Inserted ${insertedCount} student records.`);

    // 2. Find all students older than 20
    const olderThan20 = await findStudentsOlderThan(students, 20);
    console.log(`\n2) Students older than 20 (${olderThan20.length} found):`);
    console.log(JSON.stringify(olderThan20, null, 2));

    // 3. Update a student's age using $set (Kabir Mehta: 20 -> 21)
    const updateResult = await updateStudentAge(students, { rollNo: 'S103' }, 21);
    const updatedStudent = await students.findOne({ rollNo: 'S103' });
    console.log(
      `\n3) Updated S103 age via $set (matched=${updateResult.matchedCount}, modified=${updateResult.modifiedCount}):`
    );
    console.log(JSON.stringify(updatedStudent, null, 2));

    // 4. Delete one student (Aarav Sharma: S101)
    const deletedCount = await deleteOneStudent(students, { rollNo: 'S101' });
    const remainingStudents = await students.find({}).sort({ rollNo: 1 }).toArray();
    console.log(`\n4) Deleted S101 (deletedCount=${deletedCount}). Remaining (${remainingStudents.length}):`);
    console.log(JSON.stringify(remainingStudents, null, 2));

    return {
      insertedCount,
      olderThan20,
      updateResult,
      updatedStudent,
      deletedCount,
      remainingStudents,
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
    console.error('Experiment 8 Error:', err.message);
    process.exitCode = 1;
  });
}

module.exports = {
  BINARY_CACHE_DIR,
  resolveConnectionTarget,
  runExperiment,
};
