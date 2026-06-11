import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';

/** Global omnisearch: assets (code/description/barcode), masters, users. */
@ApiTags('search')
@ApiBearerAuth()
@Controller('search')
export class SearchController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async search(@Query('q') q: string) {
    const term = (q ?? '').trim();
    if (term.length < 2) return { assets: [], locations: [], categories: [], custodians: [], users: [] };

    const [assets, byBarcode, locations, categories, custodians, users] = await Promise.all([
      this.prisma.asset.findMany({
        where: {
          OR: [
            { assetCode: { contains: term } },
            { description: { contains: term } },
            { serialNo: { contains: term } },
          ],
        },
        select: { id: true, assetCode: true, description: true, status: true },
        take: 8,
      }),
      this.prisma.assetBarcode.findMany({
        where: { value: { contains: term } },
        include: { asset: { select: { id: true, assetCode: true, description: true, status: true } } },
        take: 4,
      }),
      this.prisma.location.findMany({
        where: { name: { contains: term }, isActive: true },
        select: { id: true, name: true, level: true },
        take: 5,
      }),
      this.prisma.category.findMany({
        where: { name: { contains: term }, isActive: true },
        select: { id: true, name: true, level: true },
        take: 5,
      }),
      this.prisma.custodian.findMany({
        where: { name: { contains: term }, isActive: true },
        select: { id: true, name: true },
        take: 5,
      }),
      this.prisma.user.findMany({
        where: { OR: [{ fullName: { contains: term } }, { userId: { contains: term } }], isActive: true },
        select: { id: true, userId: true, fullName: true },
        take: 5,
      }),
    ]);

    const merged = [...assets];
    for (const b of byBarcode) {
      if (!merged.some((a) => a.id === b.asset.id)) merged.push(b.asset);
    }
    return { assets: merged, locations, categories, custodians, users };
  }
}
