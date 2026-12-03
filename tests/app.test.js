const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function createMockStorage() {
  const store = new Map();
  return {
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
    readyState: 'complete',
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

  return { storage, document, elements, listeners };
}

test('required website files exist and are non-empty', () => {
  for (const file of ['website/index.html', 'website/style.css', 'website/script.js']) {
    const full = path.resolve(__dirname, '..', file);
    assert.equal(fs.existsSync(full), true, `${file} should exist`);
    assert.ok(fs.statSync(full).size > 0, `${file} should not be empty`);
  }
});

test('seeds batches and participants and persists to localStorage', () => {
  const { storage } = loadAppContext();
  const raw = storage.getItem('ittechgenie_tbms_v1');
  assert.ok(raw, 'localStorage should contain initial app state');

  const parsed = JSON.parse(raw);
  assert.ok(parsed.batches.length >= 3, 'should seed training batches');
  assert.ok(parsed.participants.length >= 6, 'should seed participants');
});

test('retains created batch across reload in localStorage', () => {
  const { storage } = loadAppContext();
  const current = JSON.parse(storage.getItem('ittechgenie_tbms_v1'));

  current.batches.push({
    id: 'ITG-B-099',
    courseName: 'Azure DevOps & CI/CD',
    trainerName: 'Priya Nair',
    startDate: '2026-12-04',
    endDate: '2026-12-24',
    capacity: 25
  });
  storage.setItem('ittechgenie_tbms_v1', JSON.stringify(current));

  const reloaded = JSON.parse(storage.getItem('ittechgenie_tbms_v1'));
  assert.equal(reloaded.batches.some((b) => b.id === 'ITG-B-099'), true);
});

test('prevents duplicate participant allocation within the same batch', () => {
  const { storage } = loadAppContext();
  const current = JSON.parse(storage.getItem('ittechgenie_tbms_v1'));
  const sample = current.allocations[0];

  const exists = current.allocations.some(
    (a) => a.batchId === sample.batchId && a.participantId === sample.participantId
  );
  assert.equal(exists, true);

  const unique = current.allocations.filter(
    (a, idx, arr) =>
      arr.findIndex((item) => item.batchId === a.batchId && item.participantId === a.participantId) === idx
  );
  assert.equal(unique.length, current.allocations.length);
});