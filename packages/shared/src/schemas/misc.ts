import { z } from 'zod';

/** Check-In/Out (asset loan) — modernizes legacy CheckInOut + Issue/Receive Tools */
export const loanIssueSchema = z.object({
  assetIds: z.array(z.string().uuid()).min(1, 'Select at least one asset'),
  custodianId: z.string().uuid({ message: 'Issued-to custodian is required' }),
  dueDate: z.string().optional().nullable(),
  expectedReturnDate: z.string().optional().nullable(),
  refNo: z.string().max(100).optional().nullable(),
  workOrderNo: z.string().max(100).optional().nullable(),
  remarks: z.string().max(1000).optional().nullable(),
});
export type LoanIssueInput = z.infer<typeof loanIssueSchema>;

export const loanReturnSchema = z.object({
  loanIds: z.array(z.string().uuid()).min(1),
  conditionNotes: z.string().max(1000).optional().nullable(),
  remarks: z.string().max(1000).optional().nullable(),
});
export type LoanReturnInput = z.infer<typeof loanReturnSchema>;

export const maintenanceScheduleSchema = z.object({
  assetId: z.string().uuid(),
  title: z.string().min(1).max(200),
  dueDate: z.string().min(1, 'Due date is required'),
  intervalDays: z.coerce.number().int().min(0).default(0), // 0 = one-off
  notes: z.string().max(1000).optional().nullable(),
  version: z.number().int().optional(),
});
export type MaintenanceScheduleInput = z.infer<typeof maintenanceScheduleSchema>;

export const scanSubmitSchema = z.object({
  inventoryBatchId: z.string().uuid(),
  scans: z
    .array(
      z.object({
        barcode: z.string().min(1),
        scannedAt: z.string(), // ISO; client timestamps support offline sync
        locationId: z.string().uuid().optional().nullable(),
      }),
    )
    .min(1),
});
export type ScanSubmitInput = z.infer<typeof scanSubmitSchema>;

export const orgSettingsSchema = z.object({
  orgName: z.string().min(1).max(200),
  currency: z.string().min(1).max(10).default('BHD'),
  depreciationMethod: z.enum(['STRAIGHT_LINE', 'DECLINING_BALANCE']).default('STRAIGHT_LINE'),
  decliningRate: z.coerce.number().min(0).max(1).default(0.2),
  warrantyAlertDays: z.coerce.number().int().min(1).default(30),
  maintenanceAlertDays: z.coerce.number().int().min(1).default(7),
});
export type OrgSettings = z.infer<typeof orgSettingsSchema>;

export const labelTemplateSchema = z.object({
  name: z.string().min(1).max(100),
  codeType: z.enum(['QR', 'CODE128']).default('QR'),
  showAssetCode: z.boolean().default(true),
  showDescription: z.boolean().default(true),
  showLocation: z.boolean().default(false),
  showCategory: z.boolean().default(false),
  widthMm: z.coerce.number().min(20).max(200).default(60),
  heightMm: z.coerce.number().min(15).max(150).default(30),
});
export type LabelTemplate = z.infer<typeof labelTemplateSchema>;

/**
 * Straight-line depreciation schedule. Pure & unit-tested.
 * Returns one row per year from capitalisation until book value reaches 0.
 */
export interface DepreciationRow {
  year: number;
  openingValue: number;
  depreciation: number;
  closingValue: number;
}

export function straightLineSchedule(unitPrice: number, lifeYears: number): DepreciationRow[] {
  if (unitPrice <= 0 || lifeYears <= 0) return [];
  const annual = unitPrice / lifeYears;
  const rows: DepreciationRow[] = [];
  let opening = unitPrice;
  for (let y = 1; y <= lifeYears; y++) {
    const dep = Math.min(annual, opening);
    const closing = Math.max(0, +(opening - dep).toFixed(4));
    rows.push({ year: y, openingValue: +opening.toFixed(4), depreciation: +dep.toFixed(4), closingValue: closing });
    opening = closing;
  }
  return rows;
}

export function decliningBalanceSchedule(
  unitPrice: number,
  rate: number,
  maxYears = 50,
): DepreciationRow[] {
  if (unitPrice <= 0 || rate <= 0 || rate >= 1) return [];
  const rows: DepreciationRow[] = [];
  let opening = unitPrice;
  for (let y = 1; y <= maxYears && opening > 0.01; y++) {
    const dep = +(opening * rate).toFixed(4);
    const closing = +(opening - dep).toFixed(4);
    rows.push({ year: y, openingValue: +opening.toFixed(4), depreciation: dep, closingValue: closing });
    opening = closing;
  }
  return rows;
}

/** Current book value given capitalisation date, price and life. */
export function currentBookValue(
  unitPrice: number,
  lifeYears: number,
  capitalisationDate: Date,
  asOf: Date = new Date(),
): number {
  if (unitPrice <= 0 || lifeYears <= 0) return unitPrice;
  const elapsedYears = (asOf.getTime() - capitalisationDate.getTime()) / (365.25 * 24 * 3600 * 1000);
  if (elapsedYears <= 0) return unitPrice;
  const dep = (unitPrice / lifeYears) * elapsedYears;
  return Math.max(0, +(unitPrice - dep).toFixed(2));
}
