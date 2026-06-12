/* eslint-disable no-console */
/**
 * Legacy data migration: ATS_AIRMECH (restored legacy backup) → smartassets.
 *
 * Reads the legacy database cross-database on the same SQL Server instance
 * (ATS_AIRMECH.dbo.*) and writes through Prisma. Idempotent per section —
 * safe to re-run; sections that already migrated are skipped.
 *
 * Run:  npx tsx --env-file=.env prisma/migrate-legacy.ts
 */
import { PrismaClient, Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();
const L = 'ATS_AIRMECH.dbo';

type Row = Record<string, any>;
const t = (v: unknown) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim());
const str = (v: unknown, max = 4000) => {
  const s = t(v);
  return s ? s.slice(0, max) : null;
};

interface Node {
  id: string;
  path: string;
  level: number;
}

async function legacy<T = Row>(sql: string): Promise<T[]> {
  return prisma.$queryRawUnsafe<T[]>(sql);
}

// ── hierarchy helpers ─────────────────────────────────────────────

async function createLocation(
  code: string,
  name: string,
  level: number,
  parent: Node | null,
): Promise<Node> {
  const existing = await prisma.location.findFirst({
    where: { parentId: parent?.id ?? null, code },
  });
  if (existing) return { id: existing.id, path: existing.path, level: existing.level };
  const created = await prisma.location.create({
    data: { code, name: name || code, level, parentId: parent?.id ?? null, path: 'pending' },
  });
  const withPath = await prisma.location.update({
    where: { id: created.id },
    data: { path: `${parent?.path ?? ''}/${created.id}` },
  });
  return { id: withPath.id, path: withPath.path, level };
}

async function createCategory(
  code: string,
  name: string,
  level: number,
  parent: Node | null,
  assetLife: number | null,
): Promise<Node> {
  const existing = await prisma.category.findFirst({
    where: { parentId: parent?.id ?? null, code },
  });
  if (existing) return { id: existing.id, path: existing.path, level: existing.level };
  const created = await prisma.category.create({
    data: {
      code,
      name: name || code,
      level,
      parentId: parent?.id ?? null,
      path: 'pending',
      assetLife: assetLife != null && isFinite(assetLife) ? Math.round(assetLife) : null,
    },
  });
  const withPath = await prisma.category.update({
    where: { id: created.id },
    data: { path: `${parent?.path ?? ''}/${created.id}` },
  });
  return { id: withPath.id, path: withPath.path, level };
}

async function main() {
  console.log('Migrating legacy ATS_AIRMECH → smartassets…');

  // ════════════════ 1. LOCATIONS (Company→Site→Building→Floor→Room) ════════════════
  const companyMap = new Map<string, Node>();
  const siteMap = new Map<string, Node>();
  const buildingMap = new Map<string, Node>();
  const floorMap = new Map<string, Node>();
  const roomMap = new Map<string, Node>();

  for (const r of await legacy(`SELECT CompanyId, CompanyName FROM ${L}.T_Mast_Company`)) {
    const code = t(r.CompanyId);
    if (!code) continue;
    companyMap.set(code, await createLocation(code, t(r.CompanyName), 0, null));
  }
  const defaultCompany =
    companyMap.values().next().value ?? (await createLocation('CO-LEGACY', 'Legacy Company', 0, null));

  // legacy rooms often reference a site with no building/floor — bridge the gap
  // with cached "(Direct)" intermediate nodes so every room lands at level 4
  const bridgeCache = new Map<string, Node>();
  async function bridge(parent: Node, level: number, label: string): Promise<Node> {
    const key = `${parent.id}:${level}`;
    let node = bridgeCache.get(key);
    if (!node) {
      node = await createLocation(`${label}-${parent.id.slice(0, 8)}`, label, level, parent);
      bridgeCache.set(key, node);
    }
    return node;
  }
  /** Walks parent down to the target level, inserting bridge nodes as needed. */
  async function atLevel(parent: Node, target: number): Promise<Node> {
    let cur = parent;
    const labels = ['', '(Direct)', '(No Building)', '(No Floor)'];
    while (cur.level < target) cur = await bridge(cur, cur.level + 1, labels[cur.level + 1] ?? '(Direct)');
    return cur;
  }

  for (const r of await legacy(`SELECT SiteId, CompanyId, SiteName FROM ${L}.T_Mast_Site`)) {
    const code = t(r.SiteId);
    if (!code || siteMap.has(code)) continue;
    const parent = companyMap.get(t(r.CompanyId)) ?? defaultCompany;
    siteMap.set(code, await createLocation(code, t(r.SiteName), 1, parent));
  }
  const fbSite = await createLocation('SITE-UNASSIGNED', '(Unassigned Site)', 1, defaultCompany);

  for (const r of await legacy(`SELECT BuildingId, SiteId, BuildingName FROM ${L}.T_Mast_Building`)) {
    const code = t(r.BuildingId);
    if (!code || buildingMap.has(code)) continue;
    const parent = siteMap.get(t(r.SiteId)) ?? fbSite;
    buildingMap.set(code, await createLocation(code, t(r.BuildingName), 2, parent));
  }
  for (const r of await legacy(
    `SELECT FloorId, BuildingId, SiteId, FloorName FROM ${L}.T_Mast_Floor`,
  )) {
    const code = t(r.FloorId);
    if (!code || floorMap.has(code)) continue;
    const parent =
      buildingMap.get(t(r.BuildingId)) ?? (await atLevel(siteMap.get(t(r.SiteId)) ?? fbSite, 2));
    floorMap.set(code, await createLocation(code, t(r.FloorName), 3, parent));
  }
  for (const r of await legacy(
    `SELECT RoomId, FloorId, BuildingId, SiteId, RoomName FROM ${L}.T_Mast_Room`,
  )) {
    const code = t(r.RoomId);
    if (!code || roomMap.has(code)) continue;
    const deepest =
      floorMap.get(t(r.FloorId)) ??
      buildingMap.get(t(r.BuildingId)) ??
      siteMap.get(t(r.SiteId)) ??
      fbSite;
    roomMap.set(code, await createLocation(code, t(r.RoomName), 4, await atLevel(deepest, 3)));
  }
  console.log(
    `locations: ${companyMap.size} companies, ${siteMap.size} sites, ${buildingMap.size} buildings, ${floorMap.size} floors, ${roomMap.size} rooms`,
  );

  // fallback chain for assets without a resolvable room
  const fbRoom = await createLocation('ROOM-UNASSIGNED', '(Unassigned Room)', 4, await atLevel(fbSite, 3));

  // ════════════════ 2. CATEGORIES (4 levels) ════════════════
  const catMap = new Map<string, Node>();
  const l1Map = new Map<string, Node>();
  const l2Map = new Map<string, Node>();
  const l3Map = new Map<string, Node>();

  for (const r of await legacy(
    `SELECT CategoryId, CategoryName, Depreciation_Life FROM ${L}.T_Mast_Category`,
  )) {
    const code = t(r.CategoryId);
    if (!code || catMap.has(code)) continue;
    catMap.set(code, await createCategory(code, t(r.CategoryName), 0, null, r.Depreciation_Life));
  }
  for (const r of await legacy(
    `SELECT L1CategoryId, CategoryId, L1CategoryName, Depreciation_Life FROM ${L}.T_Mast_L1Category`,
  )) {
    const code = t(r.L1CategoryId);
    const parent = catMap.get(t(r.CategoryId));
    if (!code || !parent || l1Map.has(code)) continue;
    l1Map.set(code, await createCategory(code, t(r.L1CategoryName), 1, parent, r.Depreciation_Life));
  }
  for (const r of await legacy(
    `SELECT L2CategoryId, L1CategoryId, L2CategoryName, Depreciation_Life FROM ${L}.T_Mast_L2Category`,
  )) {
    const code = t(r.L2CategoryId);
    const parent = l1Map.get(t(r.L1CategoryId));
    if (!code || !parent || l2Map.has(code)) continue;
    l2Map.set(code, await createCategory(code, t(r.L2CategoryName), 2, parent, r.Depreciation_Life));
  }
  for (const r of await legacy(
    `SELECT L3CategoryId, L2CategoryId, L3CategoryName, Depreciation_Life FROM ${L}.T_Mast_L3Category`,
  )) {
    const code = t(r.L3CategoryId);
    const parent = l2Map.get(t(r.L2CategoryId));
    if (!code || !parent || l3Map.has(code)) continue;
    l3Map.set(code, await createCategory(code, t(r.L3CategoryName), 3, parent, r.Depreciation_Life));
  }
  console.log(
    `categories: ${catMap.size} roots, ${l1Map.size} L1, ${l2Map.size} L2, ${l3Map.size} L3`,
  );

  // per-branch "(General)" placeholders so every asset lands on a leaf (L3)
  const placeholderCache = new Map<string, Node>();
  async function leafUnder(node: Node): Promise<Node> {
    let cur = node;
    while (cur.level < 3) {
      const key = `${cur.id}:gen`;
      let next = placeholderCache.get(key);
      if (!next) {
        next = await createCategory(`${cur.level + 1}-GEN-${cur.id.slice(0, 8)}`, '(General)', cur.level + 1, cur, null);
        placeholderCache.set(key, next);
      }
      cur = next;
    }
    return cur;
  }
  const uncategorizedRoot = await createCategory('CAT-UNC', '(Uncategorized)', 0, null, null);
  const uncategorizedLeaf = await leafUnder(uncategorizedRoot);

  // ════════════════ 3. FLAT MASTERS ════════════════
  async function migrateFlat(
    delegate: any,
    rows: Row[],
    idKey: string,
    nameKey: string,
    extra?: (r: Row) => Record<string, unknown>,
  ) {
    const map = new Map<string, string>();
    for (const r of rows) {
      const code = t(r[idKey]);
      if (!code || map.has(code)) continue;
      const existing = await delegate.findUnique({ where: { code } });
      if (existing) {
        map.set(code, existing.id);
        continue;
      }
      const created = await delegate.create({
        data: {
          code,
          name: t(r[nameKey]) || code,
          isActive: r.Status == null ? true : Boolean(r.Status),
          ...(extra ? extra(r) : {}),
        },
      });
      map.set(code, created.id);
    }
    return map;
  }

  const depMap = await migrateFlat(
    prisma.department,
    await legacy(`SELECT DepartmentId, DepartmentName, Status FROM ${L}.T_Mast_Departments`),
    'DepartmentId',
    'DepartmentName',
  );
  const supMap = await migrateFlat(
    prisma.supplier,
    await legacy(`SELECT SupplierId, SupplierName, Status FROM ${L}.T_Mast_Supplier`),
    'SupplierId',
    'SupplierName',
  );
  const manMap = await migrateFlat(
    prisma.manufacturer,
    await legacy(`SELECT ManufacturerId, ManufacturerName, Status FROM ${L}.T_Mast_Manufacturer`),
    'ManufacturerId',
    'ManufacturerName',
  );
  const drMap = await migrateFlat(
    prisma.disposalReason,
    await legacy(`SELECT DisposalId, DisposalName, Status FROM ${L}.T_Mast_DisposalReason`),
    'DisposalId',
    'DisposalName',
  );
  const batchMap = await migrateFlat(
    prisma.inventoryBatch,
    await legacy(`SELECT AuditId, AuditName, IsActive AS Status FROM ${L}.T_Mast_Audit`),
    'AuditId',
    'AuditName',
  );

  const cusRows = await legacy(
    `SELECT CustodianId, CustodianName, DepartmentId, Email, Status FROM ${L}.T_Mast_Custodians`,
  );
  const cusMap = await migrateFlat(prisma.custodian, cusRows, 'CustodianId', 'CustodianName', (r) => ({
    email: str(r.Email, 320),
    departmentId: depMap.get(t(r.DepartmentId)) ?? null,
  }));
  console.log(
    `masters: ${depMap.size} departments, ${cusMap.size} custodians, ${supMap.size} suppliers, ${manMap.size} manufacturers, ${drMap.size} disposal reasons, ${batchMap.size} audit batches`,
  );

  // ════════════════ 4. USERS ════════════════
  const userMap = new Map<string, string>(); // legacy UserId -> new user db id
  const groups = await prisma.userGroup.findMany();
  const adminGroup = groups.find((g) => g.name === 'Administrators') ?? groups[0];
  const makerGroup = groups.find((g) => g.name === 'Makers') ?? groups[0];
  const legacyHash = await argon2.hash(process.env.SEED_PASSWORD ?? 'Password1!');
  const usedEmails = new Set(
    (await prisma.user.findMany({ select: { email: true } })).map((u) => u.email.toLowerCase()),
  );
  for (const r of await legacy(
    `SELECT UserId, FullName, Email, DepartmentId, CustodianId, Designation, User_Type, ApproveLevel, Status FROM ${L}.T_Mast_User`,
  )) {
    const userId = t(r.UserId);
    if (!userId) continue;
    const existing = await prisma.user.findUnique({ where: { userId } });
    if (existing) {
      userMap.set(userId, existing.id);
      continue;
    }
    let email = (str(r.Email, 320) ?? `${userId}@legacy.local`).toLowerCase();
    if (usedEmails.has(email)) email = `${userId}.${randomUUID().slice(0, 6)}@legacy.local`;
    usedEmails.add(email);
    const isAdmin = /admin/i.test(t(r.User_Type));
    const created = await prisma.user.create({
      data: {
        userId,
        passwordHash: legacyHash,
        fullName: t(r.FullName) || userId,
        email,
        designation: str(r.Designation, 100),
        userType: isAdmin ? 'ADMIN' : 'USER',
        approveLevel: Number(r.ApproveLevel ?? 0) || 0,
        userGroupId: isAdmin ? adminGroup.id : makerGroup.id,
        departmentId: depMap.get(t(r.DepartmentId)) ?? null,
        custodianId: cusMap.get(t(r.CustodianId)) ?? null,
        isActive: r.Status == null ? true : Boolean(r.Status),
      },
    });
    userMap.set(userId, created.id);
  }
  console.log(`users: ${userMap.size} mapped (migrated ones sign in with the default password)`);

  // ════════════════ 5. ASSETS ════════════════
  const alreadyMigrated = await prisma.asset.count({ where: { createdThrough: 'LEGACY' } });
  const assetIdByCode = new Map<string, string>();
  if (alreadyMigrated > 0) {
    console.log(`assets: ${alreadyMigrated} already migrated — skipping`);
    for (const a of await prisma.asset.findMany({
      where: { createdThrough: 'LEGACY' },
      select: { id: true, assetCode: true },
    }))
      assetIdByCode.set(a.assetCode, a.id);
  } else {
    const rows = await legacy(`SELECT * FROM ${L}.T_Mast_Assets`);
    console.log(`assets: migrating ${rows.length} rows…`);
    const parentByChildCode = new Map<string, string>(); // childCode -> parent assetCode
    const assetData: Prisma.AssetCreateManyInput[] = [];
    const barcodeData: { assetId: string; value: string }[] = [];
    const seenCodes = new Set<string>();
    const seenBarcodes = new Set<string>();
    let placeholderCats = 0;
    let fallbackRooms = 0;

    for (const r of rows) {
      const assetCode = t(r.AssetCode).slice(0, 100);
      if (!assetCode || seenCodes.has(assetCode)) continue;
      seenCodes.add(assetCode);
      const id = randomUUID();
      assetIdByCode.set(assetCode, id);

      // resolve leaf category, fabricating "(General)" children when the
      // legacy asset stops at a higher level
      let leaf =
        l3Map.get(t(r.L3CategoryId)) ??
        null;
      if (!leaf) {
        const deepest =
          l2Map.get(t(r.L2CategoryId)) ?? l1Map.get(t(r.L1CategoryId)) ?? catMap.get(t(r.CategoryId));
        leaf = deepest ? await leafUnder(deepest) : uncategorizedLeaf;
        placeholderCats++;
      }

      let room = roomMap.get(t(r.RoomId)) ?? null;
      if (!room) {
        // the asset row carries its own location chain — use the deepest level we know
        const deepest =
          floorMap.get(t(r.FloorId)) ??
          buildingMap.get(t(r.BuildingId)) ??
          siteMap.get(t(r.SiteId)) ??
          companyMap.get(t(r.CompanyId));
        room = deepest ? await bridge(await atLevel(deepest, 3), 4, '(General Room)') : fbRoom;
        fallbackRooms++;
      }

      const customFields: Record<string, unknown> = {};
      for (let i = 1; i <= 10; i++) {
        const v = str(r[`Field${i}`]);
        if (v) customFields[`field${i}`] = v;
      }
      for (const [k, col] of [
        ['costCenter', 'CostCenterId'],
        ['book', 'BookId'],
        ['drAccount', 'DRAccount'],
        ['crAccount', 'CRAccount'],
        ['jdeDocNumber', 'DocNumber'],
      ] as const) {
        const v = str(r[col]);
        if (v) customFields[k] = v;
      }

      // CK_Asset_UnitPrice requires >= 0; legacy uses negatives for credit
      // adjustments — clamp and keep the original value visible
      const rawPrice = isFinite(Number(r.UnitPrice)) ? Number(r.UnitPrice) : 0;
      if (rawPrice < 0) customFields.legacyUnitPrice = rawPrice;

      const registerAs = /child/i.test(t(r.RegisterAs)) ? 'CHILD' : 'PARENT';
      if (registerAs === 'CHILD' && t(r.ParentAsset)) parentByChildCode.set(assetCode, t(r.ParentAsset));

      assetData.push({
        id,
        assetCode,
        registerAs,
        assetType: /intang/i.test(t(r.AssetType)) ? 'INTANGIBLE' : 'TANGIBLE',
        description: str(r.Description, 1000) ?? assetCode,
        assetNo: str(r.ReferenceCode, 100),
        refCode: str(r.ReferenceCode, 100),
        serialNo: str(r.AssetSerialNo, 100),
        assetLife: r.AssetLife != null ? Number(r.AssetLife) || null : null,
        poNumber: str(r.PONo, 100),
        remarks: str(r.Remarks, 2000),
        unitPrice: new Prisma.Decimal(Math.max(0, rawPrice)),
        quantity: Math.max(1, Number(r.Quantity ?? 1) || 1),
        transactionNo: str(r.TransactionNo, 100),
        invoiceNumber: str(r.InvoiceNo, 100),
        status: t(r.State) === 'D' ? 'DISPOSED' : 'ACTIVE',
        deliveryDate: r.DeliveryDate ?? null,
        invoiceDate: r.InvoiceDate ?? null,
        expiryDate: r.ExpiryDate ?? null,
        serviceStartDate: r.ServiceStart ?? null,
        serviceEndDate: r.ServiceEnd ?? null,
        warrantyStartDate: r.WarrantyStart ?? null,
        warrantyEndDate: r.WarrantyEnd ?? null,
        warrantyType: str(r.WarrantyType, 50),
        capitalisationDate: r.CapitalisationDate ?? null,
        poDate: r.PODate ?? null,
        metallicTagNumber: str(r.MetallicTagNumber, 100),
        isOperational: r.IsOperational == null ? true : Boolean(r.IsOperational),
        createdThrough: 'LEGACY',
        jdeState: str(r.State, 50),
        customFields: JSON.stringify(customFields),
        categoryId: leaf.id,
        locationId: room.id,
        departmentId: depMap.get(t(r.DepartmentId)) ?? null,
        custodianId: cusMap.get(t(r.CustodianId)) ?? null,
        supplierId: supMap.get(t(r.SupplierId)) ?? null,
        manufacturerId: manMap.get(t(r.ManufacturerId)) ?? null,
        createdAt: r.CreateDate ?? new Date(),
      });

      for (const candidate of [assetCode, t(r.Barcode).slice(0, 100)]) {
        if (candidate && !seenBarcodes.has(candidate)) {
          seenBarcodes.add(candidate);
          barcodeData.push({ assetId: id, value: candidate });
        }
      }
    }

    for (let i = 0; i < assetData.length; i += 500) {
      await prisma.asset.createMany({ data: assetData.slice(i, i + 500) });
    }
    for (let i = 0; i < barcodeData.length; i += 1000) {
      await prisma.assetBarcode.createMany({ data: barcodeData.slice(i, i + 1000) });
    }
    // parent/child links
    let linked = 0;
    for (const [childCode, parentCode] of parentByChildCode) {
      const childId = assetIdByCode.get(childCode);
      const parentId = assetIdByCode.get(parentCode);
      if (childId && parentId && childId !== parentId) {
        await prisma.asset.update({ where: { id: childId }, data: { parentId } });
        linked++;
      }
    }
    console.log(
      `assets: ${assetData.length} migrated, ${barcodeData.length} barcodes, ${linked} parent links, ${placeholderCats} via "(General)" category, ${fallbackRooms} in "(Unassigned Room)"`,
    );
  }

  // ════════════════ 6. DISPOSAL HISTORY → audit log ════════════════
  const disposalAudits = await prisma.auditLog.count({ where: { action: 'DISPOSE', userId: 'legacy' } });
  if (disposalAudits === 0) {
    const disposals = await legacy(
      `SELECT AssetCode, DisposalId, DisposeBy, DisposeDate, ApproveDate, ApprovedBy FROM ${L}.T_Trans_Disposal WHERE DisposalStatus = 'Y'`,
    );
    const reasonNameByCode = new Map<string, string>();
    for (const r of await legacy(`SELECT DisposalId, DisposalName FROM ${L}.T_Mast_DisposalReason`))
      reasonNameByCode.set(t(r.DisposalId), t(r.DisposalName));
    const auditRows = disposals
      .map((d) => {
        const assetId = assetIdByCode.get(t(d.AssetCode));
        if (!assetId) return null;
        return {
          entityType: 'Asset',
          entityId: assetId,
          action: 'DISPOSE',
          afterJson: JSON.stringify({
            legacy: true,
            reason: reasonNameByCode.get(t(d.DisposalId)) ?? t(d.DisposalId),
            disposedBy: t(d.DisposeBy),
            approvedBy: t(d.ApprovedBy),
            approveDate: d.ApproveDate ?? null,
          }),
          userId: 'legacy',
          userName: t(d.DisposeBy) || 'legacy import',
          at: d.DisposeDate ?? d.ApproveDate ?? new Date(),
        };
      })
      .filter(Boolean) as any[];
    for (let i = 0; i < auditRows.length; i += 1000)
      await prisma.auditLog.createMany({ data: auditRows.slice(i, i + 1000) });
    console.log(`disposal history: ${auditRows.length} audit entries`);
  } else {
    console.log('disposal history: already migrated — skipping');
  }

  // ════════════════ 7. SCAN RECORDS ════════════════
  const scanCount = await prisma.scanRecord.count();
  if (scanCount === 0) {
    const scans = await legacy(
      `SELECT AssetCode, ScannedDateTime, AuditCode, UserId, ScannedRoomId FROM ${L}.T_HHT_Scanned`,
    );
    let fallbackBatchId: string | null = null;
    const scanRows: any[] = [];
    for (const s of scans) {
      let batchId = batchMap.get(t(s.AuditCode));
      if (!batchId) {
        if (!fallbackBatchId) {
          const fb = await prisma.inventoryBatch.upsert({
            where: { code: 'LEGACY-AUDIT' },
            create: { code: 'LEGACY-AUDIT', name: 'Legacy Audit (unmapped)' },
            update: {},
          });
          fallbackBatchId = fb.id;
        }
        batchId = fallbackBatchId;
      }
      const assetId = assetIdByCode.get(t(s.AssetCode)) ?? null;
      scanRows.push({
        inventoryBatchId: batchId,
        barcode: t(s.AssetCode).slice(0, 100) || 'UNKNOWN',
        assetId,
        result: assetId ? 'SCANNED' : 'INVALID',
        locationId: roomMap.get(t(s.ScannedRoomId))?.id ?? null,
        scannedById: userMap.get(t(s.UserId)) ?? null,
        scannedAt: s.ScannedDateTime ?? new Date(),
      });
    }
    for (let i = 0; i < scanRows.length; i += 1000)
      await prisma.scanRecord.createMany({ data: scanRows.slice(i, i + 1000) });
    console.log(`scans: ${scanRows.length} migrated`);
  } else {
    console.log('scans: table not empty — skipping');
  }

  // ════════════════ 8. TOOL ISSUES → check-in/out loans ════════════════
  const loanCount = await prisma.assetLoan.count();
  if (loanCount === 0) {
    const issues = await legacy(
      `SELECT h.ISSUE_REF_NO, h.WORK_ORDER_NO, h.ISSUED_DATE, h.ISSUED_TO, h.REMARKS,
              d.BARCODE, d.RETURN_QTY, d.LAST_RETURN_DATE
       FROM ${L}.TRN_HDR_MATERIAL_ISSUE h
       JOIN ${L}.TRN_DTLS_MATERIAL_ISSUE d ON d.HDR_MTI_ID = h.HDR_MTI_ID`,
    );
    const admin = await prisma.user.findUnique({ where: { userId: 'admin' } });
    const barcodeRows = await prisma.assetBarcode.findMany({ select: { value: true, assetId: true } });
    const assetByBarcode = new Map(barcodeRows.map((b) => [b.value, b.assetId]));
    let migratedLoans = 0;
    for (const r of issues) {
      const assetId = assetByBarcode.get(t(r.BARCODE)) ?? assetIdByCode.get(t(r.BARCODE));
      if (!assetId || !admin) continue;
      let custodianId = cusMap.get(t(r.ISSUED_TO));
      if (!custodianId) {
        const byName = await prisma.custodian.findFirst({ where: { name: t(r.ISSUED_TO) } });
        custodianId = byName?.id;
      }
      if (!custodianId) {
        const fb = await prisma.custodian.upsert({
          where: { code: 'LEGACY-ISSUEE' },
          create: { code: 'LEGACY-ISSUEE', name: '(Legacy tool recipient)' },
          update: {},
        });
        custodianId = fb.id;
      }
      const returned = Number(r.RETURN_QTY ?? 0) > 0;
      await prisma.assetLoan.create({
        data: {
          assetId,
          custodianId,
          issuedById: admin.id,
          status: returned ? 'RETURNED' : 'ISSUED',
          issueDate: r.ISSUED_DATE ?? new Date(),
          returnDate: returned ? (r.LAST_RETURN_DATE ?? null) : null,
          refNo: str(r.ISSUE_REF_NO, 100),
          workOrderNo: str(r.WORK_ORDER_NO, 100),
          remarks: str(r.REMARKS, 1000),
        },
      });
      if (!returned)
        await prisma.asset.updateMany({
          where: { id: assetId, status: 'ACTIVE' },
          data: { status: 'CHECKED_OUT' },
        });
      migratedLoans++;
    }
    console.log(`loans: ${migratedLoans} tool issues migrated`);
  } else {
    console.log('loans: table not empty — skipping');
  }

  console.log('────────────────────────────────────────');
  const [assets, locations, categories, custodians] = await Promise.all([
    prisma.asset.count(),
    prisma.location.count(),
    prisma.category.count(),
    prisma.custodian.count(),
  ]);
  console.log(
    `Migration complete. Totals — assets: ${assets}, locations: ${locations}, categories: ${categories}, custodians: ${custodians}`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
