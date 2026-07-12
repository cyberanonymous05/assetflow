import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { ResourceBookingInput } from '@smart-assets/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/decorators';

@Injectable()
export class BookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(assetId?: string) {
    return this.prisma.resourceBooking.findMany({
      where: assetId ? { assetId } : {},
      include: {
        asset: { select: { assetCode: true, description: true } },
        user: { select: { fullName: true } },
      },
      orderBy: { startTime: 'asc' },
    });
  }

  async book(input: ResourceBookingInput, user: AuthUser) {
    const asset = await this.prisma.asset.findUnique({ where: { id: input.assetId } });
    if (!asset || asset.status === 'DISPOSED') {
      throw new BadRequestException('Asset not available for booking');
    }

    const start = new Date(input.startTime);
    const end = new Date(input.endTime);

    if (start >= end) {
      throw new BadRequestException('End time must be after start time');
    }

    // Check for conflicts
    const conflict = await this.prisma.resourceBooking.findFirst({
      where: {
        assetId: input.assetId,
        status: { in: ['BOOKED', 'IN_PROGRESS'] },
        OR: [
          {
            startTime: { lt: end },
            endTime: { gt: start },
          },
        ],
      },
    });

    if (conflict) {
      throw new ConflictException('This resource is already booked during the requested time');
    }

    const booking = await this.prisma.resourceBooking.create({
      data: {
        assetId: input.assetId,
        userId: user.id, // Booked by the current user or the requested userId if an admin is booking for someone else
        title: input.title,
        startTime: start,
        endTime: end,
        status: 'BOOKED',
      },
      include: {
        asset: { select: { assetCode: true } },
      },
    });

    this.audit.log({
      entityType: 'ResourceBooking',
      entityId: booking.id,
      action: 'CREATE',
      after: {
        assetCode: booking.asset.assetCode,
        title: booking.title,
        startTime: booking.startTime,
        endTime: booking.endTime,
      },
      user,
    });

    return booking;
  }

  async cancel(id: string, user: AuthUser) {
    const booking = await this.prisma.resourceBooking.findUnique({ where: { id } });
    if (!booking) {
      throw new BadRequestException('Booking not found');
    }
    
    if (booking.status === 'CANCELLED') {
      throw new BadRequestException('Booking is already cancelled');
    }

    const updated = await this.prisma.resourceBooking.update({
      where: { id },
      data: { status: 'CANCELLED' },
      include: { asset: { select: { assetCode: true } } }
    });

    this.audit.log({
      entityType: 'ResourceBooking',
      entityId: id,
      action: 'UPDATE',
      after: { status: 'CANCELLED' },
      user,
    });

    return updated;
  }

  async reschedule(id: string, input: { startTime: string; endTime: string }, user: AuthUser) {
    const booking = await this.prisma.resourceBooking.findUnique({ where: { id } });
    if (!booking) throw new BadRequestException('Booking not found');
    if (booking.status === 'CANCELLED') throw new BadRequestException('Cannot reschedule a cancelled booking');

    const start = new Date(input.startTime);
    const end = new Date(input.endTime);
    if (start >= end) throw new BadRequestException('End time must be after start time');

    // Check for conflicts excluding this booking
    const conflict = await this.prisma.resourceBooking.findFirst({
      where: {
        assetId: booking.assetId,
        id: { not: id },
        status: { in: ['BOOKED', 'IN_PROGRESS'] },
        OR: [{ startTime: { lt: end }, endTime: { gt: start } }],
      },
    });
    if (conflict) throw new BadRequestException('The new time slot conflicts with an existing booking');

    const updated = await this.prisma.resourceBooking.update({
      where: { id },
      data: { startTime: start, endTime: end },
      include: { asset: { select: { assetCode: true } }, user: { select: { fullName: true } } },
    });

    this.audit.log({
      entityType: 'ResourceBooking',
      entityId: id,
      action: 'UPDATE',
      after: { startTime: start, endTime: end },
      user,
    });
    return updated;
  }
}
