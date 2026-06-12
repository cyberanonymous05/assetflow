/* eslint-disable no-console */
/**
 * Idempotent demo seed. Re-runnable: every create is keyed on a natural code.
 * Produces a fully demoable dataset: users, full hierarchies, masters,
 * ~150 assets (some with expiring warranties), pending approvals, scan data.
 */
import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';
import { MENU_KEYS, REPORT_KEYS } from '@smart-assets/shared';

const prisma = new PrismaClient();
const DEFAULT_PASSWORD = process.env.SEED_PASSWORD ?? 'Password1!';
/** SEED_DEMO_DATA=false seeds only logins/groups/settings — for real (migrated) data. */
const seedDemo = process.env.SEED_DEMO_DATA !== 'false';

async function main() {
  console.log('Seeding Smart Assets…');

  // ── user groups + permission matrices ──
  const adminGroup = await upsertGroup('Administrators', 'Full access', allPermissions(true));
  const approverGroup = await upsertGroup('Approvers', 'Approve movements & disposals', [
    ...menuPerms(['dashboard', 'approvals', 'reports', 'assets.register', 'assets.movement', 'assets.disposal', 'settings', 'scan', 'analytics', 'map'], { canView: true, canApprove: true }),
    ...reportPerms(),
  ]);
  const makerGroup = await upsertGroup('Makers', 'Register and request changes', [
    ...menuPerms(
      ['dashboard', 'assets.register', 'assets.modify', 'assets.labels', 'assets.images', 'assets.movement', 'assets.disposal', 'assets.import', 'reports', 'settings', 'scan'],
      { canView: true, canEdit: true },
    ),
    ...reportPerms(),
  ]);

  // ── departments ──
  const departments = !seedDemo ? [] : await Promise.all(
    [
      ['D-100', 'Information Technology'],
      ['D-200', 'Finance'],
      ['D-300', 'Operations'],
      ['D-400', 'Human Resources'],
      ['D-500', 'Facilities'],
      ['D-600', 'Engineering'],
    ].map(([code, name]) =>
      prisma.department.upsert({ where: { code }, create: { code, name }, update: { name } }),
    ),
  );

  // ── custodians ──
  const custodians = !seedDemo ? [] : await Promise.all(
    [
      ['C-01', 'Aisha Rahman', 'aisha@example.com', 0],
      ['C-02', 'Brian Chen', 'brian@example.com', 0],
      ['C-03', 'Carlos Diaz', 'carlos@example.com', 2],
      ['C-04', 'Divya Nair', 'divya@example.com', 1],
      ['C-05', 'Elena Petrova', 'elena@example.com', 2],
      ['C-06', 'Farid Khan', 'farid@example.com', 4],
      ['C-07', 'Grace Park', 'grace@example.com', 3],
      ['C-08', 'Hassan Ali', 'hassan@example.com', 5],
    ].map(([code, name, email, depIdx]) =>
      prisma.custodian.upsert({
        where: { code: code as string },
        create: {
          code: code as string,
          name: name as string,
          email: email as string,
          departmentId: departments[depIdx as number].id,
        },
        update: {},
      }),
    ),
  );

  // ── users ──
  const passwordHash = await argon2.hash(DEFAULT_PASSWORD);
  const admin = await upsertUser({
    userId: 'admin', fullName: 'System Administrator', email: 'admin@example.com',
    userType: 'ADMIN', approveLevel: 9, userGroupId: adminGroup.id, passwordHash,
    canDelete: true, departmentId: departments[0]?.id,
  });
  const approver1 = await upsertUser({
    userId: 'approver1', fullName: 'Lena Approver (L1)', email: 'approver1@example.com',
    userType: 'USER', approveLevel: 1, userGroupId: approverGroup.id, passwordHash,
    departmentId: departments[1]?.id,
  });
  const approver2 = await upsertUser({
    userId: 'approver2', fullName: 'Omar Approver (L2)', email: 'approver2@example.com',
    userType: 'USER', approveLevel: 2, userGroupId: approverGroup.id, passwordHash,
    departmentId: departments[1]?.id,
  });
  const maker = await upsertUser({
    userId: 'maker', fullName: 'Maya Maker', email: 'maker@example.com',
    userType: 'USER', approveLevel: 0, userGroupId: makerGroup.id, passwordHash,
    departmentId: departments[2]?.id, custodianId: custodians[0]?.id,
  });

  // ── suppliers / manufacturers / disposal reasons / inventory batches ──
  const suppliers = !seedDemo ? [] : await upsertCodeNames(prisma.supplier, [
    ['S-01', 'TechSource Ltd'], ['S-02', 'Global Office Supply'], ['S-03', 'Industrial Partners'],
    ['S-04', 'Prime Vendors'], ['S-05', 'Metro Equipment Co'],
  ]);
  const manufacturers = !seedDemo ? [] : await upsertCodeNames(prisma.manufacturer, [
    ['M-01', 'Dell'], ['M-02', 'HP'], ['M-03', 'Cisco'], ['M-04', 'Steelcase'], ['M-05', 'Toyota Industries'],
  ]);
  const disposalReasons = !seedDemo ? [] : await upsertCodeNames(prisma.disposalReason, [
    ['DR-01', 'End of life'], ['DR-02', 'Damaged beyond repair'], ['DR-03', 'Obsolete technology'], ['DR-04', 'Sold'],
  ]);
  const batches = !seedDemo ? [] : await upsertCodeNames(prisma.inventoryBatch, [
    ['INV-2026-Q1', 'Q1 2026 Physical Audit'], ['INV-2026-Q2', 'Q2 2026 Physical Audit'],
  ]);

  // ── category tree (4 levels) ──
  const catTree = {
    'IT Equipment': {
      Computers: { Laptops: ['Business Laptops', 'Workstations'], Desktops: ['Standard Desktops', 'All-in-One'] },
      Networking: { Switches: ['Access Switches', 'Core Switches'], Routers: ['Edge Routers'] },
    },
    Furniture: {
      Seating: { Chairs: ['Task Chairs', 'Executive Chairs'] },
      Desks: { Workstations: ['Single Desks', 'Bench Desks'] },
    },
    Vehicles: {
      'Material Handling': { Forklifts: ['Electric Forklifts'] },
    },
  } as const;
  const leafCategories: { id: string; name: string }[] = [];
  let catCode = 0;
  for (const [l0, l1s] of seedDemo ? Object.entries(catTree) : []) {
    const c0 = await upsertCat(l0, `CAT-${++catCode}`, null, 10);
    for (const [l1, l2s] of Object.entries(l1s)) {
      const c1 = await upsertCat(l1, `CAT-${++catCode}`, c0, 8);
      for (const [l2, l3s] of Object.entries(l2s)) {
        const c2 = await upsertCat(l2, `CAT-${++catCode}`, c1, 6);
        for (const l3 of l3s as readonly string[]) {
          const c3 = await upsertCat(l3, `CAT-${++catCode}`, c2, 5);
          leafCategories.push({ id: c3.id, name: l3 });
        }
      }
    }
  }

  // ── location tree (5 levels) — with geo for map view ──
  const sites: { name: string; code: string; lat: number; lng: number }[] = [
    { name: 'Riverside Campus', code: 'SITE-A', lat: 25.2048, lng: 55.2708 },
    { name: 'Harbor Point', code: 'SITE-B', lat: 25.0764, lng: 55.133 },
  ];
  const company = seedDemo ? await upsertLoc('Acme Holdings', 'CO-1', null, null, null) : null;
  const rooms: { id: string; name: string; code: string }[] = [];
  let locCode = 0;
  for (const site of seedDemo ? sites : []) {
    const s = await upsertLoc(site.name, site.code, company, site.lat, site.lng);
    for (let b = 1; b <= 2; b++) {
      const bld = await upsertLoc(`Building ${b}`, `${site.code}-B${b}`, s, site.lat + b * 0.002, site.lng + b * 0.002);
      for (let f = 1; f <= 2; f++) {
        const flr = await upsertLoc(`Floor ${f}`, `${site.code}-B${b}-F${f}`, bld, null, null);
        for (let r = 1; r <= 3; r++) {
          const code = `${site.code}-B${b}-F${f}-R${++locCode}`;
          const room = await upsertLoc(`Room ${f}0${r}`, code, flr, null, null);
          rooms.push({ id: room.id, name: room.name, code });
        }
      }
    }
  }

  // ── custom field defs ──
  for (const def of [
    { key: 'costCenter', label: 'Cost Center', fieldType: 'TEXT' },
    { key: 'criticality', label: 'Criticality', fieldType: 'SELECT', options: JSON.stringify(['Low', 'Medium', 'High']) },
    { key: 'insured', label: 'Insured', fieldType: 'BOOLEAN' },
  ]) {
    await prisma.customFieldDef.upsert({
      where: { key: def.key },
      create: def as any,
      update: {},
    });
  }

  // ── label templates ──
  for (const t of [
    { name: 'Standard QR 60x30', codeType: 'QR', showAssetCode: true, showDescription: true, showLocation: false, showCategory: false, widthMm: 60, heightMm: 30 },
    { name: 'Code128 Slim', codeType: 'CODE128', showAssetCode: true, showDescription: false, showLocation: false, showCategory: false, widthMm: 60, heightMm: 20 },
  ]) {
    await prisma.labelTemplateDef.upsert({
      where: { name: t.name },
      create: { name: t.name, config: JSON.stringify(t) },
      update: { config: JSON.stringify(t) },
    });
  }

  // ── assets (~150) ──
  const assetCount = await prisma.asset.count();
  if (seedDemo && assetCount < 150) {
    const descriptors = [
      'Latitude 7440 Laptop', 'EliteBook 840', 'Precision Tower', 'OptiPlex 7010',
      'Catalyst 9300 Switch', 'ISR 4331 Router', 'Task Chair Ergo', 'Executive Chair Lux',
      'Single Desk 140cm', 'Bench Desk 4-seat', 'Electric Forklift 2T', 'All-in-One 24"',
    ];
    const now = new Date('2026-06-11T00:00:00Z');
    for (let i = 1; i <= 150; i++) {
      const assetCode = `AST-${String(i).padStart(5, '0')}`;
      const exists = await prisma.asset.findUnique({ where: { assetCode } });
      if (exists) continue;
      const cat = leafCategories[i % leafCategories.length];
      const room = rooms[i % rooms.length];
      const capMonths = (i * 7) % 60; // capitalised 0..59 months ago
      const cap = new Date(now);
      cap.setMonth(cap.getMonth() - capMonths);
      const warrantyEnd = new Date(cap);
      warrantyEnd.setFullYear(warrantyEnd.getFullYear() + 3);
      // make ~10 warranties expire within the next 30 days for the alerts demo
      if (i % 15 === 0) {
        warrantyEnd.setTime(now.getTime() + ((i % 28) + 2) * 86400000);
      }
      const created = await prisma.asset.create({
        data: {
          assetCode,
          description: `${descriptors[i % descriptors.length]} #${i}`,
          assetType: i % 11 === 0 ? 'INTANGIBLE' : 'TANGIBLE',
          categoryId: cat.id,
          locationId: room.id,
          departmentId: departments[i % departments.length].id,
          custodianId: custodians[i % custodians.length].id,
          supplierId: suppliers[i % suppliers.length].id,
          manufacturerId: manufacturers[i % manufacturers.length].id,
          serialNo: `SN-${100000 + i}`,
          assetNo: `NO-${2000 + i}`,
          poNumber: `PO-${5000 + (i % 40)}`,
          invoiceNumber: `INV-${8000 + i}`,
          unitPrice: 250 + ((i * 137) % 4800),
          quantity: 1 + (i % 3 === 0 ? 1 : 0),
          assetLife: 3 + (i % 5),
          status: 'ACTIVE',
          capitalisationDate: cap,
          deliveryDate: addDays(cap, -20),
          invoiceDate: addDays(cap, -15),
          warrantyStartDate: cap,
          warrantyEndDate: warrantyEnd,
          serviceStartDate: cap,
          poDate: addDays(cap, -40),
          createdThrough: 'SEED',
          customFields: JSON.stringify({ costCenter: `CC-${100 + (i % 9)}`, criticality: ['Low', 'Medium', 'High'][i % 3] }),
          barcodes: { create: [{ value: assetCode }, ...(i % 4 === 0 ? [{ value: `ALT-${assetCode}` }] : [])] },
        },
      });
      await prisma.auditLog.create({
        data: {
          entityType: 'Asset', entityId: created.id, action: 'CREATE',
          afterJson: JSON.stringify({ assetCode, seeded: true }),
          userId: 'admin', userName: 'System Administrator',
        },
      });
    }
    console.log('assets seeded');
  }

  // ── parent/child sample ──
  const parent = seedDemo ? await prisma.asset.findUnique({ where: { assetCode: 'AST-00001' } }) : null;
  if (parent) {
    await prisma.asset.updateMany({
      where: { assetCode: { in: ['AST-00002', 'AST-00003'] } },
      data: { registerAs: 'CHILD', parentId: parent.id },
    });
  }

  // ── pending approvals (movements + disposals) ──
  const pendingMovements = await prisma.approvalRequest.count({ where: { type: 'MOVEMENT', status: 'PENDING' } });
  if (seedDemo && pendingMovements < 3) {
    for (let m = 0; m < 3; m++) {
      const assets = await prisma.asset.findMany({ where: { status: 'ACTIVE' }, skip: 10 + m * 4, take: 2 });
      if (assets.length < 2) break;
      const toRoom = rooms[(m + 7) % rooms.length];
      await prisma.$transaction([
        prisma.approvalRequest.create({
          data: {
            type: 'MOVEMENT', requiredLevel: 2, makerId: maker.id,
            movement: {
              create: {
                reason: ['Office reorganisation', 'New project allocation', 'Department relocation'][m],
                fromLocationId: assets[0].locationId,
                toLocationId: toRoom.id,
                fromDepartmentId: assets[0].departmentId,
                toDepartmentId: departments[(m + 1) % departments.length].id,
                fromCustodianId: assets[0].custodianId,
                toCustodianId: custodians[(m + 2) % custodians.length].id,
                assets: { create: assets.map((a) => ({ assetId: a.id })) },
              },
            },
          },
        }),
        prisma.asset.updateMany({ where: { id: { in: assets.map((a) => a.id) } }, data: { status: 'IN_MOVEMENT' } }),
      ]);
    }
    console.log('pending movements seeded');
  }

  const pendingDisposals = await prisma.approvalRequest.count({ where: { type: 'DISPOSAL', status: 'PENDING' } });
  if (seedDemo && pendingDisposals < 2) {
    for (let d = 0; d < 2; d++) {
      const assets = await prisma.asset.findMany({ where: { status: 'ACTIVE' }, skip: 60 + d * 3, take: 2 });
      if (assets.length < 2) break;
      await prisma.$transaction([
        prisma.approvalRequest.create({
          data: {
            type: 'DISPOSAL', requiredLevel: 2, makerId: maker.id,
            disposal: {
              create: {
                disposalReasonId: disposalReasons[d % disposalReasons.length].id,
                remarks: 'Seeded disposal request',
                assets: { create: assets.map((a) => ({ assetId: a.id })) },
              },
            },
          },
        }),
        prisma.asset.updateMany({ where: { id: { in: assets.map((a) => a.id) } }, data: { status: 'IN_DISPOSAL' } }),
      ]);
    }
    console.log('pending disposals seeded');
  }

  // ── scan records for inventory reports ──
  const scanCount = await prisma.scanRecord.count();
  if (seedDemo && scanCount < 30) {
    const scannable = await prisma.asset.findMany({ take: 25, include: { barcodes: true } });
    for (const [i, a] of scannable.entries()) {
      await prisma.scanRecord.create({
        data: {
          inventoryBatchId: batches[0].id,
          barcode: a.barcodes[0]?.value ?? a.assetCode,
          assetId: a.id,
          result: 'SCANNED',
          locationId: a.locationId,
          scannedById: maker.id,
          scannedAt: addDays(new Date('2026-06-01'), i % 7),
        },
      });
    }
    // a few invalid scans
    for (const bad of ['UNKNOWN-001', 'UNKNOWN-002']) {
      await prisma.scanRecord.create({
        data: {
          inventoryBatchId: batches[0].id,
          barcode: bad,
          result: 'INVALID',
          scannedById: maker.id,
          scannedAt: new Date('2026-06-03'),
        },
      });
    }
    console.log('scan records seeded');
  }

  // ── maintenance schedules ──
  const maint = await prisma.maintenanceSchedule.count();
  if (seedDemo && maint < 5) {
    const targets = await prisma.asset.findMany({ take: 5, skip: 30 });
    const titles = ['Annual service', 'Filter replacement', 'Safety inspection', 'Firmware update', 'Deep clean'];
    for (const [i, a] of targets.entries()) {
      await prisma.maintenanceSchedule.create({
        data: {
          assetId: a.id,
          title: titles[i],
          dueDate: addDays(new Date('2026-06-11'), i * 5 - 4), // one overdue, some near
          intervalDays: i % 2 === 0 ? 180 : 0,
          status: 'SCHEDULED',
        },
      });
    }
    console.log('maintenance seeded');
  }

  // ── org settings ──
  await prisma.orgSetting.upsert({
    where: { key: 'org' },
    create: {
      key: 'org',
      value: JSON.stringify({
        orgName: 'Acme Holdings', currency: 'BHD', depreciationMethod: 'STRAIGHT_LINE',
        decliningRate: 0.2, warrantyAlertDays: 30, maintenanceAlertDays: 7,
      }),
    },
    update: {},
  });

  console.log('────────────────────────────────────────');
  console.log('Seed complete. Demo accounts (password: %s):', DEFAULT_PASSWORD);
  console.log('  admin      — full access (ADMIN, approve level 9)');
  console.log('  maker      — registers assets, raises movement/disposal requests');
  console.log('  approver1  — approval level 1');
  console.log('  approver2  — approval level 2');
}

// ── helpers ──

function addDays(d: Date, days: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + days);
  return x;
}

function menuPerms(keys: string[], grant: { canView?: boolean; canEdit?: boolean; canApprove?: boolean }) {
  return keys.map((resourceKey) => ({
    resourceType: 'MENU', resourceKey,
    canView: grant.canView ?? false, canEdit: grant.canEdit ?? false, canApprove: grant.canApprove ?? false,
  }));
}

function reportPerms() {
  return REPORT_KEYS.map((resourceKey) => ({
    resourceType: 'REPORT', resourceKey, canView: true, canEdit: false, canApprove: false,
  }));
}

function allPermissions(edit: boolean) {
  return [
    ...MENU_KEYS.map((resourceKey) => ({
      resourceType: 'MENU', resourceKey, canView: true, canEdit: edit, canApprove: true,
    })),
    ...reportPerms(),
  ];
}

async function upsertGroup(name: string, description: string, permissions: any[]) {
  const existing = await prisma.userGroup.findUnique({ where: { name } });
  if (existing) {
    // keep the permission matrix in sync with the seed definition on re-runs
    await prisma.$transaction([
      prisma.userGroupPermission.deleteMany({ where: { userGroupId: existing.id } }),
      prisma.userGroupPermission.createMany({
        data: permissions.map((p) => ({ ...p, userGroupId: existing.id })),
      }),
    ]);
    return existing;
  }
  return prisma.userGroup.create({
    data: { name, description, permissions: { create: permissions } },
  });
}

async function upsertUser(data: {
  userId: string; fullName: string; email: string; userType: string; approveLevel: number;
  userGroupId: string; passwordHash: string; canDelete?: boolean;
  departmentId?: string; custodianId?: string;
}) {
  return prisma.user.upsert({
    where: { userId: data.userId },
    create: {
      userId: data.userId, fullName: data.fullName, email: data.email,
      userType: data.userType, approveLevel: data.approveLevel,
      userGroupId: data.userGroupId, passwordHash: data.passwordHash,
      canDelete: data.canDelete ?? false, canModify: true,
      departmentId: data.departmentId ?? null, custodianId: data.custodianId ?? null,
      designation: data.userType === 'ADMIN' ? 'Administrator' : 'Staff',
    },
    update: {},
  });
}

async function upsertCodeNames(delegate: any, pairs: [string, string][]) {
  return Promise.all(
    pairs.map(([code, name]) =>
      delegate.upsert({ where: { code }, create: { code, name }, update: {} }),
    ),
  );
}

async function upsertCat(name: string, code: string, parent: any, assetLife: number) {
  const parentId = parent?.id ?? null;
  const existing = await prisma.category.findFirst({ where: { parentId, code } });
  if (existing) return existing;
  const level = parent ? parent.level + 1 : 0;
  const created = await prisma.category.create({
    data: { code, name, level, parentId, assetLife, path: 'pending' },
  });
  return prisma.category.update({
    where: { id: created.id },
    data: { path: `${parent?.path ?? ''}/${created.id}` },
  });
}

async function upsertLoc(name: string, code: string, parent: any, lat: number | null, lng: number | null) {
  const parentId = parent?.id ?? null;
  const existing = await prisma.location.findFirst({ where: { parentId, code } });
  if (existing) return existing;
  const level = parent ? parent.level + 1 : 0;
  const created = await prisma.location.create({
    data: { code, name, level, parentId, geoLat: lat, geoLng: lng, path: 'pending' },
  });
  return prisma.location.update({
    where: { id: created.id },
    data: { path: `${parent?.path ?? ''}/${created.id}` },
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
