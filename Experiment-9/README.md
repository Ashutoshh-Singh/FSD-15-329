# Experiment 9 — Students REST API (Express + MongoDB)

RESTful API built with Express.js and MongoDB (`studentDB.students`):

- `POST /students` — Add a new student
- `GET /students` — Retrieve all students
- `GET /students/:id` — Retrieve one student by ID
- `PUT /students/:id` — Update a student by ID
- `DELETE /students/:id` — Delete a student by ID

## Files

- `db.js`: MongoDB connection helper (`MONGO_URI`, local `127.0.0.1:27017`, or `mongodb-memory-server` fallback).
- `routes/students.js`: Express router implementing `/students` endpoints and ObjectId/payload validation.
- `server.js`: Express application setup, JSON error handling, and graceful shutdown.
- `test.js`: Integration tests using `node:test` and `mongodb-memory-server`.
- `.env.example`: Optional configuration for local MongoDB or MongoDB Atlas.

## Usage

```powershell
cd Experiment-9
npm install
npm start
```

Run tests:

```powershell
npm test
```
