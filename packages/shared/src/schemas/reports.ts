import { z } from 'zod';
import { advancedFilterSchema } from '../list';

export const reportParamsSchema = advancedFilterSchema.extend({
  movementType: z.string().optional(),
  movedFrom: z.string().optional(),
  movedTo: z.string().optional(),
  disposedFrom: z.string().optional(),
  disposedTo: z.string().optional(),
  approvedFrom: z.string().optional(),
  approvedTo: z.string().optional(),
  scanFrom: z.string().optional(),
  scanTo: z.string().optional(),
  inventoryBatchId: z.string().optional(),
  activityType: z
    .enum(['CREATE', 'UPDATE', 'DELETE', 'MOVE', 'DISPOSE', 'APPROVE', 'REJECT', 'LOGIN', 'IMPORT', 'SCAN'])
    .optional(),
  activityFrom: z.string().optional(),
  activityTo: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(1000).default(50),
});
export type ReportParams = z.infer<typeof reportParamsSchema>;

export interface ReportColumn {
  key: string;
  label: string;
  type?: 'string' | 'number' | 'date' | 'currency' | 'image';
}

export interface ReportResult {
  columns: ReportColumn[];
  rows: Record<string, unknown>[];
  total: number;
}

/** Custom report builder definition (whitelisted fields only — never raw SQL) */
export const CUSTOM_REPORT_FIELDS = [
  'assetCode',
  'description',
  'assetNo',
  'serialNo',
  'status',
  'assetType',
  'unitPrice',
  'quantity',
  'categoryName',
  'categoryPathNames',
  'locationName',
  'locationPathNames',
  'departmentName',
  'custodianName',
  'supplierName',
  'manufacturerName',
  'capitalisationDate',
  'warrantyEndDate',
  'createdAt',
] as const;
export type CustomReportField = (typeof CUSTOM_REPORT_FIELDS)[number];

export const customReportDefSchema = z.object({
  name: z.string().min(1).max(200),
  fields: z.array(z.enum(CUSTOM_REPORT_FIELDS)).min(1),
  groupBy: z.enum(CUSTOM_REPORT_FIELDS).optional().nullable(),
  filters: advancedFilterSchema.default({}),
  schedule: z
    .object({
      // standard 5-field cron only (no seconds field => max frequency once a minute)
      cron: z
        .string()
        .regex(
          /^(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)$/,
          'Use a standard 5-field cron expression, e.g. "0 8 * * 1"',
        )
        .refine((c) => /^[\d*,/\-A-Za-z\s]+$/.test(c), 'Invalid cron characters'),
      recipients: z.array(z.string().email()).min(1),
      enabled: z.boolean().default(true),
    })
    .optional()
    .nullable(),
});
export type CustomReportDef = z.infer<typeof customReportDefSchema>;
