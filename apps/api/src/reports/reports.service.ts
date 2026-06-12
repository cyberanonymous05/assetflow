import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  CUSTOM_REPORT_FIELDS,
  CustomReportDef,
  ReportParams,
  ReportResult,
  currentBookValue,
} from '@smart-assets/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AssetsService } from '../assets/assets.service';
import { ASSET_REPORT_COLUMNS, REPORT_TREE } from './reports.registry';
import { StorageService } from '../storage/storage.service';

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly assets: AssetsService,
    private readonly storage: StorageService,
  ) {}

  tree() {
    return REPORT_TREE;
  }

  async run(key: string, params: ReportParams): Promise<ReportResult> {
    const def = REPORT_TREE.find((r) => r.key === key);
    if (!def) throw new NotFoundException(`Unknown report: ${key}`);
    switch (key) {
      case 'asset.list':
      case 'asset.fixed-register':
        return this.assetReport(params, key === 'asset.fixed-register');
      case 'asset.with-image':
        return this.assetWithImage(params);
      case 'asset.value':
        return this.assetValue(params);
      case 'asset.categorywise':
        return this.categorywise(params);
      case 'asset.depreciation':
        return this.depreciationReport(params, false);
      case 'asset.fully-depreciated':
        return this.depreciationReport(params, true);
      case 'asset.timeline':
        return this.timelineReport(params);
      case 'loan.list':
        return this.loanReport(params);
      case 'movement.list':
        return this.movementReport(params, undefined);
      case 'movement.pending':
        return this.movementReport(params, 'PENDING');
      case 'disposal.list':
        return this.disposalReport(params, undefined);
      case 'disposal.pending':
        return this.disposalReport(params, 'PENDING');
      case 'inventory.scanned':
        return this.scanReport(params, 'SCANNED');
      case 'inventory.invalid':
        return this.scanReport(params, 'INVALID');
      case 'inventory.missing':
        return this.missingReport(params);
      case 'inventory.detailed':
        return this.scanReport(params, undefined);
      case 'activity.log':
        return this.activityReport(params);
      default:
        if (key.startsWith('master.')) return this.masterReport(key.slice('master.'.length));
        throw new NotFoundException(`Unknown report: ${key}`);
    }
  }

  // ── asset reports ──

  private async assetReport(params: ReportParams, fixedRegister: boolean): Promise<ReportResult> {
    const where = await this.assets.advancedWhere(params);
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.asset.findMany({
        where,
        include: {
          category: true,
          location: true,
          department: true,
          custodian: true,
          supplier: true,
          manufacturer: true,
        },
        orderBy: { assetCode: 'asc' },
        skip: (params.page - 1) * params.pageSize,
        take: params.pageSize,
      }),
      this.prisma.asset.count({ where }),
    ]);
    const columns = fixedRegister
      ? [
          ...ASSET_REPORT_COLUMNS,
          { key: 'serialNo', label: 'Serial No' },
          { key: 'supplierName', label: 'Supplier' },
          { key: 'manufacturerName', label: 'Manufacturer' },
          { key: 'assetLife', label: 'Life (yrs)', type: 'number' as const },
          { key: 'bookValue', label: 'Book Value', type: 'currency' as const },
          { key: 'warrantyEndDate', label: 'Warranty End', type: 'date' as const },
        ]
      : ASSET_REPORT_COLUMNS;
    return {
      columns,
      total,
      rows: rows.map((a) => ({
        assetCode: a.assetCode,
        description: a.description,
        categoryName: a.category.name,
        locationName: a.location.name,
        departmentName: a.department?.name ?? '',
        custodianName: a.custodian?.name ?? '',
        supplierName: a.supplier?.name ?? '',
        manufacturerName: a.manufacturer?.name ?? '',
        status: a.status,
        quantity: a.quantity,
        unitPrice: Number(a.unitPrice),
        serialNo: a.serialNo ?? '',
        assetLife: a.assetLife ?? '',
        bookValue:
          a.capitalisationDate && a.assetLife
            ? currentBookValue(Number(a.unitPrice), a.assetLife, a.capitalisationDate)
            : Number(a.unitPrice),
        capitalisationDate: a.capitalisationDate,
        warrantyEndDate: a.warrantyEndDate,
      })),
    };
  }

  private async assetWithImage(params: ReportParams): Promise<ReportResult> {
    const base = await this.assetReport(params, false);
    const codes = base.rows.map((r) => String(r.assetCode));
    const withImages = await this.prisma.asset.findMany({
      where: { assetCode: { in: codes } },
      select: { assetCode: true, images: { where: { isPrimary: true }, take: 1 } },
    });
    const imgByCode = new Map(
      withImages.map((a) => [a.assetCode, a.images[0]?.storageKey ?? null]),
    );
    const rows = await Promise.all(
      base.rows.map(async (r) => {
        const key = imgByCode.get(String(r.assetCode));
        return { ...r, imageUrl: key ? await this.storage.presignGet(key) : null };
      }),
    );
    return {
      columns: [{ key: 'imageUrl', label: 'Image', type: 'image' }, ...base.columns],
      rows,
      total: base.total,
    };
  }

  private async assetValue(params: ReportParams): Promise<ReportResult> {
    const base = await this.assetReport(params, true);
    const totalValue = base.rows.reduce((s, r) => s + Number(r.unitPrice) * Number(r.quantity), 0);
    const totalBook = base.rows.reduce((s, r) => s + Number(r.bookValue), 0);
    return {
      ...base,
      rows: [
        ...base.rows,
        { assetCode: 'TOTAL', description: '', unitPrice: totalValue, bookValue: totalBook },
      ],
    };
  }

  private async categorywise(params: ReportParams): Promise<ReportResult> {
    const where = await this.assets.advancedWhere(params);
    const grouped = await this.prisma.asset.groupBy({
      by: ['categoryId'],
      where,
      _count: { _all: true },
      _sum: { quantity: true },
    });
    const cats = await this.prisma.category.findMany({
      where: { id: { in: grouped.map((g) => g.categoryId) } },
    });
    const catById = new Map(cats.map((c) => [c.id, c]));
    return {
      columns: [
        { key: 'categoryName', label: 'Category' },
        { key: 'assetCount', label: 'Assets', type: 'number' },
        { key: 'totalQuantity', label: 'Total Qty', type: 'number' },
      ],
      rows: grouped
        .map((g) => ({
          categoryName: catById.get(g.categoryId)?.name ?? g.categoryId,
          assetCount: g._count._all,
          totalQuantity: g._sum.quantity ?? 0,
        }))
        .sort((a, b) => b.assetCount - a.assetCount),
      total: grouped.length,
    };
  }

  /** Per-asset depreciation: annual charge, accumulated to date, current book value. */
  private async depreciationReport(params: ReportParams, fullyDepreciatedOnly: boolean): Promise<ReportResult> {
    const where = await this.assets.advancedWhere(params, { status: { not: 'DISPOSED' } });
    const all = await this.prisma.asset.findMany({
      where,
      include: { category: true, location: true },
      orderBy: { assetCode: 'asc' },
    });
    const now = new Date();
    const computed = all.map((a) => {
      const price = Number(a.unitPrice);
      const life = a.assetLife ?? a.category.assetLife ?? 0;
      const book =
        a.capitalisationDate && life > 0
          ? currentBookValue(price, life, a.capitalisationDate, now)
          : price;
      return {
        assetCode: a.assetCode,
        description: a.description,
        categoryName: a.category.name,
        locationName: a.location.name,
        capitalisationDate: a.capitalisationDate,
        assetLife: life || '',
        unitPrice: price,
        annualDepreciation: life > 0 ? +(price / life).toFixed(2) : 0,
        accumulatedDepreciation: +(price - book).toFixed(2),
        bookValue: book,
      };
    });
    const rows = (fullyDepreciatedOnly ? computed.filter((r) => r.bookValue <= 0) : computed).slice(
      (params.page - 1) * params.pageSize,
      params.page * params.pageSize,
    );
    const total = fullyDepreciatedOnly ? computed.filter((r) => r.bookValue <= 0).length : computed.length;
    return {
      columns: [
        { key: 'assetCode', label: 'Asset Code' },
        { key: 'description', label: 'Description' },
        { key: 'categoryName', label: 'Category' },
        { key: 'locationName', label: 'Location' },
        { key: 'capitalisationDate', label: 'Capitalised', type: 'date' },
        { key: 'assetLife', label: 'Life (yrs)', type: 'number' },
        { key: 'unitPrice', label: 'Cost', type: 'currency' },
        { key: 'annualDepreciation', label: 'Annual Dep.', type: 'currency' },
        { key: 'accumulatedDepreciation', label: 'Accumulated', type: 'currency' },
        { key: 'bookValue', label: 'Book Value', type: 'currency' },
      ],
      rows,
      total,
    };
  }

  /** Full audit-trail timeline for assets matching the code/description filter. */
  private async timelineReport(params: ReportParams): Promise<ReportResult> {
    const where = await this.assets.advancedWhere(params);
    const assets = await this.prisma.asset.findMany({ where, select: { id: true, assetCode: true }, take: 50 });
    if (!assets.length) return { columns: [], rows: [], total: 0 };
    const codeById = new Map(assets.map((a) => [a.id, a.assetCode]));
    const events = await this.prisma.auditLog.findMany({
      where: { entityType: 'Asset', entityId: { in: assets.map((a) => a.id) } },
      orderBy: { at: 'asc' },
      take: 1000,
    });
    return {
      columns: [
        { key: 'assetCode', label: 'Asset' },
        { key: 'at', label: 'When', type: 'date' },
        { key: 'action', label: 'Event' },
        { key: 'userName', label: 'By' },
        { key: 'detail', label: 'Detail' },
      ],
      rows: events.map((e) => ({
        assetCode: codeById.get(e.entityId ?? '') ?? '',
        at: e.at,
        action: e.action,
        userName: e.userName ?? e.userId ?? '',
        detail: (e.afterJson ?? '').slice(0, 200),
      })),
      total: events.length,
    };
  }

  /** Check-In/Out register. */
  private async loanReport(params: ReportParams): Promise<ReportResult> {
    const where: any = {};
    if (params.assetCode)
      where.asset = { assetCode: { contains: params.assetCode } };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.assetLoan.findMany({
        where,
        include: {
          asset: { select: { assetCode: true, description: true } },
          custodian: { select: { name: true } },
          issuedBy: { select: { fullName: true } },
        },
        orderBy: { issueDate: 'desc' },
        skip: (params.page - 1) * params.pageSize,
        take: params.pageSize,
      }),
      this.prisma.assetLoan.count({ where }),
    ]);
    return {
      columns: [
        { key: 'assetCode', label: 'Asset' },
        { key: 'description', label: 'Description' },
        { key: 'custodian', label: 'Issued To' },
        { key: 'issuedBy', label: 'Issued By' },
        { key: 'issueDate', label: 'Issued', type: 'date' },
        { key: 'dueDate', label: 'Due', type: 'date' },
        { key: 'returnDate', label: 'Returned', type: 'date' },
        { key: 'status', label: 'Status' },
        { key: 'refNo', label: 'Ref No' },
      ],
      rows: rows.map((l) => ({
        assetCode: l.asset.assetCode,
        description: l.asset.description,
        custodian: l.custodian.name,
        issuedBy: l.issuedBy.fullName,
        issueDate: l.issueDate,
        dueDate: l.dueDate,
        returnDate: l.returnDate,
        status: l.status,
        refNo: l.refNo ?? '',
      })),
      total,
    };
  }

  // ── movement / disposal ──

  private async movementReport(params: ReportParams, status?: string): Promise<ReportResult> {
    const where: any = { type: 'MOVEMENT', ...(status ? { status } : {}) };
    if (params.movedFrom) where.createdAt = { gte: new Date(params.movedFrom) };
    if (params.movedTo)
      where.createdAt = { ...(where.createdAt ?? {}), lte: endOfDay(params.movedTo) };
    const rows = await this.prisma.approvalRequest.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: params.pageSize,
      skip: (params.page - 1) * params.pageSize,
      include: {
        maker: { select: { fullName: true } },
        movement: {
          include: {
            fromLocation: true,
            toLocation: true,
            fromDepartment: true,
            toDepartment: true,
            fromCustodian: true,
            toCustodian: true,
            assets: { include: { asset: true } },
          },
        },
      },
    });
    const total = await this.prisma.approvalRequest.count({ where });
    return {
      columns: [
        { key: 'createdAt', label: 'Requested', type: 'date' },
        { key: 'maker', label: 'Requested By' },
        { key: 'assets', label: 'Assets' },
        { key: 'fromLocation', label: 'From Location' },
        { key: 'toLocation', label: 'To Location' },
        { key: 'fromDepartment', label: 'From Department' },
        { key: 'toDepartment', label: 'To Department' },
        { key: 'fromCustodian', label: 'From Custodian' },
        { key: 'toCustodian', label: 'To Custodian' },
        { key: 'reason', label: 'Reason' },
        { key: 'status', label: 'Status' },
      ],
      rows: rows.map((r) => ({
        createdAt: r.createdAt,
        maker: r.maker.fullName,
        assets: r.movement?.assets.map((a) => a.asset.assetCode).join(', ') ?? '',
        fromLocation: r.movement?.fromLocation.name ?? '',
        toLocation: r.movement?.toLocation.name ?? '',
        fromDepartment: r.movement?.fromDepartment?.name ?? '',
        toDepartment: r.movement?.toDepartment?.name ?? '',
        fromCustodian: r.movement?.fromCustodian?.name ?? '',
        toCustodian: r.movement?.toCustodian?.name ?? '',
        reason: r.movement?.reason ?? '',
        status: r.status,
      })),
      total,
    };
  }

  private async disposalReport(params: ReportParams, status?: string): Promise<ReportResult> {
    const where: any = { type: 'DISPOSAL', ...(status ? { status } : {}) };
    if (params.disposedFrom) where.createdAt = { gte: new Date(params.disposedFrom) };
    if (params.disposedTo)
      where.createdAt = { ...(where.createdAt ?? {}), lte: endOfDay(params.disposedTo) };
    if (params.approvedFrom) where.decidedAt = { gte: new Date(params.approvedFrom) };
    if (params.approvedTo)
      where.decidedAt = { ...(where.decidedAt ?? {}), lte: endOfDay(params.approvedTo) };
    const rows = await this.prisma.approvalRequest.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: params.pageSize,
      skip: (params.page - 1) * params.pageSize,
      include: {
        maker: { select: { fullName: true } },
        disposal: { include: { disposalReason: true, assets: { include: { asset: true } } } },
      },
    });
    const total = await this.prisma.approvalRequest.count({ where });
    return {
      columns: [
        { key: 'createdAt', label: 'Requested', type: 'date' },
        { key: 'maker', label: 'Requested By' },
        { key: 'assets', label: 'Assets' },
        { key: 'reason', label: 'Disposal Reason' },
        { key: 'remarks', label: 'Remarks' },
        { key: 'status', label: 'Status' },
        { key: 'decidedAt', label: 'Approve Date', type: 'date' },
      ],
      rows: rows.map((r) => ({
        createdAt: r.createdAt,
        maker: r.maker.fullName,
        assets: r.disposal?.assets.map((a) => a.asset.assetCode).join(', ') ?? '',
        reason: r.disposal?.disposalReason.name ?? '',
        remarks: r.disposal?.remarks ?? '',
        status: r.status,
        decidedAt: r.decidedAt,
      })),
      total,
    };
  }

  // ── inventory / activity / master ──

  private async scanReport(params: ReportParams, result?: string): Promise<ReportResult> {
    const where: any = {};
    if (params.inventoryBatchId) where.inventoryBatchId = params.inventoryBatchId;
    if (result) where.result = result;
    if (params.scanFrom) where.scannedAt = { gte: new Date(params.scanFrom) };
    if (params.scanTo) where.scannedAt = { ...(where.scannedAt ?? {}), lte: endOfDay(params.scanTo) };
    const rows = await this.prisma.scanRecord.findMany({
      where,
      orderBy: { scannedAt: 'desc' },
      take: params.pageSize,
      skip: (params.page - 1) * params.pageSize,
      include: {
        batch: true,
        asset: { select: { assetCode: true, description: true } },
        location: { select: { name: true } },
        scannedBy: { select: { fullName: true } },
      },
    });
    const total = await this.prisma.scanRecord.count({ where });
    return {
      columns: [
        { key: 'batch', label: 'Inventory' },
        { key: 'barcode', label: 'Barcode' },
        { key: 'assetCode', label: 'Asset' },
        { key: 'description', label: 'Description' },
        { key: 'result', label: 'Result' },
        { key: 'location', label: 'Scan Location' },
        { key: 'scannedBy', label: 'Scanned By' },
        { key: 'scannedAt', label: 'Scanned At', type: 'date' },
      ],
      rows: rows.map((s) => ({
        batch: s.batch.name,
        barcode: s.barcode,
        assetCode: s.asset?.assetCode ?? '',
        description: s.asset?.description ?? '',
        result: s.result,
        location: s.location?.name ?? '',
        scannedBy: s.scannedBy?.fullName ?? '',
        scannedAt: s.scannedAt,
      })),
      total,
    };
  }

  /** Assets never scanned within the selected batch (optionally per location subtree). */
  private async missingReport(params: ReportParams): Promise<ReportResult> {
    if (!params.inventoryBatchId)
      throw new BadRequestException('Select an inventory batch');
    const scanned = await this.prisma.scanRecord.findMany({
      where: { inventoryBatchId: params.inventoryBatchId, assetId: { not: null } },
      select: { assetId: true },
    });
    const scannedIds = scanned.map((s) => s.assetId!) ;
    const where = await this.assets.advancedWhere(params, {
      id: { notIn: scannedIds.length ? scannedIds : ['00000000-0000-0000-0000-000000000000'] },
      status: { not: 'DISPOSED' },
    });
    const rows = await this.prisma.asset.findMany({
      where,
      include: { category: true, location: true, custodian: true },
      orderBy: { assetCode: 'asc' },
      take: params.pageSize,
      skip: (params.page - 1) * params.pageSize,
    });
    const total = await this.prisma.asset.count({ where });
    return {
      columns: [
        { key: 'assetCode', label: 'Asset Code' },
        { key: 'description', label: 'Description' },
        { key: 'categoryName', label: 'Category' },
        { key: 'locationName', label: 'Expected Location' },
        { key: 'custodianName', label: 'Custodian' },
      ],
      rows: rows.map((a) => ({
        assetCode: a.assetCode,
        description: a.description,
        categoryName: a.category.name,
        locationName: a.location.name,
        custodianName: a.custodian?.name ?? '',
      })),
      total,
    };
  }

  private async activityReport(params: ReportParams): Promise<ReportResult> {
    const where: any = {};
    if (params.activityType) where.action = params.activityType;
    if (params.activityFrom) where.at = { gte: new Date(params.activityFrom) };
    if (params.activityTo) where.at = { ...(where.at ?? {}), lte: endOfDay(params.activityTo) };
    const rows = await this.prisma.auditLog.findMany({
      where,
      orderBy: { at: 'desc' },
      take: params.pageSize,
      skip: (params.page - 1) * params.pageSize,
    });
    const total = await this.prisma.auditLog.count({ where });
    return {
      columns: [
        { key: 'at', label: 'When', type: 'date' },
        { key: 'action', label: 'Activity' },
        { key: 'entityType', label: 'Entity' },
        { key: 'entityId', label: 'Record' },
        { key: 'userName', label: 'User' },
      ],
      rows,
      total,
    };
  }

  private async masterReport(entity: string): Promise<ReportResult> {
    const simple = async (delegate: any, columns: { key: string; label: string }[]) => {
      const rows = await delegate.findMany({ orderBy: { name: 'asc' } });
      return { columns, rows, total: rows.length };
    };
    const codeName = [
      { key: 'code', label: 'Code' },
      { key: 'name', label: 'Name' },
      { key: 'isActive', label: 'Active' },
    ];
    switch (entity) {
      case 'departments':
        return simple(this.prisma.department, codeName);
      case 'suppliers':
        return simple(this.prisma.supplier, codeName);
      case 'manufacturers':
        return simple(this.prisma.manufacturer, codeName);
      case 'disposal-reasons':
        return simple(this.prisma.disposalReason, codeName);
      case 'inventory-batches':
        return simple(this.prisma.inventoryBatch, codeName);
      case 'custodians': {
        const rows = await this.prisma.custodian.findMany({
          include: { department: true },
          orderBy: { name: 'asc' },
        });
        return {
          columns: [...codeName, { key: 'email', label: 'Email' }, { key: 'departmentName', label: 'Department' }],
          rows: rows.map((c) => ({ ...c, departmentName: c.department?.name ?? '' })),
          total: rows.length,
        };
      }
      case 'users': {
        const rows = await this.prisma.user.findMany({
          select: {
            userId: true,
            fullName: true,
            email: true,
            designation: true,
            approveLevel: true,
            isActive: true,
            userGroup: { select: { name: true } },
          },
          orderBy: { userId: 'asc' },
        });
        return {
          columns: [
            { key: 'userId', label: 'User ID' },
            { key: 'fullName', label: 'Full Name' },
            { key: 'email', label: 'Email' },
            { key: 'designation', label: 'Designation' },
            { key: 'group', label: 'User Group' },
            { key: 'approveLevel', label: 'Approve Level' },
            { key: 'isActive', label: 'Active' },
          ],
          rows: rows.map((u) => ({ ...u, group: u.userGroup.name })),
          total: rows.length,
        };
      }
      case 'categories':
      case 'locations': {
        const delegate = entity === 'categories' ? this.prisma.category : this.prisma.location;
        const rows = await (delegate as any).findMany({ orderBy: [{ level: 'asc' }, { name: 'asc' }] });
        return {
          columns: [
            { key: 'level', label: 'Level' },
            { key: 'code', label: 'Code' },
            { key: 'name', label: 'Name' },
            { key: 'isActive', label: 'Active' },
          ],
          rows,
          total: rows.length,
        };
      }
      default:
        throw new NotFoundException(`Unknown master report: ${entity}`);
    }
  }

  // ── custom report builder ──

  async runCustom(def: CustomReportDef): Promise<ReportResult> {
    const bad = def.fields.filter((f) => !CUSTOM_REPORT_FIELDS.includes(f));
    if (bad.length) throw new BadRequestException(`Unknown fields: ${bad.join(', ')}`);
    const where = await this.assets.advancedWhere(def.filters);
    const assets = await this.prisma.asset.findMany({
      where,
      include: {
        category: true,
        location: true,
        department: true,
        custodian: true,
        supplier: true,
        manufacturer: true,
      },
      orderBy: { assetCode: 'asc' },
      take: 2000,
    });
    const catNameById = await this.pathNames('category');
    const locNameById = await this.pathNames('location');

    const flat = assets.map((a) => ({
      assetCode: a.assetCode,
      description: a.description,
      assetNo: a.assetNo ?? '',
      serialNo: a.serialNo ?? '',
      status: a.status,
      assetType: a.assetType,
      unitPrice: Number(a.unitPrice),
      quantity: a.quantity,
      categoryName: a.category.name,
      categoryPathNames: pathToNames(a.category.path, catNameById),
      locationName: a.location.name,
      locationPathNames: pathToNames(a.location.path, locNameById),
      departmentName: a.department?.name ?? '',
      custodianName: a.custodian?.name ?? '',
      supplierName: a.supplier?.name ?? '',
      manufacturerName: a.manufacturer?.name ?? '',
      capitalisationDate: a.capitalisationDate,
      warrantyEndDate: a.warrantyEndDate,
      createdAt: a.createdAt,
    }));

    let rows: Record<string, unknown>[] = flat.map((r) =>
      Object.fromEntries(def.fields.map((f) => [f, (r as any)[f]])),
    );

    if (def.groupBy) {
      const groups = new Map<string, number>();
      for (const r of flat) {
        const k = String((r as any)[def.groupBy] ?? '');
        groups.set(k, (groups.get(k) ?? 0) + 1);
      }
      rows = [...groups.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([k, count]) => ({ [def.groupBy!]: k, count }));
      return {
        columns: [
          { key: def.groupBy, label: def.groupBy },
          { key: 'count', label: 'Count', type: 'number' },
        ],
        rows,
        total: rows.length,
      };
    }

    return {
      columns: def.fields.map((f) => ({ key: f, label: f })),
      rows,
      total: rows.length,
    };
  }

  private async pathNames(kind: 'category' | 'location') {
    const rows =
      kind === 'category'
        ? await this.prisma.category.findMany({ select: { id: true, name: true } })
        : await this.prisma.location.findMany({ select: { id: true, name: true } });
    return new Map(rows.map((r) => [r.id, r.name]));
  }
}

function pathToNames(path: string, names: Map<string, string>) {
  return path
    .split('/')
    .filter(Boolean)
    .map((id) => names.get(id) ?? '')
    .filter(Boolean)
    .join(' > ');
}

function endOfDay(s: string) {
  const d = new Date(s);
  d.setHours(23, 59, 59, 999);
  return d;
}
