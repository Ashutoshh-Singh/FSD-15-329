'use strict';

const express = require('express');
const { ObjectId } = require('mongodb');

/**
 * Wraps an async Express route handler so rejected promises forward to error middleware.
 * @param {import('express').RequestHandler} fn
 * @returns {import('express').RequestHandler}
 */
function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

/**
 * Parses and validates a canonical 24-character hex MongoDB ObjectId.
 * @param {string} id
 * @returns {ObjectId | null}
 */
function parseObjectId(id) {
  if (typeof id !== 'string' || !/^[0-9a-fA-F]{24}$/.test(id)) {
    return null;
  }
  return ObjectId.isValid(id) ? new ObjectId(id) : null;
}

/**
 * Validates and normalizes student fields for POST (create) and PUT (update).
 * @param {any} body
 * @param {{ requireAll: boolean }} options
 */
function validateStudentInput(body, { requireAll }) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Request body must be a JSON object' };
  }

  const fields = {};

  if (requireAll || 'name' in body) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) {
      return { error: 'Field "name" must be a non-empty string' };
    }
    fields.name = name;
  }

  if (requireAll || 'age' in body) {
    if (typeof body.age !== 'number' || !Number.isFinite(body.age) || body.age <= 0) {
      return { error: 'Field "age" must be a positive number' };
    }
    fields.age = body.age;
  }

  if ('course' in body) {
    if (typeof body.course !== 'string' || !body.course.trim()) {
      return { error: 'Field "course" must be a non-empty string when provided' };
    }
    fields.course = body.course.trim();
  } else if (requireAll) {
    fields.course = 'General';
  }

  if ('rollNo' in body) {
    if (typeof body.rollNo !== 'string' || !body.rollNo.trim()) {
      return { error: 'Field "rollNo" must be a non-empty string when provided' };
    }
    fields.rollNo = body.rollNo.trim();
  }

  if (Object.keys(fields).length === 0) {
    return { error: 'Provide at least one updatable field (name, age, course, rollNo)' };
  }

  return { fields };
}

/**
 * Creates an Express Router for `/students` CRUD endpoints.
 * @param {import('mongodb').Collection} studentsCollection
 * @returns {import('express').Router}
 */
function createStudentsRouter(studentsCollection) {
  const router = express.Router();

  // POST /students - Add a new student
  router.post(
    '/',
    asyncHandler(async (req, res) => {
      const { error, fields } = validateStudentInput(req.body, { requireAll: true });
      if (error) {
        res.status(400).json({ error });
        return;
      }

      const now = new Date().toISOString();
      const doc = { ...fields, createdAt: now, updatedAt: now };
      const result = await studentsCollection.insertOne(doc);
      const created = { _id: result.insertedId, ...doc };

      res.status(201).location(`/students/${result.insertedId}`).json(created);
    })
  );

  // GET /students - Retrieve all students
  router.get(
    '/',
    asyncHandler(async (_req, res) => {
      const students = await studentsCollection.find({}).toArray();
      res.status(200).json({ count: students.length, students });
    })
  );

  // GET /students/:id - Retrieve one student by ID
  router.get(
    '/:id',
    asyncHandler(async (req, res) => {
      const objectId = parseObjectId(req.params.id);
      if (!objectId) {
        res.status(400).json({ error: 'Invalid student ID format' });
        return;
      }

      const student = await studentsCollection.findOne({ _id: objectId });
      if (!student) {
        res.status(404).json({ error: `Student "${req.params.id}" not found` });
        return;
      }

      res.status(200).json(student);
    })
  );

  // PUT /students/:id - Update a student by ID
  router.put(
    '/:id',
    asyncHandler(async (req, res) => {
      const objectId = parseObjectId(req.params.id);
      if (!objectId) {
        res.status(400).json({ error: 'Invalid student ID format' });
        return;
      }

      const { error, fields } = validateStudentInput(req.body, { requireAll: false });
      if (error) {
        res.status(400).json({ error });
        return;
      }

      const updated = await studentsCollection.findOneAndUpdate(
        { _id: objectId },
        { $set: { ...fields, updatedAt: new Date().toISOString() } },
        { returnDocument: 'after' }
      );

      if (!updated) {
        res.status(404).json({ error: `Student "${req.params.id}" not found` });
        return;
      }

      res.status(200).json(updated);
    })
  );

  // DELETE /students/:id - Delete a student by ID
  router.delete(
    '/:id',
    asyncHandler(async (req, res) => {
      const objectId = parseObjectId(req.params.id);
      if (!objectId) {
        res.status(400).json({ error: 'Invalid student ID format' });
        return;
      }

      const deleted = await studentsCollection.findOneAndDelete({ _id: objectId });
      if (!deleted) {
        res.status(404).json({ error: `Student "${req.params.id}" not found` });
        return;
      }

      res.status(200).json({ deleted: true, student: deleted });
    })
  );

  return router;
}

module.exports = {
  parseObjectId,
  validateStudentInput,
  createStudentsRouter,
};
