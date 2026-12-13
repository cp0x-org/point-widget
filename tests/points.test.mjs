import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bookFromStorage,
  bookKey,
  holdings,
  legacyRows,
  priceScenario,
  readSnapshot,
  walletId,
} from '../lib/points.ts';

const wallet = '0x' + 'a'.repeat(40);
const other = '0x' + 'b'.repeat(40);
const manual = { id: 'local', name: 'Round', quantity: 8 };
const current = {
  account: wallet,
  provider: 'Source',
  release: 'S1',
  observedAt: '2026-10-20T00:00:00Z',
  points: [{ id: 'a', name: 'Round', quantity: '17' }],
};

test('offline, manual collision and independent updates from 17 to 19', () => {
  const book = bookFromStorage(null, wallet);
  assert.deepEqual(holdings(book, null), []);
  book.manual.push(manual);
  const snapshot = readSnapshot(current, wallet);
  const both = holdings(book, snapshot);
  assert.deepEqual(
    both.map((r) => r.quantity),
    [8, 17]
  );
  assert.notEqual(both[0].key, both[1].key);
  book.projects['7'] = priceScenario(7, 'Round', '1000', '10', '50');
  book.links[both[1].key] = 7;
  assert.deepEqual(
    holdings(book, snapshot).map((r) => r.value),
    [null, 34]
  );
  const next = readSnapshot({ ...current, points: [{ ...current.points[0], quantity: 19 }] }, wallet);
  assert.deepEqual(
    holdings(book, next).map((r) => r.value),
    [null, 38]
  );
  assert.deepEqual(
    holdings(book, null).map((r) => r.quantity),
    [8]
  );
  book.projects['7'].name = 'Renamed';
  const actual = holdings(bookFromStorage(JSON.stringify(book), wallet), next);
  assert.equal(actual[1].name, 'Round');
  assert.equal(actual[1].value, 38);
});

test('scope covers wallet, provider, release and instrument', () => {
  const book = bookFromStorage(null, wallet);
  const key = holdings(book, readSnapshot(current, wallet))[0].key;
  assert.equal(walletId(wallet.toUpperCase()), wallet);
  assert.notEqual(bookKey(wallet), bookKey(other));
  assert.equal(readSnapshot(current, other), null);
  assert.throws(() => bookFromStorage(JSON.stringify(book), other));
  assert.deepEqual(holdings(bookFromStorage(null, other), readSnapshot(current, wallet)), []);
  for (const update of [
    { release: 'S2' },
    { provider: 'Elsewhere' },
    { points: [{ ...current.points[0], id: 'b' }] },
  ]) {
    assert.notEqual(holdings(book, readSnapshot({ ...current, ...update }, wallet))[0].key, key);
  }
});

test('unknown and malformed source data never produce a quantity', () => {
  for (const quantity of [null, '0x10', '3xyz', Infinity, true, 'NaN', '', -1, 2 ** 54]) {
    assert.equal(readSnapshot({ ...current, points: [{ ...current.points[0], quantity }] }, wallet), null);
  }
  for (const change of [
    { provider: '' },
    { release: '' },
    { observedAt: 'bad' },
    { points: current.points.concat(current.points) },
  ]) {
    assert.equal(readSnapshot({ ...current, ...change }, wallet), null);
  }
  assert.equal(
    readSnapshot({ ...current, points: [{ ...current.points[0], quantity: '0' }] }, wallet).points[0].quantity,
    0
  );
  assert.equal(readSnapshot({ ...current, arbitrary: 'extra' }, wallet).arbitrary, undefined);
});

test('legacy examples remain review-only and storage corruption cannot reset the book', () => {
  const legacy = JSON.stringify([{ ...manual, name: 'backpack points', quantity: 32000, price: 15 }]);
  assert.deepEqual(
    legacyRows(legacy).map((r) => r.name),
    ['backpack points']
  );
  assert.throws(() => bookFromStorage(legacy, wallet));
  assert.throws(() => bookFromStorage('bad', wallet));
  assert.deepEqual(holdings(bookFromStorage(null, wallet), null), []);
});

test('undefined prices, duplicate IDs and overflow cannot enter the chart', () => {
  for (const args of [
    ['1', '5', '0'],
    ['1', '110', '1'],
    ['bad', '1', '1'],
    ['1', '-1', '1'],
  ]) {
    assert.equal(priceScenario(1, 'A', ...args), null);
  }
  assert.equal(priceScenario(7, 'Zero', '1000', '0', '100').pointPrice, 0);
  const book = bookFromStorage(null, wallet);
  book.manual = [manual, manual];
  assert.throws(() => bookFromStorage(JSON.stringify(book), wallet));
});
