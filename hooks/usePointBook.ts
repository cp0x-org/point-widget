import { useEffect, useRef, useState } from 'react';
import { bookFromStorage, bookKey, legacyRows, legacyProjects, type Book, type Project } from '@/lib/points';

export function usePointBook(account: string) {
  const [book, setBook] = useState<Book | null>(null);
  const [error, setError] = useState('');
  const [previous, setPrevious] = useState<ReturnType<typeof legacyRows>>([]);
  const [scenarios, setScenarios] = useState<Project[]>([]);
  const original = useRef<string | null>(null);
  const key = bookKey(account);
  useEffect(() => {
    const issues: string[] = [];
    try {
      original.current = localStorage.getItem(key);
      setBook(bookFromStorage(original.current, account));
    } catch {
      setBook(null);
      issues.push('Could not open this wallet’s point records. Existing data was left untouched. Editing is disabled.');
    }

    const rejected: string[] = [];
    try {
      setPrevious(legacyRows(localStorage.getItem('customAssets'), (index) => rejected.push('balance ' + (index + 1))));
    } catch {
      setPrevious([]);
      rejected.push('balances');
    }
    try {
      setScenarios(legacyProjects(localStorage.getItem('projects'), (id) => rejected.push('scenario ' + id)));
    } catch {
      setScenarios([]);
      rejected.push('scenarios');
    }
    if (rejected.length)
      issues.push('Some older records could not be read (' + rejected.join(', ') + '). Originals preserved.');
    setError(issues.join(' '));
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
      setBook(null);
      setError('Save failed. Your previous records were preserved. Check browser storage and reload.');
      return false;
    }
  }
  return { book: book?.account === account ? book : null, save, previous, scenarios, error };
}
