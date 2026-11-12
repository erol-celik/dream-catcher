import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';

const DURATION_MS = 3500;
const NOOP = { show: () => {} };

const ToastContext = createContext(NOOP);

/** Short, non-blocking messages shown at the bottom of the screen. */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(1);

  const show = useCallback((message, { type = 'info' } = {}) => {
    const id = nextId.current++;
    setToasts((current) => [...current, { id, message, type }]);
    setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), DURATION_MS);
  }, []);

  const api = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toast-region" role="status" aria-live="polite">
        {toasts.map((toast) => (
          <div key={toast.id} className={`toast toast--${toast.type}`}>
            {toast.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/** @returns {{ show: (message: string, options?: { type?: 'info'|'success'|'error' }) => void }} */
// eslint-disable-next-line react-refresh/only-export-components
export function useToast() {
  return useContext(ToastContext);
}
