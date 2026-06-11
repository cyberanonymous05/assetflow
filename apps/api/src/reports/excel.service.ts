import { Injectable } from '@nestjs/common';
import { ReportResult } from '@smart-assets/shared';
import * as ExcelJS from 'exceljs';

@Injectable()
export class ExcelService {
  /** Renders a ReportResult to a styled .xlsx buffer. */
  async fromReport(title: string, result: ReportResult): Promise<Buffer> {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet(title.slice(0, 31));

    ws.addRow([title]);
    ws.getRow(1).font = { bold: true, size: 14, color: { argb: 'FF0F766E' } };
    ws.addRow([`Generated ${new Date().toISOString()}`]);
    ws.addRow([]);

    const headerRow = ws.addRow(result.columns.map((c) => c.label));
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.eachCell((cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
      cell.border = { bottom: { style: 'thin' } };
    });

    for (const row of result.rows) {
      ws.addRow(
        result.columns.map((c) => {
          const v = row[c.key];
          if (v instanceof Date) return v;
          if (c.type === 'date' && typeof v === 'string' && v) return new Date(v);
          return v ?? '';
        }),
      );
    }

    result.columns.forEach((c, i) => {
      const col = ws.getColumn(i + 1);
      col.width = Math.max(14, c.label.length + 4);
      if (c.type === 'currency') col.numFmt = '#,##0.00';
      if (c.type === 'date') col.numFmt = 'yyyy-mm-dd';
    });

    return Buffer.from(await wb.xlsx.writeBuffer());
  }
}
