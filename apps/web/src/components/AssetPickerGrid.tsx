import * as React from 'react';
import type { AdvancedFilter, HierarchyNode } from '@smart-assets/shared';
import { LOCATION_LEVELS, currentBookValue } from '@smart-assets/shared';
import { Badge, statusVariant } from '@/components/ui/badge';
import { DataGrid, type GridColumn } from '@/components/grid/DataGrid';
import { useGridState, useListQuery } from '@/components/grid/useGrid';
import { AdvancedFilterButton } from '@/components/filter/AdvancedFilter';
import { useHierarchyTree } from '@/components/hierarchy/HierarchyPicker';
import { formatDate, formatMoney } from '@/lib/utils';

export interface AssetRow {
  id: string;
  assetCode: string;
  description: string;
  status: string;
  assetType: string;
  registerAs: string;
  unitPrice: string | number;
  quantity: number;
  assetNo?: string | null;
  refCode?: string | null;
  serialNo?: string | null;
  metallicTagNumber?: string | null;
  assetLife?: number | null;
  poNumber?: string | null;
  poDate?: string | null;
  invoiceNumber?: string | null;
  invoiceDate?: string | null;
  deliveryDate?: string | null;
  expiryDate?: string | null;
  serviceStartDate?: string | null;
  serviceEndDate?: string | null;
  warrantyStartDate?: string | null;
  warrantyEndDate?: string | null;
  warrantyType?: string | null;
  capitalisationDate?: string | null;
  isOperational?: boolean;
  remarks?: string | null;
  createdAt?: string;
  category?: { name: string; path?: string };
  location?: { name: string; path?: string };
  department?: { name: string } | null;
  custodian?: { name: string } | null;
  supplier?: { name: string } | null;
  manufacturer?: { name: string } | null;
  barcodes?: { value: string }[];
  [k: string]: unknown;
}

interface NodeInfo {
  name: string;
  code: string;
}

/** id→{name,code} lookup across a hierarchy tree (cached query, small payload). */
function useNodeMap(kind: 'location' | 'category'): Map<string, NodeInfo> {
  const { data: tree = [] } = useHierarchyTree(kind);
  return React.useMemo(() => {
    const m = new Map<string, NodeInfo>();
    const walk = (nodes: HierarchyNode[]) => {
      for (const n of nodes) {
        m.set(n.id, { name: n.name, code: n.code });
        if (n.children?.length) walk(n.children);
      }
    };
    walk(tree);
    return m;
  }, [tree]);
}

/** Builds the full column set; location/category chains need the node maps. */
function buildColumns(
  locNames: Map<string, NodeInfo>,
  catNames: Map<string, NodeInfo>,
): GridColumn<AssetRow>[] {
  const chain = (path: string | undefined, map: Map<string, NodeInfo>, level: number) => {
    const ids = (path ?? '').split('/').filter(Boolean);
    return map.get(ids[level] ?? '');
  };
  const chainName = (row: AssetRow, level: number) => chain(row.location?.path, locNames, level)?.name ?? '';
  // hide the migration's "(General)" leaf placeholders — show real names only
  const catLevel = (row: AssetRow, level: number) => {
    const name = chain(row.category?.path, catNames, level)?.name ?? '';
    return name === '(General)' ? '' : name;
  };
  const date = (key: keyof AssetRow, label: string): GridColumn<AssetRow> => ({
    key: String(key),
    label,
    hidden: true,
    render: (r) => formatDate(r[key] as string),
  });

  return [
    { key: 'assetCode', label: 'Asset Code', render: (r) => <span className="font-mono text-xs">{r.assetCode}</span> },
    { key: 'description', label: 'Description' },
    { key: 'barcodes', label: 'Barcode', sortable: false, hidden: true, render: (r) => <span className="font-mono text-xs">{r.barcodes?.map((b) => b.value).join(', ')}</span> },
    { key: 'assetNo', label: 'Reference Code', hidden: true },
    { key: 'serialNo', label: 'Serial No', hidden: true },
    { key: 'metallicTagNumber', label: 'Metallic Tag', hidden: true },
    // full 4-level category chain, like the legacy grids (Category + L1 visible)
    { key: 'cat0', label: 'Category', sortable: false, filterable: false, render: (r) => catLevel(r, 0) },
    { key: 'cat1', label: 'L1 Category', sortable: false, filterable: false, render: (r) => catLevel(r, 1) },
    { key: 'cat2', label: 'L2 Category', sortable: false, filterable: false, hidden: true, render: (r) => catLevel(r, 2) },
    { key: 'cat3', label: 'L3 Category', sortable: false, filterable: false, hidden: true, render: (r) => catLevel(r, 3) },
    // full legacy location chain — Company / Site / Building / Floor / Room
    ...LOCATION_LEVELS.map((label, level): GridColumn<AssetRow> => ({
      key: `loc${level}`,
      label,
      sortable: false,
      filterable: false,
      hidden: level !== 1 && level !== 4, // Site + Room visible like the legacy grid
      render: (r) => (level === 4 ? r.location?.name : chainName(r, level)),
    })),
    {
      key: 'siteCode',
      label: 'Site Code',
      sortable: false,
      filterable: false,
      hidden: true,
      render: (r) => <span className="font-mono text-xs">{chain(r.location?.path, locNames, 1)?.code ?? ''}</span>,
    },
    { key: 'jdeState', label: 'JDE State', hidden: true },
    { key: 'department', label: 'Department', sortable: false, render: (r) => r.department?.name },
    { key: 'custodian', label: 'Custodian', sortable: false, render: (r) => r.custodian?.name },
    { key: 'supplier', label: 'Supplier', sortable: false, hidden: true, render: (r) => r.supplier?.name },
    { key: 'manufacturer', label: 'Manufacturer', sortable: false, hidden: true, render: (r) => r.manufacturer?.name },
    { key: 'status', label: 'Status', render: (r) => <Badge variant={statusVariant(r.status)}>{r.status}</Badge> },
    { key: 'assetType', label: 'Asset Type', hidden: true },
    { key: 'registerAs', label: 'Register As', hidden: true },
    { key: 'quantity', label: 'Qty', hidden: true },
    { key: 'unitPrice', label: 'Unit Price', render: (r) => formatMoney(r.unitPrice) },
    {
      key: 'bookValue',
      label: 'Book Value',
      sortable: false,
      filterable: false,
      hidden: true,
      render: (r) =>
        formatMoney(
          r.capitalisationDate && r.assetLife
            ? currentBookValue(Number(r.unitPrice), r.assetLife, new Date(r.capitalisationDate))
            : Number(r.unitPrice),
        ),
    },
    { key: 'assetLife', label: 'Asset Life (yrs)', hidden: true },
    { key: 'poNumber', label: 'PO Number', hidden: true },
    date('poDate', 'PO Date'),
    { key: 'invoiceNumber', label: 'Invoice No', hidden: true },
    date('invoiceDate', 'Invoice Date'),
    date('deliveryDate', 'Delivery Date'),
    date('capitalisationDate', 'Capitalisation Date'),
    date('warrantyStartDate', 'Warranty Start'),
    date('warrantyEndDate', 'Warranty End'),
    { key: 'warrantyType', label: 'Warranty Type', hidden: true },
    date('serviceStartDate', 'Service Start'),
    date('serviceEndDate', 'Service End'),
    date('expiryDate', 'Expiry Date'),
    { key: 'isOperational', label: 'Operational', hidden: true, render: (r) => (r.isOperational === false ? 'No' : 'Yes') },
    { key: 'remarks', label: 'Remarks', hidden: true },
    date('createdAt', 'Create Date'),
  ];
}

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

/** Multi-select asset grid + Advanced Filter — shared by all asset screens. */
export function AssetPickerGrid({
  selected,
  onSelectedChange,
  bulkActions,
  status,
  columns,
  onRowClick,
  exportName = 'assets',
}: AssetPickerGridProps) {
  const [state, setState] = useGridState({ pageSize: 25 });
  const [advanced, setAdvanced] = React.useState<AdvancedFilter>({});
  const locNames = useNodeMap('location');
  const catNames = useNodeMap('category');
  const allColumns = React.useMemo(
    () => columns ?? buildColumns(locNames, catNames),
    [columns, locNames, catNames],
  );
  const effective = React.useMemo(
    () => ({ ...advanced, ...(status ? { status } : {}) }),
    [advanced, status],
  );
  const { data, isLoading } = useListQuery<AssetRow>('/assets', state, {
    advanced: JSON.stringify(effective),
  });

  return (
    <DataGrid
      columns={allColumns}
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

// kept for pages that want the compact column set
export const ASSET_COLUMNS: GridColumn<AssetRow>[] = buildColumns(new Map(), new Map());
