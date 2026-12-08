# Experiment 1 — Node.js Events & Event Loop

Three Node.js programs implementing custom event emission, DOM-style event propagation using Node's `events` module, and live event loop visualization.

## Files

- `1-custom-event-emitter.js`: Custom `CustomEventEmitter` class (`on`, `once`, `off`, `emit`, `listenerCount`, `eventNames`) and `GreeterEmitter` supporting `"greet"` and `"exit"` events (demo, CLI argument, and interactive prompt modes).
- `2-dom-event-simulation.js`: DOM-like `DOMEvent`, `DOMNode`, `DOMElement`, and `DOMDocument` backed by Node's `events.EventEmitter`, implementing capture/target/bubble phases, `stopPropagation()`, `stopImmediatePropagation()`, `preventDefault()`, `{ capture, once }`, and default actions.
- `3-event-loop-visualizer.js`: Live tracer and terminal phase-lane visualizer comparing synchronous execution, `process.nextTick`, `Promise.then`, `fs.readFile` (Poll), `setImmediate` (Check), and `setTimeout` (Timers).
- `4-fs-crud.js`: Asynchronous (`fs/promises`) and synchronous (`fs.*Sync`) file CRUD operations (`createFile`, `readFile`, `getFileInfo`, `appendToFile`, `updateFile`, `renameFile`, `deleteFile`) with demo and CLI modes.
- `event-loop-visualizer.html`: Self-contained interactive browser visualizer stepping through the same three event loop scenarios.
- `test.js`: Automated test suite using Node's built-in `node:test` runner.

## Usage

```powershell
cd Experiment-1

# Run Task 1 (demo, CLI args, or interactive mode)
node 1-custom-event-emitter.js
node 1-custom-event-emitter.js greet Alice
node 1-custom-event-emitter.js exit
node 1-custom-event-emitter.js --interactive

# Run Task 2
node 2-dom-event-simulation.js

# Run Task 3
node 3-event-loop-visualizer.js

# Run Task 4 (demo or CLI CRUD commands)
node 4-fs-crud.js

# Run tests
npm test
```
