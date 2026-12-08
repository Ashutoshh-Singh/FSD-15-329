'use strict';

const readline = require('readline');

/**
 * Custom EventEmitter implementation supporting on, once, off, emit,
 * listener inspection, and chained listener registration.
 */
class CustomEventEmitter {
  constructor() {
    /** @type {Map<string | symbol, Array<{ listener: Function, once: boolean }>>} */
    this._events = new Map();
  }

  /**
   * Validates that a listener is callable before registering or removing it.
   * @param {Function} listener
   */
  _assertListener(listener) {
    if (typeof listener !== 'function') {
      throw new TypeError(`Expected listener to be a function, received ${typeof listener}`);
    }
  }

  /**
   * Registers a persistent listener for the given event.
   * @param {string | symbol} eventName
   * @param {Function} listener
   * @returns {this}
   */
  on(eventName, listener) {
    this._assertListener(listener);
    const list = this._events.get(eventName) || [];
    list.push({ listener, once: false });
    this._events.set(eventName, list);
    return this;
  }

  /**
   * Alias for `on(eventName, listener)`.
   * @param {string | symbol} eventName
   * @param {Function} listener
   * @returns {this}
   */
  addListener(eventName, listener) {
    return this.on(eventName, listener);
  }

  /**
   * Registers a one-time listener that is removed before execution on first emit.
   * @param {string | symbol} eventName
   * @param {Function} listener
   * @returns {this}
   */
  once(eventName, listener) {
    this._assertListener(listener);
    const list = this._events.get(eventName) || [];
    list.push({ listener, once: true });
    this._events.set(eventName, list);
    return this;
  }

  /**
   * Removes the most recently matching registration of `listener` for `eventName`.
   * @param {string | symbol} eventName
   * @param {Function} listener
   * @returns {this}
   */
  off(eventName, listener) {
    this._assertListener(listener);
    const list = this._events.get(eventName);
    if (!list) return this;

    // Search backward to match Node's EventEmitter removal order for duplicate listeners.
    for (let i = list.length - 1; i >= 0; i -= 1) {
      if (list[i].listener === listener) {
        list.splice(i, 1);
        break;
      }
    }

    if (list.length === 0) {
      this._events.delete(eventName);
    }
    return this;
  }

  /**
   * Alias for `off(eventName, listener)`.
   * @param {string | symbol} eventName
   * @param {Function} listener
   * @returns {this}
   */
  removeListener(eventName, listener) {
    return this.off(eventName, listener);
  }

  /**
   * Removes all listeners for a specific event, or all events if omitted.
   * @param {string | symbol} [eventName]
   * @returns {this}
   */
  removeAllListeners(eventName) {
    if (eventName === undefined) {
      this._events.clear();
    } else {
      this._events.delete(eventName);
    }
    return this;
  }

  /**
   * Synchronously invokes all registered listeners for `eventName`.
   * @param {string | symbol} eventName
   * @param {...any} args
   * @returns {boolean} True if at least one listener was invoked.
   */
  emit(eventName, ...args) {
    const list = this._events.get(eventName);
    if (!list || list.length === 0) return false;

    const snapshot = [...list];
    const remaining = list.filter((entry) => !entry.once);
    if (remaining.length === 0) {
      this._events.delete(eventName);
    } else {
      this._events.set(eventName, remaining);
    }

    for (const entry of snapshot) {
      entry.listener.apply(this, args);
    }
    return true;
  }

  /**
   * Returns the number of listeners currently registered for `eventName`.
   * @param {string | symbol} eventName
   * @returns {number}
   */
  listenerCount(eventName) {
    const list = this._events.get(eventName);
    return list ? list.length : 0;
  }

  /**
   * Lists all event names that currently have registered listeners.
   * @returns {Array<string | symbol>}
   */
  eventNames() {
    return [...this._events.keys()];
  }
}

/**
 * Specialized emitter supporting "greet" and "exit" application lifecycle events.
 */
class GreeterEmitter extends CustomEventEmitter {
  /**
   * @param {object} [options]
   * @param {(line: string) => void} [options.log]
   * @param {(code: number) => void} [options.onProcessExit]
   */
  constructor(options = {}) {
    super();
    this.exited = false;
    this.exitCode = null;
    this._log = options.log || ((msg) => console.log(msg));
    this._onProcessExit = options.onProcessExit || null;

    this.once('greet', ({ name }) => {
      this._log(`[once:greet] First greeting initialized for ${name}.`);
    });

    this.on('greet', ({ name, time }) => {
      this._log(`[greet] Hello, ${name}! (at ${time})`);
    });

    this.on('exit', ({ reason, code }) => {
      this.exited = true;
      this.exitCode = code;
      this._log(`[exit] Shutting down (code=${code}): ${reason}`);
      if (typeof this._onProcessExit === 'function') {
        this._onProcessExit(code);
      }
    });
  }

  /**
   * Triggers the "greet" event for a given name.
   * @param {string} [name='World']
   * @returns {boolean}
   */
  greet(name = 'World') {
    const cleanName = String(name).trim() || 'World';
    return this.emit('greet', {
      name: cleanName,
      time: new Date().toISOString(),
    });
  }

  /**
   * Triggers the "exit" event with an optional reason and exit code.
   * @param {string} [reason='User requested exit']
   * @param {number} [code=0]
   * @returns {boolean}
   */
  exit(reason = 'User requested exit', code = 0) {
    return this.emit('exit', { reason, code });
  }
}

/**
 * Runs an interactive CLI prompt where the user can trigger "greet" or "exit".
 * @param {GreeterEmitter} emitter
 */
function startInteractiveCli(emitter) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: 'event> ',
  });

  console.log('Interactive Custom EventEmitter CLI');
  console.log('Commands: "greet [name]" or "exit [reason]"');
  rl.prompt();

  rl.on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed) {
      rl.prompt();
      return;
    }

    const [command, ...rest] = trimmed.split(/\s+/);
    const argument = rest.join(' ');

    if (command.toLowerCase() === 'greet') {
      emitter.greet(argument || 'Developer');
      rl.prompt();
    } else if (command.toLowerCase() === 'exit') {
      emitter.exit(argument || 'Exited via interactive CLI', 0);
      rl.close();
    } else {
      console.log(`Unknown command "${command}". Try "greet Alice" or "exit".`);
      rl.prompt();
    }
  });
}

/**
 * Runs a self-contained demonstration of CustomEventEmitter and GreeterEmitter.
 */
function runDemo() {
  console.log('=== Task 1: Custom EventEmitter ("greet" & "exit") ===\n');

  const app = new GreeterEmitter();

  const auditGreet = ({ name }) => {
    console.log(`[audit] Recorded greet event for "${name}".`);
  };
  app.on('greet', auditGreet);

  console.log('1) Emitting "greet" for Alice (runs once-listener + persistent + audit):');
  app.greet('Alice');

  console.log('\n2) Removing audit listener via off(), then emitting "greet" for Bob:');
  app.off('greet', auditGreet);
  app.greet('Bob');

  console.log(`\nActive events: [${app.eventNames().join(', ')}]`);
  console.log(`Remaining "greet" listeners: ${app.listenerCount('greet')}`);

  console.log('\n3) Emitting "exit":');
  app.exit('Demo completed cleanly', 0);

  console.log('\nTip: Run with "--interactive" (-i) or pass "greet <name>" / "exit" as CLI args.');
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.includes('--interactive') || args.includes('-i')) {
    const interactiveApp = new GreeterEmitter();
    startInteractiveCli(interactiveApp);
  } else if (args[0] === 'greet') {
    const app = new GreeterEmitter();
    app.greet(args.slice(1).join(' ') || 'Developer');
  } else if (args[0] === 'exit') {
    const app = new GreeterEmitter({
      onProcessExit: (code) => {
        process.exitCode = code;
      },
    });
    app.exit(args.slice(1).join(' ') || 'CLI exit command', 0);
  } else {
    runDemo();
  }
}

module.exports = {
  CustomEventEmitter,
  GreeterEmitter,
  startInteractiveCli,
};
