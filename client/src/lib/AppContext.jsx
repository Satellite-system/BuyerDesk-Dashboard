import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from './api.js';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export const EMPTY_FILTER = { q: '', country: '', industry: '', source: '', pipeline: '', verification: '' };

/** App-wide state: reference lists, header status, toast, modal, and the buyer filter/selection shared with Export. */
export function AppProvider({ children }) {
  const [meta, setMeta] = useState(null);
  const [status, setStatus] = useState({ sample: false, blockingIssues: 0 });
  const [error, setError] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [modal, setModal] = useState(null);
  const [buyerFilter, setBuyerFilter] = useState(EMPTY_FILTER);
  const [selection, setSelection] = useState(() => new Set());
  const [version, setVersion] = useState(0); // bump to make pages refetch after global changes
  const timer = useRef();

  const loadMeta = useCallback(() => api.get('/meta').then(setMeta).catch((e) => setError(e.message)), []);
  const refreshStatus = useCallback(() => api.get('/status').then(setStatus).catch(() => {}), []);
  useEffect(() => { loadMeta(); refreshStatus(); }, [loadMeta, refreshStatus]);

  const toast = useCallback((msg) => {
    setToastMsg(msg);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToastMsg(''), 3200);
  }, []);
  const openModal = useCallback((title, content) => setModal({ title, content }), []);
  const closeModal = useCallback(() => setModal(null), []);
  /** Call after any change to buyers: refresh badge, country list and listeners. */
  const changed = useCallback(() => { refreshStatus(); loadMeta(); setVersion((v) => v + 1); }, [refreshStatus, loadMeta]);

  const value = { meta, status, error, toast, toastMsg, modal, openModal, closeModal, changed, version, buyerFilter, setBuyerFilter, selection, setSelection };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
