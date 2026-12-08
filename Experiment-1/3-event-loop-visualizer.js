'use strict';

const fs = require('fs');

const LANES = [
  { key: 'SYNC', label: 'SYNC', color: '\x1b[37m' },
  { key: 'NEXT_TICK', label: 'nextTick', color: '\x1b[35m' },
  { key: 'MICROTASK', label: 'Promise', color: '\x1b[36m' },
  { key: 'TIMERS', label: 'Timers', color: '\x1b[33m' },
  { key: 'POLL', label: 'Poll(IO)', color: '\x1b[32m' },
  { key: 'CHECK', label: 'Check', color: '\x1b[34m' },
];

const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';
const DIM = '\x1b[2m';

/**
 * Checks whether ANSI colors should be emitted on stdout.
 * @returns {boolean}
 */
function supportsColor() {
  return Boolean(process.stdout.isTTY && !process.env.NO_COLOR);
}

/**
 * Creates an execution timeline recorder for one event-loop scenario.
 * @param {number} expectedCount
 */
function createScenarioRecorder(expectedCount) {
  const startNs = process.hrtime.bigint();
  /** @type {Array<{ step: number, elapsedMs: string, api: string, lane: string, task: string }>} */
  const records = [];
  let resolveDone;
  const done = new Promise((resolve) => {
    resolveDone = resolve;
  });

  const record = (lane, api, task) => {
    const elapsedMs = Number(process.hrtime.bigint() - startNs) / 1e6;
    records.push({
      step: records.length + 1,
      elapsedMs: elapsedMs.toFixed(3),
      api,
      lane,
      task,
    });
    if (records.length === expectedCount) {
      resolveDone(records);
    }
  };

  return { record, done, records };
}

/**
 * Scenario 1: Top-level synchronous code, nextTick (with nesting), Promise, setTimeout, and setImmediate.
 * @returns {Promise<{ title: string, note: string, records: Array<any> }>}
 */
async function runScenario1TopLevel() {
  const { record, done } = createScenarioRecorder(8);

  record('SYNC', 'sync', 'Main script start');

  setTimeout(() => {
    record('TIMERS', 'setTimeout(0)', 'Timer callback (0ms -> 1ms floor)');
  }, 0);

  setTimeout(() => {
    record('TIMERS', 'setTimeout(30)', 'Delayed timer callback (30ms)');
  }, 30);

  setImmediate(() => {
    record('CHECK', 'setImmediate', 'Immediate callback (Check phase)');
  });

  Promise.resolve().then(() => {
    record('MICROTASK', 'Promise.then', 'Promise microtask');
  });

  process.nextTick(() => {
    record('NEXT_TICK', 'process.nextTick', 'nextTick #1 (drains first)');
    process.nextTick(() => {
      record('NEXT_TICK', 'process.nextTick', 'nextTick #2 (nested drains before Promise)');
    });
  });

  record('SYNC', 'sync', 'Main script end');

  const records = await done;
  return {
    title: 'Scenario 1: Top-Level Execution (Call Stack -> nextTick -> Promise -> Event Loop)',
    note:
      'Note: At top-level, setTimeout(0) (clamped to 1ms) vs setImmediate order is non-deterministic ' +
      'and depends on startup/event-loop preparation timing.',
    records,
  };
}

/**
 * Scenario 2: Inside an I/O callback (Poll phase), setImmediate ALWAYS runs before setTimeout(0).
 * @returns {Promise<{ title: string, note: string, records: Array<any> }>}
 */
async function runScenario2InsideIO() {
  const { record, done } = createScenarioRecorder(5);

  fs.readFile(__filename, 'utf8', () => {
    record('POLL', 'fs.readFile', 'I/O callback running in Poll phase');

    setTimeout(() => {
      record('TIMERS', 'setTimeout(0)', 'Runs on NEXT loop turn (Timers phase)');
    }, 0);

    setImmediate(() => {
      record('CHECK', 'setImmediate', 'Runs IMMEDIATELY after Poll (Check phase)');
    });

    Promise.resolve().then(() => {
      record('MICROTASK', 'Promise.then', 'Microtask after nextTick');
    });

    process.nextTick(() => {
      record('NEXT_TICK', 'process.nextTick', 'nextTick right after Poll callback');
    });
  });

  const records = await done;
  return {
    title: 'Scenario 2: Inside an I/O Callback (Deterministic Poll -> Check -> Next Timers)',
    note:
      'Inside fs.readFile (Poll phase), process.nextTick & Promises drain immediately, then Check ' +
      '(setImmediate) ALWAYS executes before looping around to Timers (setTimeout(0)).',
    records,
  };
}

/**
 * Scenario 3: Shows nextTick and Promise microtasks draining between individual callbacks in a phase.
 * @returns {Promise<{ title: string, note: string, records: Array<any> }>}
 */
async function runScenario3InterCallbackMicrotasks() {
  const { record, done } = createScenarioRecorder(9);

  fs.readFile(__filename, 'utf8', () => {
    record('POLL', 'fs.readFile', 'Schedule 2 immediates & 2 timers from Poll');

    setImmediate(() => {
      record('CHECK', 'setImmediate #1', 'First immediate');
      process.nextTick(() => {
        record('NEXT_TICK', 'process.nextTick', 'nextTick scheduled inside immediate #1');
      });
      Promise.resolve().then(() => {
        record('MICROTASK', 'Promise.then', 'Promise scheduled inside immediate #1');
      });
    });

    setImmediate(() => {
      record('CHECK', 'setImmediate #2', 'Second immediate (after I1 microtasks)');
    });

    setTimeout(() => {
      record('TIMERS', 'setTimeout #1', 'First timer');
      process.nextTick(() => {
        record('NEXT_TICK', 'process.nextTick', 'nextTick scheduled inside timer #1');
      });
      Promise.resolve().then(() => {
        record('MICROTASK', 'Promise.then', 'Promise scheduled inside timer #1');
      });
    }, 0);

    setTimeout(() => {
      record('TIMERS', 'setTimeout #2', 'Second timer (after T1 microtasks)');
    }, 0);
  });

  const records = await done;
  return {
    title: 'Scenario 3: Microtask & nextTick Draining Between Callbacks',
    note:
      'In Node.js (v11+), process.nextTick and Promise microtasks drain immediately after EACH ' +
      'callback before the next callback in the same phase runs.',
    records,
  };
}

/**
 * Renders the static Node.js Event Loop phase architecture diagram.
 * @param {boolean} useColor
 * @returns {string}
 */
function renderArchitectureDiagram(useColor) {
  const b = useColor ? BOLD : '';
  const d = useColor ? DIM : '';
  const r = useColor ? RESET : '';
  return [
    `${b}Node.js Event Loop Architecture${r}`,
    '  +-------------------------------------------------------------------+',
    '  | 1. Synchronous Call Stack (top-level code / current callback)     |',
    '  +-------------------------------------------------------------------+',
    '                                   |',
    '                                   v',
    '  +-------------------------------------------------------------------+',
    '  | Microtask Checkpoint (runs after Call Stack & after EACH callback)|',
    '  |   (a) process.nextTick queue (drains completely first)            |',
    '  |   (b) Promise / queueMicrotask queue (drains next)                |',
    '  +-------------------------------------------------------------------+',
    '                                   |',
    '                                   v',
    '  +--> [ Timers ] --------> [ Pending ] ------> [ Idle / Prepare ] ---+',
    '  |    setTimeout /          deferred TCP/       internal             |',
    '  |    setInterval           I/O errors                               |',
    '  |                                                                   v',
    '  +--- [ Close ] <--------- [ Check ] <-------- [ Poll (I/O) ] <------+',
    '       socket.close          setImmediate        fs.readFile, net I/O',
    `${d}  (Microtask Checkpoint executes between every callback and every phase)${r}`,
  ].join('\n');
}

/**
 * Formats a scenario's execution trace as a phase-lane matrix and flow summary.
 * @param {{ title: string, note: string, records: Array<any> }} scenario
 * @param {boolean} [useColor=false]
 * @returns {string}
 */
function renderScenario(scenario, useColor = false) {
  const b = useColor ? BOLD : '';
  const d = useColor ? DIM : '';
  const r = useColor ? RESET : '';

  const taskWidth = Math.max(
    28,
    ...scenario.records.map((rec) => rec.task.length)
  );
  const apiWidth = Math.max(
    16,
    ...scenario.records.map((rec) => rec.api.length)
  );

  const center = (text, width) => {
    const padLeft = Math.floor((width - text.length) / 2);
    return ' '.repeat(padLeft) + text + ' '.repeat(width - text.length - padLeft);
  };

  const laneHeaders = LANES.map((lane) => center(lane.label, 9)).join('|');
  const header =
    `Step | ${'Time(ms)'.padStart(8)} | ${'API'.padEnd(apiWidth)} | ${'Task'.padEnd(taskWidth)} |${laneHeaders}`;
  const divider =
    `-----+----------+${'-'.repeat(apiWidth + 2)}+${'-'.repeat(taskWidth + 2)}+` +
    LANES.map(() => '---------').join('+');

  const rows = scenario.records.map((rec) => {
    const stepStr = String(rec.step).padStart(3).padEnd(4);
    const timeStr = rec.elapsedMs.padStart(8);
    const apiStr = rec.api.padEnd(apiWidth);
    const taskStr = rec.task.padEnd(taskWidth);
    const cells = LANES.map((lane) => {
      if (lane.key !== rec.lane) return '         ';
      const marker = '  [*]    ';
      return useColor ? `${lane.color}${b}${marker}${r}` : marker;
    }).join('|');

    return `${stepStr} | ${timeStr} | ${apiStr} | ${taskStr} |${cells}`;
  });

  const phaseFlow = scenario.records
    .map((rec) => {
      const laneInfo = LANES.find((l) => l.key === rec.lane);
      const label = laneInfo ? laneInfo.label : rec.lane;
      return `${rec.step}.${label}`;
    })
    .join(' -> ');

  return [
    `${b}${scenario.title}${r}`,
    `${d}${scenario.note}${r}`,
    '',
    header,
    divider,
    ...rows,
    '',
    `${b}Execution Flow:${r} ${phaseFlow}`,
  ].join('\n');
}

/**
 * Runs all three scenarios sequentially on clean loop turns so logs never interleave.
 */
async function runVisualizer() {
  const useColor = supportsColor();
  console.log('=== Task 3: Node.js Event Loop Visualizer ===\n');
  console.log(renderArchitectureDiagram(useColor));
  console.log('\n' + '='.repeat(78) + '\n');

  const scenarios = [runScenario1TopLevel, runScenario2InsideIO, runScenario3InterCallbackMicrotasks];

  for (let i = 0; i < scenarios.length; i += 1) {
    const result = await scenarios[i]();
    console.log(renderScenario(result, useColor));
    if (i < scenarios.length - 1) {
      console.log('\n' + '-'.repeat(78) + '\n');
      // Yield onto a fresh timer turn so the next scenario starts cleanly.
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }
}

if (require.main === module) {
  runVisualizer().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}

module.exports = {
  LANES,
  runScenario1TopLevel,
  runScenario2InsideIO,
  runScenario3InterCallbackMicrotasks,
  renderArchitectureDiagram,
  renderScenario,
  runVisualizer,
};
