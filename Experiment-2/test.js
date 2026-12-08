'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const {
  createFile,
  readFile,
  getFileInfo,
  listFiles,
  appendToFile,
  updateFile,
  renameFile,
  deleteFile,
  runSyncCrudSample,
} = require('./fs-crud');

test('Async fs/promises CRUD creates, reads, lists, updates, renames, and deletes files', async () => {
  const tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'exp2-crud-test-'));
  const fileA = path.join(tempDir, 'nested', 'item.txt');
  const fileB = path.join(tempDir, 'nested', 'renamed.txt');

  try {
    await createFile(fileA, 'alpha');
    assert.equal(await readFile(fileA), 'alpha');
    await assert.rejects(() => createFile(fileA, 'dup'), { code: 'EEXIST' });

    await createFile(fileA, 'restarted', { overwrite: true });
    assert.equal(await readFile(fileA), 'restarted');

    const entries = await listFiles(path.join(tempDir, 'nested'));
    assert.deepEqual(entries, [{ name: 'item.txt', type: 'file' }]);

    const appended = await appendToFile(fileA, '-beta');
    assert.equal(appended, 'restarted-beta');

    const updated = await updateFile(fileA, (text) => text.toUpperCase());
    assert.equal(updated, 'RESTARTED-BETA');

    await renameFile(fileA, fileB);
    assert.equal((await getFileInfo(fileA)).exists, false);
    const renamedInfo = await getFileInfo(fileB);
    assert.equal(renamedInfo.exists, true);
    assert.equal(renamedInfo.size, 14);
    assert.equal(await readFile(fileB), 'RESTARTED-BETA');

    assert.equal(await deleteFile(fileB), true);
    assert.equal(await deleteFile(fileB, { force: true }), false);
    await assert.rejects(() => readFile(fileB), { code: 'ENOENT' });
    await assert.rejects(() => updateFile(fileB, 'missing'), { code: 'ENOENT' });
  } finally {
    await fsp.rm(tempDir, { recursive: true, force: true });
  }
});

test('Synchronous fs.*Sync CRUD sample creates, appends, reads, and deletes', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'exp2-sync-test-'));
  try {
    const result = runSyncCrudSample(tempDir);
    assert.equal(result.deleted, true);
    assert.match(result.content, /Line 1 \(sync create\)/);
    assert.match(result.content, /Line 2 \(sync append\)/);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('CLI demo and CRUD subcommands execute end-to-end', () => {
  const scriptPath = path.join(__dirname, 'fs-crud.js');

  const demoRun = spawnSync(process.execPath, [scriptPath], { encoding: 'utf8' });
  assert.equal(demoRun.status, 0);
  assert.match(demoRun.stdout, /\[CREATE\]/);
  assert.match(demoRun.stdout, /\[READ\]/);
  assert.match(demoRun.stdout, /\[APPEND\]/);
  assert.match(demoRun.stdout, /\[UPDATE\]/);
  assert.match(demoRun.stdout, /\[RENAME\]/);
  assert.match(demoRun.stdout, /\[DELETE\]/);

  const cliDir = fs.mkdtempSync(path.join(os.tmpdir(), 'exp2-cli-test-'));
  const file1 = path.join(cliDir, 'note.txt');
  const file2 = path.join(cliDir, 'note2.txt');

  try {
    assert.equal(
      spawnSync(process.execPath, [scriptPath, 'create', file1, 'hello'], { encoding: 'utf8' }).status,
      0
    );
    assert.equal(
      spawnSync(process.execPath, [scriptPath, 'append', file1, ' world'], { encoding: 'utf8' }).status,
      0
    );
    const readOut = spawnSync(process.execPath, [scriptPath, 'read', file1], { encoding: 'utf8' });
    assert.equal(readOut.status, 0);
    assert.equal(readOut.stdout.trim(), 'hello world');

    assert.equal(
      spawnSync(process.execPath, [scriptPath, 'rename', file1, file2], { encoding: 'utf8' }).status,
      0
    );
    assert.equal(fs.existsSync(file2), true);

    assert.equal(
      spawnSync(process.execPath, [scriptPath, 'delete', file2], { encoding: 'utf8' }).status,
      0
    );
    assert.equal(fs.existsSync(file2), false);
  } finally {
    fs.rmSync(cliDir, { recursive: true, force: true });
  }
});
