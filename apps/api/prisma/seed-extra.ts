/* eslint-disable no-console */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding extra demo data...');

  // 1. Fetch some basic entities to link to
  const maker = await prisma.user.findUnique({ where: { userId: 'maker' } });
  const admin = await prisma.user.findUnique({ where: { userId: 'admin' } });
  const approver1 = await prisma.user.findUnique({ where: { userId: 'approver1' } });

  const activeAssets = await prisma.asset.findMany({ 
    where: { status: 'ACTIVE' }, 
    take: 20 
  });

  if (!maker || activeAssets.length < 10) {
    console.error('Core seeded data not found. Run main seed first.');
    return;
  }

  // 2. Resource Bookings
  const existingBookings = await prisma.resourceBooking.count();
  if (existingBookings === 0) {
    const now = new Date();
    await prisma.resourceBooking.createMany({
      data: [
        {
          assetId: activeAssets[0].id,
          userId: maker.id,
          title: 'Project Alpha Presentation',
          startTime: new Date(now.getTime() - 2 * 86400000), // 2 days ago
          endTime: new Date(now.getTime() - 1 * 86400000),
          status: 'COMPLETED'
        },
        {
          assetId: activeAssets[1].id,
          userId: approver1!.id,
          title: 'Client Demo setup',
          startTime: new Date(now.getTime() + 1 * 86400000), // tomorrow
          endTime: new Date(now.getTime() + 2 * 86400000),
          status: 'UPCOMING'
        },
        {
          assetId: activeAssets[2].id,
          userId: maker.id,
          title: 'Offsite Workshop',
          startTime: new Date(now.getTime() - 3600000), // 1 hour ago
          endTime: new Date(now.getTime() + 3600000), // ends in 1 hour
          status: 'ACTIVE'
        },
        {
          assetId: activeAssets[3].id,
          userId: admin!.id,
          title: 'Internal Audit',
          startTime: new Date(now.getTime() + 5 * 86400000),
          endTime: new Date(now.getTime() + 6 * 86400000),
          status: 'UPCOMING'
        }
      ]
    });
    console.log('Resource Bookings seeded.');
  } else {
    console.log('Resource Bookings already exist.');
  }

  // 3. Maintenance Schedules (In Progress / Done)
  const existingExtraMaint = await prisma.maintenanceSchedule.count({ 
    where: { status: { in: ['IN_PROGRESS', 'DONE'] } } 
  });
  if (existingExtraMaint === 0) {
    const now = new Date();
    await prisma.maintenanceSchedule.createMany({
      data: [
        {
          assetId: activeAssets[4].id,
          title: 'Screen Replacement',
          dueDate: new Date(now.getTime() - 10 * 86400000),
          intervalDays: 0,
          status: 'DONE',
          notes: 'Replaced with OEM part',
          lastDoneAt: new Date(now.getTime() - 9 * 86400000),
        },
        {
          assetId: activeAssets[5].id,
          title: 'Quarterly Servicing',
          dueDate: new Date(now.getTime() - 2 * 86400000),
          intervalDays: 90,
          status: 'DONE',
          notes: 'All checks passed',
          lastDoneAt: new Date(now.getTime() - 1 * 86400000),
        },
        {
          assetId: activeAssets[6].id,
          title: 'Battery Check',
          dueDate: new Date(now.getTime() + 2 * 86400000),
          intervalDays: 0,
          status: 'IN_PROGRESS',
          notes: 'Waiting for parts',
        },
        {
          assetId: activeAssets[7].id,
          title: 'Calibration',
          dueDate: new Date(now.getTime() - 1 * 86400000),
          intervalDays: 180,
          status: 'IN_PROGRESS',
        }
      ]
    });
    console.log('Extra Maintenance Tasks seeded.');
  } else {
    console.log('Extra Maintenance Tasks already exist.');
  }

  console.log('Extra seed completed!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
