const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const count = await prisma.maintenanceSchedule.count();
  console.log('Maintenance Count:', count);
  const tasks = await prisma.maintenanceSchedule.findMany();
  console.log(tasks);
}
main().catch(console.error).finally(() => prisma.$disconnect());
