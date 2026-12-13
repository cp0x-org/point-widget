import { useState } from 'react';

import { editableAmount, editorAmount, manualID, type Book, type Holding, type Snapshot } from '@/lib/points';

type Props = {
  book: Book;
  writable: boolean;
  save: (book: Book) => boolean;
  rows: Holding[];
  previous: Book['manual'];
  snapshot: Snapshot | null;
  loading: boolean;
  failed: boolean;
  refresh: () => void;
};

const decimal = (n: number) => n.toLocaleString('en-US', { maximumSignificantDigits: 15 });
const input = 'min-w-0 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900';

export default function PointBalances({
  book,
  writable,
  save,
  rows,
  previous,
  snapshot,
  loading,
  failed,
  refresh,
}: Props) {
  const [label, setLabel] = useState('');
  const [quantity, setQuantity] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [warning, setWarning] = useState('');

  function store(id: string, name: string, raw: string | number) {
    if (!writable) return;
    const n = editorAmount(raw, 'quantity');
    if (!name.trim() || n === null) {
      setWarning('Enter a name and a non-negative quantity. Use a decimal point and no commas.');
      return;
    }
    const entry = { id, name: name.trim(), quantity: n };
    const manual = book.manual.some((m) => m.id === id)
      ? book.manual.map((m) => (m.id === id ? entry : m))
      : [...book.manual, entry];
    if (save({ ...book, manual })) {
      setLabel('');
      setQuantity('');
      setWarning('');
      setEditing(null);
    }
  }

  function assign(key: string, id: string) {
    const links = { ...book.links };
    if (id) links[key] = Number(id);
    else delete links[key];
    save({ ...book, links });
  }

  function remove(row: Holding) {
    const links = { ...book.links };
    delete links[row.key];
    if (save({ ...book, manual: book.manual.filter((m) => m.id !== row.id), links }) && editing === row.id) {
      setEditing(null);
      setLabel('');
      setQuantity('');
    }
  }

  const sourceStatus = loading
    ? 'Checking published balances…'
    : failed
      ? 'Source unavailable. Published balances are excluded.'
      : snapshot
        ? `${snapshot.provider} · ${snapshot.release} · Observed ${snapshot.observedAt}`
        : 'No active points source.';
  return (
    <section className="space-y-4 rounded-lg border border-gray-200 bg-white p-4 text-gray-800">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Point balances · {book.account.slice(-4)}</h2>
        <button onClick={refresh} disabled={loading} className="text-sm font-semibold text-blue-700">
          Refresh balances
        </button>
      </div>
      <p role="status" className="break-words text-sm" data-source-status>
        {sourceStatus}
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!writable) return;
          const id = editing ?? manualID(book.manual);
          if (!id) {
            setWarning('Could not generate a new balance ID in this browser.');
            return;
          }
          store(id, label, quantity);
        }}
        className="flex flex-wrap items-end gap-3"
      >
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
          Manual asset
          <input
            disabled={!writable}
            className={input}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            required
          />
        </label>
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
          Quantity
          <input
            className={input}
            disabled={!writable}
            inputMode="decimal"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            required
          />
        </label>
        <button
          disabled={!writable}
          className="disabled:opacity-60 rounded-md bg-blue-700 px-3 py-2 text-sm font-semibold text-white"
        >
          {editing ? 'Save balance' : 'Add balance'}
        </button>
        {editing && (
          <button
            type="button"
            onClick={() => {
              setLabel('');
              setQuantity('');
              setEditing(null);
            }}
          >
            Cancel
          </button>
        )}
      </form>
      {warning && <p role="alert">{warning}</p>}
      {rows.length === 0 ? (
        <p className="text-sm">No confirmed balances yet.</p>
      ) : (
        <div className="divide-y divide-gray-200">
          {rows.map((row) => (
            <div
              key={row.key}
              data-origin={row.origin}
              className="grid gap-3 py-3 text-sm md:grid-cols-4 md:items-center"
            >
              <div className="min-w-0 break-words">
                <strong>{row.displayName}</strong>
                <p>{row.origin === 'manual' ? 'Manual' : snapshot?.provider + ' · ' + snapshot?.release}</p>
                {row.origin === 'manual' && (
                  <div className="flex gap-3 text-blue-700">
                    <button
                      onClick={() => {
                        setEditing(row.id);
                        setLabel(row.name);
                        setQuantity(editableAmount(row.quantity));
                      }}
                    >
                      Edit
                    </button>
                    <button onClick={() => remove(row)}>Remove</button>
                  </div>
                )}
              </div>
              <p className="break-words tabular-nums" data-quantity={row.quantity}>
                {decimal(row.quantity)} points
              </p>
              <select
                disabled={!writable}
                aria-label={`Scenario for ${row.displayName} (${row.origin})`}
                className={input}
                value={book.links[row.key] ?? ''}
                onChange={(e) => assign(row.key, e.target.value)}
              >
                <option value="">No valuation</option>
                {Object.values(book.projects).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <div className="break-words tabular-nums md:text-right" data-estimate={row.value ?? ''}>
                {row.value !== null && row.project ? (
                  <>
                    <strong>${decimal(row.value)}</strong>
                    <p>${decimal(row.project.pointPrice)} per point</p>
                  </>
                ) : (
                  'Not valued'
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      {previous.length > 0 && (
        <div className="space-y-2 border-t pt-3 text-sm" data-review>
          <strong>Older balances for review</strong>
          <p>
            These records have no verified origin or wallet. They may include examples. They are excluded from totals.
          </p>
          {previous.map((row) => (
            <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 break-all">
              <span>
                {row.name} · {decimal(row.quantity)}
              </span>
              {book.manual.some((m) => m.id === row.id) ? (
                <span>Copied</span>
              ) : (
                <button
                  disabled={!writable}
                  className="font-semibold text-blue-700"
                  onClick={() => store(row.id, row.name, row.quantity)}
                >
                  Copy as manual
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
