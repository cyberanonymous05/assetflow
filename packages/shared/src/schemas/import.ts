import { z } from 'zod';

/** Target fields a spreadsheet column can map onto */
export const IMPORT_TARGET_FIELDS = [
  'assetCode',
  'assetNo',
  'description',
  'categoryCode',
  'categoryName',
  'locationCode',
  'companyCode',
  'quantity',
  'unitPrice',
  'serialNo',
  'poNumber',
  'invoiceNumber',
  'supplierCode',
  'manufacturerCode',
  'departmentCode',
  'custodianCode',
  'capitalisationDate',
  'warrantyEndDate',
] as const;
export type ImportTargetField = (typeof IMPORT_TARGET_FIELDS)[number];

export const importMappingSchema = z.object({
  uploadId: z.string().min(1),
  sheet: z.string().min(1),
  /** spreadsheet column header -> target field */
  mapping: z.record(z.enum(IMPORT_TARGET_FIELDS)),
  headerRow: z.coerce.number().int().min(1).default(1),
});
export type ImportMappingInput = z.infer<typeof importMappingSchema>;

export interface ImportRowError {
  referenceNumber: string; // row's asset code / number, or ROW <n>
  error: string;
}

export interface ImportPreview {
  columns: string[];
  rows: Record<string, unknown>[]; // first N mapped rows
  totalRows: number;
  errors: ImportRowError[];
  validCount: number;
}

export interface ImportCommitResult {
  inserted: number;
  updated: number;
  errors: ImportRowError[];
}

/** Validates one mapped row; returns error text or null. Pure & unit-tested. */
export function validateImportRow(row: Record<string, unknown>): string | null {
  if (!row.assetCode && !row.assetNo) return 'Missing asset number / code';
  if (!row.description) return 'Missing description';
  if (!row.categoryCode && !row.categoryName) return 'Missing category';
  if (row.quantity != null && (isNaN(Number(row.quantity)) || Number(row.quantity) < 1))
    return 'Quantity must be a positive number';
  if (row.unitPrice != null && row.unitPrice !== '' && isNaN(Number(row.unitPrice)))
    return 'Unit price must be a number';
  return null;
}
