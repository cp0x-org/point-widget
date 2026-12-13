import { useEffect, useRef, useState } from 'react';
import { bookFromStorage, bookKey, legacyRows, priceScenario, type Book, type Project } from '@/lib/points';

export function usePointBook(account: string) {
  const [book, setBook] = useState<Book | null>(null);
  const [error, setError] = useState('');
  const [previous, setPrevious] = useState<ReturnType<typeof legacyRows>>([]);
  const [scenarios, setScenarios] = useState<Project[]>([]);
  const original = useRef<string | null>(null);
  const key = bookKey(account);
  useEffect(() => {
    try {
      original.current = localStorage.getItem(key);
      setBook(bookFromStorage(original.current, account));
    } catch {
      setError('Could not open this wallet’s point records. Existing data was left untouched.');
      return;
    }
    try {
      setPrevious(legacyRows(localStorage.getItem('customAssets')));
      const prior = localStorage.getItem('projects');
      if (prior) {
        const stored = JSON.parse(prior);
        const candidates = Object.values(stored as Record<string, Project>).map((p) =>
          priceScenario(p.id, p.name, p.fdv, p.percent, p.totalPoints)
        );
        if (candidates.some((p) => !p)) throw Error('invalid record');
        setScenarios(candidates.filter((p): p is Project => p !== null));
      }
    } catch {
      setError('Some older records could not be read. The original storage was preserved.');
    }
    function changed(e: StorageEvent) {
      if (e.key === key || e.key === null) {
        setBook(null);
        setError('Records changed in another tab. Reload to continue.');
      }
    }
    window.addEventListener('storage', changed);
    return () => window.removeEventListener('storage', changed);
  }, [key, account]);

  function save(next: Book) {
    if (!book || book.account !== account || next.account !== account) return false;
    try {
      if (localStorage.getItem(key) !== original.current) throw Error('changed in another tab');
      const updated = bookFromStorage(JSON.stringify(next), account);
      const text = JSON.stringify(updated);
      localStorage.setItem(key, text);
      original.current = text;
      setBook(updated);
      return true;
    } catch {
      setError('Save failed. Your previous records were preserved. Check browser storage and reload.');
      return false;
    }
  }
  return { book: book?.account === account ? book : null, save, previous, scenarios, error };
}
