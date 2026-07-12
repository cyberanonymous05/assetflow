import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AdvancedFilter,
  AssetModifyInput,
  AssetUpsertInput,
  BulkModifyInput,
  CATEGORY_MAX_LEVEL,
  LOCATION_MAX_LEVEL,
  ListQuery,
  currentBookValue,
  straightLineSchedule,
} from '@smart-assets/shared';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/decorators';
import { buildListArgs } from '../common/list-query';
import { HierarchyService } from '../hierarchy/hierarchy.service';

const LIST_INCLUDE = {
  category: { select: { id: true, name: true, code: true, path: true } },
  location: { select: { id: true, name: true, code: true, path: true } },
  department: { select: { id: true, name: true } },
  custodian: { select: { id: true, name: true } },
  supplier: { select: { id: true, name: true } },
  manufacturer: { select: { id: true, name: true } },
  barcodes: { select: { id: true, value: true } },
  images: { select: { id: true, storageKey: true, fileName: true, isPrimary: true } },
} satisfies Prisma.AssetInclude;

const toDate = (s: string | null | undefined) => (s ? new Date(s) : null);

@Injectable()
export class AssetsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly hierarchy: HierarchyService,
  ) {}

  /** Combined grid query: ListQuery (search/sort/page) + AdvancedFilter (subtrees, ranges). */
  async list(q: ListQuery, adv: AdvancedFilter) {
    const args = buildListArgs(q, {
      searchable: ['assetCode', 'description', 'assetNo', 'serialNo', 'metallicTagNumber'],
      sortable: [
        'assetCode',
        'description',
        'status',
        'assetType',
        'registerAs',
        'unitPrice',
        'quantity',
        'assetNo',
        'serialNo',
        'metallicTagNumber',
        'assetLife',
        'poNumber',
        'poDate',
        'invoiceNumber',
        'invoiceDate',
        'deliveryDate',
        'expiryDate',
        'serviceStartDate',
        'serviceEndDate',
        'warrantyStartDate',
        'warrantyEndDate',
        'warrantyType',
        'capitalisationDate',
        'createdAt',
      ],
      filterable: [
        'assetCode',
        'description',
        'status',
        'assetType',
        'registerAs',
        'unitPrice',
        'assetNo',
        'serialNo',
        'metallicTagNumber',
        'poNumber',
        'invoiceNumber',
        'warrantyType',
        'remarks',
        'createdAt',
      ],
      defaultSort: 'assetCode',
    });
    const where = await this.advancedWhere(adv, args.where);
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.asset.findMany({ ...args, where, include: LIST_INCLUDE }),
      this.prisma.asset.count({ where }),
    ]);
    return { rows, total, page: q.page, pageSize: q.pageSize };
  }

  async advancedWhere(
    adv: AdvancedFilter,
    baseWhere: Record<string, unknown> = {},
  ): Promise<Prisma.AssetWhereInput> {
    const and: Prisma.AssetWhereInput[] = [];
    if (Object.keys(baseWhere).length) and.push(baseWhere as Prisma.AssetWhereInput);

    if (adv.assetCode)
      and.push({
        OR: [
          { assetCode: { contains: adv.assetCode } },
          { assetNo: { contains: adv.assetCode } },
          { metallicTagNumber: { contains: adv.assetCode } },
          { barcodes: { some: { value: { contains: adv.assetCode } } } },
        ],
      });
    if (adv.description) and.push({ description: { contains: adv.description } });
    if (adv.status) and.push({ status: adv.status });
    if (adv.departmentIds?.length) and.push({ departmentId: { in: adv.departmentIds } });
    if (adv.custodianIds?.length) and.push({ custodianId: { in: adv.custodianIds } });
    if (adv.supplierIds?.length) and.push({ supplierId: { in: adv.supplierIds } });

    const catWhere = await this.hierarchy.subtreeWhere('category', adv.categoryIds);
    if (catWhere) and.push(catWhere as Prisma.AssetWhereInput);
    const locWhere = await this.hierarchy.subtreeWhere('location', adv.locationIds);
    if (locWhere) and.push(locWhere as Prisma.AssetWhereInput);

    if (adv.createdFrom) and.push({ createdAt: { gte: new Date(adv.createdFrom) } });
    if (adv.createdTo) and.push({ createdAt: { lte: endOfDay(adv.createdTo) } });
    if (adv.capitalisedFrom) and.push({ capitalisationDate: { gte: new Date(adv.capitalisedFrom) } });
    if (adv.capitalisedTo) and.push({ capitalisationDate: { lte: endOfDay(adv.capitalisedTo) } });

    return and.length ? { AND: and } : {};
  }

  async get(id: string) {
    const row = await this.prisma.asset.findUnique({
      where: { id },
      include: {
        ...LIST_INCLUDE,
        documents: true,
        parent: { select: { id: true, assetCode: true, description: true } },
        children: { select: { id: true, assetCode: true, description: true } },
        maintenances: { orderBy: { dueDate: 'asc' } },
      },
    });
    if (!row) throw new NotFoundException('Asset not found');
    return { ...row, customFields: safeJson(row.customFields) };
  }

  async create(input: AssetUpsertInput, user: AuthUser) {
    await this.validateRefs(input);
    let assetCode = input.assetCode;
    if (!assetCode) {
      const count = await this.prisma.asset.count();
      assetCode = `AF-${String(count + 1).padStart(4, '0')}`;
      input.assetCode = assetCode;
    }
    try {
      const row = await this.prisma.asset.create({
        data: {
          ...this.toAssetData(input),
          createdById: user.id,
          barcodes: { create: dedupe([...input.barcodes, assetCode as string]).map((value) => ({ value })) },
        },
        include: LIST_INCLUDE,
      });
      this.audit.log({ entityType: 'Asset', entityId: row.id, action: 'CREATE', after: row, user });
      return row;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
        throw new ConflictException('Asset code or barcode already exists');
      throw e;
    }
  }

  /** Asset Modification — location/custodian/department untouched (Asset Movement owns them). */
  async modify(id: string, input: AssetModifyInput, user: AuthUser) {
    const before = await this.get(id);
    if (before.status === 'DISPOSED') throw new BadRequestException('Disposed assets cannot be modified');
    const { locationId, departmentId, custodianId, ...data } = this.toAssetData({
      ...input,
      locationId: before.locationId, // satisfies the upsert type; stripped right after
    } as AssetUpsertInput);

    const codes = [...input.barcodes];
    if (input.assetCode) codes.push(input.assetCode);
    const wanted = dedupe(codes);
    // a barcode may not be taken from another asset
    const stolen = await this.prisma.assetBarcode.findMany({
      where: { value: { in: wanted }, NOT: { assetId: id } },
    });
    if (stolen.length)
      throw new ConflictException(
        `Barcode(s) already assigned to another asset: ${stolen.map((b) => b.value).join(', ')}`,
      );

    // field update (optimistic lock) + barcode reconciliation, atomically
    await this.prisma.$transaction(async (tx) => {
      const result = await tx.asset.updateMany({
        where: { id, version: input.version ?? before.version },
        data: { ...data, version: { increment: 1 } },
      });
      if (result.count === 0)
        throw new ConflictException('Asset was modified by someone else. Reload and try again.');
      await tx.assetBarcode.deleteMany({ where: { assetId: id, value: { notIn: wanted } } });
      const existing = await tx.assetBarcode.findMany({ where: { assetId: id } });
      const existingValues = new Set(existing.map((b) => b.value));
      const toCreate = wanted.filter((v) => !existingValues.has(v));
      if (toCreate.length)
        await tx.assetBarcode.createMany({ data: toCreate.map((value) => ({ assetId: id, value })) });
    });

    const after = await this.get(id);
    this.audit.log({ entityType: 'Asset', entityId: id, action: 'UPDATE', before, after, user });
    return after;
  }

  async bulkModify(input: BulkModifyInput, user: AuthUser) {
    const set: Record<string, unknown> = { ...input.set };
    if (set.warrantyEndDate) set.warrantyEndDate = new Date(String(set.warrantyEndDate));
    if (set.serviceEndDate) set.serviceEndDate = new Date(String(set.serviceEndDate));
    const result = await this.prisma.asset.updateMany({
      where: { id: { in: input.assetIds }, status: { not: 'DISPOSED' } },
      data: { ...set, version: { increment: 1 } },
    });
    this.audit.log({
      entityType: 'Asset',
      action: 'UPDATE',
      after: { bulk: true, assetIds: input.assetIds, set: input.set },
      user,
    });
    return { updated: result.count };
  }

  // ── images & documents ──
  async addImage(assetId: string, storageKey: string, fileName: string, user: AuthUser, isPrimary = false) {
    await this.get(assetId);
    if (isPrimary)
      await this.prisma.assetImage.updateMany({ where: { assetId }, data: { isPrimary: false } });
    const row = await this.prisma.assetImage.create({
      data: { assetId, storageKey, fileName, isPrimary, uploadedBy: user.userId },
    });
    this.audit.log({ entityType: 'Asset', entityId: assetId, action: 'UPDATE', after: { imageAdded: fileName }, user });
    return row;
  }

  async addDocument(assetId: string, storageKey: string, fileName: string, mimeType: string | undefined, user: AuthUser) {
    await this.get(assetId);
    return this.prisma.assetDocument.create({
      data: { assetId, storageKey, fileName, mimeType: mimeType ?? null, uploadedBy: user.userId },
    });
  }

  /** Label payloads for Print Labels — resolved names, ready for client-side rendering. */
  async labelData(assetIds: string[]) {
    const rows = await this.prisma.asset.findMany({
      where: { id: { in: assetIds } },
      include: {
        category: { select: { name: true } },
        location: { select: { name: true } },
        barcodes: { select: { value: true } },
      },
    });
    return rows.map((a) => ({
      id: a.id,
      assetCode: a.assetCode,
      description: a.description,
      categoryName: a.category.name,
      locationName: a.location.name,
      barcode: a.barcodes[0]?.value ?? a.assetCode,
    }));
  }

  /** Depreciation schedule + current book value. */
  async depreciation(id: string) {
    const asset = await this.get(id);
    const life = asset.assetLife ?? 0;
    const price = Number(asset.unitPrice);
    const schedule = straightLineSchedule(price, life);
    const bookValue = asset.capitalisationDate
      ? currentBookValue(price, life, asset.capitalisationDate)
      : price;
    return { assetCode: asset.assetCode, unitPrice: price, assetLife: life, bookValue, schedule };
  }

  async findByBarcode(barcode: string) {
    const hit = await this.prisma.assetBarcode.findUnique({
      where: { value: barcode },
      include: { asset: { include: LIST_INCLUDE } },
    });
    return hit?.asset ?? null;
  }

  private toAssetData(input: AssetUpsertInput) {
    return {
      assetCode: input.assetCode as string,
      registerAs: input.registerAs,
      parentId: input.registerAs === 'CHILD' ? (input.parentId ?? null) : null,
      assetType: input.assetType,
      categoryId: input.categoryId,
      locationId: input.locationId,
      description: input.description,
      assetNo: input.assetNo ?? null,
      refCode: input.refCode ?? null,
      serialNo: input.serialNo ?? null,
      assetLife: input.assetLife ?? null,
      poNumber: input.poNumber ?? null,
      remarks: input.remarks ?? null,
      unitPrice: Math.max(0, Number(input.unitPrice ?? 0)),
      quantity: input.quantity,
      transactionNo: input.transactionNo ?? null,
      invoiceNumber: input.invoiceNumber ?? null,
      deliveryDate: toDate(input.deliveryDate),
      invoiceDate: toDate(input.invoiceDate),
      expiryDate: toDate(input.expiryDate),
      serviceStartDate: toDate(input.serviceStartDate),
      serviceEndDate: toDate(input.serviceEndDate),
      warrantyStartDate: toDate(input.warrantyStartDate),
      warrantyEndDate: toDate(input.warrantyEndDate),
      warrantyType: input.warrantyType ?? null,
      capitalisationDate: toDate(input.capitalisationDate),
      poDate: toDate(input.poDate),
      metallicTagNumber: input.metallicTagNumber ?? null,
      isOperational: input.isOperational ?? true,
      departmentId: input.departmentId ?? null,
      custodianId: input.custodianId ?? null,
      supplierId: input.supplierId ?? null,
      manufacturerId: input.manufacturerId ?? null,
      createdThrough: input.createdThrough,
      jdeState: input.jdeState ?? null,
      dnNo: input.dnNo ?? null,
      requestNo: input.requestNo ?? null,
      customFields: JSON.stringify(input.customFields ?? {}),
    };
  }

  private async validateRefs(input: AssetUpsertInput) {
    const cat = await this.prisma.category.findUnique({ where: { id: input.categoryId } });
    if (!cat) throw new BadRequestException('Category not found');
    if (cat.level !== CATEGORY_MAX_LEVEL)
      throw new BadRequestException('Assets must be registered against a leaf (L3) category');
    const loc = await this.prisma.location.findUnique({ where: { id: input.locationId } });
    if (!loc) throw new BadRequestException('Location not found');
    if (loc.level !== LOCATION_MAX_LEVEL)
      throw new BadRequestException('Assets must be registered against a Room location');
    if (input.registerAs === 'CHILD') {
      if (!input.parentId) throw new BadRequestException('Child assets need a parent');
      const parent = await this.prisma.asset.findUnique({ where: { id: input.parentId } });
      if (!parent) throw new BadRequestException('Parent asset not found');
    }
  }
}

function endOfDay(s: string) {
  const d = new Date(s);
  d.setHours(23, 59, 59, 999);
  return d;
}

function dedupe(arr: string[]) {
  return [...new Set(arr.filter(Boolean))];
}

function safeJson(s: string | null): Record<string, unknown> {
  try {
    return s ? JSON.parse(s) : {};
  } catch {
    return {};
  }
}
