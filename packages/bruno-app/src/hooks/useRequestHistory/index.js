import { useCallback, useEffect, useRef, useState } from 'react';

const HISTORY_PAGE_SIZE = 500;

/**
 * Loads the persisted request history for a collection from the main process.
 * Every send is recorded in the main process, so the list only has to be
 * re-fetched when a new response arrives or when the user asks for a refresh.
 */
const useRequestHistory = (collectionUid) => {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(Boolean(collectionUid));
  const [error, setError] = useState(null);
  const requestSeq = useRef(0);

  const refresh = useCallback(async () => {
    if (!collectionUid) {
      setEntries([]);
      setLoading(false);
      return;
    }

    const seq = ++requestSeq.current;
    setLoading(true);

    try {
      const result = await window.ipcRenderer.invoke('datastore:request_history:list', {
        collection_uid: collectionUid,
        limit: HISTORY_PAGE_SIZE,
        offset: 0
      });

      if (seq !== requestSeq.current) return;
      setEntries(Array.isArray(result) ? result : []);
      setError(null);
    } catch (err) {
      if (seq !== requestSeq.current) return;
      console.error('Failed to load request history', err);
      setError(err);
    } finally {
      if (seq === requestSeq.current) {
        setLoading(false);
      }
    }
  }, [collectionUid]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const clear = useCallback(async () => {
    if (!collectionUid) return;
    await window.ipcRenderer.invoke('datastore:request_history:clear', {
      collection_uid: collectionUid
    });
    setEntries([]);
  }, [collectionUid]);

  const removeEntry = useCallback(async (id) => {
    await window.ipcRenderer.invoke('datastore:request_history:delete', { id });
    setEntries((prev) => prev.filter((entry) => entry.id !== id));
  }, []);

  return { entries, loading, error, refresh, clear, removeEntry };
};

export default useRequestHistory;
