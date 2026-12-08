# Experiment 2 — File CRUD Operations (`fs` Module)

Node.js file CRUD implementation using both asynchronous (`fs/promises`) and synchronous (`fs.*Sync`) APIs.

## Files

- `fs-crud.js`: Implements `createFile`, `readFile`, `getFileInfo`, `listFiles`, `appendToFile`, `updateFile`, `renameFile`, `deleteFile`, and `runSyncCrudSample`, plus an isolated demo and CLI mode.
- `test.js`: Automated tests using Node's built-in `node:test` runner.

## Usage

```powershell
cd Experiment-2

# Run automated demo
npm start

# Run CLI commands
node fs-crud.js create sample.txt "Hello Node.js"
node fs-crud.js read sample.txt
node fs-crud.js append sample.txt " - updated"
node fs-crud.js update sample.txt "Replaced content"
node fs-crud.js info sample.txt
node fs-crud.js list .
node fs-crud.js rename sample.txt renamed.txt
node fs-crud.js delete renamed.txt

# Run tests
npm test
```
