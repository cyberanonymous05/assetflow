/* eslint-disable no-console */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding new features data (Maintenance Requests & Audit Cycles)...');

  // Fetch users and assets
  const maker = await prisma.user.findUnique({ where: { userId: 'maker' } });
  const admin = await prisma.user.findUnique({ where: { userId: 'admin' } });
  
  const activeAssets = await prisma.asset.findMany({ 
    where: { status: 'ACTIVE' }, 
    take: 10 
  });

  if (!maker || activeAssets.length < 5) {
    console.error('Core seeded data not found. Run main seed first.');
    return;
  }

  // 1. Maintenance Requests
  const existingRequests = await prisma.maintenanceRequest.count();
  if (existingRequests === 0) {
    const now = new Date();
    await prisma.maintenanceRequest.createMany({
      data: [
        {
          assetId: activeAssets[0].id,
          title: 'Replace broken screen',
          description: 'The main display is cracked and needs immediate replacement.',
          priority: 'HIGH',
          status: 'PENDING',
          raisedById: maker.id,
        },
        {
          assetId: activeAssets[1].id,
          title: 'Upgrade RAM to 32GB',
          description: 'Developer machine needs more memory for local containers.',
          priority: 'MEDIUM',
          status: 'APPROVED',
          raisedById: maker.id,
          approvedById: admin?.id,
          approvalNote: 'Approved for Q3 budget.',
          decidedAt: new Date(now.getTime() - 86400000), // 1 day ago
        },
        {
          assetId: activeAssets[2].id,
          title: 'Fix loose hinges',
          description: 'Laptop screen wobbles during typing.',
          priority: 'LOW',
          status: 'IN_PROGRESS',
          raisedById: maker.id,
          approvedById: admin?.id,
          technicianId: admin?.id,
          startedAt: new Date(now.getTime() - 3600000), // 1 hour ago
        },
        {
          assetId: activeAssets[3].id,
          title: 'Annual HVAC Maintenance',
          description: 'Routine checkup for AC unit.',
          priority: 'MEDIUM',
          status: 'RESOLVED',
          raisedById: maker.id,
          approvedById: admin?.id,
          technicianId: admin?.id,
          startedAt: new Date(now.getTime() - 172800000), // 2 days ago
          resolvedAt: new Date(now.getTime() - 86400000), // 1 day ago
          resolution: 'Filters replaced and gas refilled.',
        },
        {
          assetId: activeAssets[4].id,
          title: 'Request new keyboard',
          description: 'Keys are sticky.',
          priority: 'LOW',
          status: 'REJECTED',
          raisedById: maker.id,
          approvedById: admin?.id,
          approvalNote: 'Clean it first. Not approving replacement.',
          decidedAt: new Date(now.getTime() - 43200000), // 12 hours ago
        }
      ]
    });
    console.log('Maintenance Requests seeded.');
  } else {
    console.log('Maintenance Requests already exist.');
  }

  // 2. Audit Cycles
  const existingCycles = await prisma.auditCycle.count();
  if (existingCycles === 0) {
    const now = new Date();
    await prisma.auditCycle.create({
      data: {
        name: 'Q3 IT Assets Audit',
        startDate: new Date(now.getTime() - 5 * 86400000),
        endDate: new Date(now.getTime() + 10 * 86400000),
        scopeType: 'ALL',
        createdById: admin!.id,
        auditors: {
          create: [
            { userId: maker.id }
          ]
        },
        items: {
          create: [
            { assetId: activeAssets[0].id, result: 'PENDING' },
            { assetId: activeAssets[1].id, result: 'VERIFIED', reviewedById: maker.id, reviewedAt: new Date() }
          ]
        }
      }
    });

    await prisma.auditCycle.create({
      data: {
        name: 'Q2 Facilities Audit (Historical)',
        startDate: new Date(now.getTime() - 90 * 86400000),
        endDate: new Date(now.getTime() - 60 * 86400000),
        scopeType: 'ALL',
        createdById: admin!.id,
        auditors: {
          create: [
            { userId: maker.id }
          ]
        },
        items: {
          create: [
            { assetId: activeAssets[2].id, result: 'VERIFIED', reviewedById: maker.id, reviewedAt: new Date(now.getTime() - 61 * 86400000) },
            { assetId: activeAssets[3].id, result: 'MISSING', reviewedById: maker.id, reviewedAt: new Date(now.getTime() - 61 * 86400000) }
          ]
        }
      }
    });

    console.log('Audit Cycles seeded.');
  } else {
    console.log('Audit Cycles already exist.');
  }

  console.log('New features seed completed!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
