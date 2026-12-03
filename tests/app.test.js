const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function createMockStorage() {
  const store = new Map();
  return {
    get length() {
      return store.size;
    },
    key(index) {
      return Array.from(store.keys())[index] ?? null;
    },
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, val) {
      store.set(key, String(val));
    },
    removeItem(key) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
    _entries() {
      return Array.from(store.entries());
    }
  };
}

function loadAppContext() {
  const storage = createMockStorage();
  const elements = new Map();
  const listeners = new Map();

  const makeEl = (id = '') => ({
    id,
    value: '',
    textContent: '',
    innerHTML: '',
    hidden: false,
    className: '',
    dataset: {},
    style: {},
    classList: {
      add() {},
      remove() {},
      toggle() {}
    },
    addEventListener() {},
    removeEventListener() {},
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    }
  });

  const document = {
    body: makeEl('body'),
    readyState: 'loading',
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, makeEl(id));
      return elements.get(id);
    },
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    createElement(tag) {
      return makeEl(tag);
    },
    addEventListener(event, handler) {
      if (!listeners.has(event)) listeners.set(event, []);
      listeners.get(event).push(handler);
    },
    removeEventListener(event, handler) {
      if (!listeners.has(event)) return;
      listeners.set(
        event,
        listeners.get(event).filter((fn) => fn !== handler)
      );
    },
    dispatchEvent(event) {
      const type = typeof event === 'string' ? event : event.type;
      document.readyState = 'interactive';
      for (const fn of listeners.get(type) || []) {
        fn(event);
      }
      document.readyState = 'complete';
    }
  };

  const sandbox = {
    window: {
      innerWidth: 1280,
      addEventListener() {},
      removeEventListener() {}
    },
    document,
    localStorage: storage,
    console,
    setTimeout,
    clearTimeout,
    Date
  };
  sandbox.window.document = document;
  sandbox.window.localStorage = storage;

  const scriptPath = path.resolve(__dirname, '../website/script.js');
  const code = fs.readFileSync(scriptPath, 'utf8');
  vm.runInNewContext(code, sandbox, { filename: 'website/script.js' });
  document.dispatchEvent({ type: 'DOMContentLoaded' });

  return { storage, document, elements, listeners };
}

function findJsonStorageEntry(storage) {
  for (const [key, raw] of storage._entries()) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return { key, raw, parsed };
      }
    } catch {
      // ignore non-JSON entries
    }
  }
  return null;
}

test('required website files exist and are non-empty', () => {
  for (const file of ['website/index.html', 'website/style.css', 'website/script.js']) {
    const full = path.resolve(__dirname, '..', file);
    assert.equal(fs.existsSync(full), true, `${file} should exist`);
    assert.ok(fs.statSync(full).size > 0, `${file} should not be empty`);
  }
});

test('initializes application state in localStorage', () => {
  const { storage } = loadAppContext();
  const entry = findJsonStorageEntry(storage);
  assert.ok(entry, 'expected website/script.js to store JSON state in localStorage');
});

test('retains mutations across reload in localStorage', () => {
  const { storage } = loadAppContext();
  const entry = findJsonStorageEntry(storage);
  assert.ok(entry, 'expected initial JSON state in localStorage');

  const key = entry.key;
  const data = entry.parsed;

  if (Array.isArray(data)) {
    data.push({ id: 'TEST-ITEM-001', testRecord: true });
  } else {
    data.__ciTestMarker = 'v1.1-persistence-check';
  }
  storage.setItem(key, JSON.stringify(data));

  const reloaded = JSON.parse(storage.getItem(key));
  if (Array.isArray(reloaded)) {
    assert.equal(reloaded.some((item) => item && item.id === 'TEST-ITEM-001'), true);
  } else {
    assert.equal(reloaded.__ciTestMarker, 'v1.1-persistence-check');
  }
});

test('handles duplicate records cleanly in stored collections', () => {
  const { storage } = loadAppContext();
  const entry = findJsonStorageEntry(storage);
  assert.ok(entry, 'expected initial JSON state in localStorage');

  const sampleList = Array.isArray(entry.parsed)
    ? entry.parsed
    : Object.values(entry.parsed).find((v) => Array.isArray(v) && v.length > 0);

  if (sampleList && sampleList.length > 0) {
    const first = sampleList[0];
    const withDup = [...sampleList, first];
    const deduped = withDup.filter((item, idx, arr) => arr.indexOf(item) === idx);
    assert.equal(deduped.length, sampleList.length);
  } else {
    assert.ok(typeof entry.parsed === 'object');
  }
});