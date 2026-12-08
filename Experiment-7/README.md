# Experiment 7 — MongoDB `studentDB` & `students` Collection

Creates the MongoDB database `studentDB` and collection `students`, inserts sample student records, and queries them using the official `mongodb` Node.js driver.

If no local MongoDB server (`127.0.0.1:27017`) or `MONGO_URI` (e.g., MongoDB Atlas) is configured, the script automatically spins up an embedded `mongod` instance via `mongodb-memory-server` so you can run and test immediately.

## Files

- `db.js`: Connection helper (`connectStudentDb`), collection creator (`ensureCollection`), `.env` loader, and query helpers.
- `index.js`: Entry point connecting to local MongoDB, Atlas (`MONGO_URI`), or `mongodb-memory-server` fallback.
- `test.js`: Automated integration tests using `node:test` and `mongodb-memory-server`.
- `.env.example`: Sample configuration for local MongoDB or MongoDB Atlas.

## Usage

```powershell
cd Experiment-7
npm install

# Run with local MongoDB, Atlas (.env), or embedded fallback
npm start

# Run automated tests
npm test
```

## Connecting to Local MongoDB or MongoDB Atlas

1. Copy `.env.example` to `.env`:
   ```env
   MONGO_URI=mongodb+srv://<username>:<password>@<cluster-url>/studentDB?retryWrites=true&w=majority
   ```
   Or install MongoDB locally on Windows:
   ```powershell
   winget install MongoDB.Server
   winget install MongoDB.Shell
   ```
2. Equivalent `mongosh` commands:
   ```javascript
   use studentDB
   db.createCollection("students")
   db.students.insertMany([
     { rollNo: "101", name: "Aarav Sharma", course: "B.Tech CSE", semester: 5, cgpa: 8.9 },
     { rollNo: "102", name: "Priya Nair", course: "B.Tech CSE", semester: 5, cgpa: 9.2 }
   ])
   db.students.find()
   ```
