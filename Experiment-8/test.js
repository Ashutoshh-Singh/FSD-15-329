'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { MongoMemoryServer } = require('mongodb-memory-server');

const {
  connectStudentsCollection,
  insertFiveStudents,
  findStudentsOlderThan,
  updateStudentAge,
  deleteOneStudent,
} = require('./operations');
const { runExperiment, BINARY_CACHE_DIR } = require('./index');

test('Experiment 8 unit operations: insert 5, query > 20, $set age, delete 1', async () => {
  const mongod = await MongoMemoryServer.create({
    binary: { downloadDir: BINARY_CACHE_DIR },
  });

  try {
    const { client, students } = await connectStudentsCollection(mongod.getUri());
    try {
      const inserted = await insertFiveStudents(students);
      assert.equal(inserted, 5);

      const older = await findStudentsOlderThan(students, 20);
      assert.deepEqual(
        older.map((s) => s.rollNo),
        ['S105', 'S102', 'S104']
      );

      const updateRes = await updateStudentAge(students, { rollNo: 'S103' }, 21);
      assert.equal(updateRes.matchedCount, 1);
      assert.equal(updateRes.modifiedCount, 1);

      const updatedDoc = await students.findOne({ rollNo: 'S103' });
      assert.equal(updatedDoc.age, 21);

      const olderAfterUpdate = await findStudentsOlderThan(students, 20);
      assert.equal(olderAfterUpdate.length, 4);

      const deleted = await deleteOneStudent(students, { rollNo: 'S101' });
      assert.equal(deleted, 1);
      assert.equal(await students.countDocuments(), 4);
      assert.equal(await students.findOne({ rollNo: 'S101' }), null);
    } finally {
      await client.close();
    }
  } finally {
    await mongod.stop();
  }
});

test('runExperiment executes all 4 operations end-to-end on studentDB.students', async () => {
  const mongod = await MongoMemoryServer.create({
    binary: { downloadDir: BINARY_CACHE_DIR },
  });

  try {
    const res = await runExperiment({ uri: mongod.getUri() });
    assert.equal(res.insertedCount, 5);
    assert.equal(res.olderThan20.length, 3);
    assert.equal(res.updateResult.modifiedCount, 1);
    assert.equal(res.updatedStudent.age, 21);
    assert.equal(res.deletedCount, 1);
    assert.equal(res.remainingStudents.length, 4);
  } finally {
    await mongod.stop();
  }
});
