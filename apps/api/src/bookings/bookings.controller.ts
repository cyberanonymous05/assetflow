import { Body, Controller, Get, Post, Query, Param } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { resourceBookingSchema } from '@smart-assets/shared';
import { BookingsService } from './bookings.service';
import { AuthUser, CurrentUser, RequireMenu } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';

@ApiTags('bookings')
@ApiBearerAuth()
@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Get()
  @RequireMenu('assets.checkinout', 'view')
  list(@Query('assetId') assetId?: string) {
    return this.bookings.list(assetId);
  }

  @Post()
  @RequireMenu('assets.checkinout', 'edit')
  book(@Body(new ZodPipe(resourceBookingSchema)) body: any, @CurrentUser() user: AuthUser) {
    return this.bookings.book(body, user);
  }

  @Post(':id/cancel')
  @RequireMenu('assets.checkinout', 'edit')
  cancel(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.bookings.cancel(id, user);
  }

  @Post(':id/reschedule')
  @RequireMenu('assets.checkinout', 'edit')
  reschedule(@Param('id') id: string, @Body() body: { startTime: string; endTime: string }, @CurrentUser() user: AuthUser) {
    return this.bookings.reschedule(id, body, user);
  }
}

