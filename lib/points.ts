export type Project = {
  id: number;
  name: string;
  fdv: number;
  percent: number;
  totalPoints: number;
  pointPrice: number;
};
type Balance = { id: string; name: string; quantity: number };
export type Snapshot = { account: string; provider: string; release: string; observedAt: string; points: Balance[] };
export type Book = {
  version: 2;
  account: string;
  manual: Balance[];
  projects: Record<string, Project>;
  links: Record<string, number>;
};
export type Holding = Balance & {
  key: string;
  displayName: string;
  origin: 'manual' | 'source';
  project?: Project;
  value: number | null;
};

export function walletId(input: unknown): string {
  if (typeof input !== 'string') return '';
  const wallet = input.trim().toLowerCase();
  return /^0x[\da-f]{40}$/.test(wallet) && !/^0x0+$/.test(wallet) ? wallet : '';
}

export const bookKey = (wallet: string) => 'points:v2:' + walletId(wallet);

function label(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '' && value === value.trim();
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function amount(input: unknown): number | null {
  if (typeof input === 'string' && !/^\d+(?:\.\d+)?$/.test(input.trim())) return null;
  if (typeof input !== 'string' && typeof input !== 'number') return null;
  const value = Number(input);
  if (!Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER) return null;
  if (value === 0 && typeof input === 'string' && /[1-9]/.test(input)) return null;
  return value;
}

// Expand small numbers without rounding the stored value to a display precision.
export function editableAmount(n: number): string {
  const [digits, exponent] = String(n).split('e-');
  if (!exponent) return digits;
  return '0.' + '0'.repeat(Number(exponent) - 1) + digits.replace('.', '');
}

// Only the interactive editor accepts a leading decimal point.
export function editorAmount(input: string | number, field: 'scenario' | 'quantity' = 'scenario'): number | null {
  if (typeof input !== 'string') return amount(input);
  const text = input.trim().replace(/^\.(?=\d)/, '0.');
  // Only scenarios format thousands on blur. A decimal keyboard can
  // produce a comma for a fraction in a manual balance.
  const grouped = field === 'scenario' && /^[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(text);
  return amount(grouped ? text.replace(/,/g, '') : text);
}

export function manualID(used: Balance[]): string | null {
  try {
    const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
    const id = 'manual-' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return used.some((row) => row.id === id) ? null : id;
  } catch {
    return null;
  }
}

function balance(input: unknown): Balance | null {
  if (!record(input) || !label(input.name) || !label(input.id)) return null;
  const quantity = amount(input.quantity);
  return quantity === null ? null : { id: input.id, name: input.name, quantity };
}

function balances(raw: unknown): Balance[] | null {
  if (!Array.isArray(raw)) return null;
  const rows: Balance[] = [];
  const ids = new Set<string>();
  for (const input of raw) {
    const row = balance(input);
    if (!row || ids.has(row.id)) return null;
    ids.add(row.id);
    rows.push(row);
  }
  return rows;
}

export function readSnapshot(input: unknown, account: string): Snapshot | null {
  if (!record(input) || !walletId(account) || walletId(input.account) !== walletId(account)) return null;
  if (!label(input.provider) || !label(input.release) || !label(input.observedAt)) return null;
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(input.observedAt)) return null;
  const ms = Date.parse(input.observedAt);
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 19) !== input.observedAt.slice(0, 19)) return null;
  const points = balances(input.points);
  return (
    points && {
      account: walletId(account),
      provider: input.provider,
      release: input.release,
      observedAt: input.observedAt,
      points,
    }
  );
}

export function priceScenario(
  id: number,
  name: string,
  valuation: unknown,
  share: unknown,
  supply: unknown
): Project | null {
  const fdv = amount(valuation),
    percent = amount(share),
    totalPoints = amount(supply);
  if (
    !Number.isSafeInteger(id) ||
    id <= 0 ||
    !name.trim() ||
    fdv === null ||
    percent === null ||
    percent > 100 ||
    !totalPoints
  )
    return null;
  const pointPrice = (fdv * (percent / 100)) / totalPoints;
  if (!Number.isFinite(pointPrice)) return null;
  return { id, name: name.trim(), fdv, percent, totalPoints, pointPrice };
}

export function bookFromStorage(text: string | null, wallet: string): Book {
  const account = walletId(wallet);
  if (!account) throw Error('Wallet not configured');
  if (text === null) return { version: 2, account, manual: [], projects: {}, links: {} };
  const data: unknown = JSON.parse(text);
  const invalid = new Error('Unrecognized points record');
  if (!record(data) || data.version !== 2 || data.account !== account || !record(data.projects) || !record(data.links))
    throw invalid;
  const manual = balances(data.manual);
  if (!manual) throw invalid;
  const projects: Record<string, Project> = {};
  for (const [id, p] of Object.entries(data.projects)) {
    if (!record(p) || typeof p.name !== 'string' || typeof p.id !== 'number' || id !== String(p.id)) throw invalid;
    const project = priceScenario(p.id, p.name, p.fdv, p.percent, p.totalPoints);
    if (!project) throw invalid;
    projects[id] = project;
  }
  const links: Record<string, number> = {};
  for (const [id, project] of Object.entries(data.links)) {
    if (!id.startsWith('[') || typeof project !== 'number' || !projects[project]) throw invalid;
    links[id] = project;
  }
  return { version: 2, account, manual, projects, links };
}

export function legacyRows(text: string | null, rejected?: (index: number) => void): Balance[] {
  if (text === null) return [];
  const data: unknown = JSON.parse(text);
  if (!Array.isArray(data)) throw Error('Invalid legacy holdings');
  return data.flatMap((item, index) => {
    const row = record(item)
      ? balance({ ...item, id: JSON.stringify(['legacy', index, item.id, item.name, item.quantity]) })
      : null;
    if (row) return [row];
    rejected?.(index);
    return [];
  });
}

export function legacyProjects(text: string | null, rejected?: (key: string) => void): Project[] {
  if (text === null) return [];
  const data: unknown = JSON.parse(text);
  if (!record(data) && !Array.isArray(data)) throw Error('Invalid legacy projects');
  return Object.entries(data).flatMap(([key, item]) => {
    const row =
      record(item) && typeof item.name === 'string' && typeof item.id === 'number'
        ? priceScenario(item.id, item.name, item.fdv, item.percent, item.totalPoints)
        : null;
    if (row) return [row];
    rejected?.(key);
    return [];
  });
}

export function holdings(book: Book, source: Snapshot | null): Holding[] {
  const rows: Holding[] = [];
  function append(row: Balance, origin: Holding['origin'], identity: string[]) {
    const key = JSON.stringify([book.account, origin, ...identity, row.id]);
    const project = book.projects[book.links[key]];
    const value = project ? row.quantity * project.pointPrice : null;
    rows.push({ ...row, key, displayName: row.name, origin, project, value: Number.isFinite(value) ? value : null });
  }
  for (const row of book.manual) append(row, 'manual', []);
  if (source && source.account === book.account) {
    for (const row of source.points) append(row, 'source', [source.provider, source.release]);
  }
  const names = new Map<string, number>();
  for (const row of rows) {
    const key = JSON.stringify([row.origin, row.name]);
    names.set(key, (names.get(key) ?? 0) + 1);
  }
  // Reserve real names first. A generated label can coincide with a
  // literal source name. Use stable ordering independent of the snapshot.
  const used = new Set(rows.map((row) => JSON.stringify([row.origin, row.name])));
  const duplicates = rows.filter((row) => (names.get(JSON.stringify([row.origin, row.name])) ?? 0) > 1);
  duplicates.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  for (const row of duplicates) {
    const base = row.name + ' · ' + row.id;
    let candidate = base;
    let index = 1;
    while (used.has(JSON.stringify([row.origin, candidate]))) candidate = base + ' (' + ++index + ')';
    row.displayName = candidate;
    used.add(JSON.stringify([row.origin, candidate]));
  }
  return rows;
}
