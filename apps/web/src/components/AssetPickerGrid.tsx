import * as React from 'react';
import type { AdvancedFilter } from '@smart-assets/shared';
import { Badge, statusVariant } from '@/components/ui/badge';
import { DataGrid, type GridColumn } from '@/components/grid/DataGrid';
import { useGridState, useListQuery } from '@/components/grid/useGrid';
import { AdvancedFilterButton } from '@/components/filter/AdvancedFilter';
import { formatMoney } from '@/lib/utils';

export interface AssetRow {
  id: string;
  assetCode: string;
  description: string;
  status: string;
  unitPrice: string | number;
  quantity: number;
  category?: { name: string };
  location?: { name: string };
  department?: { name: string } | null;
  custodian?: { name: string } | null;
  [k: string]: unknown;
}

export const ASSET_COLUMNS: GridColumn<AssetRow>[] = [
  { key: 'assetCode', label: 'Asset Code', render: (r) => <span className="font-mono text-xs">{r.assetCode}</span> },
  { key: 'description', label: 'Description' },
  { key: 'category', label: 'Category', sortable: false, render: (r) => r.category?.name },
  { key: 'location', label: 'Location', sortable: false, render: (r) => r.location?.name },
  { key: 'department', label: 'Department', sortable: false, render: (r) => r.department?.name },
  { key: 'custodian', label: 'Custodian', sortable: false, render: (r) => r.custodian?.name },
  { key: 'status', label: 'Status', render: (r) => <Badge variant={statusVariant(r.status)}>{r.status}</Badge> },
  { key: 'unitPrice', label: 'Unit Price', render: (r) => formatMoney(r.unitPrice) },
];

interface AssetPickerGridProps {
  selected: string[];
  onSelectedChange: (ids: string[]) => void;
  bulkActions?: React.ReactNode;
  /** restrict to a status (e.g. only ACTIVE assets are movable) */
  status?: string;
  columns?: GridColumn<AssetRow>[];
  onRowClick?: (row: AssetRow) => void;
  exportName?: string;
}

/** Multi-select asset grid + Advanced Filter — shared by labels/images/movement/disposal. */
export function AssetPickerGrid({
  selected,
  onSelectedChange,
  bulkActions,
  status,
  columns = ASSET_COLUMNS,
  onRowClick,
  exportName = 'assets',
}: AssetPickerGridProps) {
  const [state, setState] = useGridState({ pageSize: 25 });
  const [advanced, setAdvanced] = React.useState<AdvancedFilter>({});
  const effective = React.useMemo(
    () => ({ ...advanced, ...(status ? { status } : {}) }),
    [advanced, status],
  );
  const { data, isLoading } = useListQuery<AssetRow>('/assets', state, {
    advanced: JSON.stringify(effective),
  });

  return (
    <DataGrid
      columns={columns}
      rows={data?.rows ?? []}
      total={data?.total ?? 0}
      state={state}
      onStateChange={setState}
      loading={isLoading}
      selectable
      selected={selected}
      onSelectedChange={onSelectedChange}
      bulkActions={bulkActions}
      onRowClick={onRowClick}
      exportName={exportName}
      toolbar={<AdvancedFilterButton value={advanced} onChange={setAdvanced} />}
    />
  );
}
