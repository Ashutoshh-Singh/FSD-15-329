'use strict';

const fs = require('fs');
const path = require('path');
const { MongoClient } = require('mongodb');

const DB_NAME = 'studentDB';
const COLLECTION_NAME = 'students';

const DEFAULT_FIVE_STUDENTS = [
  { rollNo: 'S101', name: 'Aarav Sharma', age: 19, course: 'B.Tech CSE' },
  { rollNo: 'S102', name: 'Diya Patel', age: 22, course: 'B.Tech IT' },
  { rollNo: 'S103', name: 'Kabir Mehta', age: 20, course: 'BCA' },
  { rollNo: 'S104', name: 'Meera Iyer', age: 24, course: 'MCA' },
  { rollNo: 'S105', name: 'Rohan Verma', age: 21, course: 'B.Tech ECE' },
];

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
 * Connects to MongoDB and returns handles for `studentDB` and `students`.
 * @param {string} uri
 * @param {{ serverSelectionTimeoutMS?: number }} [options]
 */
async function connectStudentsCollection(uri, options = {}) {
  const client = new MongoClient(uri, {
    serverSelectionTimeoutMS: options.serverSelectionTimeoutMS ?? 5000,
  });
  await client.connect();

  const db = client.db(process.env.DB_NAME || DB_NAME);
  const collectionName = process.env.COLLECTION_NAME || COLLECTION_NAME;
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
 * 1. Inserts 5 student records into `studentDB.students`.
 * @param {import('mongodb').Collection} students
 * @param {Array<Record<string, any>>} [records]
 */
async function insertFiveStudents(students, records = DEFAULT_FIVE_STUDENTS) {
  const docs = records.map((doc) => ({ ...doc }));
  const result = await students.insertMany(docs);
  return result.insertedCount;
}

/**
 * 2. Finds all students older than `minAge` (strictly greater than via `$gt`).
 * @param {import('mongodb').Collection} students
 * @param {number} [minAge=20]
 */
async function findStudentsOlderThan(students, minAge = 20) {
  return students.find({ age: { $gt: minAge } }).sort({ age: 1 }).toArray();
}

/**
 * 3. Updates a student's age using `$set`.
 * @param {import('mongodb').Collection} students
 * @param {Record<string, any>} filter
 * @param {number} newAge
 */
async function updateStudentAge(students, filter, newAge) {
  if (typeof newAge !== 'number' || !Number.isFinite(newAge) || newAge <= 0) {
    throw new TypeError('newAge must be a positive number');
  }
  const result = await students.updateOne(filter, { $set: { age: newAge } });
  return {
    matchedCount: result.matchedCount,
    modifiedCount: result.modifiedCount,
  };
}

/**
 * 4. Deletes one student matching `filter`.
 * @param {import('mongodb').Collection} students
 * @param {Record<string, any>} filter
 */
async function deleteOneStudent(students, filter) {
  const result = await students.deleteOne(filter);
  return result.deletedCount;
}

module.exports = {
  DB_NAME,
  COLLECTION_NAME,
  DEFAULT_FIVE_STUDENTS,
  loadDotEnv,
  connectStudentsCollection,
  insertFiveStudents,
  findStudentsOlderThan,
  updateStudentAge,
  deleteOneStudent,
};
