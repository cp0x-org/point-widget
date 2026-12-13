import { readFile } from 'node:fs/promises';
import type { NextApiRequest, NextApiResponse } from 'next';

import { readSnapshot, walletId } from '@/lib/points';

// Only operator-published data for the widget's configured wallet is public.
// The former rewards program is closed. No exchange credential is needed.
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method !== 'GET') return res.status(405).json({ message: 'Method not allowed' });
  const file = process.env.POINTS_SNAPSHOT_FILE;
  if (!file) return res.status(200).json({ status: 'inactive' });
  const wallet = walletId(process.env.NEXT_PUBLIC_WALLET_ADDRESS);
  if (!wallet || walletId(req.query.account) !== wallet) return res.status(404).json({ status: 'unavailable' });
  try {
    const snapshot = readSnapshot(JSON.parse(await readFile(file, 'utf8')), wallet);
    if (snapshot) return res.status(200).json({ status: 'OK', data: snapshot });
  } catch {
    return res.status(503).json({ status: 'unavailable' });
  }
  return res.status(503).json({ status: 'unavailable' });
}
