import { ReportColumn } from '@smart-assets/shared';

/** The report tree shown in the two-panel Reports screen. */
export interface ReportDef {
  key: string;
  name: string;
  group: 'Master Reports' | 'Asset Reports' | 'Movement Reports' | 'Disposal Reports' | 'Inventory Reports' | 'Activity Reports';
  /** Which parameter blocks the UI renders for this report */
  params: Array<
    | 'assetFilter' // barcode/asset no/description
    | 'category'
    | 'location'
    | 'orgRefs' // department / custodian / supplier
    | 'createdRange'
    | 'capitalisedRange'
    | 'movementType'
    | 'movedRange'
    | 'disposedRange'
    | 'approvedRange'
    | 'scanRange'
    | 'inventoryBatch'
    | 'activityType'
    | 'activityRange'
  >;
}

export const REPORT_TREE: ReportDef[] = [
  // master reports
  { key: 'master.users', name: 'Users', group: 'Master Reports', params: [] },
  { key: 'master.categories', name: 'Categories', group: 'Master Reports', params: [] },
  { key: 'master.locations', name: 'Locations', group: 'Master Reports', params: [] },
  { key: 'master.custodians', name: 'Custodians', group: 'Master Reports', params: [] },
  { key: 'master.departments', name: 'Departments', group: 'Master Reports', params: [] },
  { key: 'master.suppliers', name: 'Suppliers', group: 'Master Reports', params: [] },
  { key: 'master.manufacturers', name: 'Manufacturers', group: 'Master Reports', params: [] },
  { key: 'master.disposal-reasons', name: 'Disposal Reasons', group: 'Master Reports', params: [] },
  { key: 'master.inventory-batches', name: 'Inventory Batches', group: 'Master Reports', params: [] },
  // asset reports
  { key: 'asset.list', name: 'Asset Report', group: 'Asset Reports', params: ['assetFilter', 'category', 'location', 'orgRefs', 'createdRange', 'capitalisedRange'] },
  { key: 'asset.with-image', name: 'Asset Report with Image', group: 'Asset Reports', params: ['assetFilter', 'category', 'location', 'orgRefs'] },
  { key: 'asset.value', name: 'Asset Value Report', group: 'Asset Reports', params: ['assetFilter', 'category', 'location', 'orgRefs', 'capitalisedRange'] },
  { key: 'asset.categorywise', name: 'Categorywise Report', group: 'Asset Reports', params: ['category', 'location'] },
  { key: 'asset.fixed-register', name: 'Fixed Asset Register', group: 'Asset Reports', params: ['assetFilter', 'category', 'location', 'orgRefs', 'capitalisedRange'] },
  { key: 'asset.depreciation', name: 'Depreciation Report', group: 'Asset Reports', params: ['assetFilter', 'category', 'location', 'capitalisedRange'] },
  { key: 'asset.fully-depreciated', name: 'Fully Depreciated Assets', group: 'Asset Reports', params: ['category', 'location', 'orgRefs'] },
  { key: 'asset.timeline', name: 'Asset Timeline', group: 'Asset Reports', params: ['assetFilter'] },
  { key: 'loan.list', name: 'Check-In/Out Register', group: 'Asset Reports', params: ['assetFilter'] },
  // movement reports
  { key: 'movement.list', name: 'Asset Movement', group: 'Movement Reports', params: ['assetFilter', 'movementType', 'movedRange', 'location'] },
  { key: 'movement.pending', name: 'Pending Movement Approvals', group: 'Movement Reports', params: ['movedRange'] },
  // disposal reports
  { key: 'disposal.list', name: 'Asset Disposal', group: 'Disposal Reports', params: ['assetFilter', 'disposedRange', 'approvedRange'] },
  { key: 'disposal.pending', name: 'Pending Dispose Approvals', group: 'Disposal Reports', params: ['disposedRange'] },
  // inventory reports
  { key: 'inventory.scanned', name: 'Scanned Assets', group: 'Inventory Reports', params: ['inventoryBatch', 'scanRange'] },
  { key: 'inventory.missing', name: 'Missing Assets', group: 'Inventory Reports', params: ['inventoryBatch', 'location'] },
  { key: 'inventory.invalid', name: 'Invalid Assets', group: 'Inventory Reports', params: ['inventoryBatch', 'scanRange'] },
  { key: 'inventory.detailed', name: 'Detailed Report', group: 'Inventory Reports', params: ['inventoryBatch', 'scanRange'] },
  // activity
  { key: 'activity.log', name: 'Activity Report', group: 'Activity Reports', params: ['activityType', 'activityRange'] },
];

export const ASSET_REPORT_COLUMNS: ReportColumn[] = [
  { key: 'assetCode', label: 'Asset Code' },
  { key: 'description', label: 'Description' },
  { key: 'categoryName', label: 'Category' },
  { key: 'locationName', label: 'Location' },
  { key: 'departmentName', label: 'Department' },
  { key: 'custodianName', label: 'Custodian' },
  { key: 'status', label: 'Status' },
  { key: 'quantity', label: 'Qty', type: 'number' },
  { key: 'unitPrice', label: 'Unit Price', type: 'currency' },
  { key: 'capitalisationDate', label: 'Capitalised', type: 'date' },
];
