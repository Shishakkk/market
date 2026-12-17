import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode
} from 'react';
import { api } from './api';
import { useToast } from './toast';

const KEY = 'kt_favorites_v1';

interface FavoritesContextValue {
  ids: string[];
  has: (id: string) => boolean;
  toggle: (id: string, title?: string) => void;
}

const FavoritesContext = createContext<FavoritesContextValue | null>(null);

function load(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const [ids, setIds] = useState<string[]>(load);
  const toast = useToast();

  const toggle = useCallback(
    (id: string, title?: string) => {
      const exists = ids.includes(id);
      const next = exists ? ids.filter((item) => item !== id) : [...ids, id];
      setIds(next);
      localStorage.setItem(KEY, JSON.stringify(next));
      api.track('favorite.toggle', { productId: id, active: !exists });
      toast.info(
        exists
          ? `${title ?? 'Товар'} удалён из избранного`
          : `${title ?? 'Товар'} в избранном`
      );
    },
    [ids, toast]
  );

  const value = useMemo<FavoritesContextValue>(
    () => ({ ids, has: (id) => ids.includes(id), toggle }),
    [ids, toggle]
  );

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}

export function useFavorites() {
  const context = useContext(FavoritesContext);
  if (!context) throw new Error('useFavorites must be used inside FavoritesProvider');
  return context;
}
