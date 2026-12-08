# Experiment 8 — MongoDB Operations on `studentDB.students`

Performs insert, filtered query, `$set` update, and delete operations on `studentDB.students`:

1. Insert 5 student records (`insertMany`)
2. Find all students older than 20 (`find({ age: { $gt: 20 } })`)
3. Update a student's age using `$set` (`updateOne(..., { $set: { age } })`)
4. Delete one student (`deleteOne`)

## Files

- `operations.js`: Reusable functions for connecting to `studentDB.students` and running each operation.
- `index.js`: End-to-end runner using `MONGO_URI` (from `.env` / env), local `127.0.0.1:27017`, or `mongodb-memory-server` fallback.
- `test.js`: Automated integration tests using `node:test`.
- `.env.example`: Optional configuration for local MongoDB or MongoDB Atlas.

## Usage

```powershell
cd Experiment-8
npm install
npm start
npm test
```

## Equivalent `mongosh` Commands

```javascript
use studentDB
db.students.insertMany([
  { rollNo: "S101", name: "Aarav Sharma", age: 19, course: "B.Tech CSE" },
  { rollNo: "S102", name: "Diya Patel", age: 22, course: "B.Tech IT" },
  { rollNo: "S103", name: "Kabir Mehta", age: 20, course: "BCA" },
  { rollNo: "S104", name: "Meera Iyer", age: 24, course: "MCA" },
  { rollNo: "S105", name: "Rohan Verma", age: 21, course: "B.Tech ECE" }
])
db.students.find({ age: { $gt: 20 } })
db.students.updateOne({ rollNo: "S103" }, { $set: { age: 21 } })
db.students.deleteOne({ rollNo: "S101" })
```
