'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const { CustomEventEmitter, GreeterEmitter } = require('./1-custom-event-emitter');
const { DOMEvent, DOMElement, DOMDocument } = require('./2-dom-event-simulation');
const {
  runScenario2InsideIO,
  runScenario3InterCallbackMicrotasks,
  renderArchitectureDiagram,
  renderScenario,
} = require('./3-event-loop-visualizer');
const {
  createFile,
  readFile,
  getFileInfo,
  appendToFile,
  updateFile,
  renameFile,
  deleteFile,
  runSyncCrudSample,
} = require('./4-fs-crud');

test('Task 1: CustomEventEmitter supports on, once, off, emit, and inspection', () => {
  const emitter = new CustomEventEmitter();
  const calls = [];

  const persistent = (val) => calls.push(`on:${val}`);
  const single = (val) => calls.push(`once:${val}`);

  emitter.on('greet', persistent);
  emitter.once('greet', single);

  assert.equal(emitter.listenerCount('greet'), 2);
  assert.deepEqual(emitter.eventNames(), ['greet']);

  assert.equal(emitter.emit('greet', 'A'), true);
  assert.deepEqual(calls, ['on:A', 'once:A']);
  assert.equal(emitter.listenerCount('greet'), 1);

  assert.equal(emitter.emit('greet', 'B'), true);
  assert.deepEqual(calls, ['on:A', 'once:A', 'on:B']);

  emitter.off('greet', persistent);
  assert.equal(emitter.emit('greet', 'C'), false);
  assert.equal(emitter.listenerCount('greet'), 0);
  assert.deepEqual(emitter.eventNames(), []);
});

test('Task 1: CustomEventEmitter removes once listener before invocation and handles self-removal', () => {
  const emitter = new CustomEventEmitter();
  let countDuringEmit = null;

  emitter.once('ping', () => {
    countDuringEmit = emitter.listenerCount('ping');
  });
  emitter.emit('ping');
  assert.equal(countDuringEmit, 0);

  const fnA = () => emitter.off('step', fnA);
  let ranB = false;
  const fnB = () => {
    ranB = true;
  };
  emitter.on('step', fnA).on('step', fnB);
  emitter.emit('step');
  assert.equal(ranB, true);
  assert.equal(emitter.listenerCount('step'), 1);

  assert.throws(() => emitter.on('bad', 'not-a-function'), TypeError);
});

test('Task 1: GreeterEmitter triggers greet and exit events', () => {
  const logs = [];
  const emitter = new GreeterEmitter({ log: (line) => logs.push(line) });

  assert.equal(emitter.greet('Ashutosh'), true);
  assert.equal(emitter.exited, false);
  assert.ok(logs.some((line) => line.includes('[once:greet]') && line.includes('Ashutosh')));
  assert.ok(logs.some((line) => line.includes('[greet] Hello, Ashutosh!')));

  assert.equal(emitter.exit('Test complete', 0), true);
  assert.equal(emitter.exited, true);
  assert.equal(emitter.exitCode, 0);
  assert.ok(logs.some((line) => line.includes('[exit]') && line.includes('Test complete')));
});

test('Task 1: CLI supports greet, exit, and interactive stdin commands', () => {
  const scriptPath = path.join(__dirname, '1-custom-event-emitter.js');

  const greetRun = spawnSync(process.execPath, [scriptPath, 'greet', 'World'], {
    encoding: 'utf8',
  });
  assert.equal(greetRun.status, 0);
  assert.match(greetRun.stdout, /Hello, World!/);

  const interactiveRun = spawnSync(process.execPath, [scriptPath, '--interactive'], {
    input: 'greet Ada\nexit Done\n',
    encoding: 'utf8',
  });
  assert.equal(interactiveRun.status, 0);
  assert.match(interactiveRun.stdout, /Hello, Ada!/);
  assert.match(interactiveRun.stdout, /Shutting down \(code=0\): Done/);
});

test('Task 2: DOMEvent propagates through capture, target, and bubble phases', () => {
  const doc = new DOMDocument();
  const container = new DOMElement('div', { id: 'container' });
  const button = new DOMElement('button', { id: 'btn' });
  doc.appendChild(container);
  container.appendChild(button);

  const trace = [];
  doc.addEventListener('click', (e) => trace.push(`doc:cap:${e.eventPhase}:${e.currentTarget.label}`), true);
  container.addEventListener('click', (e) => trace.push(`div:cap:${e.eventPhase}`), { capture: true });
  button.addEventListener('click', (e) => trace.push(`btn:target:${e.eventPhase}:${e.target === button}`));
  container.addEventListener('click', (e) => trace.push(`div:bub:${e.eventPhase}`));
  doc.addEventListener('click', (e) => trace.push(`doc:bub:${e.eventPhase}`));

  const event = new DOMEvent('click', { bubbles: true });
  button.dispatchEvent(event);

  assert.deepEqual(trace, [
    `doc:cap:${DOMEvent.CAPTURING_PHASE}:#document`,
    `div:cap:${DOMEvent.CAPTURING_PHASE}`,
    `btn:target:${DOMEvent.AT_TARGET}:true`,
    `div:bub:${DOMEvent.BUBBLING_PHASE}`,
    `doc:bub:${DOMEvent.BUBBLING_PHASE}`,
  ]);
  assert.equal(event.eventPhase, DOMEvent.NONE);
  assert.equal(event.currentTarget, null);
});

test('Task 2: stopPropagation, stopImmediatePropagation, preventDefault, and once semantics', () => {
  const doc = new DOMDocument();
  const form = new DOMElement('form', {
    id: 'f',
    defaultAction: () => {
      defaultCalls += 1;
    },
  });
  const btn = new DOMElement('button', { id: 'b' });
  doc.appendChild(form);
  form.appendChild(btn);

  let defaultCalls = 0;
  let docBubbled = false;
  doc.addEventListener('click', () => {
    docBubbled = true;
  });

  form.addEventListener('click', (e) => {
    e.stopPropagation();
  });

  btn.click();
  assert.equal(docBubbled, false);

  let secondListenerRan = false;
  let onceSkippedRan = false;
  btn.addEventListener('custom', (e) => {
    e.stopImmediatePropagation();
  });
  btn.addEventListener('custom', () => {
    secondListenerRan = true;
  });
  btn.addEventListener(
    'custom',
    () => {
      onceSkippedRan = true;
    },
    { once: true }
  );

  btn.dispatchEvent(new DOMEvent('custom', { bubbles: true }));
  assert.equal(secondListenerRan, false);
  assert.equal(onceSkippedRan, false);
  // Because stopImmediatePropagation prevented the once listener from running, it remains registered.
  assert.equal(btn.listenerCount('custom'), 3);

  form.addEventListener('submit', (e) => e.preventDefault(), { once: true });
  assert.equal(form.submit(), false);
  assert.equal(defaultCalls, 0);
  assert.equal(form.submit(), true);
  assert.equal(defaultCalls, 1);
});

test('Task 2: appendChild reparents nodes and removeEventListener deduplicates properly', () => {
  const parentA = new DOMElement('div', { id: 'a' });
  const parentB = new DOMElement('div', { id: 'b' });
  const child = new DOMElement('span', { id: 'c' });

  parentA.appendChild(child);
  assert.equal(parentA.children.length, 1);
  parentB.appendChild(child);
  assert.equal(parentA.children.length, 0);
  assert.equal(parentB.children.length, 1);
  assert.equal(child.parentNode, parentB);

  let hits = 0;
  const handler = () => {
    hits += 1;
  };
  child.addEventListener('ping', handler);
  child.addEventListener('ping', handler);
  assert.equal(child.listenerCount('ping'), 1);

  child.dispatchEvent(new DOMEvent('ping'));
  assert.equal(hits, 1);

  child.removeEventListener('ping', handler);
  assert.equal(child.listenerCount('ping'), 0);
});

test('Task 3: Event loop scenarios match exact Node.js queue & phase guarantees', async () => {
  // Run Scenario 1 from a fresh top-level call stack (outside node:test's async microtask wrapper).
  const s1Run = spawnSync(
    process.execPath,
    [
      '-e',
      "require('./3-event-loop-visualizer').runScenario1TopLevel().then((r) => console.log(JSON.stringify(r.records)))",
    ],
    { cwd: __dirname, encoding: 'utf8' }
  );
  assert.equal(s1Run.status, 0);
  const s1Records = JSON.parse(s1Run.stdout.trim());
  assert.equal(s1Records.length, 8);
  const s1Apis = s1Records.map((r) => r.api);
  assert.equal(s1Apis[0], 'sync');
  assert.equal(s1Apis[1], 'sync');
  assert.equal(s1Apis[2], 'process.nextTick');
  assert.equal(s1Apis[3], 'process.nextTick');
  assert.equal(s1Apis[4], 'Promise.then');
  assert.equal(s1Apis[7], 'setTimeout(30)');

  const s2 = await runScenario2InsideIO();
  assert.deepEqual(
    s2.records.map((r) => r.api),
    ['fs.readFile', 'process.nextTick', 'Promise.then', 'setImmediate', 'setTimeout(0)']
  );

  const s3 = await runScenario3InterCallbackMicrotasks();
  assert.deepEqual(
    s3.records.map((r) => r.api),
    [
      'fs.readFile',
      'setImmediate #1',
      'process.nextTick',
      'Promise.then',
      'setImmediate #2',
      'setTimeout #1',
      'process.nextTick',
      'Promise.then',
      'setTimeout #2',
    ]
  );

  const diagram = renderArchitectureDiagram(false);
  assert.match(diagram, /process\.nextTick/);
  assert.match(diagram, /setImmediate/);

  const table = renderScenario(s2, false);
  assert.match(table, /Execution Flow:/);
  assert.match(table, /Poll\(IO\)/);

  const cliRun = spawnSync(process.execPath, [path.join(__dirname, '3-event-loop-visualizer.js')], {
    encoding: 'utf8',
  });
  assert.equal(cliRun.status, 0);
  assert.match(cliRun.stdout, /Scenario 1:/);
  assert.match(cliRun.stdout, /Scenario 2:/);
  assert.match(cliRun.stdout, /Scenario 3:/);
});

test('Task 4: File CRUD operations create, read, update, rename, and delete cleanly', async () => {
  const tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'fs-crud-test-'));
  const fileA = path.join(tempDir, 'nested', 'item.txt');
  const fileB = path.join(tempDir, 'nested', 'renamed.txt');

  try {
    await createFile(fileA, 'alpha');
    assert.equal(await readFile(fileA), 'alpha');
    await assert.rejects(() => createFile(fileA, 'dup'), { code: 'EEXIST' });

    const appended = await appendToFile(fileA, '-beta');
    assert.equal(appended, 'alpha-beta');

    const updated = await updateFile(fileA, (text) => text.toUpperCase());
    assert.equal(updated, 'ALPHA-BETA');

    await renameFile(fileA, fileB);
    assert.equal((await getFileInfo(fileA)).exists, false);
    assert.equal(await readFile(fileB), 'ALPHA-BETA');

    assert.equal(await deleteFile(fileB), true);
    assert.equal(await deleteFile(fileB, { force: true }), false);
    await assert.rejects(() => readFile(fileB), { code: 'ENOENT' });

    const syncRes = runSyncCrudSample(tempDir);
    assert.equal(syncRes.deleted, true);
    assert.match(syncRes.content, /Line 1 \(sync create\)/);
  } finally {
    await fsp.rm(tempDir, { recursive: true, force: true });
  }
});

test('Task 4: File CRUD CLI demo and subcommands work end-to-end', () => {
  const scriptPath = path.join(__dirname, '4-fs-crud.js');
  const demoRun = spawnSync(process.execPath, [scriptPath], { encoding: 'utf8' });
  assert.equal(demoRun.status, 0);
  assert.match(demoRun.stdout, /\[CREATE\]/);
  assert.match(demoRun.stdout, /\[READ\]/);
  assert.match(demoRun.stdout, /\[APPEND\]/);
  assert.match(demoRun.stdout, /\[UPDATE\]/);
  assert.match(demoRun.stdout, /\[RENAME\]/);
  assert.match(demoRun.stdout, /\[DELETE\]/);

  const cliDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fs-crud-cli-'));
  const cliFile = path.join(cliDir, 'cli.txt');
  try {
    const createOut = spawnSync(process.execPath, [scriptPath, 'create', cliFile, 'hello'], {
      encoding: 'utf8',
    });
    assert.equal(createOut.status, 0);

    const readOut = spawnSync(process.execPath, [scriptPath, 'read', cliFile], {
      encoding: 'utf8',
    });
    assert.equal(readOut.status, 0);
    assert.equal(readOut.stdout.trim(), 'hello');

    const delOut = spawnSync(process.execPath, [scriptPath, 'delete', cliFile], {
      encoding: 'utf8',
    });
    assert.equal(delOut.status, 0);
    assert.equal(fs.existsSync(cliFile), false);
  } finally {
    fs.rmSync(cliDir, { recursive: true, force: true });
  }
});
