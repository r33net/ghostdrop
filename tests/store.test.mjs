// The lists kept in the browser (public/js/store.js), against a stand-in for
// localStorage: a failed write must be reported, and two tabs adding at the
// same time must not overwrite each other (GD-03).
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

class FakeStorage {
  constructor() { this.map = new Map(); this.full = false; this.onSet = null; }
  get length() { return this.map.size; }
  key(i) { return [...this.map.keys()][i] ?? null; }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) {
    if (this.full && !k.endsWith('probe')) throw new DOMException('full', 'QuotaExceededError');
    if (this.onSet) { const hook = this.onSet; this.onSet = null; hook(k); }
    this.map.set(k, String(v));
  }
  removeItem(k) { this.map.delete(k); }
}

let store;
beforeEach(async () => {
  globalThis.localStorage = new FakeStorage();
  store = await import(`../public/js/store.js?${Math.random()}`);
});

const entry = (id, created = 1) => ({ id, created, secretKey: `key-${id}`, token: 't', expires: 2 });

test('a full storage makes add fail instead of pretending to succeed', () => {
  localStorage.full = true;
  assert.equal(store.available(), true, 'the small probe still fits');
  assert.throws(() => store.requests.add(entry('a')));
  assert.deepEqual(store.requests.all(), []);
});

test('two tabs adding at once keep both entries', () => {
  // The other tab writes its request right while this one is writing.
  localStorage.onSet = () => localStorage.setItem('ghostdrop-requests:b', JSON.stringify(entry('b', 2)));
  store.requests.add(entry('a', 1));
  assert.deepEqual(store.requests.all().map((e) => e.id).sort(), ['a', 'b']);
});

test('entries from the old single list are still read, newest first, and can be removed', () => {
  localStorage.setItem('ghostdrop-requests', JSON.stringify([entry('old', 1)]));
  store.requests.add(entry('new', 5));
  assert.deepEqual(store.requests.all().map((e) => e.id), ['new', 'old']);
  store.requests.remove('old');
  assert.deepEqual(store.requests.all().map((e) => e.id), ['new']);
  store.requests.remove('new');
  assert.deepEqual(store.requests.all(), []);
});

test('sent and requests stay apart', () => {
  store.sent.add(entry('s'));
  store.requests.add(entry('r'));
  assert.deepEqual(store.sent.all().map((e) => e.id), ['s']);
  assert.deepEqual(store.requests.all().map((e) => e.id), ['r']);
});
