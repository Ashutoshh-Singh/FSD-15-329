'use strict';

const fs = require('fs');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');

/**
 * Validates that a file or directory path is a non-empty string.
 * @param {string} targetPath
 * @returns {string}
 */
function assertPath(targetPath) {
  if (typeof targetPath !== 'string' || !targetPath.trim()) {
    throw new TypeError('Path must be a non-empty string');
  }
  return path.resolve(targetPath);
}

/**
 * Ensures the target path exists and is a regular file.
 * @param {string} resolvedPath
 */
async function assertFileExists(resolvedPath) {
  const stats = await fsp.stat(resolvedPath);
  if (!stats.isFile()) {
    const err = new Error(`Target is not a file: ${resolvedPath}`);
    err.code = 'EISDIR';
    throw err;
  }
}

/**
 * CREATE: Creates a new file with the given content (creates parent directories if needed).
 * Fails with EEXIST unless `overwrite: true` is passed.
 * @param {string} filePath
 * @param {string} [content='']
 * @param {{ overwrite?: boolean, encoding?: BufferEncoding }} [options]
 * @returns {Promise<string>} Resolved path of the created file.
 */
async function createFile(filePath, content = '', options = {}) {
  const resolved = assertPath(filePath);
  const { overwrite = false, encoding = 'utf8' } = options;
  await fsp.mkdir(path.dirname(resolved), { recursive: true });
  await fsp.writeFile(resolved, content, {
    encoding,
    flag: overwrite ? 'w' : 'wx',
  });
  return resolved;
}

/**
 * READ: Reads and returns a file's contents.
 * @param {string} filePath
 * @param {BufferEncoding} [encoding='utf8']
 * @returns {Promise<string>}
 */
async function readFile(filePath, encoding = 'utf8') {
  const resolved = assertPath(filePath);
  await assertFileExists(resolved);
  return fsp.readFile(resolved, { encoding });
}

/**
 * READ (Metadata): Returns existence, size, and last-modified timestamp for a path.
 * @param {string} filePath
 * @returns {Promise<{ exists: boolean, path: string, size?: number, modifiedAt?: string }>}
 */
async function getFileInfo(filePath) {
  const resolved = assertPath(filePath);
  try {
    const stats = await fsp.stat(resolved);
    return {
      exists: true,
      path: resolved,
      size: stats.size,
      modifiedAt: stats.mtime.toISOString(),
    };
  } catch (err) {
    if (err.code === 'ENOENT') {
      return { exists: false, path: resolved };
    }
    throw err;
  }
}

/**
 * READ (Directory): Lists files and subdirectories inside `dirPath`.
 * @param {string} [dirPath='.']
 * @returns {Promise<Array<{ name: string, type: 'file' | 'directory' | 'other' }>>}
 */
async function listFiles(dirPath = '.') {
  const resolved = assertPath(dirPath);
  const entries = await fsp.readdir(resolved, { withFileTypes: true });
  return entries.map((entry) => ({
    name: entry.name,
    type: entry.isFile() ? 'file' : entry.isDirectory() ? 'directory' : 'other',
  }));
}

/**
 * UPDATE (Append): Appends text to an existing file (fails if the file does not exist).
 * @param {string} filePath
 * @param {string} addition
 * @param {BufferEncoding} [encoding='utf8']
 * @returns {Promise<string>} Updated contents.
 */
async function appendToFile(filePath, addition, encoding = 'utf8') {
  const resolved = assertPath(filePath);
  await assertFileExists(resolved);
  await fsp.appendFile(resolved, addition, { encoding });
  return fsp.readFile(resolved, { encoding });
}

/**
 * UPDATE (Replace / Transform): Updates an existing file via a string or transform function.
 * @param {string} filePath
 * @param {string | ((current: string) => string)} updater
 * @param {BufferEncoding} [encoding='utf8']
 * @returns {Promise<string>} Updated contents.
 */
async function updateFile(filePath, updater, encoding = 'utf8') {
  const resolved = assertPath(filePath);
  await assertFileExists(resolved);

  let nextContent;
  if (typeof updater === 'function') {
    const current = await fsp.readFile(resolved, { encoding });
    nextContent = updater(current);
  } else {
    nextContent = String(updater);
  }

  await fsp.writeFile(resolved, nextContent, { encoding, flag: 'w' });
  return nextContent;
}

/**
 * UPDATE (Rename / Move): Moves or renames an existing file.
 * @param {string} oldPath
 * @param {string} newPath
 * @returns {Promise<string>} Resolved new path.
 */
async function renameFile(oldPath, newPath) {
  const resolvedOld = assertPath(oldPath);
  const resolvedNew = assertPath(newPath);
  await assertFileExists(resolvedOld);
  await fsp.mkdir(path.dirname(resolvedNew), { recursive: true });
  await fsp.rename(resolvedOld, resolvedNew);
  return resolvedNew;
}

/**
 * DELETE: Deletes a file. Ignores missing files only when `force: true`.
 * @param {string} filePath
 * @param {{ force?: boolean }} [options]
 * @returns {Promise<boolean>} True if deleted, false if absent with `force: true`.
 */
async function deleteFile(filePath, options = {}) {
  const resolved = assertPath(filePath);
  const { force = false } = options;
  try {
    await fsp.unlink(resolved);
    return true;
  } catch (err) {
    if (force && err.code === 'ENOENT') {
      return false;
    }
    throw err;
  }
}

/**
 * Demonstrates synchronous `fs.*Sync` CRUD operations.
 * @param {string} workDir
 */
function runSyncCrudSample(workDir) {
  const syncPath = path.join(workDir, 'sync-sample.txt');
  fs.writeFileSync(syncPath, 'Line 1 (sync create)\n', 'utf8');
  fs.appendFileSync(syncPath, 'Line 2 (sync append)\n', 'utf8');
  const content = fs.readFileSync(syncPath, 'utf8');
  fs.unlinkSync(syncPath);
  return {
    content: content.trim(),
    deleted: !fs.existsSync(syncPath),
  };
}

/**
 * Runs a complete end-to-end CRUD demonstration in an isolated temporary directory.
 */
async function runDemo() {
  console.log('=== Experiment 2: File CRUD Operations using Node.js `fs` Module ===\n');

  const tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'exp2-fs-crud-'));
  const notesPath = path.join(tempDir, 'docs', 'notes.txt');
  const renamedPath = path.join(tempDir, 'docs', 'notes-final.txt');

  try {
    // 1. CREATE
    await createFile(notesPath, 'Initial line: Hello fs!\n');
    console.log(`[CREATE] Created ${path.relative(tempDir, notesPath)}`);

    // 2. READ
    const initialContent = await readFile(notesPath);
    const infoBefore = await getFileInfo(notesPath);
    const dirEntries = await listFiles(path.dirname(notesPath));
    console.log(
      `[READ]   Size=${infoBefore.size} bytes | Files=${dirEntries.map((e) => e.name).join(', ')} | ` +
        `Content=${JSON.stringify(initialContent)}`
    );

    // 3. UPDATE (Append)
    const afterAppend = await appendToFile(notesPath, 'Appended line: CRUD in Node.js\n');
    console.log(`[APPEND] Content=${JSON.stringify(afterAppend)}`);

    // 4. UPDATE (Transform / Replace)
    const afterUpdate = await updateFile(notesPath, (text) =>
      text.replace('Hello fs!', 'Hello Node.js fs/promises!')
    );
    console.log(`[UPDATE] Content=${JSON.stringify(afterUpdate)}`);

    // 5. UPDATE (Rename / Move)
    await renameFile(notesPath, renamedPath);
    console.log(
      `[RENAME] ${path.relative(tempDir, notesPath)} -> ${path.relative(tempDir, renamedPath)}`
    );

    // 6. DELETE
    const deleted = await deleteFile(renamedPath);
    const infoAfterDelete = await getFileInfo(renamedPath);
    console.log(`[DELETE] Removed=${deleted} | ExistsAfterDelete=${infoAfterDelete.exists}`);

    // 7. Synchronous fs.*Sync comparison
    const syncResult = runSyncCrudSample(tempDir);
    console.log(
      `\n[SYNC]   Read=${JSON.stringify(syncResult.content)} | Deleted=${syncResult.deleted}`
    );
  } finally {
    await fsp.rm(tempDir, { recursive: true, force: true });
  }

  console.log(
    '\nCLI Commands: create <file> [text] | read <file> | append <file> <text> | ' +
      'update <file> <text> | rename <old> <new> | delete <file> | info <file> | list [dir]'
  );
}

/**
 * Executes single-file CRUD operations from CLI arguments.
 * @param {string[]} args
 */
async function runCli(args) {
  const [command, target, ...rest] = args;
  const payload = rest.join(' ');

  switch (command) {
    case 'create': {
      const created = await createFile(target, payload);
      console.log(`Created: ${created}`);
      break;
    }
    case 'read': {
      console.log(await readFile(target));
      break;
    }
    case 'append': {
      console.log(await appendToFile(target, payload));
      break;
    }
    case 'update': {
      console.log(await updateFile(target, payload));
      break;
    }
    case 'rename': {
      if (!rest[0]) {
        throw new Error('Usage: rename <oldPath> <newPath>');
      }
      const moved = await renameFile(target, rest[0]);
      console.log(`Renamed to: ${moved}`);
      break;
    }
    case 'delete': {
      const removed = await deleteFile(target);
      console.log(`Deleted (${removed}): ${path.resolve(target)}`);
      break;
    }
    case 'info': {
      console.log(JSON.stringify(await getFileInfo(target), null, 2));
      break;
    }
    case 'list': {
      console.log(JSON.stringify(await listFiles(target || '.'), null, 2));
      break;
    }
    default: {
      throw new Error(
        `Unknown command "${command}". Use: create, read, append, update, rename, delete, info, list.`
      );
    }
  }
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const runner = args.length > 0 ? runCli(args) : runDemo();
  runner.catch((err) => {
    console.error(`Error [${err.code || 'CLI'}]: ${err.message}`);
    process.exitCode = 1;
  });
}

module.exports = {
  createFile,
  readFile,
  getFileInfo,
  listFiles,
  appendToFile,
  updateFile,
  renameFile,
  deleteFile,
  runSyncCrudSample,
  runDemo,
  runCli,
};
