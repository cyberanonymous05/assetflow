import * as React from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { GridState } from './DataGrid';

export function useGridState(initial?: Partial<GridState>) {
  const [state, setState] = React.useState<GridState>({
    page: 1,
    pageSize: 25,
    sortDir: 'asc',
    search: '',
    filters: [],
    ...initial,
  });
  return [state, setState] as const;
}

export function gridParams(state: GridState, extra?: Record<string, unknown>) {
  return {
    page: state.page,
    pageSize: state.pageSize,
    sortBy: state.sortBy,
    sortDir: state.sortDir,
    search: state.search || undefined,
    filters: state.filters.length ? JSON.stringify(state.filters) : undefined,
    ...extra,
  };
}

/** Server-side list query bound to grid state. */
export function useListQuery<T = any>(
  endpoint: string,
  state: GridState,
  extra?: Record<string, unknown>,
) {
  return useQuery({
    queryKey: [endpoint, state, extra],
    queryFn: async () => {
      const { data } = await api.get(endpoint, { params: gridParams(state, extra) });
      return data as { rows: T[]; total: number; page: number; pageSize: number };
    },
    placeholderData: keepPreviousData,
  });
}
