import ExcelJS from 'exceljs';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export interface ExportColumn {
  key: string;
  label: string;
}

function cellText(v: unknown): string {
  if (v == null) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

function download(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportCsv(columns: ExportColumn[], rows: Record<string, unknown>[], fileName: string) {
  const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const lines = [
    columns.map((c) => esc(c.label)).join(','),
    ...rows.map((r) => columns.map((c) => esc(cellText(r[c.key]))).join(',')),
  ];
  download(new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' }), `${fileName}.csv`);
}

export async function exportExcel(
  columns: ExportColumn[],
  rows: Record<string, unknown>[],
  fileName: string,
) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(fileName.slice(0, 31));
  const header = ws.addRow(columns.map((c) => c.label));
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
  });
  rows.forEach((r) => ws.addRow(columns.map((c) => r[c.key] ?? '')));
  columns.forEach((c, i) => (ws.getColumn(i + 1).width = Math.max(14, c.label.length + 4)));
  const buf = await wb.xlsx.writeBuffer();
  download(
    new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `${fileName}.xlsx`,
  );
}

export function exportPdf(columns: ExportColumn[], rows: Record<string, unknown>[], fileName: string) {
  const doc = new jsPDF({ orientation: columns.length > 6 ? 'landscape' : 'portrait' });
  doc.setFontSize(13);
  doc.setTextColor('#0f766e');
  doc.text(fileName, 14, 14);
  autoTable(doc, {
    startY: 20,
    head: [columns.map((c) => c.label)],
    body: rows.map((r) => columns.map((c) => cellText(r[c.key]))),
    styles: { fontSize: 8 },
    headStyles: { fillColor: [15, 118, 110] },
  });
  doc.save(`${fileName}.pdf`);
}
