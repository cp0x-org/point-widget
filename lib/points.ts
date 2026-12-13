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

export function legacyRows(text: string | null): Balance[] {
  if (!text) return [];
  const data: unknown = JSON.parse(text);
  if (!Array.isArray(data)) throw Error('Invalid legacy holdings');
  return data.map((item, index) => {
    if (!record(item)) throw Error('Invalid legacy holding');
    const result = balance({ ...item, id: JSON.stringify(['legacy', index, item.id, item.name, item.quantity]) });
    if (!result) throw Error('Invalid legacy holding');
    return result;
  });
}

export function holdings(book: Book, source: Snapshot | null): Holding[] {
  const rows: Holding[] = [];
  function append(row: Balance, origin: Holding['origin'], identity: string[]) {
    const key = JSON.stringify([book.account, origin, ...identity, row.id]);
    const project = book.projects[book.links[key]];
    const value = project ? row.quantity * project.pointPrice : null;
    rows.push({ ...row, key, origin, project, value: Number.isFinite(value) ? value : null });
  }
  for (const row of book.manual) append(row, 'manual', []);
  if (source && source.account === book.account) {
    for (const row of source.points) append(row, 'source', [source.provider, source.release]);
  }
  return rows;
}
