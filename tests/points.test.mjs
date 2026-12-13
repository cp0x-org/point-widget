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

import * as editor from '../lib/points.ts';

test('old holdings and scenarios can be reviewed independently', () => {
  const rejected = [];
  const legacy = legacyRows(JSON.stringify([null, { name: 'Bad ', quantity: 5 }, manual]), (index) =>
    rejected.push(index)
  );
  assert.deepEqual(rejected, [0, 1]);
  assert.deepEqual(
    legacy.map((row) => row.name),
    ['Round']
  );
  const saved = { id: 1, name: 'Scenario', fdv: 10, percent: 1, totalPoints: 5 };
  const skipped = [];
  const projects = editor.legacyProjects(JSON.stringify({ bad: null, good: saved }), (key) => skipped.push(key));
  assert.deepEqual(skipped, ['bad']);
  assert.equal(projects[0].name, 'Scenario');
});

test('editable decimals round-trip without relaxing the source contract', () => {
  for (const n of [0, 0.5, 1e-7, 7.53e-20, Number.MIN_VALUE, Number.MAX_SAFE_INTEGER]) {
    const text = editor.editableAmount(n);
    assert.doesNotMatch(text, /[eE]/);
    assert.equal(editor.amount(text), n);
  }
  assert.equal(editor.amount('.5'), null);
  assert.equal(editor.amount('1e-7'), null);
  assert.equal(editor.editorAmount('.5'), 0.5);
  assert.equal(editor.editorAmount('1,234,567.50'), 1234567.5);
  assert.equal(editor.editorAmount('1234,567'), null);
  assert.equal(editor.amount('1,234,567.50'), null);
  for (const invalid of ['1e4', '5hi', '1,2.3', '.', '-1', '']) assert.equal(editor.editorAmount(invalid), null);
});

test('same-name source labels follow the ID rather than order', () => {
  const rows = [
    { id: 'one', name: 'Trade', quantity: 9 },
    { id: 'two', name: 'Trade', quantity: 9 },
  ];
  for (const points of [rows, [...rows].reverse()]) {
    const book = bookFromStorage(null, wallet);
    const list = holdings(book, readSnapshot({ ...current, points }, wallet));
    for (const row of list) assert.ok(row.displayName.includes(row.id));
  }
});

test('a generated balance label cannot shadow an actual name', () => {
  const rows = [
    { id: '1', name: 'Round', quantity: 1 },
    { id: '2', name: 'Round', quantity: 1 },
    { id: '3', name: 'Round · 1', quantity: 1 },
  ];
  const labels = (points) =>
    holdings(bookFromStorage(null, wallet), readSnapshot({ ...current, points }, wallet))
      .map((r) => [r.id, r.displayName])
      .sort();
  const first = labels(rows);
  assert.equal(new Set(first.map(([, name]) => name)).size, rows.length);
  assert.deepEqual(first, labels([...rows].reverse()));
});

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

test('manual balances never read a decimal comma as a grouping separator',()=>{
  for(const input of ['0,001','00,001','01,001','0,001,000','0,001.5']){
    assert.equal(editor.editorAmount(input),null);
  }
  assert.equal(editor.editorAmount('1,234,567.50'),1234567.5);
  for(const input of ['0,001','1,234','12,345','1,234,567']){
    assert.equal(editor.editorAmount(input,'quantity'),null);
  }
  assert.equal(editor.editorAmount('.001','quantity'),0.001);
  assert.equal(editor.editorAmount('1234.567','quantity'),1234.567);
});
