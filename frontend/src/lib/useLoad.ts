import { useEffect, useState } from "react";

/** Loads data when `key` changes. Results that arrive after a newer request are ignored. */
export function useLoad<T>(load: () => Promise<T>, key: unknown) {
  const [state, setState] = useState<{ data: T | null; error: string; loading: boolean }>({ data: null, error: "", loading: true });

  useEffect(() => {
    let current = true;
    setState((s) => ({ ...s, loading: true }));
    load().then(
      (data) => current && setState({ data, error: "", loading: false }),
      (e: Error) => current && setState((s) => ({ ...s, error: e.message, loading: false })),
    );
    return () => {
      current = false;
    };
  }, [key]);

  return { ...state, setData: (data: T) => setState({ data, error: "", loading: false }) };
}
