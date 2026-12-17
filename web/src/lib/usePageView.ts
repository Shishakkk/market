import { useEffect } from 'react';
import { api } from './api';

export function usePageView(page: string, meta: Record<string, unknown> = {}) {
  const serialized = JSON.stringify(meta);
  useEffect(() => {
    api.track('page.view', { page, ...JSON.parse(serialized) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, serialized]);
}
