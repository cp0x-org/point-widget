import { useQuery } from '@tanstack/react-query';
import axios from 'axios';

import { readSnapshot, walletId } from '@/lib/points';

export function useUserPoints(wallet: string) {
  const account = walletId(wallet);
  const query = useQuery({
    queryKey: ['published-points', account],
    enabled: !!account,
    retry: false,
    networkMode: 'always',
    queryFn: async ({ signal }) => {
      const { data } = await axios.get('/api/user-points', { params: { account }, signal, timeout: 15000 });
      if (data?.status === 'inactive') return null;
      const snapshot = data?.status === 'OK' ? readSnapshot(data.data, account) : null;
      if (!snapshot) throw new Error('Point balances are unavailable for this account.');
      return snapshot;
    },
  });
  const loading = query.isFetching;
  return {
    data: !loading && !query.isError && query.data?.account === account ? query.data : null,
    loading,
    failed: query.isError,
    refresh: () => query.refetch(),
  };
}
