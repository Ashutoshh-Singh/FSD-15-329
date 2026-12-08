'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { MongoMemoryServer } = require('mongodb-memory-server');

const {
  connectStudentDb,
  listCollectionNames,
  insertStudents,
  getStudents,
} = require('./db');
const { runExperiment, BINARY_CACHE_DIR } = require('./index');

test('Creates studentDB database and students collection with CRUD operations', async () => {
  const mongod = await MongoMemoryServer.create({
    binary: { downloadDir: BINARY_CACHE_DIR },
  });

  try {
    const uri = mongod.getUri();
    const { client, db, dbName, collectionName, collectionCreated, students } =
      await connectStudentDb(uri);

    try {
      assert.equal(dbName, 'studentDB');
      assert.equal(collectionName, 'students');
      assert.equal(collectionCreated, true);

      const collections = await listCollectionNames(db);
      assert.ok(collections.includes('students'));

      const inserted = await insertStudents(students, [
        { rollNo: '201', name: 'Neha Singh', course: 'BCA', semester: 4, cgpa: 9.0 },
        { rollNo: '202', name: 'Kabir Mehta', course: 'B.Tech ECE', semester: 6, cgpa: 8.7 },
      ]);
      assert.equal(inserted, 2);

      const all = await getStudents(students);
      assert.equal(all.length, 2);

      const topStudents = await getStudents(students, { cgpa: { $gte: 9.0 } });
      assert.equal(topStudents.length, 1);
      assert.equal(topStudents[0].name, 'Neha Singh');
    } finally {
      await client.close();
    }
  } finally {
    await mongod.stop();
  }
});

test('runExperiment creates studentDB.students and seeds sample records end-to-end', async () => {
  const mongod = await MongoMemoryServer.create({
    binary: { downloadDir: BINARY_CACHE_DIR },
  });

  try {
    const result = await runExperiment({ uri: mongod.getUri() });
    assert.equal(result.dbName, 'studentDB');
    assert.equal(result.collectionName, 'students');
    assert.ok(result.collections.includes('students'));
    assert.equal(result.students.length, 3);
  } finally {
    await mongod.stop();
  }
});
