import * as React from 'react';
import {
  ColumnDef,
  RowSelectionState,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Columns3,
  Download,
  Filter,
  Group,
  Search,
  X,
} from 'lucide-react';
import type { ColumnFilter } from '@smart-assets/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { exportCsv, exportExcel, exportPdf } from './export';

export interface GridColumn<T> {
  key: string;
  label: string;
  render?: (row: T) => React.ReactNode;
  sortable?: boolean;
  filterable?: boolean;
  width?: string;
  /** start hidden; the user can enable it from the Columns menu */
  hidden?: boolean;
}

export interface GridState {
  page: number;
  pageSize: number;
  sortBy?: string;
  sortDir: 'asc' | 'desc';
  search: string;
  filters: ColumnFilter[];
}

export interface DataGridProps<T extends { id: string }> {
  columns: GridColumn<T>[];
  rows: T[];
  total: number;
  state: GridState;
  onStateChange: (s: GridState) => void;
  loading?: boolean;
  /** multi-select + bulk actions */
  selectable?: boolean;
  selected?: string[];
  onSelectedChange?: (ids: string[]) => void;
  bulkActions?: React.ReactNode;
  /** expandable row detail */
  renderDetail?: (row: T) => React.ReactNode;
  onRowClick?: (row: T) => void;
  exportName?: string;
  /** extra toolbar content (e.g. Advanced Filter button, Add button) */
  toolbar?: React.ReactNode;
}

export const PAGE_SIZES = [10, 25, 50, 100];

/**
 * SharedDataGrid: server-side pagination/sort/search/filter, multi-select,
 * column show/hide + reorder, group-by-column, expandable rows, export.
 */
export function DataGrid<T extends { id: string }>(props: DataGridProps<T>) {
  const {
    columns, rows, total, state, onStateChange, loading,
    selectable, selected = [], onSelectedChange, bulkActions,
    renderDetail, onRowClick, exportName = 'export', toolbar,
  } = props;

  const [columnOrder, setColumnOrder] = React.useState<string[]>(columns.map((c) => c.key));
  const [hidden, setHidden] = React.useState<Set<string>>(
    () => new Set(columns.filter((c) => c.hidden).map((c) => c.key)),
  );
  const [expanded, setExpanded] = React.useState<Set<string>>(new Set());
  const [groupBy, setGroupBy] = React.useState<string | null>(null);
  const [searchDraft, setSearchDraft] = React.useState(state.search);
  const dragKey = React.useRef<string | null>(null);

  React.useEffect(() => setSearchDraft(state.search), [state.search]);
  // keep order in sync if column defs change
  React.useEffect(() => {
    setColumnOrder((order) => {
      const keys = columns.map((c) => c.key);
      const kept = order.filter((k) => keys.includes(k));
      return [...kept, ...keys.filter((k) => !kept.includes(k))];
    });
  }, [columns]);

  const visibleColumns = columnOrder
    .map((k) => columns.find((c) => c.key === k)!)
    .filter((c) => c && !hidden.has(c.key));

  const allSelected = rows.length > 0 && rows.every((r) => selected.includes(r.id));
  const someSelected = rows.some((r) => selected.includes(r.id));

  function toggleAll() {
    if (!onSelectedChange) return;
    if (allSelected) onSelectedChange(selected.filter((id) => !rows.some((r) => r.id === id)));
    else onSelectedChange([...new Set([...selected, ...rows.map((r) => r.id)])]);
  }

  function toggleOne(id: string) {
    if (!onSelectedChange) return;
    onSelectedChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  }

  function setSort(key: string) {
    if (state.sortBy === key) {
      onStateChange({ ...state, sortDir: state.sortDir === 'asc' ? 'desc' : 'asc', page: 1 });
    } else {
      onStateChange({ ...state, sortBy: key, sortDir: 'asc', page: 1 });
    }
  }

  function setColumnFilter(key: string, value: string) {
    const filters = state.filters.filter((f) => f.field !== key);
    if (value) filters.push({ field: key, op: 'contains', value });
    onStateChange({ ...state, filters, page: 1 });
  }

  const totalPages = Math.max(1, Math.ceil(total / state.pageSize));
  const cellValue = (row: T, key: string): unknown => (row as any)[key];
  const exportColumns = visibleColumns.map((c) => ({ key: c.key, label: c.label }));
  const exportRows = rows.map((r) =>
    Object.fromEntries(exportColumns.map((c) => [c.key, plainValue(cellValue(r, c.key))])),
  );

  // client-side grouping of the current page
  const groups: { key: string; rows: T[] }[] | null = React.useMemo(() => {
    if (!groupBy) return null;
    const m = new Map<string, T[]>();
    for (const r of rows) {
      const k = plainValue(cellValue(r, groupBy)) || '(empty)';
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(r);
    }
    return [...m.entries()].map(([key, rs]) => ({ key, rows: rs }));
  }, [groupBy, rows]);

  const colSpan =
    visibleColumns.length + (selectable ? 1 : 0) + (renderDetail ? 1 : 0);

  return (
    <div className="space-y-3">
      {/* toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={searchDraft}
            onChange={(e) => setSearchDraft(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onStateChange({ ...state, search: searchDraft, page: 1 })}
            onBlur={() => searchDraft !== state.search && onStateChange({ ...state, search: searchDraft, page: 1 })}
            placeholder="Search…"
            className="w-56 pl-8"
            aria-label="Global search"
          />
        </div>

        {toolbar}

        <div className="ml-auto flex items-center gap-2">
          {groupBy && (
            <Button variant="secondary" size="sm" onClick={() => setGroupBy(null)}>
              <Group /> {columns.find((c) => c.key === groupBy)?.label}
              <X className="h-3 w-3" />
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" aria-label="Show or hide columns">
                <Columns3 /> Columns
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {columnOrder.map((key) => {
                const col = columns.find((c) => c.key === key);
                if (!col) return null;
                return (
                  <DropdownMenuCheckboxItem
                    key={key}
                    checked={!hidden.has(key)}
                    onCheckedChange={(v) => {
                      const next = new Set(hidden);
                      v ? next.delete(key) : next.add(key);
                      setHidden(next);
                    }}
                  >
                    {col.label}
                  </DropdownMenuCheckboxItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" aria-label="Export">
                <Download /> Export
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => exportCsv(exportColumns, exportRows, exportName)}>CSV</DropdownMenuItem>
              <DropdownMenuItem onClick={() => void exportExcel(exportColumns, exportRows, exportName)}>Excel</DropdownMenuItem>
              <DropdownMenuItem onClick={() => exportPdf(exportColumns, exportRows, exportName)}>PDF</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* bulk actions bar */}
      {selectable && selected.length > 0 && (
        <div className="flex items-center gap-3 rounded-md border bg-secondary/60 px-3 py-2 text-sm">
          <span className="font-medium">{selected.length} selected</span>
          {bulkActions}
          <Button variant="ghost" size="sm" onClick={() => onSelectedChange?.([])}>
            Clear
          </Button>
        </div>
      )}

      {/* table */}
      <div className="rounded-xl border border-border/50 bg-card/60 backdrop-blur-xl shadow-xl shadow-black/5 overflow-hidden">
        <Table>
          <TableHeader className="bg-muted/40 backdrop-blur-md">
            <TableRow className="border-b border-border/50 hover:bg-transparent">
              {selectable && (
                <TableHead className="w-10">
                  <Checkbox
                    checked={allSelected ? true : someSelected ? 'indeterminate' : false}
                    onCheckedChange={toggleAll}
                    aria-label="Select all rows"
                  />
                </TableHead>
              )}
              {renderDetail && <TableHead className="w-8" />}
              {visibleColumns.map((col) => (
                <TableHead
                  key={col.key}
                  draggable
                  onDragStart={() => (dragKey.current = col.key)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    // drop a header on another header to reorder; drop is also how group-by gets set via the Group button
                    if (!dragKey.current || dragKey.current === col.key) return;
                    setColumnOrder((order) => {
                      const next = order.filter((k) => k !== dragKey.current);
                      next.splice(next.indexOf(col.key), 0, dragKey.current!);
                      return next;
                    });
                    dragKey.current = null;
                  }}
                  style={col.width ? { width: col.width } : undefined}
                  className="select-none"
                >
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      className={cn('flex items-center gap-1', col.sortable !== false && 'hover:text-foreground')}
                      onClick={() => col.sortable !== false && setSort(col.key)}
                    >
                      {col.label}
                      {state.sortBy === col.key &&
                        (state.sortDir === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                    </button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button type="button" aria-label={`Filter ${col.label}`} className="opacity-40 hover:opacity-100">
                          <ChevronDown className="h-3 w-3" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="p-2">
                        {col.filterable !== false && (
                          <div className="mb-1 flex items-center gap-1">
                            <Filter className="h-3 w-3 text-muted-foreground" />
                            <Input
                              className="h-7 w-44 text-xs"
                              placeholder={`Filter ${col.label}…`}
                              // keyed so external filter clears reset the uncontrolled input
                              key={String(state.filters.find((f) => f.field === col.key)?.value ?? '')}
                              defaultValue={String(state.filters.find((f) => f.field === col.key)?.value ?? '')}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') setColumnFilter(col.key, (e.target as HTMLInputElement).value);
                              }}
                            />
                          </div>
                        )}
                        <DropdownMenuItem onClick={() => setGroupBy(col.key)}>
                          <Group className="h-3 w-3" /> Group by {col.label}
                        </DropdownMenuItem>
                        {state.filters.some((f) => f.field === col.key) && (
                          <DropdownMenuItem onClick={() => setColumnFilter(col.key, '')}>
                            <X className="h-3 w-3" /> Clear filter
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={colSpan}>
                    <Skeleton className="h-6 w-full" />
                  </TableCell>
                </TableRow>
              ))
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={colSpan} className="py-10 text-center text-muted-foreground">
                  No records found
                </TableCell>
              </TableRow>
            ) : groups ? (
              groups.map((g) => (
                <React.Fragment key={g.key}>
                  <TableRow className="bg-muted/60">
                    <TableCell colSpan={colSpan} className="font-medium">
                      {columns.find((c) => c.key === groupBy)?.label}: {g.key}{' '}
                      <span className="text-muted-foreground">({g.rows.length})</span>
                    </TableCell>
                  </TableRow>
                  {g.rows.map((row) => renderRow(row))}
                </React.Fragment>
              ))
            ) : (
              rows.map((row) => renderRow(row))
            )}
          </TableBody>
        </Table>

        {/* pagination */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t px-3 py-2 text-sm">
          <div className="flex items-center gap-2 text-muted-foreground">
            <span>Rows per page</span>
            <select
              className="h-7 rounded-md border border-input bg-background px-1"
              value={state.pageSize}
              onChange={(e) => onStateChange({ ...state, pageSize: Number(e.target.value), page: 1 })}
              aria-label="Rows per page"
            >
              {PAGE_SIZES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <span>
              {total === 0 ? 0 : (state.page - 1) * state.pageSize + 1}–{Math.min(state.page * state.pageSize, total)} of {total}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" disabled={state.page <= 1} onClick={() => onStateChange({ ...state, page: 1 })} aria-label="First page">
              <ChevronsLeft />
            </Button>
            <Button variant="ghost" size="icon" disabled={state.page <= 1} onClick={() => onStateChange({ ...state, page: state.page - 1 })} aria-label="Previous page">
              <ChevronLeft />
            </Button>
            <span className="px-2">
              {state.page} / {totalPages}
            </span>
            <Button variant="ghost" size="icon" disabled={state.page >= totalPages} onClick={() => onStateChange({ ...state, page: state.page + 1 })} aria-label="Next page">
              <ChevronRight />
            </Button>
            <Button variant="ghost" size="icon" disabled={state.page >= totalPages} onClick={() => onStateChange({ ...state, page: totalPages })} aria-label="Last page">
              <ChevronsRight />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );

  function renderRow(row: T) {
    const isExpanded = expanded.has(row.id);
    return (
      <React.Fragment key={row.id}>
        <TableRow
          data-state={selected.includes(row.id) ? 'selected' : undefined}
          onClick={() => onRowClick?.(row)}
          className={onRowClick ? 'cursor-pointer' : undefined}
        >
          {selectable && (
            <TableCell onClick={(e) => e.stopPropagation()}>
              <Checkbox
                checked={selected.includes(row.id)}
                onCheckedChange={() => toggleOne(row.id)}
                aria-label="Select row"
              />
            </TableCell>
          )}
          {renderDetail && (
            <TableCell onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                aria-label={isExpanded ? 'Collapse row' : 'Expand row'}
                onClick={() => {
                  const next = new Set(expanded);
                  isExpanded ? next.delete(row.id) : next.add(row.id);
                  setExpanded(next);
                }}
              >
                <ChevronRight className={cn('h-4 w-4 transition-transform', isExpanded && 'rotate-90')} />
              </button>
            </TableCell>
          )}
          {visibleColumns.map((col) => (
            <TableCell key={col.key}>{col.render ? col.render(row) : plainValue(cellValue(row, col.key))}</TableCell>
          ))}
        </TableRow>
        {renderDetail && isExpanded && (
          <TableRow className="bg-muted/30 hover:bg-muted/30">
            <TableCell colSpan={colSpan}>{renderDetail(row)}</TableCell>
          </TableRow>
        )}
      </React.Fragment>
    );
  }
}

function plainValue(v: unknown): string {
  if (v == null) return '';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'object') {
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    if ('name' in (v as any)) return String((v as any).name);
    return '';
  }
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) return v.slice(0, 10);
  return String(v);
}

// re-export for convenience in feature pages
export type { ColumnDef, RowSelectionState };
export { flexRender, getCoreRowModel, useReactTable };
