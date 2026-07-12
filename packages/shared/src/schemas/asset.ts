import { z } from 'zod';
import { ASSET_TYPES, REGISTER_AS } from '../enums';

const dateStr = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}/, 'Use YYYY-MM-DD')
  .optional()
  .nullable();

export const assetUpsertSchema = z.object({
  // Asset Details
  registerAs: z.enum(REGISTER_AS).default('PARENT'),
  parentId: z.string().uuid().optional().nullable(),
  assetType: z.enum(ASSET_TYPES).default('TANGIBLE'),
  categoryId: z.string().uuid({ message: 'Category is required' }),
  assetCode: z.string().max(100).optional().or(z.literal('')),
  barcodes: z.array(z.string().min(1).max(100)).default([]),
  description: z.string().min(1, 'Description is required').max(1000),
  serialNumber: z.string().optional().nullable(),
  model: z.string().optional().nullable(),
  brand: z.string().optional().nullable(),
  bookable: z.boolean().optional().default(false),
  condition: z.string().optional().default("GOOD"),
  assetNo: z.string().max(100).optional().nullable(),
  refCode: z.string().max(100).optional().nullable(),
  serialNo: z.string().max(100).optional().nullable(),
  assetLife: z.coerce.number().int().min(0).max(200).optional().nullable(),
  poNumber: z.string().max(100).optional().nullable(),
  remarks: z.string().max(2000).optional().nullable(),
  unitPrice: z.coerce.number().min(0).default(0),
  transactionNo: z.string().max(100).optional().nullable(),
  invoiceNumber: z.string().max(100).optional().nullable(),
  deliveryDate: dateStr,
  invoiceDate: dateStr,
  expiryDate: dateStr,
  serviceStartDate: dateStr,
  serviceEndDate: dateStr,
  warrantyStartDate: dateStr,
  warrantyEndDate: dateStr,
  warrantyType: z.string().max(50).optional().nullable(),
  capitalisationDate: dateStr,
  poDate: dateStr,
  metallicTagNumber: z.string().max(100).optional().nullable(),
  isOperational: z.boolean().default(true),
  status: z.string().default('ACTIVE'),

  // Location Details
  locationId: z.string().uuid({ message: 'Location (room) is required' }),
  quantity: z.coerce.number().int().min(1).default(1),
  departmentId: z.string().uuid().optional().nullable(),
  custodianId: z.string().uuid().optional().nullable(),
  supplierId: z.string().uuid().optional().nullable(),
  manufacturerId: z.string().uuid().optional().nullable(),

  // Other Details
  createdThrough: z.string().max(50).default('MANUAL'),
  jdeState: z.string().max(50).optional().nullable(),
  dnNo: z.string().max(100).optional().nullable(),
  requestNo: z.string().max(100).optional().nullable(),
  customFields: z.record(z.union([z.string(), z.number(), z.boolean(), z.null()])).default({}),

  version: z.number().int().optional(),
});
export type AssetUpsertInput = z.infer<typeof assetUpsertSchema>;

/** Asset Modification cannot change location/custodian (use Asset Movement). */
export const assetModifySchema = assetUpsertSchema.omit({
  locationId: true,
  departmentId: true,
  custodianId: true,
});
export type AssetModifyInput = z.infer<typeof assetModifySchema>;

export const bulkModifySchema = z.object({
  assetIds: z.array(z.string().uuid()).min(1),
  set: z
    .object({
      assetLife: z.coerce.number().int().min(0).optional(),
      remarks: z.string().max(2000).optional(),
      supplierId: z.string().uuid().optional(),
      manufacturerId: z.string().uuid().optional(),
      assetType: z.enum(ASSET_TYPES).optional(),
      warrantyEndDate: z.string().optional(),
      serviceEndDate: z.string().optional(),
    })
    .refine((s) => Object.keys(s).length > 0, 'Choose at least one field to update'),
});
export type BulkModifyInput = z.infer<typeof bulkModifySchema>;

export const customFieldDefSchema = z.object({
  key: z
    .string()
    .min(1)
    .max(50)
    .regex(/^[a-zA-Z][a-zA-Z0-9_]*$/, 'Letters, digits and underscores'),
  label: z.string().min(1).max(100),
  fieldType: z.enum(['TEXT', 'NUMBER', 'DATE', 'SELECT', 'BOOLEAN']),
  options: z.array(z.string()).optional().nullable(),
  isActive: z.boolean().default(true),
});
export type CustomFieldDefInput = z.infer<typeof customFieldDefSchema>;
