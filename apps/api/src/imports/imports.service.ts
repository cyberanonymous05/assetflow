import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ImportCommitResult,
  ImportMappingInput,
  ImportPreview,
  ImportRowError,
  validateImportRow,
} from '@smart-assets/shared';
import * as ExcelJS from 'exceljs';
import { randomUUID } from 'crypto';
import { mkdir, readFile, writeFile } from 'fs/promises';
import { join } from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/decorators';

const UPLOAD_DIR = join(process.cwd(), 'uploads', 'imports');

/**
 * Bulk Excel/CSV import (modernized "JDE Asset Upload").
 * Flow: upload -> sheets -> preview(mapping) -> commit.
 * Commit resolves master references in JS, then upserts through a single
 * MSSQL MERGE over OPENJSON — one round trip for the whole batch.
 */
@Injectable()
export class ImportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async storeUpload(file: Express.Multer.File): Promise<{ uploadId: string }> {
    if (!/\.(xlsx|xls|csv)$/i.test(file.originalname))
      throw new BadRequestException('Only .xlsx, .xls or .csv files are supported');
    if (file.size > 20 * 1024 * 1024)
      throw new BadRequestException('Import files are limited to 20 MB');
    await mkdir(UPLOAD_DIR, { recursive: true });
    const uploadId = randomUUID();
    const ext = file.originalname.split('.').pop()!.toLowerCase();
    await writeFile(join(UPLOAD_DIR, `${uploadId}.${ext}`), file.buffer);
    return { uploadId };
  }

  private async loadWorkbook(uploadId: string): Promise<ExcelJS.Workbook> {
    // uploadId becomes part of a filesystem path — only our own UUIDs are valid
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(uploadId))
      throw new BadRequestException('Invalid upload id');
    const wb = new ExcelJS.Workbook();
    for (const ext of ['xlsx', 'xls', 'csv']) {
      try {
        const buf = await readFile(join(UPLOAD_DIR, `${uploadId}.${ext}`));
        if (ext === 'csv') {
          const ws = wb.addWorksheet('Sheet1');
          const lines = buf.toString('utf8').split(/\r?\n/).filter(Boolean);
          for (const line of lines) ws.addRow(parseCsvLine(line));
          return wb;
        }
        await wb.xlsx.load(buf as any);
        return wb;
      } catch (e: any) {
        if (e.code !== 'ENOENT') throw e;
      }
    }
    throw new NotFoundException('Upload not found or expired');
  }

  async sheets(uploadId: string): Promise<string[]> {
    const wb = await this.loadWorkbook(uploadId);
    return wb.worksheets.map((w) => w.name);
  }

  /** Raw column headers of a sheet so the UI can offer mapping choices. */
  async columns(uploadId: string, sheet: string, headerRow = 1): Promise<string[]> {
    const ws = (await this.loadWorkbook(uploadId)).getWorksheet(sheet);
    if (!ws) throw new NotFoundException(`Sheet ${sheet} not found`);
    const header = ws.getRow(headerRow);
    const cols: string[] = [];
    header.eachCell({ includeEmpty: false }, (cell) => cols.push(String(cell.value ?? '').trim()));
    return cols.filter(Boolean);
  }

  async preview(input: ImportMappingInput): Promise<ImportPreview> {
    const { rows, columns } = await this.readMapped(input);
    const errors: ImportRowError[] = [];
    let validCount = 0;
    rows.forEach((row, i) => {
      const err = validateImportRow(row);
      if (err) errors.push({ referenceNumber: String(row.assetCode ?? row.assetNo ?? `ROW ${i + 2}`), error: err });
      else validCount++;
    });
    return { columns, rows: rows.slice(0, 50), totalRows: rows.length, errors, validCount };
  }

  async commit(input: ImportMappingInput, user: AuthUser): Promise<ImportCommitResult> {
    const { rows } = await this.readMapped(input);
    const errors: ImportRowError[] = [];
    const valid: Record<string, unknown>[] = [];
    rows.forEach((row, i) => {
      const err = validateImportRow(row);
      if (err) errors.push({ referenceNumber: String(row.assetCode ?? row.assetNo ?? `ROW ${i + 2}`), error: err });
      else valid.push(row);
    });

    // resolve master references
    const [categories, locations, suppliers, manufacturers, departments, custodians] =
      await Promise.all([
        this.prisma.category.findMany({ select: { id: true, code: true, name: true, level: true } }),
        this.prisma.location.findMany({ select: { id: true, code: true, level: true } }),
        this.prisma.supplier.findMany({ select: { id: true, code: true } }),
        this.prisma.manufacturer.findMany({ select: { id: true, code: true } }),
        this.prisma.department.findMany({ select: { id: true, code: true } }),
        this.prisma.custodian.findMany({ select: { id: true, code: true } }),
      ]);
    const leafCats = categories.filter((c) => c.level === 3);
    const rooms = locations.filter((l) => l.level === 4);
    const byCode = <T extends { code: string }>(xs: T[]) =>
      new Map(xs.map((x) => [x.code.toLowerCase(), x]));
    const catByCode = byCode(leafCats);
    const catByName = new Map(leafCats.map((c) => [c.name.toLowerCase(), c]));
    const roomByCode = byCode(rooms);
    const supByCode = byCode(suppliers);
    const manByCode = byCode(manufacturers);
    const depByCode = byCode(departments);
    const cusByCode = byCode(custodians);

    const resolved: any[] = [];
    for (const row of valid) {
      const ref = String(row.assetCode ?? row.assetNo);
      const cat =
        catByCode.get(String(row.categoryCode ?? '').toLowerCase()) ??
        catByName.get(String(row.categoryName ?? '').toLowerCase());
      if (!cat) {
        errors.push({ referenceNumber: ref, error: `Unknown leaf category '${row.categoryCode ?? row.categoryName}'` });
        continue;
      }
      const room = roomByCode.get(String(row.locationCode ?? '').toLowerCase());
      if (row.locationCode && !room) {
        errors.push({ referenceNumber: ref, error: `Unknown room location '${row.locationCode}'` });
        continue;
      }
      if (!room) {
        errors.push({ referenceNumber: ref, error: 'Missing location code' });
        continue;
      }
      resolved.push({
        assetCode: String(row.assetCode ?? row.assetNo),
        assetNo: row.assetNo != null ? String(row.assetNo) : null,
        description: String(row.description),
        categoryId: cat.id,
        locationId: room.id,
        quantity: row.quantity != null && row.quantity !== '' ? Number(row.quantity) : 1,
        unitPrice: row.unitPrice != null && row.unitPrice !== '' ? Number(row.unitPrice) : 0,
        serialNo: row.serialNo != null ? String(row.serialNo) : null,
        poNumber: row.poNumber != null ? String(row.poNumber) : null,
        invoiceNumber: row.invoiceNumber != null ? String(row.invoiceNumber) : null,
        supplierId: supByCode.get(String(row.supplierCode ?? '').toLowerCase())?.id ?? null,
        manufacturerId: manByCode.get(String(row.manufacturerCode ?? '').toLowerCase())?.id ?? null,
        departmentId: depByCode.get(String(row.departmentCode ?? '').toLowerCase())?.id ?? null,
        custodianId: cusByCode.get(String(row.custodianCode ?? '').toLowerCase())?.id ?? null,
        capitalisationDate: toIsoOrNull(row.capitalisationDate),
        warrantyEndDate: toIsoOrNull(row.warrantyEndDate),
      });
    }

    let inserted = 0;
    let updated = 0;
    if (resolved.length) {
      ({ inserted, updated } = await this.mergeAssets(resolved));
      // ensure every imported asset has its code as a barcode
      await this.prisma.$executeRaw`
        INSERT INTO [asset].[AssetBarcode] ([assetId], [value])
        SELECT a.[id], a.[assetCode]
        FROM [asset].[Asset] a
        WHERE a.[createdThrough] = 'IMPORT'
          AND NOT EXISTS (SELECT 1 FROM [asset].[AssetBarcode] b WHERE b.[value] = a.[assetCode])`;
    }

    this.audit.log({
      entityType: 'Import',
      action: 'IMPORT',
      after: { inserted, updated, errors: errors.length, sheet: input.sheet },
      user,
    });
    return { inserted, updated, errors };
  }

  /** Single MERGE statement over OPENJSON — MSSQL-native bulk upsert. */
  private async mergeAssets(rows: any[]): Promise<{ inserted: number; updated: number }> {
    const json = JSON.stringify(rows);
    const result: any[] = await this.prisma.$queryRaw`
      MERGE [asset].[Asset] AS t
      USING (
        SELECT * FROM OPENJSON(${json}) WITH (
          [assetCode] NVARCHAR(100) '$.assetCode',
          [assetNo] NVARCHAR(100) '$.assetNo',
          [description] NVARCHAR(1000) '$.description',
          [categoryId] UNIQUEIDENTIFIER '$.categoryId',
          [locationId] UNIQUEIDENTIFIER '$.locationId',
          [quantity] INT '$.quantity',
          [unitPrice] DECIMAL(18,4) '$.unitPrice',
          [serialNo] NVARCHAR(100) '$.serialNo',
          [poNumber] NVARCHAR(100) '$.poNumber',
          [invoiceNumber] NVARCHAR(100) '$.invoiceNumber',
          [supplierId] UNIQUEIDENTIFIER '$.supplierId',
          [manufacturerId] UNIQUEIDENTIFIER '$.manufacturerId',
          [departmentId] UNIQUEIDENTIFIER '$.departmentId',
          [custodianId] UNIQUEIDENTIFIER '$.custodianId',
          [capitalisationDate] DATETIME2 '$.capitalisationDate',
          [warrantyEndDate] DATETIME2 '$.warrantyEndDate'
        )
      ) AS s
      ON t.[assetCode] = s.[assetCode]
      WHEN MATCHED THEN UPDATE SET
        t.[description] = s.[description],
        t.[assetNo] = s.[assetNo],
        t.[categoryId] = s.[categoryId],
        t.[locationId] = s.[locationId],
        t.[quantity] = s.[quantity],
        t.[unitPrice] = s.[unitPrice],
        t.[serialNo] = s.[serialNo],
        t.[poNumber] = s.[poNumber],
        t.[invoiceNumber] = s.[invoiceNumber],
        t.[supplierId] = s.[supplierId],
        t.[manufacturerId] = s.[manufacturerId],
        t.[departmentId] = s.[departmentId],
        t.[custodianId] = s.[custodianId],
        t.[capitalisationDate] = s.[capitalisationDate],
        t.[warrantyEndDate] = s.[warrantyEndDate],
        t.[version] = t.[version] + 1,
        t.[updatedAt] = SYSDATETIME()
      WHEN NOT MATCHED THEN INSERT (
        [assetCode], [assetNo], [description], [categoryId], [locationId],
        [quantity], [unitPrice], [serialNo], [poNumber], [invoiceNumber],
        [supplierId], [manufacturerId], [departmentId], [custodianId],
        [capitalisationDate], [warrantyEndDate], [createdThrough], [createdAt], [updatedAt]
      ) VALUES (
        s.[assetCode], s.[assetNo], s.[description], s.[categoryId], s.[locationId],
        s.[quantity], s.[unitPrice], s.[serialNo], s.[poNumber], s.[invoiceNumber],
        s.[supplierId], s.[manufacturerId], s.[departmentId], s.[custodianId],
        s.[capitalisationDate], s.[warrantyEndDate], 'IMPORT', SYSDATETIME(), SYSDATETIME()
      )
      OUTPUT $action AS [action];`;
    const inserted = result.filter((r) => r.action === 'INSERT').length;
    const updated = result.filter((r) => r.action === 'UPDATE').length;
    return { inserted, updated };
  }

  private async readMapped(input: ImportMappingInput) {
    const ws = (await this.loadWorkbook(input.uploadId)).getWorksheet(input.sheet);
    if (!ws) throw new NotFoundException(`Sheet ${input.sheet} not found`);
    const header = ws.getRow(input.headerRow);
    const colIndex = new Map<number, string>(); // excel col -> target field
    header.eachCell({ includeEmpty: false }, (cell, col) => {
      const target = input.mapping[String(cell.value ?? '').trim()];
      if (target) colIndex.set(col, target);
    });
    if (!colIndex.size) throw new BadRequestException('No columns are mapped');

    const rows: Record<string, unknown>[] = [];
    ws.eachRow((row, rowNumber) => {
      if (rowNumber <= input.headerRow) return;
      const mapped: Record<string, unknown> = {};
      let hasValue = false;
      for (const [col, field] of colIndex) {
        const v = normalizeCell(row.getCell(col).value);
        if (v != null && v !== '') hasValue = true;
        mapped[field] = v;
      }
      if (hasValue) rows.push(mapped);
    });
    return { rows, columns: [...colIndex.values()] };
  }
}

function normalizeCell(v: ExcelJS.CellValue): unknown {
  if (v == null) return null;
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'object') {
    if ('result' in (v as any)) return (v as any).result ?? null; // formula
    if ('text' in (v as any)) return (v as any).text; // rich text / hyperlink
    return String(v);
  }
  return v;
}

function toIsoOrNull(v: unknown): string | null {
  if (v == null || v === '') return null;
  const d = new Date(String(v));
  return isNaN(d.getTime()) ? null : d.toISOString();
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQ) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') inQ = false;
      else cur += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out;
}
