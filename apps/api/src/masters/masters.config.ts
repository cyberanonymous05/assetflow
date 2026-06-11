import { FlatMasterEntity } from '@smart-assets/shared';

/** Maps the /masters/:entity URL segment onto its Prisma delegate + grid config. */
export interface MasterConfig {
  delegate:
    | 'department'
    | 'supplier'
    | 'manufacturer'
    | 'disposalReason'
    | 'inventoryBatch'
    | 'custodian';
  entityType: string; // audit log label
  menuKey: string;
  searchable: string[];
  sortable: string[];
  include?: Record<string, unknown>;
}

export const MASTER_CONFIGS: Record<FlatMasterEntity, MasterConfig> = {
  departments: {
    delegate: 'department',
    entityType: 'Department',
    menuKey: 'masters.departments',
    searchable: ['code', 'name'],
    sortable: ['code', 'name', 'createdAt', 'isActive'],
  },
  suppliers: {
    delegate: 'supplier',
    entityType: 'Supplier',
    menuKey: 'masters.suppliers',
    searchable: ['code', 'name'],
    sortable: ['code', 'name', 'createdAt', 'isActive'],
  },
  manufacturers: {
    delegate: 'manufacturer',
    entityType: 'Manufacturer',
    menuKey: 'masters.manufacturers',
    searchable: ['code', 'name'],
    sortable: ['code', 'name', 'createdAt', 'isActive'],
  },
  'disposal-reasons': {
    delegate: 'disposalReason',
    entityType: 'DisposalReason',
    menuKey: 'masters.disposal-reasons',
    searchable: ['code', 'name'],
    sortable: ['code', 'name', 'createdAt', 'isActive'],
  },
  'inventory-batches': {
    delegate: 'inventoryBatch',
    entityType: 'InventoryBatch',
    menuKey: 'masters.inventory-batches',
    searchable: ['code', 'name'],
    sortable: ['code', 'name', 'createdAt', 'isActive'],
  },
  custodians: {
    delegate: 'custodian',
    entityType: 'Custodian',
    menuKey: 'masters.custodians',
    searchable: ['code', 'name', 'email'],
    sortable: ['code', 'name', 'email', 'createdAt', 'isActive'],
    include: { department: { select: { id: true, name: true } } },
  },
};
