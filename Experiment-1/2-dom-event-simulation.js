'use strict';

const { EventEmitter } = require('events');

/**
 * Simulated DOM Event matching standard propagation and cancellation properties.
 */
class DOMEvent {
  static NONE = 0;
  static CAPTURING_PHASE = 1;
  static AT_TARGET = 2;
  static BUBBLING_PHASE = 3;

  /**
   * @param {string} type
   * @param {object} [options]
   * @param {boolean} [options.bubbles=false]
   * @param {boolean} [options.cancelable=false]
   * @param {any} [options.detail=null]
   */
  constructor(type, options = {}) {
    if (!type || typeof type !== 'string') {
      throw new TypeError('DOMEvent type must be a non-empty string');
    }

    this.type = type;
    this.bubbles = Boolean(options.bubbles);
    this.cancelable = Boolean(options.cancelable);
    this.detail = options.detail ?? null;
    this.target = null;
    this.currentTarget = null;
    this.eventPhase = DOMEvent.NONE;
    this.defaultPrevented = false;
    this.timeStamp = Date.now();

    this._propagationStopped = false;
    this._immediatePropagationStopped = false;
  }

  /**
   * Stops the event from propagating further down (capture) or up (bubble) the DOM tree.
   */
  stopPropagation() {
    this._propagationStopped = true;
  }

  /**
   * Stops remaining listeners on the current element as well as further tree propagation.
   */
  stopImmediatePropagation() {
    this._immediatePropagationStopped = true;
    this._propagationStopped = true;
  }

  /**
   * Cancels the element's default action when the event is cancelable.
   */
  preventDefault() {
    if (this.cancelable) {
      this.defaultPrevented = true;
    }
  }
}

/**
 * Normalizes DOM addEventListener / removeEventListener options.
 * @param {boolean | { capture?: boolean, once?: boolean }} [options]
 * @returns {{ capture: boolean, once: boolean }}
 */
function normalizeListenerOptions(options) {
  if (typeof options === 'boolean') {
    return { capture: options, once: false };
  }
  return {
    capture: Boolean(options && options.capture),
    once: Boolean(options && options.once),
  };
}

/**
 * Base DOM node backed by Node.js EventEmitter instances for capture and bubble phases.
 */
class DOMNode {
  /**
   * @param {string} nodeName
   */
  constructor(nodeName) {
    this.nodeName = nodeName;
    /** @type {DOMNode | null} */
    this.parentNode = null;
    /** @type {DOMNode[]} */
    this.children = [];

    this._captureBucket = {
      emitter: new EventEmitter(),
      registry: new Map(),
    };
    this._bubbleBucket = {
      emitter: new EventEmitter(),
      registry: new Map(),
    };
  }

  /**
   * Returns a human-readable descriptor for logging.
   * @returns {string}
   */
  get label() {
    return this.nodeName;
  }

  /**
   * Selects the capture or bubble EventEmitter bucket.
   * @param {boolean} capture
   */
  _getBucket(capture) {
    return capture ? this._captureBucket : this._bubbleBucket;
  }

  /**
   * Attaches a child node to this node, detaching it from any previous parent first.
   * @template {DOMNode} T
   * @param {T} child
   * @returns {T}
   */
  appendChild(child) {
    if (!(child instanceof DOMNode)) {
      throw new TypeError('Child must be an instance of DOMNode');
    }
    if (child === this) {
      throw new Error('A DOMNode cannot be appended to itself');
    }
    if (child.parentNode) {
      child.parentNode.removeChild(child);
    }
    child.parentNode = this;
    this.children.push(child);
    return child;
  }

  /**
   * Detaches a child node from this node.
   * @template {DOMNode} T
   * @param {T} child
   * @returns {T}
   */
  removeChild(child) {
    const index = this.children.indexOf(child);
    if (index === -1) {
      throw new Error('The node to be removed is not a child of this node');
    }
    this.children.splice(index, 1);
    child.parentNode = null;
    return child;
  }

  /**
   * Registers an event listener via Node's EventEmitter for capture or bubble phase.
   * Duplicate (type, listener, capture) entries are ignored to match DOM semantics.
   * @param {string} type
   * @param {(event: DOMEvent) => void} listener
   * @param {boolean | { capture?: boolean, once?: boolean }} [options=false]
   */
  addEventListener(type, listener, options = false) {
    if (typeof listener !== 'function') {
      throw new TypeError('Event listener must be a function');
    }

    const { capture, once } = normalizeListenerOptions(options);
    const bucket = this._getBucket(capture);
    let typeMap = bucket.registry.get(type);
    if (!typeMap) {
      typeMap = new Map();
      bucket.registry.set(type, typeMap);
    }

    if (typeMap.has(listener)) return;

    const wrapped = (event) => {
      if (event._immediatePropagationStopped) return;
      if (once) {
        this.removeEventListener(type, listener, { capture });
      }
      listener.call(this, event);
    };

    typeMap.set(listener, wrapped);
    bucket.emitter.on(type, wrapped);
  }

  /**
   * Removes a previously registered listener for the specified phase.
   * @param {string} type
   * @param {(event: DOMEvent) => void} listener
   * @param {boolean | { capture?: boolean }} [options=false]
   */
  removeEventListener(type, listener, options = false) {
    const { capture } = normalizeListenerOptions(options);
    const bucket = this._getBucket(capture);
    const typeMap = bucket.registry.get(type);
    if (!typeMap) return;

    const wrapped = typeMap.get(listener);
    if (!wrapped) return;

    bucket.emitter.off(type, wrapped);
    typeMap.delete(listener);
    if (typeMap.size === 0) {
      bucket.registry.delete(type);
    }
  }

  /**
   * Counts total capture + bubble listeners registered on this node for `type`.
   * @param {string} type
   * @returns {number}
   */
  listenerCount(type) {
    return (
      this._captureBucket.emitter.listenerCount(type) +
      this._bubbleBucket.emitter.listenerCount(type)
    );
  }

  /**
   * Emits an event on a single node's capture or bubble EventEmitter.
   * @param {DOMEvent} event
   * @param {number} phase
   * @param {boolean} capture
   */
  _emitPhase(event, phase, capture) {
    event.eventPhase = phase;
    event.currentTarget = this;
    this._getBucket(capture).emitter.emit(event.type, event);
  }

  /**
   * Hook for subclasses to define default element actions (e.g., link click, form submit).
   * @param {DOMEvent} _event
   */
  _performDefaultAction(_event) {}

  /**
   * Dispatches a DOMEvent through CAPTURING_PHASE -> AT_TARGET -> BUBBLING_PHASE.
   * @param {DOMEvent} event
   * @returns {boolean} False if `preventDefault()` was called on a cancelable event.
   */
  dispatchEvent(event) {
    if (!(event instanceof DOMEvent)) {
      throw new TypeError('dispatchEvent requires a DOMEvent instance');
    }

    event.target = this;
    event.defaultPrevented = false;
    event._propagationStopped = false;
    event._immediatePropagationStopped = false;

    const ancestors = [];
    for (let node = this.parentNode; node !== null; node = node.parentNode) {
      ancestors.push(node);
    }
    const capturePath = [...ancestors].reverse();

    // 1. Capture phase: root -> parent
    for (const ancestor of capturePath) {
      if (event._propagationStopped) break;
      event._immediatePropagationStopped = false;
      ancestor._emitPhase(event, DOMEvent.CAPTURING_PHASE, true);
    }

    // 2. Target phase: target capture listeners, then target bubble listeners
    if (!event._propagationStopped) {
      event._immediatePropagationStopped = false;
      this._emitPhase(event, DOMEvent.AT_TARGET, true);
      if (!event._immediatePropagationStopped) {
        this._emitPhase(event, DOMEvent.AT_TARGET, false);
      }
    }

    // 3. Bubble phase: parent -> root (only when event.bubbles is true)
    if (event.bubbles && !event._propagationStopped) {
      for (const ancestor of ancestors) {
        if (event._propagationStopped) break;
        event._immediatePropagationStopped = false;
        ancestor._emitPhase(event, DOMEvent.BUBBLING_PHASE, false);
      }
    }

    event.eventPhase = DOMEvent.NONE;
    event.currentTarget = null;

    if (!event.defaultPrevented) {
      this._performDefaultAction(event);
    }

    return !event.defaultPrevented;
  }
}

/**
 * Simulated DOM Element with tagName, id, className, and optional default actions.
 */
class DOMElement extends DOMNode {
  /**
   * @param {string} tagName
   * @param {object} [props]
   * @param {string} [props.id]
   * @param {string} [props.className]
   * @param {Record<string, string>} [props.attributes]
   * @param {(event: DOMEvent, element: DOMElement) => void} [props.defaultAction]
   */
  constructor(tagName, props = {}) {
    super(String(tagName).toLowerCase());
    this.tagName = this.nodeName.toUpperCase();
    this.id = props.id || '';
    this.className = props.className || '';
    this.attributes = { ...(props.attributes || {}) };
    this._defaultAction = props.defaultAction || null;
  }

  get label() {
    const idPart = this.id ? `#${this.id}` : '';
    const classPart = this.className
      ? `.${this.className.trim().split(/\s+/).join('.')}`
      : '';
    return `<${this.nodeName}${idPart}${classPart}>`;
  }

  /**
   * Finds the first descendant matching an `id`.
   * @param {string} id
   * @returns {DOMElement | null}
   */
  getElementById(id) {
    if (this.id === id) return this;
    for (const child of this.children) {
      if (child instanceof DOMElement) {
        const match = child.getElementById(id);
        if (match) return match;
      }
    }
    return null;
  }

  _performDefaultAction(event) {
    if (typeof this._defaultAction === 'function') {
      this._defaultAction(event, this);
    }
  }

  /**
   * Convenience helper simulating clicking this element.
   * @param {any} [detail=null]
   * @returns {boolean}
   */
  click(detail = null) {
    return this.dispatchEvent(
      new DOMEvent('click', { bubbles: true, cancelable: true, detail })
    );
  }

  /**
   * Convenience helper simulating form submission.
   * @param {any} [detail=null]
   * @returns {boolean}
   */
  submit(detail = null) {
    return this.dispatchEvent(
      new DOMEvent('submit', { bubbles: true, cancelable: true, detail })
    );
  }
}

/**
 * Simulated Document root node supporting `getElementById`.
 */
class DOMDocument extends DOMNode {
  constructor() {
    super('#document');
  }

  /**
   * Searches the document tree by element id.
   * @param {string} id
   * @returns {DOMElement | null}
   */
  getElementById(id) {
    for (const child of this.children) {
      if (child instanceof DOMElement) {
        const match = child.getElementById(id);
        if (match) return match;
      }
    }
    return null;
  }
}

const PHASE_NAMES = {
  [DOMEvent.NONE]: 'NONE',
  [DOMEvent.CAPTURING_PHASE]: 'CAPTURE',
  [DOMEvent.AT_TARGET]: 'TARGET ',
  [DOMEvent.BUBBLING_PHASE]: 'BUBBLE ',
};

/**
 * Runs an end-to-end demonstration of DOM event propagation using Node's `events` module.
 */
function runDemo() {
  console.log('=== Task 2: DOM-like Event Simulation using Node.js `events` ===\n');

  const document = new DOMDocument();
  const app = new DOMElement('div', { id: 'app', className: 'shell' });
  const form = new DOMElement('form', {
    id: 'loginForm',
    defaultAction: (_event, el) => {
      console.log(`  [defaultAction] ${el.label} submitted to server!`);
    },
  });
  const submitBtn = new DOMElement('button', { id: 'submitBtn' });
  const helpLink = new DOMElement('a', {
    id: 'helpLink',
    attributes: { href: 'https://nodejs.org/api/events.html' },
    defaultAction: (_event, el) => {
      console.log(`  [defaultAction] Navigating to ${el.attributes.href}`);
    },
  });

  document.appendChild(app);
  app.appendChild(form);
  form.appendChild(submitBtn);
  app.appendChild(helpLink);

  const trace = (tag) => (event) => {
    console.log(
      `  [${PHASE_NAMES[event.eventPhase]}] ${event.currentTarget.label} ` +
        `(target=${event.target.label}) <- ${tag}`
    );
  };

  document.addEventListener('click', trace('document capture'), { capture: true });
  app.addEventListener('click', trace('div#app capture'), { capture: true });
  submitBtn.addEventListener('click', trace('button#submitBtn target'));
  form.addEventListener('click', trace('form#loginForm bubble'));
  app.addEventListener('click', trace('div#app bubble'));
  document.addEventListener('click', trace('document bubble'));

  console.log('1) Click button#submitBtn (Capture -> Target -> Bubble):');
  submitBtn.click();

  console.log('\n2) stopPropagation() on form#loginForm prevents reaching div#app & document:');
  const stopBubble = (event) => {
    trace('form#loginForm stops propagation')(event);
    event.stopPropagation();
  };
  form.addEventListener('click', stopBubble);
  submitBtn.click();
  form.removeEventListener('click', stopBubble);

  console.log('\n3) stopImmediatePropagation() blocks sibling listeners on same node:');
  const firstListener = (event) => {
    console.log(`  [TARGET ] ${event.currentTarget.label} listener #1 (calling stopImmediatePropagation)`);
    event.stopImmediatePropagation();
  };
  const blockedListener = () => {
    console.log('  [SHOULD NOT RUN] listener #2');
  };
  helpLink.addEventListener('click', firstListener);
  helpLink.addEventListener('click', blockedListener);
  helpLink.click();
  helpLink.removeEventListener('click', firstListener);
  helpLink.removeEventListener('click', blockedListener);

  console.log('\n4) preventDefault() cancels form submission default action:');
  const validateForm = (event) => {
    console.log('  [submit] Validation failed -> calling event.preventDefault()');
    event.preventDefault();
  };
  form.addEventListener('submit', validateForm, { once: true });
  const allowedFirst = form.submit();
  console.log(`  dispatchEvent returned: ${allowedFirst} (default prevented)`);

  console.log('\n5) Submitting again without preventDefault() ({ once: true } auto-removed):');
  const allowedSecond = form.submit();
  console.log(`  dispatchEvent returned: ${allowedSecond} (default executed)`);
}

if (require.main === module) {
  runDemo();
}

module.exports = {
  DOMEvent,
  DOMNode,
  DOMElement,
  DOMDocument,
  PHASE_NAMES,
};
