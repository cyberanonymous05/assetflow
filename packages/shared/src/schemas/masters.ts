import { z } from 'zod';

/** Common shape for simple code+name masters */
const base = {
  code: z.string().min(1, 'Code is required').max(50),
  name: z.string().min(1, 'Name is required').max(200),
  isActive: z.boolean().default(true),
  version: z.number().int().optional(),
};

export const departmentUpsertSchema = z.object({
  ...base,
  headId: z.string().uuid().optional().nullable(),
});
export type DepartmentUpsertInput = z.infer<typeof departmentUpsertSchema>;

export const supplierUpsertSchema = z.object({ ...base });
export type SupplierUpsertInput = z.infer<typeof supplierUpsertSchema>;

export const manufacturerUpsertSchema = z.object({ ...base });
export type ManufacturerUpsertInput = z.infer<typeof manufacturerUpsertSchema>;

export const disposalReasonUpsertSchema = z.object({ ...base });
export type DisposalReasonUpsertInput = z.infer<typeof disposalReasonUpsertSchema>;

export const inventoryBatchUpsertSchema = z.object({ ...base });
export type InventoryBatchUpsertInput = z.infer<typeof inventoryBatchUpsertSchema>;

export const custodianUpsertSchema = z.object({
  ...base,
  email: z.string().email().optional().nullable(),
  departmentId: z.string().uuid().optional().nullable(),
  photoKey: z.string().optional().nullable(),
});
export type CustodianUpsertInput = z.infer<typeof custodianUpsertSchema>;

/** Entities served by the generic /masters/:entity endpoint */
export const FLAT_MASTER_ENTITIES = [
  'departments',
  'suppliers',
  'manufacturers',
  'disposal-reasons',
  'inventory-batches',
  'custodians',
] as const;
export type FlatMasterEntity = (typeof FLAT_MASTER_ENTITIES)[number];

export const flatMasterSchemas: Record<FlatMasterEntity, z.ZodTypeAny> = {
  departments: departmentUpsertSchema,
  suppliers: supplierUpsertSchema,
  manufacturers: manufacturerUpsertSchema,
  'disposal-reasons': disposalReasonUpsertSchema,
  'inventory-batches': inventoryBatchUpsertSchema,
  custodians: custodianUpsertSchema,
};
