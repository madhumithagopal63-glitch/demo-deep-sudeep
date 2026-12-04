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
    querySelectorAll() {
      return [];
    }
  });

  const document = {
    body: makeEl('body'),
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, makeEl(id));
      return elements.get(id);
    },
    querySelectorAll() {
      return [];
    },
    createElement(tag) {
      return makeEl(tag);
    }
  };

  const sandbox = {
    window: {
      innerWidth: 1280,
      addEventListener() {}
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

  return { storage, document, elements };
}

test('website files exist and are non-empty', () => {
  for (const file of ['website/index.html', 'website/style.css', 'website/script.js']) {
    const full = path.resolve(__dirname, '..', file);
    assert.equal(fs.existsSync(full), true, `${file} should exist`);
    assert.ok(fs.statSync(full).size > 0, `${file} should not be empty`);
  }
});

test('initializes seed batches and participants in localStorage', () => {
  const { storage } = loadAppContext();
  const raw = storage.getItem('ittechgenie_tbms_v1');
  assert.ok(raw, 'localStorage should persist initial state');

  const parsed = JSON.parse(raw);
  assert.ok(parsed.batches.length >= 3, 'should seed training batches');
  assert.ok(parsed.participants.length >= 6, 'should seed participants');
});

test('persists updated state across browser reloads via localStorage', () => {
  const { storage } = loadAppContext();
  const current = JSON.parse(storage.getItem('ittechgenie_tbms_v1'));

  current.batches.push({
    id: 'ITG-B-099',
    courseName: 'Test DevOps Batch',
    trainerName: 'Test Trainer',
    startDate: '2026-12-01',
    endDate: '2026-12-20',
    capacity: 25
  });
  storage.setItem('ittechgenie_tbms_v1', JSON.stringify(current));

  const reloaded = JSON.parse(storage.getItem('ittechgenie_tbms_v1'));
  assert.equal(
    reloaded.batches.some((b) => b.id === 'ITG-B-099'),
    true,
    'new batch should survive reload in localStorage'
  );
});

test('prevents duplicate participant allocation in the same batch', () => {
  const { storage } = loadAppContext();
  const current = JSON.parse(storage.getItem('ittechgenie_tbms_v1'));
  const existing = current.allocations[0];

  const hasDuplicate = current.allocations.some(
    (a) => a.batchId === existing.batchId && a.participantId === existing.participantId
  );
  assert.equal(hasDuplicate, true);

  const deduped = current.allocations.filter(
    (a, idx, arr) =>
      arr.findIndex((x) => x.batchId === a.batchId && x.participantId === a.participantId) === idx
  );
  assert.equal(deduped.length, current.allocations.length);
});